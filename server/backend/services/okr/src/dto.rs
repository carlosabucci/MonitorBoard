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
    /// Escopo: `company` ou `team`. Nulo quando não definido.
    pub scope: Option<String>,
    /// Criação.
    #[serde(rename = "createdAt")]
    pub created_at: String,
    /// Última alteração.
    #[serde(rename = "updatedAt")]
    pub updated_at: String,
}

/// O detalhe de um OKR: o registro, ou `{}` quando o id não existe.
///
/// O `TransformInterceptor` do Nest troca o `null` do `findUnique` por `{}`, então a
/// rota responde objeto vazio em vez de `null`. `untagged` mantém os campos na ordem
/// do struct, que também é contrato: a comparação do contrato vê a ordem das chaves.
#[derive(Debug, Serialize)]
#[serde(untagged)]
pub enum OkrDetail {
    /// O OKR encontrado. Em caixa: o `OkrResponse` passou do limite que o
    /// clippy aceita para variante de enum depois que o campo `scope` entrou.
    Encontrado(Box<OkrResponse>),
    /// O id não existe: o interceptor devolve `{}`.
    Ausente(OkrAusente),
}

/// O objeto vazio que o interceptor devolve no lugar do `null`.
#[derive(Debug, Serialize)]
pub struct OkrAusente {}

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
            scope: okr.scope.clone(),
            created_at: iso8601(okr.created_at),
            updated_at: iso8601(okr.updated_at),
        }
    }
}
