//! Validação do corpo do registro, com as mensagens do `auth.schema.ts`.
//!
//! O Nest valida com `Zod` antes de chamar o serviço; aqui a regra é a mesma, com o
//! mesmo texto, para o cliente receber a mesma resposta quando o corpo vem errado.

use axum::extract::Json;
use axum::extract::rejection::JsonRejection;
use monitorboard_auth::password::strong_password;
use secrecy::ExposeSecret;

use crate::dto::{RegisterRequest, VerifyRegisterRequest};
use crate::modules::session::CorpoInvalido;

/// Valida o corpo da etapa 1 do registro.
///
/// # Errors
///
/// Returns [`CorpoInvalido`] when the body is not JSON or a field fails the schema.
pub fn register_request(
    corpo: Result<Json<RegisterRequest>, JsonRejection>,
) -> Result<RegisterRequest, CorpoInvalido> {
    let Json(pedido) = corpo.map_err(|_rejection| CorpoInvalido::novo("Corpo invalido"))?;

    let nome = pedido.name.trim();

    if nome.chars().count() < 2 {
        return Err(CorpoInvalido::novo("Nome deve ter pelo menos 2 caracteres"));
    }

    if nome.chars().count() > 100 {
        return Err(CorpoInvalido::novo(
            "Nome deve ter no maximo 100 caracteres",
        ));
    }

    if !nome
        .chars()
        .all(|letra| letra.is_alphabetic() || letra.is_whitespace() || "'-".contains(letra))
    {
        return Err(CorpoInvalido::novo("Nome contem caracteres invalidos"));
    }

    let email = pedido.email.trim().to_lowercase();

    if !email_valido(&email) {
        return Err(CorpoInvalido::novo("Email invalido"));
    }

    if email.len() > 254 {
        return Err(CorpoInvalido::novo(
            "Email deve ter no maximo 254 caracteres",
        ));
    }

    strong_password(pedido.password.expose_secret()).map_err(CorpoInvalido::novo)?;

    if pedido.invite_code.is_empty() {
        return Err(CorpoInvalido::novo("Codigo de convite obrigatorio"));
    }

    if pedido.invite_code.len() > 64 {
        return Err(CorpoInvalido::novo(
            "Codigo de convite deve ter no maximo 64 caracteres",
        ));
    }

    if !invite_code_valido(&pedido.invite_code) {
        return Err(CorpoInvalido::novo("Formato invalido. Esperado: ABCD-1234"));
    }

    Ok(RegisterRequest {
        name: nome.to_owned(),
        email,
        password: pedido.password,
        invite_code: pedido.invite_code,
    })
}

/// Valida o corpo da etapa 2 do registro.
///
/// # Errors
///
/// Returns [`CorpoInvalido`] when the body is not JSON or a field fails the schema.
pub fn verify_register_request(
    corpo: Result<Json<VerifyRegisterRequest>, JsonRejection>,
) -> Result<VerifyRegisterRequest, CorpoInvalido> {
    let Json(pedido) = corpo.map_err(|_rejection| CorpoInvalido::novo("Corpo invalido"))?;

    if pedido.pending_token.is_empty() {
        return Err(CorpoInvalido::novo("Token obrigatorio"));
    }

    if pedido.pending_token.len() > 1024 {
        return Err(CorpoInvalido::novo(
            "Token deve ter no maximo 1024 caracteres",
        ));
    }

    if pedido.code.len() != 6 {
        return Err(CorpoInvalido::novo("Codigo deve ter 6 digitos"));
    }

    if !pedido.code.chars().all(|digito| digito.is_ascii_digit()) {
        return Err(CorpoInvalido::novo("Codigo deve conter apenas digitos"));
    }

    Ok(pedido)
}

/// O `z.string().email()` do schema, no suficiente para o que o cliente manda.
fn email_valido(email: &str) -> bool {
    let Some((local, dominio)) = email.split_once('@') else {
        return false;
    };

    !local.is_empty()
        && !dominio.is_empty()
        && dominio.contains('.')
        && !dominio.starts_with('.')
        && !dominio.ends_with('.')
        && !email.contains(char::is_whitespace)
}

/// O `^[A-Za-z]{4}-\d{4}$` do schema.
fn invite_code_valido(code: &str) -> bool {
    let bytes = code.as_bytes();

    bytes.len() == 9
        && bytes[..4].iter().all(u8::is_ascii_alphabetic)
        && bytes[4] == b'-'
        && bytes[5..].iter().all(u8::is_ascii_digit)
}
