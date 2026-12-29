//! As claims do token de acesso, com os nomes que o `NestJS` grava.

use serde::{Deserialize, Serialize};

/// Claim que diz que o token é temporário de 2FA, e não acesso geral.
pub const STEP_2FA: &str = "2fa";

/// Conteúdo do token de acesso.
///
/// Os nomes em `serde` são os do `JwtService.sign` do Nest: `roleName` em camelCase,
/// e `iss`/`aud`/`exp` como claims registradas.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AccessClaims {
    /// Id do usuário.
    pub sub: String,
    /// E-mail do usuário, para o cliente exibir sem outra chamada.
    ///
    /// Opcional na leitura: o `JwtStrategy` do Nest valida só assinatura e `sub`, então
    /// um token sem `email` (o do teste de contrato, por exemplo) é aceito lá e tem
    /// que ser aceito aqui também. A rota carrega a conta do banco de qualquer forma.
    #[serde(default)]
    pub email: String,
    /// Cargo, como o enum do Prisma escreve.
    ///
    /// Opcional na leitura pelo mesmo motivo do `email`: quem manda no cargo é a
    /// linha do banco, não o claim.
    #[serde(default, rename = "roleName")]
    pub role_name: String,
    /// Emissor, comparado com o `APP_NAME` da configuração.
    pub iss: String,
    /// Público, sempre `inserth-client`.
    pub aud: String,
    /// Expiração, em segundos desde a época.
    pub exp: i64,
    /// Identificador do token.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub jti: Option<String>,
    /// Etapa do login, quando o token não é de acesso.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub step: Option<String>,
}

impl AccessClaims {
    /// Token temporário de 2FA não vale como acesso geral, como o `JwtStrategy` recusa.
    #[must_use]
    pub fn is_temporary_2fa(&self) -> bool {
        self.step.as_deref() == Some(STEP_2FA)
    }
}
