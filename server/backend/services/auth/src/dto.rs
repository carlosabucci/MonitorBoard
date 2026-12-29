//! Corpo das rotas de sessão, com os nomes que o cliente já manda.

use serde::{Deserialize, Serialize};

/// Corpo do `POST /auth/login`.
#[derive(Debug, Clone, Deserialize)]
pub struct LoginRequest {
    /// E-mail, comparado em minúsculas.
    pub email: String,
    /// Senha em texto, conferida contra o hash.
    pub password: String,
}

/// Corpo do `POST /auth/refresh`.
#[derive(Debug, Clone, Deserialize)]
pub struct RefreshRequest {
    /// Refresh token que o cliente guardou.
    #[serde(rename = "refreshToken")]
    pub refresh_token: String,
}

/// Resposta do refresh.
#[derive(Debug, Clone, Serialize)]
pub struct AccessTokenResponse {
    /// Token de acesso novo.
    #[serde(rename = "accessToken")]
    pub access_token: String,
}

/// Resposta do logout.
#[derive(Debug, Clone, Serialize)]
pub struct MessageResponse {
    /// Mensagem para o cliente.
    pub message: String,
}

/// Corpo do `POST /auth/forgot-password`.
#[derive(Debug, Clone, Deserialize)]
pub struct ForgotPasswordRequest {
    /// E-mail da conta, comparado em minúsculas.
    pub email: String,
}

/// Corpo do `POST /auth/reset-password`.
#[derive(Debug, Clone, Deserialize)]
pub struct ResetPasswordRequest {
    /// Token que veio no link do e-mail.
    pub token: String,
    /// Senha nova, na regra do `strongPassword`.
    #[serde(rename = "newPassword")]
    pub new_password: String,
}

/// Corpo do `POST /auth/register`.
#[derive(Debug, Clone, Deserialize)]
pub struct RegisterRequest {
    /// Nome exibido.
    pub name: String,
    /// E-mail, comparado em minúsculas.
    pub email: String,
    /// Senha nova, na regra do `strongPassword`.
    pub password: String,
    /// Código de convite, no formato `ABCD-1234`.
    #[serde(rename = "inviteCode")]
    pub invite_code: String,
}

/// Corpo do `POST /auth/register/verify`.
#[derive(Debug, Clone, Deserialize)]
pub struct VerifyRegisterRequest {
    /// Token devolvido pela etapa 1.
    #[serde(rename = "pendingToken")]
    pub pending_token: String,
    /// Código de seis dígitos recebido por e-mail.
    pub code: String,
}

/// Resposta da etapa 1 do registro.
#[derive(Debug, Clone, Serialize)]
pub struct RegisterResponse {
    /// Mensagem para o cliente.
    pub message: String,
    /// Token da etapa 2.
    #[serde(rename = "pendingToken")]
    pub pending_token: String,
}

/// Corpo do `PATCH /auth/change-password`.
#[derive(Debug, Clone, Deserialize)]
pub struct ChangePasswordRequest {
    /// Senha atual, conferida contra o hash.
    #[serde(rename = "currentPassword")]
    pub current_password: String,
    /// Senha nova, na regra do `strongPassword`.
    #[serde(rename = "newPassword")]
    pub new_password: String,
}

/// Corpo das rotas de 2FA: só o código de seis dígitos.
#[derive(Debug, Clone, Deserialize)]
pub struct VerifyCodeRequest {
    /// Código do autenticador.
    pub token: String,
}
