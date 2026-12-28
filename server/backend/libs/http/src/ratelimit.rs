//! Limite de tentativas por rota e por IP, em memória.
//!
//! O `NestJS` declara `@Throttle` em cada rota de autenticação, mas não registra o
//! `ThrottlerGuard`: em produção hoje não há limite nenhum. O Rust aplica os limites
//! declarados (ver `docs/contract-divergences.md`, item 10), com janela fixa contada
//! a partir da primeira tentativa, como o `ThrottlerGuard` faz.
//!
//! O contador vive no processo. Com mais de uma instância, cada uma conta a sua
//! parte; o lugar definitivo é um contador compartilhado, quando houver mais de uma.

use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use axum::http::StatusCode;
use serde_json::Value;

use crate::error::ApiError;

/// Quantas chaves o mapa guarda antes de varrer as janelas vencidas.
const LIMPEZA_A_CADA: usize = 10_000;

/// Um limite: quantas tentativas cabem numa janela.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Limite {
    /// Nome da rota, que separa os contadores.
    pub rota: &'static str,
    /// Tentativas permitidas por janela.
    pub tentativas: u32,
    /// Tamanho da janela.
    pub janela: Duration,
}

impl Limite {
    /// A mensagem que o cliente lê ao passar do limite.
    #[must_use]
    pub fn mensagem(&self) -> String {
        let minutos = self.janela.as_secs().div_ceil(60);

        if minutos <= 1 {
            "Muitas tentativas. Aguarde 1 minuto.".to_owned()
        } else {
            format!("Muitas tentativas. Aguarde {minutos} minutos.")
        }
    }
}

/// Uma janela aberta: quando começou e quantas tentativas já contou.
#[derive(Debug, Clone, Copy)]
struct Janela {
    inicio: Instant,
    contagem: u32,
}

/// Os contadores, um por rota e chave.
#[derive(Debug, Default)]
pub struct RateLimiter {
    janelas: Mutex<HashMap<String, Janela>>,
}

impl RateLimiter {
    /// Um limitador vazio.
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Conta uma tentativa e diz se ela passa.
    ///
    /// A janela abre na primeira tentativa e fecha sozinha: passado o tempo, a
    /// contagem recomeça.
    pub fn permitir(&self, limite: &Limite, chave: &str, agora: Instant) -> bool {
        let id = format!("{}:{chave}", limite.rota);
        let mut janelas = self
            .janelas
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);

        if janelas.len() > LIMPEZA_A_CADA {
            janelas.retain(|_chave, janela| agora.duration_since(janela.inicio) < limite.janela);
        }

        let janela = janelas.entry(id).or_insert(Janela {
            inicio: agora,
            contagem: 0,
        });

        if agora.duration_since(janela.inicio) >= limite.janela {
            janela.inicio = agora;
            janela.contagem = 0;
        }

        if janela.contagem >= limite.tentativas {
            return false;
        }

        janela.contagem += 1;

        true
    }

    /// Quantas tentativas a chave já gastou na janela aberta.
    #[must_use]
    pub fn contagem(&self, limite: &Limite, chave: &str, agora: Instant) -> u32 {
        let id = format!("{}:{chave}", limite.rota);
        let janelas = self
            .janelas
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);

        janelas.get(&id).map_or(0, |janela| {
            if agora.duration_since(janela.inicio) >= limite.janela {
                0
            } else {
                janela.contagem
            }
        })
    }
}

/// Recusa a chamada com `429` e a mensagem do limite, quando a chave passou da conta.
///
/// `chave` é o IP de quem chamou; sem IP, a chamada cai numa chave própria para não
/// punir todo mundo junto.
///
/// # Errors
///
/// Returns [`ApiError`] with `429` when the key already used every attempt of the window.
pub fn checar(
    limitador: &RateLimiter,
    limite: &Limite,
    chave: Option<&str>,
) -> Result<(), ApiError> {
    let chave = chave.unwrap_or("sem-ip");

    if limitador.permitir(limite, chave, Instant::now()) {
        return Ok(());
    }

    Err(ApiError::new(
        StatusCode::TOO_MANY_REQUESTS,
        Value::String(limite.mensagem()),
    ))
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use std::time::{Duration, Instant};

    use super::{Limite, RateLimiter};

    const QUINZE_MINUTOS: Duration = Duration::from_mins(15);
    const UM_MINUTO: Duration = Duration::from_mins(1);

    const LOGIN: Limite = Limite {
        rota: "login",
        tentativas: 3,
        janela: QUINZE_MINUTOS,
    };

    #[test]
    fn the_attempt_after_the_limit_is_refused_and_the_window_reopens_later() {
        let limitador = RateLimiter::new();
        let agora = Instant::now();

        for _ in 0..3 {
            assert!(limitador.permitir(&LOGIN, "203.0.113.9", agora));
        }
        assert!(!limitador.permitir(&LOGIN, "203.0.113.9", agora));

        assert!(
            limitador.permitir(&LOGIN, "203.0.113.9", agora + QUINZE_MINUTOS),
            "janela nova depois do tempo"
        );
    }

    #[test]
    fn each_ip_and_each_route_count_alone() {
        let limitador = RateLimiter::new();
        let agora = Instant::now();

        for _ in 0..3 {
            assert!(limitador.permitir(&LOGIN, "203.0.113.9", agora));
        }

        assert!(!limitador.permitir(&LOGIN, "203.0.113.9", agora));
        assert!(
            limitador.permitir(&LOGIN, "198.51.100.7", agora),
            "outro IP tem a própria conta"
        );
        assert!(
            limitador.permitir(
                &Limite {
                    rota: "refresh",
                    ..LOGIN
                },
                "203.0.113.9",
                agora
            ),
            "outra rota tem a própria conta"
        );
    }

    #[test]
    fn the_message_names_the_window_in_minutes() {
        assert_eq!(LOGIN.mensagem(), "Muitas tentativas. Aguarde 15 minutos.");
        assert_eq!(
            Limite {
                rota: "refresh",
                tentativas: 20,
                janela: UM_MINUTO,
            }
            .mensagem(),
            "Muitas tentativas. Aguarde 1 minuto."
        );
    }

    #[test]
    fn the_count_reports_what_the_window_used() {
        let limitador = RateLimiter::new();
        let agora = Instant::now();

        assert_eq!(limitador.contagem(&LOGIN, "203.0.113.9", agora), 0);
        assert!(limitador.permitir(&LOGIN, "203.0.113.9", agora));
        assert_eq!(limitador.contagem(&LOGIN, "203.0.113.9", agora), 1);
        assert_eq!(
            limitador.contagem(&LOGIN, "203.0.113.9", agora + QUINZE_MINUTOS + UM_MINUTO),
            0,
            "janela vencida nao conta"
        );
    }
}
