//! Limite de tentativas por rota e por IP, com o `governor` como conta-giros.
//!
//! O `NestJS` declara `@Throttle` em cada rota de autenticação, mas não registra o
//! `ThrottlerGuard`: em produção hoje não há limite nenhum. O Rust aplica os limites
//! declarados (ver `docs/contract-divergences.md`, item 10).
//!
//! O contador do `governor` é um balde de fichas por rota e por IP: a rota aceita a
//! rajada declarada e repõe uma tentativa a cada `janela / tentativas`. Antes o contador
//! era uma janela fixa, que libera todas as tentativas de uma vez quando vence; a troca
//! está no item 19 do doc de divergências.
//!
//! O estado vive no processo. Com mais de uma instância, cada uma conta a sua parte; o
//! lugar definitivo é um contador compartilhado, quando houver mais de uma.

use std::collections::HashMap;
use std::num::NonZeroU32;
use std::sync::Mutex;
use std::time::Duration;

use axum::http::StatusCode;
use governor::clock::DefaultClock;
use governor::state::keyed::DefaultKeyedStateStore;
use governor::{Quota, RateLimiter as Governor};
use serde_json::Value;

use crate::error::ApiError;

/// O contador de uma rota: um balde por chave, guardado pelo `governor`.
type Contador = Governor<String, DefaultKeyedStateStore<String>, DefaultClock>;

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

    /// A cota do `governor`: a rajada declarada, reposta ao ritmo da janela.
    #[must_use]
    fn quota(&self) -> Quota {
        let tentativas = NonZeroU32::new(self.tentativas.max(1)).unwrap_or(NonZeroU32::MIN);
        let periodo = self.janela / tentativas.get();

        Quota::with_period(periodo).map_or_else(
            || Quota::per_second(tentativas),
            |quota| quota.allow_burst(tentativas),
        )
    }
}

/// Os contadores, um por rota.
#[derive(Debug, Default)]
pub struct RateLimiter {
    por_rota: Mutex<HashMap<&'static str, Contador>>,
}

impl RateLimiter {
    /// Um limitador vazio.
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Conta uma tentativa e diz se ela passa.
    pub fn permitir(&self, limite: &Limite, chave: &str) -> bool {
        let mut por_rota = self
            .por_rota
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);

        let contador = por_rota
            .entry(limite.rota)
            .or_insert_with(|| Governor::keyed(limite.quota()));

        contador.check_key(&chave.to_owned()).is_ok()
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

    if limitador.permitir(limite, chave) {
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

    use std::time::Duration;

    use super::{Limite, RateLimiter};

    const QUINZE_MINUTOS: Duration = Duration::from_mins(15);
    const UM_MINUTO: Duration = Duration::from_mins(1);

    const LOGIN: Limite = Limite {
        rota: "login",
        tentativas: 3,
        janela: QUINZE_MINUTOS,
    };

    #[test]
    fn the_attempt_after_the_burst_is_refused() {
        let limitador = RateLimiter::new();

        for _ in 0..3 {
            assert!(limitador.permitir(&LOGIN, "203.0.113.9"));
        }

        assert!(
            !limitador.permitir(&LOGIN, "203.0.113.9"),
            "a quarta tentativa passa da rajada"
        );
    }

    #[test]
    fn each_ip_and_each_route_count_alone() {
        let limitador = RateLimiter::new();

        for _ in 0..3 {
            assert!(limitador.permitir(&LOGIN, "203.0.113.9"));
        }

        assert!(!limitador.permitir(&LOGIN, "203.0.113.9"));
        assert!(
            limitador.permitir(&LOGIN, "198.51.100.7"),
            "outro IP tem a própria conta"
        );
        assert!(
            limitador.permitir(
                &Limite {
                    rota: "refresh",
                    ..LOGIN
                },
                "203.0.113.9"
            ),
            "outra rota tem a própria conta"
        );
    }

    #[test]
    fn the_quota_repõe_uma_tentativa_por_fracao_da_janela() {
        let quota = LOGIN.quota();

        assert_eq!(
            quota.replenish_interval(),
            QUINZE_MINUTOS / 3,
            "uma tentativa a cada cinco minutos"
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
}
