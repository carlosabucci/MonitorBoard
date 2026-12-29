//! Corpo e resposta das rotas de pessoas, com os nomes que o app já lê.

use monitorboard_domain::Person;
use monitorboard_http::time::iso8601;
use serde::{Deserialize, Serialize};
use serde_json::Value;

/// Query da listagem.
#[derive(Debug, Clone, Default, Deserialize)]
pub struct ListRequest {
    /// Página, 1 por padrão.
    pub page: Option<i64>,
    /// Linhas por página, 20 por padrão.
    pub limit: Option<i64>,
    /// Busca livre em nome, e-mail e departamento.
    pub search: Option<String>,
}

/// Uma pessoa na resposta.
#[derive(Debug, Clone, Serialize)]
pub struct PersonResponse {
    /// Id.
    pub id: String,
    /// Nome exibido.
    pub name: String,
    /// E-mail.
    pub email: String,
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
    /// Foto, quando há.
    #[serde(rename = "avatarUrl")]
    pub avatar_url: Option<String>,
    /// Estado da conta.
    #[serde(rename = "accountStatus")]
    pub account_status: String,
    /// Quando entrou.
    #[serde(rename = "createdAt")]
    pub created_at: Option<String>,
    /// Último login.
    #[serde(rename = "lastLoginAt")]
    pub last_login_at: Option<String>,
    /// Segundo fator ligado; só o perfil por id traz, como o `selectPublic` do Nest.
    #[serde(rename = "twoFactorEnabled", skip_serializing_if = "Option::is_none")]
    pub two_factor_enabled: Option<bool>,
}

impl PersonResponse {
    /// A pessoa da listagem, sem o campo que só o perfil traz.
    #[must_use]
    pub fn summary(person: Person) -> Self {
        Self {
            two_factor_enabled: None,
            ..Self::from(person)
        }
    }

    /// A pessoa do perfil, com o estado do segundo fator.
    #[must_use]
    pub fn detail(person: Person) -> Self {
        Self {
            two_factor_enabled: Some(person.two_factor_enabled),
            ..Self::from(person)
        }
    }
}

impl From<Person> for PersonResponse {
    fn from(person: Person) -> Self {
        Self {
            id: person.id,
            name: person.name,
            email: person.email,
            initials: person.initials,
            dept: person.dept,
            role_name: person.role.as_str().to_owned(),
            status: person.status,
            avatar_gradient: person.avatar_gradient,
            avatar_url: person.avatar_url,
            account_status: person.account_status,
            created_at: person.created_at.map(iso8601),
            last_login_at: person.last_login_at.map(iso8601),
            two_factor_enabled: Some(person.two_factor_enabled),
        }
    }
}

/// Resposta das preferências.
#[derive(Debug, Clone, Serialize)]
pub struct PreferencesResponse {
    /// O JSON gravado, `{}` quando nunca houve.
    pub preferences: Value,
}

/// Resposta de uma remoção.
#[derive(Debug, Clone, Serialize)]
pub struct MessageResponse {
    /// Mensagem para o cliente.
    pub message: String,
}
