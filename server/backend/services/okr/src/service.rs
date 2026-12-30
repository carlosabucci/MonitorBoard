//! OKRs: a lista, o detalhe e a escrita.

use std::sync::Arc;

use monitorboard_domain::{NewOkr, Okr, OkrChange, OkrRepository, OkrStoreError};
use serde_json::{Map, Value};
use time::OffsetDateTime;

/// Maior título aceito.
pub const MAX_TITLE: usize = 300;

/// Cor padrão da barra.
pub const DEFAULT_COLOR_CLASS: &str = "okr-blue";

/// Trimestre padrão.
pub const DEFAULT_QUARTER: &str = "Q1";

/// Ano padrão.
pub const DEFAULT_YEAR: i32 = 2025;

/// Falha no módulo, com a mensagem que o Nest responde no mesmo caso.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum OkrError {
    /// OKR que não existe.
    #[error("OKR não encontrado")]
    NotFound,
    /// Campo fora da regra do schema.
    #[error("{0}")]
    Invalid(&'static str),
    /// O banco não respondeu.
    #[error("banco indisponivel: {0}")]
    Store(String),
}

impl From<OkrStoreError> for OkrError {
    fn from(error: OkrStoreError) -> Self {
        match error {
            OkrStoreError::NotFound => Self::NotFound,
            OkrStoreError::Unavailable(motivo) => Self::Store(motivo),
        }
    }
}

/// As regras do módulo.
#[derive(Clone)]
pub struct OkrService {
    okrs: Arc<dyn OkrRepository>,
}

impl OkrService {
    /// Junta o repositório de OKRs.
    #[must_use]
    pub fn new(okrs: Arc<dyn OkrRepository>) -> Self {
        Self { okrs }
    }

    /// Todos os OKRs, do maior progresso para o menor.
    ///
    /// # Errors
    ///
    /// Returns [`OkrError::Store`] when the database does not answer.
    pub async fn list(&self) -> Result<Vec<Okr>, OkrError> {
        Ok(self.okrs.list().await?)
    }

    /// Um OKR pelo id.
    ///
    /// O Nest responde `data: null` quando não acha, e não 404: é o que o app lê.
    ///
    /// # Errors
    ///
    /// Returns [`OkrError::Store`] when the database does not answer.
    pub async fn find(&self, id: &str) -> Result<Option<Okr>, OkrError> {
        Ok(self.okrs.find(id).await?)
    }

    /// Cria o OKR.
    ///
    /// # Errors
    ///
    /// Returns [`OkrError::Invalid`] for a field out of the schema and
    /// [`OkrError::Store`] for the database.
    pub async fn create(&self, corpo: &Value, now: OffsetDateTime) -> Result<Okr, OkrError> {
        let novo = new_okr(corpo)?;

        Ok(self.okrs.create(novo, now).await?)
    }

    /// Edita o OKR.
    ///
    /// # Errors
    ///
    /// Returns [`OkrError::NotFound`] for a gone OKR and [`OkrError::Invalid`] for a
    /// field out of the schema.
    pub async fn update(
        &self,
        id: &str,
        corpo: &Value,
        now: OffsetDateTime,
    ) -> Result<Okr, OkrError> {
        self.okrs.find(id).await?.ok_or(OkrError::NotFound)?;

        let change = okr_change(corpo)?;

        Ok(self.okrs.update(id, change, now).await?)
    }

    /// Remove o OKR.
    ///
    /// # Errors
    ///
    /// Returns [`OkrError::NotFound`] for a gone OKR.
    pub async fn remove(&self, id: &str) -> Result<String, OkrError> {
        self.okrs.delete(id).await?;

        Ok("OKR removido".to_owned())
    }
}

/// Traduz o corpo da criação no comando do domínio, com a regra do `OkrSchema`.
///
/// # Errors
///
/// Returns [`OkrError::Invalid`] with the message of the rule that failed.
pub fn new_okr(corpo: &Value) -> Result<NewOkr, OkrError> {
    let objeto = corpo
        .as_object()
        .ok_or(OkrError::Invalid("Corpo invalido"))?;

    let title =
        texto(objeto, "title").ok_or(OkrError::Invalid("Titulo deve ter de 1 a 300 caracteres"))?;
    if title.is_empty() || title.chars().count() > MAX_TITLE {
        return Err(OkrError::Invalid("Titulo deve ter de 1 a 300 caracteres"));
    }

    Ok(NewOkr {
        title,
        description: texto(objeto, "description"),
        progress: progresso(objeto)?.unwrap_or(0),
        color_class: texto(objeto, "colorClass").unwrap_or_else(|| DEFAULT_COLOR_CLASS.to_owned()),
        quarter: texto(objeto, "quarter").unwrap_or_else(|| DEFAULT_QUARTER.to_owned()),
        year: inteiro(objeto, "year")?.unwrap_or(DEFAULT_YEAR),
        scope: texto(objeto, "scope"),
        project_id: texto(objeto, "projectId"),
    })
}

/// Traduz o corpo da edição no comando do domínio, com a regra do `OkrSchema.partial()`.
///
/// # Errors
///
/// Returns [`OkrError::Invalid`] with the message of the rule that failed.
pub fn okr_change(corpo: &Value) -> Result<OkrChange, OkrError> {
    let objeto = corpo
        .as_object()
        .ok_or(OkrError::Invalid("Corpo invalido"))?;

    let mut change = OkrChange::default();

    if let Some(title) = texto(objeto, "title") {
        if title.is_empty() || title.chars().count() > MAX_TITLE {
            return Err(OkrError::Invalid("Titulo deve ter de 1 a 300 caracteres"));
        }

        change.title = Some(title);
    }

    if objeto
        .get("description")
        .is_some_and(|valor| !valor.is_null())
    {
        change.description = texto(objeto, "description");
    }

    change.progress = progresso(objeto)?;
    change.color_class = texto(objeto, "colorClass");
    change.quarter = texto(objeto, "quarter");
    change.year = inteiro(objeto, "year")?;
    change.project_id = texto(objeto, "projectId");
    change.scope = texto(objeto, "scope");

    Ok(change)
}

/// Um campo de texto opcional.
fn texto(objeto: &Map<String, Value>, chave: &str) -> Option<String> {
    objeto.get(chave).and_then(Value::as_str).map(str::to_owned)
}

/// O progresso, que o schema limita a 0..100.
fn progresso(objeto: &Map<String, Value>) -> Result<Option<i32>, OkrError> {
    let Some(valor) = objeto.get("progress").filter(|valor| !valor.is_null()) else {
        return Ok(None);
    };

    let numero = valor
        .as_f64()
        .ok_or(OkrError::Invalid("Progresso deve ficar entre 0 e 100"))?;

    if !(0.0..=100.0).contains(&numero) || numero.fract() != 0.0 {
        return Err(OkrError::Invalid("Progresso deve ficar entre 0 e 100"));
    }

    #[allow(clippy::cast_possible_truncation)]
    let progresso = numero as i32;

    Ok(Some(progresso))
}

/// Um campo inteiro opcional.
fn inteiro(objeto: &Map<String, Value>, chave: &str) -> Result<Option<i32>, OkrError> {
    let Some(valor) = objeto.get(chave).filter(|valor| !valor.is_null()) else {
        return Ok(None);
    };

    let numero = valor.as_i64().ok_or(OkrError::Invalid("Ano invalido"))?;

    i32::try_from(numero)
        .map(Some)
        .map_err(|_erro| OkrError::Invalid("Ano invalido"))
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use serde_json::json;

    use super::{OkrError, new_okr, okr_change};

    #[test]
    fn a_new_okr_defaults_the_colour_the_quarter_and_the_year() {
        let novo = new_okr(&json!({ "title": "Crescer" })).unwrap();

        assert_eq!(novo.color_class, "okr-blue");
        assert_eq!(novo.quarter, "Q1");
        assert_eq!(novo.year, 2025);
        assert_eq!(novo.progress, 0);
        assert!(novo.project_id.is_none());
    }

    #[test]
    fn a_progress_out_of_range_is_refused() {
        assert_eq!(
            new_okr(&json!({ "title": "x", "progress": 101 })),
            Err(OkrError::Invalid("Progresso deve ficar entre 0 e 100"))
        );
        assert_eq!(
            okr_change(&json!({ "progress": 42 })).unwrap().progress,
            Some(42)
        );
    }

    #[test]
    fn a_title_out_of_range_is_refused() {
        assert_eq!(
            new_okr(&json!({ "title": "" })),
            Err(OkrError::Invalid("Titulo deve ter de 1 a 300 caracteres"))
        );
    }
}
