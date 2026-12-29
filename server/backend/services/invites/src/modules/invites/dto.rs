//! Corpo e resposta das rotas de convite, com os nomes que o app já lê.
//!
//! As datas saem no ISO do resto da API (`2026-12-28T16:52:00.123Z`), que é o que o
//! `Date` do Nest serializa. A validação do corpo fica aqui, com o texto do
//! `invite.schema.ts`.

use monitorboard_domain::{InviteRecord, InviteStats, InviteUser};
use monitorboard_http::time::iso8601;
use serde::{Deserialize, Serialize};
use time::OffsetDateTime;

use super::super::CorpoInvalido;

/// Prazo padrão do convite, o mesmo `default(48)` do schema.
pub const DEFAULT_HOURS: i64 = 48;

/// Menor prazo aceito.
pub const MIN_HOURS: i64 = 1;

/// Maior prazo aceito.
pub const MAX_HOURS: i64 = 720;

/// Maior anotação aceita.
pub const MAX_NOTE: usize = 255;

/// Corpo do `POST /invites`.
#[derive(Debug, Clone, Deserialize)]
pub struct GenerateRequest {
    /// Prazo em horas; o schema põe 48 quando o corpo não manda.
    #[serde(rename = "expiresInHours", default)]
    pub expires_in_hours: Option<i64>,
    /// Anotação livre de quem gera.
    #[serde(default)]
    pub note: Option<String>,
}

/// Corpo do `DELETE /invites/revoke`.
#[derive(Debug, Clone, Deserialize)]
pub struct RevokeRequest {
    /// Código a revogar, no formato `ABCD-1234`.
    pub code: String,
}

/// O convite recém-gerado.
#[derive(Debug, Clone, Serialize)]
pub struct GeneratedResponse {
    /// Código no formato `ABCD-1234`.
    pub code: String,
    /// Quando vence.
    #[serde(rename = "expiresAt")]
    pub expires_at: String,
    /// Anotação de quem gerou.
    pub note: Option<String>,
    /// Quando foi criado.
    #[serde(rename = "createdAt")]
    pub created_at: String,
}

/// Um convite na lista ou na consulta por código.
#[derive(Debug, Clone, Serialize)]
pub struct InviteResponse {
    /// Código.
    pub code: String,
    /// `active`, `used`, `revoked` ou `expired`.
    pub status: &'static str,
    /// Quando vence.
    #[serde(rename = "expiresAt")]
    pub expires_at: String,
    /// Quando foi usado.
    #[serde(rename = "usedAt")]
    pub used_at: Option<String>,
    /// Anotação.
    pub note: Option<String>,
    /// Quando foi criado.
    #[serde(rename = "createdAt")]
    pub created_at: Option<String>,
    /// Quem criou.
    #[serde(rename = "createdBy")]
    pub created_by: Option<UserResponse>,
    /// Quem usou.
    #[serde(rename = "usedBy")]
    pub used_by: Option<UserResponse>,
}

/// A conta que criou ou usou o convite.
#[derive(Debug, Clone, Serialize)]
pub struct UserResponse {
    /// Id.
    pub id: String,
    /// Nome exibido.
    pub name: String,
    /// E-mail.
    pub email: String,
}

/// Os números do topo da tela.
#[derive(Debug, Clone, Serialize)]
pub struct StatsResponse {
    /// Todos os códigos.
    pub total: i64,
    /// Os que ainda servem.
    pub active: i64,
    /// Os usados.
    pub used: i64,
    /// Os revogados.
    pub revoked: i64,
    /// Os que venceram sem uso.
    pub expired: i64,
}

impl From<InviteStats> for StatsResponse {
    fn from(stats: InviteStats) -> Self {
        Self {
            total: stats.total,
            active: stats.active,
            used: stats.used,
            revoked: stats.revoked,
            expired: stats.expired,
        }
    }
}

impl InviteResponse {
    /// A linha do convite com o estado já resolvido no instante pedido.
    #[must_use]
    pub fn from_record(registro: &InviteRecord, now: OffsetDateTime) -> Self {
        Self {
            code: registro.code.clone(),
            status: registro.status(now).as_str(),
            expires_at: iso8601(registro.expires_at),
            used_at: registro.used_at.map(iso8601),
            note: registro.note.clone(),
            created_at: registro.created_at.map(iso8601),
            created_by: registro.created_by.as_ref().map(UserResponse::from_user),
            used_by: registro.used_by.as_ref().map(UserResponse::from_user),
        }
    }
}

impl UserResponse {
    fn from_user(usuario: &InviteUser) -> Self {
        Self {
            id: usuario.id.clone(),
            name: usuario.name.clone(),
            email: usuario.email.clone(),
        }
    }
}

/// Valida o corpo do `POST /invites`.
///
/// # Errors
///
/// Returns [`CorpoInvalido`] with the message the schema answers.
pub fn generate_request(
    corpo: Result<axum::extract::Json<GenerateRequest>, axum::extract::rejection::JsonRejection>,
) -> Result<GenerateRequest, CorpoInvalido> {
    let axum::extract::Json(pedido) =
        corpo.map_err(|_rejection| CorpoInvalido::novo("Corpo invalido"))?;

    let horas = pedido.expires_in_hours.unwrap_or(DEFAULT_HOURS);

    if horas < MIN_HOURS {
        return Err(CorpoInvalido::novo("Mínimo de 1 hora"));
    }
    if horas > MAX_HOURS {
        return Err(CorpoInvalido::novo("Máximo de 720 horas (30 dias)"));
    }

    if let Some(note) = pedido.note.as_ref()
        && note.chars().count() > MAX_NOTE
    {
        return Err(CorpoInvalido::novo(
            "Anotacao deve ter no maximo 255 caracteres",
        ));
    }

    Ok(GenerateRequest {
        expires_in_hours: Some(horas),
        note: pedido.note,
    })
}

/// Valida o corpo do `DELETE /invites/revoke`.
///
/// # Errors
///
/// Returns [`CorpoInvalido`] with the message the schema answers.
pub fn revoke_request(
    corpo: Result<axum::extract::Json<RevokeRequest>, axum::extract::rejection::JsonRejection>,
) -> Result<RevokeRequest, CorpoInvalido> {
    let axum::extract::Json(pedido) =
        corpo.map_err(|_rejection| CorpoInvalido::novo("Corpo invalido"))?;

    if pedido.code.is_empty() {
        return Err(CorpoInvalido::novo("Código obrigatório"));
    }

    if !code_is_valid(&pedido.code) {
        return Err(CorpoInvalido::novo("Formato inválido. Esperado: ABCD-1234"));
    }

    Ok(RevokeRequest {
        code: pedido.code.to_uppercase(),
    })
}

/// O `^[A-Za-z]{4}-\d{4}$` do schema.
fn code_is_valid(code: &str) -> bool {
    let bytes = code.as_bytes();

    bytes.len() == 9
        && bytes[..4].iter().all(u8::is_ascii_alphabetic)
        && bytes[4] == b'-'
        && bytes[5..].iter().all(u8::is_ascii_digit)
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::code_is_valid;

    #[test]
    fn the_code_format_is_the_one_the_schema_accepts() {
        assert!(code_is_valid("ABCD-1234"));
        assert!(code_is_valid("abcd-9999"));
        assert!(!code_is_valid("ABC-1234"));
        assert!(!code_is_valid("ABCD-123"));
        assert!(!code_is_valid("ABCDE-123"));
        assert!(!code_is_valid("ABCD-12a4"));
    }
}
