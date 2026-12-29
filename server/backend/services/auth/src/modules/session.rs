//! Validação do corpo das rotas de sessão, com as mensagens do `auth.schema.ts`.
//!
//! O Nest valida com `Zod`; aqui a validação é a mesma regra, com o mesmo texto, para
//! o cliente receber a mesma resposta quando o corpo vem errado.

use axum::extract::Json;
use axum::extract::rejection::JsonRejection;
use secrecy::ExposeSecret;

use crate::dto::{
    ChangePasswordRequest, ForgotPasswordRequest, LoginRequest, RefreshRequest,
    ResetPasswordRequest, VerifyCodeRequest,
};

/// Corpo que não passou na validação.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CorpoInvalido {
    motivo: &'static str,
}

impl CorpoInvalido {
    /// Um corpo recusado com o motivo que o cliente lê.
    #[must_use]
    pub fn novo(motivo: &'static str) -> Self {
        Self { motivo }
    }

    /// Texto que o cliente lê.
    #[must_use]
    pub fn message(&self) -> &'static str {
        self.motivo
    }
}

/// Valida o corpo do pedido de link de redefinição.
///
/// # Errors
///
/// Returns [`CorpoInvalido`] when the body is not JSON or the email is not one.
pub fn forgot_request(
    corpo: Result<Json<ForgotPasswordRequest>, JsonRejection>,
) -> Result<ForgotPasswordRequest, CorpoInvalido> {
    let Json(pedido) = corpo.map_err(|_rejection| CorpoInvalido {
        motivo: "Corpo invalido",
    })?;

    if !email_valido(&pedido.email) {
        return Err(CorpoInvalido {
            motivo: "Email invalido",
        });
    }

    Ok(pedido)
}

/// Valida o corpo da troca de senha por token.
///
/// # Errors
///
/// Returns [`CorpoInvalido`] when the body is not JSON, the token is not a uuid or
/// the password fails the rule of the `strongPassword`.
pub fn reset_request(
    corpo: Result<Json<ResetPasswordRequest>, JsonRejection>,
) -> Result<ResetPasswordRequest, CorpoInvalido> {
    let Json(pedido) = corpo.map_err(|_rejection| CorpoInvalido {
        motivo: "Corpo invalido",
    })?;

    if uuid::Uuid::parse_str(pedido.token.trim()).is_err() {
        return Err(CorpoInvalido {
            motivo: "Token invalido",
        });
    }

    if let Err(motivo) =
        monitorboard_auth::password::strong_password(pedido.new_password.expose_secret())
    {
        return Err(CorpoInvalido { motivo });
    }

    Ok(pedido)
}

/// Valida o corpo do login.
///
/// # Errors
///
/// Returns [`CorpoInvalido`] when the body is not JSON or a field fails the schema.
pub fn login_request(
    corpo: Result<Json<LoginRequest>, JsonRejection>,
) -> Result<LoginRequest, CorpoInvalido> {
    let Json(pedido) = corpo.map_err(|_rejection| CorpoInvalido {
        motivo: "Corpo invalido",
    })?;

    if !email_valido(&pedido.email) {
        return Err(CorpoInvalido {
            motivo: "Email invalido",
        });
    }

    if pedido.password.expose_secret().is_empty() {
        return Err(CorpoInvalido {
            motivo: "Senha obrigatoria",
        });
    }

    if pedido.password.expose_secret().len() > 128 {
        return Err(CorpoInvalido {
            motivo: "Senha deve ter no maximo 128 caracteres",
        });
    }

    Ok(LoginRequest {
        email: pedido.email.trim().to_lowercase(),
        password: pedido.password,
    })
}

/// Valida o corpo do refresh.
///
/// # Errors
///
/// Returns [`CorpoInvalido`] when the body is not JSON or the token is empty.
pub fn refresh_request(
    corpo: Result<Json<RefreshRequest>, JsonRejection>,
) -> Result<RefreshRequest, CorpoInvalido> {
    let Json(pedido) = corpo.map_err(|_rejection| CorpoInvalido {
        motivo: "Corpo invalido",
    })?;

    if pedido.refresh_token.trim().is_empty() {
        return Err(CorpoInvalido {
            motivo: "Token obrigatorio",
        });
    }

    if pedido.refresh_token.len() > 512 {
        return Err(CorpoInvalido {
            motivo: "Token deve ter no maximo 512 caracteres",
        });
    }

    Ok(pedido)
}

/// Valida o corpo da troca de senha.
///
/// # Errors
///
/// Returns [`CorpoInvalido`] when the body is not JSON or a field is missing.
pub fn change_password_request(
    corpo: Result<Json<ChangePasswordRequest>, JsonRejection>,
) -> Result<ChangePasswordRequest, CorpoInvalido> {
    let Json(pedido) = corpo.map_err(|_rejection| CorpoInvalido {
        motivo: "Corpo invalido",
    })?;

    if pedido.current_password.expose_secret().is_empty() {
        return Err(CorpoInvalido {
            motivo: "Senha obrigatoria",
        });
    }

    if pedido.current_password.expose_secret().len() > 128
        || pedido.new_password.expose_secret().len() > 128
    {
        return Err(CorpoInvalido {
            motivo: "Senha deve ter no maximo 128 caracteres",
        });
    }

    Ok(pedido)
}

/// Valida o corpo do 2FA: seis dígitos, como o `Verify2FASchema`.
///
/// # Errors
///
/// Returns [`CorpoInvalido`] when the body is not JSON or the code is not six digits.
pub fn verify_code_request(
    corpo: Result<Json<VerifyCodeRequest>, JsonRejection>,
) -> Result<VerifyCodeRequest, CorpoInvalido> {
    let Json(pedido) = corpo.map_err(|_rejection| CorpoInvalido {
        motivo: "Corpo invalido",
    })?;

    if pedido.token.len() != 6 {
        return Err(CorpoInvalido {
            motivo: "Token deve ter 6 digitos",
        });
    }

    if !pedido.token.chars().all(|c| c.is_ascii_digit()) {
        return Err(CorpoInvalido {
            motivo: "Token deve conter apenas digitos",
        });
    }

    Ok(pedido)
}

/// A mesma checagem do `z.string().email()`: um `@` com algo dos dois lados e um ponto no domínio.
fn email_valido(email: &str) -> bool {
    let email = email.trim();
    if email.len() > 254 || email.contains(' ') {
        return false;
    }

    let Some((usuario, dominio)) = email.split_once('@') else {
        return false;
    };

    !usuario.is_empty()
        && !dominio.is_empty()
        && dominio.contains('.')
        && !dominio.starts_with('.')
        && !dominio.ends_with('.')
        && !dominio.contains('@')
}
