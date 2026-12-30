//! Teto de tamanho do corpo da requisição (#838).
//!
//! O `axum` aceita 2 MB por padrão e nenhuma rota declarava teto: o limite existia
//! por acidente da biblioteca, não por decisão — o mesmo defeito que o `express.json()`
//! tinha com os 100 kB dele. Aqui o teto é explícito, sai do `BODY_LIMIT` como no
//! `NestJS` e responde 413 no corpo de erro da API (`{ "message": ... }`, ADR 0006), em
//! vez do texto puro que o extractor devolveria.
//!
//! A camada roda antes das rotas e lê o corpo inteiro até o teto: um corpo maior que
//! isso morre na leitura, sem chegar a ser bufferizado, e o processo não gasta memória
//! com o que vai recusar.

use axum::body::{Body, to_bytes};
use axum::extract::{Request, State};
use axum::http::StatusCode;
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};

use crate::error::ApiError;

/// Teto padrão: 1 MB, o mesmo `LIMITE_CORPO_PADRAO` do `NestJS`.
pub const LIMITE_PADRAO: usize = 1024 * 1024;

/// Converte `1mb`, `512kb`, `2.5mb` ou `1048576` em bytes.
///
/// `None` quando não dá para entender: valor inválido em configuração não pode virar
/// limite zero (derrubaria toda requisição) nem desligar o limite.
#[must_use]
pub fn limite_em_bytes(valor: &str) -> Option<usize> {
    let bruto = valor.trim().to_lowercase();
    if bruto.is_empty() {
        return None;
    }

    let (numero, multiplicador) = if let Some(resto) = bruto.strip_suffix("kb") {
        (resto, 1024_usize)
    } else if let Some(resto) = bruto.strip_suffix("mb") {
        (resto, 1024 * 1024)
    } else if let Some(resto) = bruto.strip_suffix("gb") {
        (resto, 1024 * 1024 * 1024)
    } else if let Some(resto) = bruto.strip_suffix('b') {
        (resto, 1)
    } else {
        (bruto.as_str(), 1)
    };

    let numero = numero.trim().parse::<f64>().ok()?;
    if !numero.is_finite() || numero < 0.0 {
        return None;
    }

    #[allow(
        clippy::cast_possible_truncation,
        clippy::cast_precision_loss,
        clippy::cast_sign_loss
    )]
    let bytes = (numero * multiplicador as f64).round() as usize;

    Some(bytes)
}

/// Texto legível do limite, com a mesma forma do `limiteLegivel` do `NestJS`.
#[must_use]
#[allow(clippy::cast_precision_loss)]
pub fn limite_legivel(bytes: usize) -> String {
    if bytes >= 1024 * 1024 * 1024 {
        format!("{:.1} GB", bytes as f64 / (1024.0 * 1024.0 * 1024.0)).replace('.', ",")
    } else if bytes >= 1024 * 1024 {
        format!("{:.1} MB", bytes as f64 / (1024.0 * 1024.0)).replace('.', ",")
    } else if bytes >= 1024 {
        format!("{} kB", bytes.div_ceil(1024))
    } else {
        format!("{bytes} B")
    }
}

/// O teto lido do ambiente, com o padrão de 1 MB quando ausente ou inválido.
#[must_use]
pub fn limite_do_ambiente(ler: &dyn Fn(&str) -> Option<String>) -> usize {
    ler("BODY_LIMIT")
        .as_deref()
        .and_then(limite_em_bytes)
        .unwrap_or(LIMITE_PADRAO)
}

/// Recusa com 413 o corpo que passa do teto, antes de qualquer rota.
pub async fn limitar(State(limite): State<usize>, request: Request, next: Next) -> Response {
    let (partes, corpo) = request.into_parts();

    match to_bytes(corpo, limite).await {
        Ok(bytes) => {
            next.run(Request::from_parts(partes, Body::from(bytes)))
                .await
        }
        Err(_erro) => ApiError::new(
            StatusCode::PAYLOAD_TOO_LARGE,
            format!(
                "Corpo da requisição maior que o limite de {}.",
                limite_legivel(limite)
            ),
        )
        .into_response(),
    }
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::{LIMITE_PADRAO, limite_do_ambiente, limite_em_bytes, limite_legivel};

    #[test]
    fn the_limit_understands_the_same_units_as_the_nest() {
        assert_eq!(limite_em_bytes("1mb"), Some(1024 * 1024));
        assert_eq!(limite_em_bytes("512kb"), Some(512 * 1024));
        assert_eq!(limite_em_bytes("2.5mb"), Some(2_621_440));
        assert_eq!(limite_em_bytes("1048576"), Some(1_048_576));
        assert_eq!(limite_em_bytes("2048b"), Some(2048));
        assert_eq!(limite_em_bytes("1 MB"), Some(1024 * 1024));
        assert_eq!(limite_em_bytes("muito"), None);
        assert_eq!(limite_em_bytes(""), None);
        assert_eq!(limite_em_bytes("-1mb"), None);
    }

    #[test]
    fn an_invalid_environment_value_falls_back_to_one_megabyte() {
        assert_eq!(
            limite_do_ambiente(&|nome| match nome {
                "BODY_LIMIT" => Some("2mb".to_owned()),
                _ => None,
            }),
            2 * 1024 * 1024
        );
        assert_eq!(limite_do_ambiente(&|_nome| None), LIMITE_PADRAO);
        assert_eq!(
            limite_do_ambiente(&|nome| match nome {
                "BODY_LIMIT" => Some("nao-e-numero".to_owned()),
                _ => None,
            }),
            LIMITE_PADRAO
        );
    }

    #[test]
    fn the_readable_limit_is_the_same_text_as_the_nest() {
        assert_eq!(limite_legivel(1024 * 1024), "1,0 MB");
        assert_eq!(limite_legivel(1536), "2 kB");
        assert_eq!(limite_legivel(500), "500 B");
    }
}
