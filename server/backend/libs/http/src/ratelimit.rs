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

use std::sync::Arc;

use axum::extract::{Request, State};
use axum::http::{Method, StatusCode, header};
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};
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

/// As famílias de rota fora do auth (#838), com os números do spec como padrão.
///
/// O `auth` fica de fora: cada rota dele já declara o próprio limite e um teto por
/// família em cima disso só somaria duas contas para a mesma chamada.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Familias {
    /// Leitura barata: a maior parte dos `GET`.
    pub leitura: Limite,
    /// Leitura cara: `/reports*`, `/stats` e `/tasks/stats`.
    pub leitura_cara: Limite,
    /// Escrita: `POST`, `PATCH`, `PUT` e `DELETE`.
    pub escrita: Limite,
}

impl Familias {
    /// Os números do spec: 300, 20 e 60 por minuto.
    #[must_use]
    pub fn padrao() -> Self {
        Self {
            leitura: Limite {
                rota: "familia:leitura",
                tentativas: 300,
                janela: Duration::from_mins(1),
            },
            leitura_cara: Limite {
                rota: "familia:leitura-cara",
                tentativas: 20,
                janela: Duration::from_mins(1),
            },
            escrita: Limite {
                rota: "familia:escrita",
                tentativas: 60,
                janela: Duration::from_mins(1),
            },
        }
    }

    /// Lê `RATE_LIMIT_LEITURA`, `RATE_LIMIT_LEITURA_CARA` e `RATE_LIMIT_ESCRITA`.
    ///
    /// Valor ausente ou que não é inteiro positivo cai no padrão da família: o CI e o
    /// bench sobem o teto pelo ambiente, e configuração errada não desliga o limite.
    #[must_use]
    pub fn do_ambiente(ler: &dyn Fn(&str) -> Option<String>) -> Self {
        let padrao = Self::padrao();

        Self {
            leitura: padrao
                .leitura
                .com_tentativas(ler("RATE_LIMIT_LEITURA").as_deref()),
            leitura_cara: padrao
                .leitura_cara
                .com_tentativas(ler("RATE_LIMIT_LEITURA_CARA").as_deref()),
            escrita: padrao
                .escrita
                .com_tentativas(ler("RATE_LIMIT_ESCRITA").as_deref()),
        }
    }

    /// A família de uma requisição, ou `None` quando ela não conta.
    #[must_use]
    pub fn da_requisicao(&self, metodo: &Method, caminho: &str) -> Option<Limite> {
        // O auth tem os limites próprios em cada rota; contar de novo aqui puniria a
        // mesma chamada duas vezes.
        if caminho.starts_with("/api/v1/auth") {
            return None;
        }

        match *metodo {
            Method::GET | Method::HEAD => Some(if cara(caminho) {
                self.leitura_cara
            } else {
                self.leitura
            }),
            Method::POST | Method::PATCH | Method::PUT | Method::DELETE => Some(self.escrita),
            _ => None,
        }
    }
}

impl Limite {
    /// A mesma família com outro número de tentativas, quando o ambiente traz um válido.
    fn com_tentativas(self, valor: Option<&str>) -> Self {
        match valor.and_then(|bruto| bruto.trim().parse::<u32>().ok()) {
            Some(tentativas) if tentativas > 0 => Self { tentativas, ..self },
            _ => self,
        }
    }
}

/// Se a leitura é das caras: agregação em cima de várias tabelas.
fn cara(caminho: &str) -> bool {
    caminho.contains("/reports") || caminho.ends_with("/stats")
}

/// O limitador e as famílias, para a camada.
#[derive(Clone)]
pub struct FamiliasDeLimite {
    limitador: Arc<RateLimiter>,
    familias: Familias,
}

impl FamiliasDeLimite {
    /// Junta o contador do processo e os números das famílias.
    #[must_use]
    pub fn new(limitador: Arc<RateLimiter>, familias: Familias) -> Self {
        Self {
            limitador,
            familias,
        }
    }
}

/// Camada: conta a chamada na família dela, por IP, antes de a rota rodar.
///
/// A resposta do estouro é a do [`checar`]: `429` com a mensagem do limite e
/// `Retry-After` com a janela, para o cliente saber quanto esperar.
pub async fn limitar_por_familia(
    State(estado): State<FamiliasDeLimite>,
    request: Request,
    next: Next,
) -> Response {
    let familia = estado
        .familias
        .da_requisicao(request.method(), request.uri().path());

    let Some(limite) = familia else {
        return next.run(request).await;
    };

    let ip = request
        .headers()
        .get("x-forwarded-for")
        .and_then(|valor| valor.to_str().ok())
        .and_then(|valor| valor.split(',').next())
        .map(str::trim)
        .filter(|valor| !valor.is_empty())
        .map(str::to_owned);

    if let Err(erro) = checar(estado.limitador.as_ref(), &limite, ip.as_deref()) {
        let mut resposta = erro.into_response();
        if let Ok(segundos) = header::HeaderValue::from_str(&limite.janela.as_secs().to_string()) {
            resposta.headers_mut().insert(header::RETRY_AFTER, segundos);
        }

        return resposta;
    }

    next.run(request).await
}

#[cfg(test)]
mod familia_tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use axum::http::Method;

    use super::Familias;

    #[test]
    fn the_spec_numbers_are_the_default() {
        let familias = Familias::padrao();

        assert_eq!(familias.leitura.tentativas, 300);
        assert_eq!(familias.leitura_cara.tentativas, 20);
        assert_eq!(familias.escrita.tentativas, 60);
    }

    #[test]
    fn the_environment_raises_a_family_and_an_invalid_value_keeps_the_default() {
        let familias = Familias::do_ambiente(&|nome| match nome {
            "RATE_LIMIT_LEITURA" => Some("5000".to_owned()),
            "RATE_LIMIT_ESCRITA" => Some("zero".to_owned()),
            _ => None,
        });

        assert_eq!(familias.leitura.tentativas, 5000);
        assert_eq!(
            familias.escrita.tentativas, 60,
            "valor invalido nao desliga"
        );
        assert_eq!(familias.leitura_cara.tentativas, 20);
    }

    #[test]
    fn the_family_comes_from_the_method_and_the_path() {
        let familias = Familias::padrao();

        assert_eq!(
            familias
                .da_requisicao(&Method::GET, "/api/v1/tasks")
                .unwrap()
                .tentativas,
            300
        );
        assert_eq!(
            familias
                .da_requisicao(&Method::GET, "/api/v1/reports/overview")
                .unwrap()
                .tentativas,
            20
        );
        assert_eq!(
            familias
                .da_requisicao(&Method::GET, "/api/v1/tasks/stats")
                .unwrap()
                .tentativas,
            20
        );
        assert_eq!(
            familias
                .da_requisicao(&Method::POST, "/api/v1/tasks")
                .unwrap()
                .tentativas,
            60
        );
        assert!(
            familias
                .da_requisicao(&Method::POST, "/api/v1/auth/login")
                .is_none(),
            "o auth tem os limites proprios"
        );
        assert!(
            familias
                .da_requisicao(&Method::OPTIONS, "/api/v1/tasks")
                .is_none()
        );
    }
}
