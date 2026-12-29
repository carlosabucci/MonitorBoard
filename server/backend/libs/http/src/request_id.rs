//! Request id: reuse the one the client sent, mint one otherwise, and always
//! echo it back so a log line and a bug report can be matched.

use axum::body::{Body, to_bytes};
use axum::extract::Request;
use axum::http::header::CONTENT_LENGTH;
use axum::http::{HeaderName, HeaderValue};
use axum::middleware::Next;
use axum::response::Response;
use serde_json::Value;

/// Header the client may send and the API always answers with.
pub const HEADER: &str = "x-request-id";

/// Teto do corpo que o middleware reescreve para pôr o `requestId`.
const LIMITE_CORPO: usize = 256 * 1024;

/// Tamanho mínimo e máximo do id que vem de fora, iguais ao middleware do Nest.
const TAMANHO_MINIMO: usize = 8;
const TAMANHO_MAXIMO: usize = 128;

/// O id de fora só vale se for seguro em cabeçalho e em log: sem espaço, quebra de linha ou
/// aspas. Fora da faixa ou do alfabeto, a API gera o dela — mesma regra do Nest (#631).
fn sanitizar(valor: &str) -> Option<String> {
    let candidato = valor.trim();

    if !(TAMANHO_MINIMO..=TAMANHO_MAXIMO).contains(&candidato.len()) {
        return None;
    }

    let seguro = candidato.chars().all(|caractere| {
        caractere.is_ascii_alphanumeric() || matches!(caractere, '.' | '_' | ':' | '-')
    });

    seguro.then(|| candidato.to_owned())
}

/// The request id, readable from the request extensions by any handler.
#[derive(Debug, Clone)]
pub struct RequestId(pub String);

/// Middleware that resolves the request id.
pub async fn layer(mut request: Request, next: Next) -> Response {
    let incoming = request
        .headers()
        .get(HEADER)
        .and_then(|value| value.to_str().ok())
        .and_then(sanitizar);

    let id = incoming.unwrap_or_else(|| uuid::Uuid::now_v7().to_string());
    request.extensions_mut().insert(RequestId(id.clone()));

    let mut response = next.run(request).await;

    // O corpo de erro leva o `requestId`, como o Nest passou a responder (#631).
    if response.status().is_client_error() || response.status().is_server_error() {
        response = com_request_id(response, &id).await;
    }

    match HeaderValue::from_str(&id) {
        Ok(value) => {
            response
                .headers_mut()
                .insert(HeaderName::from_static(HEADER), value);
        }
        Err(error) => {
            tracing::warn!(%error, "request id invalido, nao ecoado no cabecalho");
        }
    }

    response
}

/// Acrescenta o `requestId` ao corpo de erro.
///
/// O corpo é lido e reescrito aqui porque o `ApiError` não conhece o id: quem resolve o id
/// é este middleware. Corpo que não é objeto JSON fica como está.
async fn com_request_id(response: Response, id: &str) -> Response {
    let (mut partes, corpo) = response.into_parts();

    let Ok(bytes) = to_bytes(corpo, LIMITE_CORPO).await else {
        // Corpo grande demais ou stream que falhou no meio: o original já era, então responde o
        // erro padrão com o id, em vez de uma resposta vazia.
        partes.headers.remove(CONTENT_LENGTH);
        let corpo = serde_json::json!({ "message": "Internal server error", "requestId": id });

        return Response::from_parts(partes, Body::from(corpo.to_string()));
    };

    let Ok(Value::Object(mut objeto)) = serde_json::from_slice::<Value>(&bytes) else {
        return Response::from_parts(partes, Body::from(bytes));
    };

    objeto.insert("requestId".to_owned(), Value::String(id.to_owned()));

    let novo = serde_json::to_vec(&Value::Object(objeto)).unwrap_or_else(|_error| bytes.to_vec());

    // O tamanho mudou: quem monta o cabeçalho agora é o hyper.
    partes.headers.remove(CONTENT_LENGTH);

    Response::from_parts(partes, Body::from(novo))
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use axum::Router;
    use axum::body::Body;
    use axum::http::{Request, StatusCode};
    use axum::routing::get;
    use http_body_util::BodyExt;
    use serde_json::{Value, json};
    use tower::ServiceExt;

    use super::{HEADER, layer};
    use crate::error::ApiError;

    fn app() -> Router {
        Router::new()
            .route("/erro", get(|| async { ApiError::internal() }))
            .route("/ok", get(|| async { axum::Json(json!({ "ok": true })) }))
            .layer(axum::middleware::from_fn(layer))
    }

    #[tokio::test]
    async fn the_error_body_carries_the_request_id() {
        let resposta = app()
            .oneshot(
                Request::builder()
                    .uri("/erro")
                    .header(HEADER, "abc-123-4")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();

        assert_eq!(resposta.status(), StatusCode::INTERNAL_SERVER_ERROR);

        let bytes = resposta.into_body().collect().await.unwrap().to_bytes();
        let corpo: Value = serde_json::from_slice(&bytes).unwrap();

        assert_eq!(
            corpo,
            json!({ "message": "Internal server error", "requestId": "abc-123-4" })
        );
    }

    #[tokio::test]
    async fn a_short_id_is_replaced_like_the_nest_does() {
        let resposta = app()
            .oneshot(
                Request::builder()
                    .uri("/erro")
                    .header(HEADER, "curto")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();

        let cabecalho = resposta
            .headers()
            .get(HEADER)
            .and_then(|valor| valor.to_str().ok())
            .unwrap_or_default()
            .to_owned();

        assert_ne!(cabecalho, "curto", "id curto demais é descartado");

        let bytes = resposta.into_body().collect().await.unwrap().to_bytes();
        let corpo: Value = serde_json::from_slice(&bytes).unwrap();

        assert_eq!(corpo["requestId"], Value::String(cabecalho));
    }

    #[tokio::test]
    async fn the_success_body_keeps_its_shape() {
        let resposta = app()
            .oneshot(
                Request::builder()
                    .uri("/ok")
                    .header(HEADER, "abc-123-4")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();

        let bytes = resposta.into_body().collect().await.unwrap().to_bytes();
        let corpo: Value = serde_json::from_slice(&bytes).unwrap();

        assert_eq!(corpo, json!({ "ok": true }));
    }
}
