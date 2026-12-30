//! Corpo das rotas de sessão, com os nomes que o cliente já manda.

use secrecy::SecretString;
use serde::{Deserialize, Serialize};

/// Corpo do `POST /auth/login`.
#[derive(Debug, Clone, Deserialize)]
pub struct LoginRequest {
    /// E-mail, comparado em minúsculas.
    pub email: String,
    /// Senha em texto, conferida contra o hash. Zerada ao sair de escopo e
    /// escondida no `Debug` do pedido.
    pub password: SecretString,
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
    /// Senha nova, na regra do `strongPassword`. Zerada ao sair de escopo.
    #[serde(rename = "newPassword")]
    pub new_password: SecretString,
}

/// Corpo do `POST /auth/register`.
#[derive(Debug, Clone, Deserialize)]
pub struct RegisterRequest {
    /// Nome exibido.
    pub name: String,
    /// E-mail, comparado em minúsculas.
    pub email: String,
    /// Senha nova, na regra do `strongPassword`. Zerada ao sair de escopo.
    pub password: SecretString,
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
    /// Senha atual, conferida contra o hash. Zerada ao sair de escopo.
    #[serde(rename = "currentPassword")]
    pub current_password: SecretString,
    /// Senha nova, na regra do `strongPassword`. Zerada ao sair de escopo.
    #[serde(rename = "newPassword")]
    pub new_password: SecretString,
}

/// Corpo das rotas de 2FA: só o código de seis dígitos.
#[derive(Debug, Clone, Deserialize)]
pub struct VerifyCodeRequest {
    /// Código do autenticador.
    pub token: String,
}

/// Corpo do `GET /auth/me`, na ordem de campos do `auth.service.ts`.
#[derive(Debug, Clone, Serialize)]
pub struct MeResponse {
    /// Id.
    pub id: String,
    /// E-mail.
    pub email: String,
    /// Nome exibido.
    pub name: String,
    /// Iniciais do avatar.
    pub initials: String,
    /// Departamento.
    pub dept: String,
    /// Cargo.
    #[serde(rename = "roleName")]
    pub role_name: String,
    /// Presença.
    pub status: String,
    /// Gradiente do avatar.
    #[serde(rename = "avatarGradient")]
    pub avatar_gradient: String,
    /// Foto do avatar.
    #[serde(rename = "avatarUrl")]
    pub avatar_url: Option<String>,
    /// Se o 2FA está ligado.
    #[serde(rename = "twoFactorEnabled")]
    pub two_factor_enabled: bool,
    /// Se o e-mail foi confirmado.
    #[serde(rename = "emailVerified")]
    pub email_verified: bool,
    /// Último login.
    #[serde(rename = "lastLoginAt")]
    pub last_login_at: Option<String>,
    /// Criação da conta.
    #[serde(rename = "createdAt")]
    pub created_at: Option<String>,
}

/// Uma sessão aberta, como o `GET /auth/sessions` devolve.
///
/// A forma é a que o app lê (`ApiSession` em `apps/desktop/src/api.ts`): lista de
/// dispositivos, com `current` marcando o que fez a requisição.
#[derive(Debug, Clone, Serialize)]
pub struct SessionDeviceResponse {
    /// Id da linha, que é o `jti` dos tokens dela.
    pub id: String,
    /// Navegador, lido do agente.
    pub browser: String,
    /// Sistema, lido do agente.
    pub os: String,
    /// IP de quem abriu, ou `Desconhecido`.
    pub ip: String,
    /// Se é a sessão que fez a requisição.
    pub current: bool,
    /// Último uso.
    #[serde(rename = "lastUsed")]
    pub last_used: String,
    /// Agente, como veio.
    #[serde(rename = "userAgent")]
    pub user_agent: Option<String>,
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use secrecy::ExposeSecret;

    use super::{ChangePasswordRequest, LoginRequest};

    #[test]
    fn a_senha_do_pedido_nao_aparece_no_debug() {
        let pedido: LoginRequest =
            serde_json::from_str(r#"{"email":"ana@exemplo.com","password":"Senha@123"}"#).unwrap();

        // O `Debug` do pedido vai para log de erro e de tracing: a senha não pode ir junto.
        let impresso = format!("{pedido:?}");
        assert!(
            !impresso.contains("Senha@123"),
            "vazou no Debug: {impresso}"
        );
        assert_eq!(pedido.password.expose_secret(), "Senha@123");
    }

    #[test]
    fn a_troca_de_senha_le_os_dois_campos_do_cliente() {
        let pedido: ChangePasswordRequest =
            serde_json::from_str(r#"{"currentPassword":"Senha@123","newPassword":"Outra@456"}"#)
                .unwrap();

        assert_eq!(pedido.current_password.expose_secret(), "Senha@123");
        assert_eq!(pedido.new_password.expose_secret(), "Outra@456");
        assert!(!format!("{pedido:?}").contains("Outra@456"));
    }
}
