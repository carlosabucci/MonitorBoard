//! Resposta das rotas de cargo, com os nomes que o app já lê.

use monitorboard_domain::RoleName;
use serde::Serialize;

/// Um cargo na lista.
#[derive(Debug, Clone, Serialize)]
pub struct RoleResponse {
    /// Nome do cargo no contrato.
    pub key: &'static str,
    /// Nome que a tela mostra.
    pub label: &'static str,
    /// Cor do cargo.
    pub color: &'static str,
    /// Permissões concedidas; `["*"]` no `owner`.
    pub permissions: Vec<&'static str>,
}

/// As permissões de um cargo.
#[derive(Debug, Clone, Serialize)]
pub struct RolePermissionsResponse {
    /// Nome do cargo como veio na rota.
    #[serde(rename = "roleName")]
    pub role_name: String,
    /// Nome que a tela mostra.
    pub label: &'static str,
    /// Cor do cargo.
    pub color: &'static str,
    /// Permissões concedidas.
    pub permissions: Vec<&'static str>,
}

/// A checagem de uma permissão.
#[derive(Debug, Clone, Serialize)]
pub struct PermissionCheckResponse {
    /// Nome do cargo como veio na rota.
    #[serde(rename = "roleName")]
    pub role_name: String,
    /// Permissão como veio na rota.
    pub permission: String,
    /// Se o cargo tem a permissão.
    pub allowed: bool,
}

impl RoleResponse {
    /// O cargo na forma da lista.
    #[must_use]
    pub fn of(role: RoleName) -> Self {
        Self {
            key: role.as_str(),
            label: role.label(),
            color: role.color(),
            permissions: crate::service::permissions_of(role),
        }
    }
}
