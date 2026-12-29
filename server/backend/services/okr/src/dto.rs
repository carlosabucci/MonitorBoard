//! Resposta das rotas de OKR, com os nomes que o app já lê.

use monitorboard_domain::Okr;
use monitorboard_http::time::iso8601;
use serde::Serialize;

/// Um OKR na resposta.
#[derive(Debug, Clone, Serialize)]
pub struct OkrResponse {
    /// Id.
    pub id: String,
    /// Título.
    pub title: String,
    /// Descrição.
    pub description: Option<String>,
    /// Progresso.
    pub progress: i32,
    /// Classe da cor da barra.
    #[serde(rename = "colorClass")]
    pub color_class: String,
    /// Trimestre.
    pub quarter: String,
    /// Ano.
    pub year: i32,
    /// Projeto.
    #[serde(rename = "projectId")]
    pub project_id: Option<String>,
    /// Criação.
    #[serde(rename = "createdAt")]
    pub created_at: String,
    /// Última alteração.
    #[serde(rename = "updatedAt")]
    pub updated_at: String,
}

impl From<&Okr> for OkrResponse {
    fn from(okr: &Okr) -> Self {
        Self {
            id: okr.id.clone(),
            title: okr.title.clone(),
            description: okr.description.clone(),
            progress: okr.progress,
            color_class: okr.color_class.clone(),
            quarter: okr.quarter.clone(),
            year: okr.year,
            project_id: okr.project_id.clone(),
            created_at: iso8601(okr.created_at),
            updated_at: iso8601(okr.updated_at),
        }
    }
}
