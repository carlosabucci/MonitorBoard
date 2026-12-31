//! Comunicados: a lista, o detalhe e a escrita.
//!
//! O corpo passa pelo mesmo caminho do `AnnouncementSchema` do Nest: `title` de 1 a
//! 300, `body` com pelo menos um caractere, etiqueta e cores com default, `pinned`
//! falso por default. Chave fora do schema é ignorada, como no `z.object()` sem
//! `.strict()`, e campo com tipo errado é recusado.

use std::sync::Arc;

use monitorboard_domain::{
    Ajuste, Announcement, AnnouncementChange, AnnouncementRepository, AnnouncementStoreError,
    AnnouncementTemplate, AnnouncementTemplateRepository, NewAnnouncement, NewAnnouncementTemplate,
    TemplateChange,
};
use serde_json::{Map, Value};
use time::OffsetDateTime;

/// Maior título aceito, o mesmo `max(300)` do schema do Nest.
pub const MAX_TITLE: usize = 300;

/// Etiqueta padrão.
pub const DEFAULT_TAG: &str = "Update";

/// Fundo padrão da etiqueta.
pub const DEFAULT_TAG_BG: &str = "var(--blue-tint)";

/// Cor padrão do texto da etiqueta.
pub const DEFAULT_TAG_COLOR: &str = "var(--blue)";

/// Falha no módulo, com a mensagem que o Nest responde no mesmo caso.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum AnnouncementError {
    /// Comunicado que não existe.
    #[error("Comunicado não encontrado")]
    NotFound,
    /// Campo fora da regra do schema.
    #[error("{0}")]
    Invalid(&'static str),
    /// O banco não respondeu.
    #[error("banco indisponivel: {0}")]
    Store(String),
}

impl From<AnnouncementStoreError> for AnnouncementError {
    fn from(error: AnnouncementStoreError) -> Self {
        match error {
            AnnouncementStoreError::NotFound => Self::NotFound,
            AnnouncementStoreError::Unavailable(motivo) => Self::Store(motivo),
        }
    }
}

/// As regras do módulo.
#[derive(Clone)]
pub struct AnnouncementService {
    comunicados: Arc<dyn AnnouncementRepository>,
    modelos: Arc<dyn AnnouncementTemplateRepository>,
}

impl AnnouncementService {
    /// Junta o repositório de comunicados e o de modelos.
    #[must_use]
    pub fn new(
        comunicados: Arc<dyn AnnouncementRepository>,
        modelos: Arc<dyn AnnouncementTemplateRepository>,
    ) -> Self {
        Self {
            comunicados,
            modelos,
        }
    }

    /// Os modelos de comunicado, do mais novo para o mais antigo.
    ///
    /// # Errors
    ///
    /// Returns [`AnnouncementError::Store`] when the database does not answer.
    pub async fn templates(&self) -> Result<Vec<AnnouncementTemplate>, AnnouncementError> {
        Ok(self.modelos.list().await?)
    }

    /// Cria um modelo.
    ///
    /// # Errors
    ///
    /// Returns [`AnnouncementError::Invalid`] for a field out of the schema and
    /// [`AnnouncementError::Store`] for the database.
    pub async fn create_template(
        &self,
        corpo: &Value,
        author_id: &str,
        now: OffsetDateTime,
    ) -> Result<AnnouncementTemplate, AnnouncementError> {
        let objeto = corpo
            .as_object()
            .ok_or(AnnouncementError::Invalid("Corpo invalido"))?;

        let title = titulo(objeto)?.ok_or(AnnouncementError::Invalid(TITULO_INVALIDO))?;
        let body = corpo_obrigatorio(objeto)?;

        let novo = NewAnnouncementTemplate {
            title,
            body,
            tag: texto(objeto, "tag").unwrap_or_else(|| DEFAULT_TAG.to_owned()),
            tag_bg: texto(objeto, "tagBg").unwrap_or_else(|| DEFAULT_TAG_BG.to_owned()),
            tag_color: texto(objeto, "tagColor").unwrap_or_else(|| DEFAULT_TAG_COLOR.to_owned()),
            channel: texto(objeto, "channel"),
            audience: texto(objeto, "audience"),
            created_by_id: author_id.to_owned(),
        };

        Ok(self.modelos.create(novo, now).await?)
    }

    /// Edita um modelo.
    ///
    /// # Errors
    ///
    /// Returns [`AnnouncementError::NotFound`] for a gone template and
    /// [`AnnouncementError::Invalid`] for a field out of the schema.
    pub async fn update_template(
        &self,
        id: &str,
        corpo: &Value,
        now: OffsetDateTime,
    ) -> Result<AnnouncementTemplate, AnnouncementError> {
        self.modelos
            .find(id)
            .await?
            .ok_or(AnnouncementError::NotFound)?;

        let change = template_change(corpo)?;

        Ok(self.modelos.update(id, change, now).await?)
    }

    /// Apaga um modelo.
    ///
    /// # Errors
    ///
    /// Returns [`AnnouncementError::NotFound`] for a gone template.
    pub async fn remove_template(&self, id: &str) -> Result<String, AnnouncementError> {
        self.modelos.delete(id).await?;

        Ok("Modelo removido".to_owned())
    }

    /// Todos os comunicados: fixados primeiro, depois os mais recentes.
    ///
    /// # Errors
    ///
    /// Returns [`AnnouncementError::Store`] when the database does not answer.
    pub async fn list(&self) -> Result<Vec<Announcement>, AnnouncementError> {
        Ok(self.comunicados.list().await?)
    }

    /// Um comunicado pelo id.
    ///
    /// O Nest responde `data: null` quando não acha, e o interceptor troca por `{}`:
    /// é o que o app lê.
    ///
    /// # Errors
    ///
    /// Returns [`AnnouncementError::Store`] when the database does not answer.
    pub async fn find(&self, id: &str) -> Result<Option<Announcement>, AnnouncementError> {
        Ok(self.comunicados.find(id).await?)
    }

    /// Publica o comunicado em nome de quem chamou.
    ///
    /// # Errors
    ///
    /// Returns [`AnnouncementError::Invalid`] for a field out of the schema and
    /// [`AnnouncementError::Store`] for the database.
    pub async fn create(
        &self,
        corpo: &Value,
        author_id: &str,
        now: OffsetDateTime,
    ) -> Result<Announcement, AnnouncementError> {
        // O modelo só preenche o rascunho: o comunicado nasce como qualquer outro, com
        // autor e data próprios, e guarda o texto — apagar o modelo depois não o alcança.
        let corpo = match corpo.get("templateId").filter(|valor| !valor.is_null()) {
            Some(valor) => {
                let id = valor
                    .as_str()
                    .filter(|id| !id.is_empty())
                    .ok_or(AnnouncementError::Invalid("Modelo invalido"))?;

                let modelo = self
                    .modelos
                    .find(id)
                    .await?
                    .ok_or(AnnouncementError::NotFound)?;

                preencher_com_modelo(corpo, &modelo)
            }
            None => corpo.clone(),
        };

        let novo = new_announcement(&corpo, author_id)?;

        Ok(self.comunicados.create(novo, now).await?)
    }

    /// Edita o comunicado.
    ///
    /// # Errors
    ///
    /// Returns [`AnnouncementError::NotFound`] for a gone announcement and
    /// [`AnnouncementError::Invalid`] for a field out of the schema.
    pub async fn update(
        &self,
        id: &str,
        corpo: &Value,
        now: OffsetDateTime,
    ) -> Result<Announcement, AnnouncementError> {
        self.comunicados
            .find(id)
            .await?
            .ok_or(AnnouncementError::NotFound)?;

        let change = announcement_change(corpo)?;

        Ok(self.comunicados.update(id, change, now).await?)
    }

    /// Remove o comunicado.
    ///
    /// # Errors
    ///
    /// Returns [`AnnouncementError::NotFound`] for a gone announcement.
    pub async fn remove(&self, id: &str) -> Result<String, AnnouncementError> {
        self.comunicados.delete(id).await?;

        Ok("Comunicado removido".to_owned())
    }
}

/// Traduz o corpo da criação no comando do domínio, com a regra do `AnnouncementSchema`.
///
/// # Errors
///
/// Returns [`AnnouncementError::Invalid`] with the message of the rule that failed.
pub fn new_announcement(
    corpo: &Value,
    author_id: &str,
) -> Result<NewAnnouncement, AnnouncementError> {
    let objeto = corpo
        .as_object()
        .ok_or(AnnouncementError::Invalid("Corpo invalido"))?;

    let title = titulo(objeto)?.ok_or(AnnouncementError::Invalid(TITULO_INVALIDO))?;
    let body = corpo_obrigatorio(objeto)?;

    Ok(NewAnnouncement {
        title,
        body,
        tag: texto(objeto, "tag").unwrap_or_else(|| DEFAULT_TAG.to_owned()),
        tag_bg: texto(objeto, "tagBg").unwrap_or_else(|| DEFAULT_TAG_BG.to_owned()),
        tag_color: texto(objeto, "tagColor").unwrap_or_else(|| DEFAULT_TAG_COLOR.to_owned()),
        pinned: booleano(objeto, "pinned")?.unwrap_or(false),
        author_id: author_id.to_owned(),
    })
}

/// Traduz o corpo da edição no comando do domínio, com a regra do `.partial()`.
///
/// # Errors
///
/// Returns [`AnnouncementError::Invalid`] with the message of the rule that failed.
pub fn announcement_change(corpo: &Value) -> Result<AnnouncementChange, AnnouncementError> {
    let objeto = corpo
        .as_object()
        .ok_or(AnnouncementError::Invalid("Corpo invalido"))?;

    let mut change = AnnouncementChange {
        title: titulo(objeto)?,
        tag: texto(objeto, "tag"),
        tag_bg: texto(objeto, "tagBg"),
        tag_color: texto(objeto, "tagColor"),
        pinned: booleano(objeto, "pinned")?,
        body: None,
    };

    if objeto.get("body").is_some_and(|valor| !valor.is_null()) {
        change.body = Some(corpo_obrigatorio(objeto)?);
    }

    Ok(change)
}

/// A mensagem do título fora da regra, a mesma nos dois caminhos.
const TITULO_INVALIDO: &str = "Titulo deve ter de 1 a 300 caracteres";

/// O título, quando veio: entre 1 e 300 caracteres.
fn titulo(objeto: &Map<String, Value>) -> Result<Option<String>, AnnouncementError> {
    let Some(valor) = objeto.get("title").filter(|valor| !valor.is_null()) else {
        return Ok(None);
    };

    let title = valor
        .as_str()
        .ok_or(AnnouncementError::Invalid(TITULO_INVALIDO))?;

    if title.is_empty() || title.chars().count() > MAX_TITLE {
        return Err(AnnouncementError::Invalid(TITULO_INVALIDO));
    }

    Ok(Some(title.to_owned()))
}

/// O corpo, que o schema exige com pelo menos um caractere.
fn corpo_obrigatorio(objeto: &Map<String, Value>) -> Result<String, AnnouncementError> {
    let body = objeto
        .get("body")
        .and_then(Value::as_str)
        .ok_or(AnnouncementError::Invalid(
            "Corpo deve ter pelo menos 1 caractere",
        ))?;

    if body.is_empty() {
        return Err(AnnouncementError::Invalid(
            "Corpo deve ter pelo menos 1 caractere",
        ));
    }

    Ok(body.to_owned())
}

/// Um campo de texto opcional.
fn texto(objeto: &Map<String, Value>, chave: &str) -> Option<String> {
    objeto.get(chave).and_then(Value::as_str).map(str::to_owned)
}

/// Um campo booleano opcional: tipo errado é recusa, como no zod.
fn booleano(objeto: &Map<String, Value>, chave: &str) -> Result<Option<bool>, AnnouncementError> {
    let Some(valor) = objeto.get(chave).filter(|valor| !valor.is_null()) else {
        return Ok(None);
    };

    valor.as_bool().map(Some).ok_or(AnnouncementError::Invalid(
        "Fixado deve ser verdadeiro ou falso",
    ))
}

/// Traduz o corpo da edição do modelo, com a mesma regra do `.partial()`.
///
/// Texto vazio em `channel` e `audience` limpa o campo: são sugestões, e tirar a sugestão
/// é uma edição legítima.
///
/// # Errors
///
/// Returns [`AnnouncementError::Invalid`] with the message of the rule that failed.
pub fn template_change(corpo: &Value) -> Result<TemplateChange, AnnouncementError> {
    let objeto = corpo
        .as_object()
        .ok_or(AnnouncementError::Invalid("Corpo invalido"))?;

    let mut change = TemplateChange {
        title: titulo(objeto)?,
        tag: texto(objeto, "tag"),
        tag_bg: texto(objeto, "tagBg"),
        tag_color: texto(objeto, "tagColor"),
        channel: anulavel(objeto, "channel"),
        audience: anulavel(objeto, "audience"),
        body: None,
    };

    if objeto.get("body").is_some_and(|valor| !valor.is_null()) {
        change.body = Some(corpo_obrigatorio(objeto)?);
    }

    Ok(change)
}

/// O campo de sugestão: ausente não mexe, vazio limpa, com texto troca.
fn anulavel(objeto: &Map<String, Value>, campo: &str) -> Ajuste {
    match objeto.get(campo) {
        None => Ajuste::Manter,
        Some(valor) if valor.is_null() => Ajuste::Limpar,
        Some(valor) => match valor.as_str().map(str::trim) {
            Some("") => Ajuste::Limpar,
            Some(texto) => Ajuste::Definir(texto.to_owned()),
            None => Ajuste::Manter,
        },
    }
}

/// Copia do modelo o que o corpo não trouxe.
///
/// O que o cliente escreveu manda: o modelo é o ponto de partida, não a regra. Campo
/// ausente ou nulo no corpo herda o do modelo.
fn preencher_com_modelo(corpo: &Value, modelo: &AnnouncementTemplate) -> Value {
    let mut objeto = corpo.as_object().cloned().unwrap_or_default();

    let ausente = |objeto: &Map<String, Value>, campo: &str| {
        objeto
            .get(campo)
            .is_none_or(|valor| valor.is_null() || valor.as_str().is_some_and(str::is_empty))
    };

    if ausente(&objeto, "title") {
        objeto.insert("title".to_owned(), Value::String(modelo.title.clone()));
    }
    if ausente(&objeto, "body") {
        objeto.insert("body".to_owned(), Value::String(modelo.body.clone()));
    }
    if ausente(&objeto, "tag") {
        objeto.insert("tag".to_owned(), Value::String(modelo.tag.clone()));
    }
    if ausente(&objeto, "tagBg") {
        objeto.insert("tagBg".to_owned(), Value::String(modelo.tag_bg.clone()));
    }
    if ausente(&objeto, "tagColor") {
        objeto.insert(
            "tagColor".to_owned(),
            Value::String(modelo.tag_color.clone()),
        );
    }

    // O modelo em si não vai para o comunicado: o rascunho nasce preenchido, e o vínculo
    // morre aqui.
    objeto.remove("templateId");

    Value::Object(objeto)
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use serde_json::json;

    use super::{AnnouncementError, announcement_change, new_announcement};

    #[test]
    fn a_new_announcement_defaults_the_tag_the_colours_and_the_pin() {
        let novo = new_announcement(&json!({ "title": "Aviso", "body": "Texto" }), "u-1").unwrap();

        assert_eq!(novo.tag, "Update");
        assert_eq!(novo.tag_bg, "var(--blue-tint)");
        assert_eq!(novo.tag_color, "var(--blue)");
        assert!(!novo.pinned);
        assert_eq!(novo.author_id, "u-1");
    }

    #[test]
    fn the_title_and_the_body_are_required_and_bounded() {
        assert_eq!(
            new_announcement(&json!({ "body": "Texto" }), "u-1"),
            Err(AnnouncementError::Invalid(
                "Titulo deve ter de 1 a 300 caracteres"
            ))
        );
        assert_eq!(
            new_announcement(&json!({ "title": "", "body": "Texto" }), "u-1"),
            Err(AnnouncementError::Invalid(
                "Titulo deve ter de 1 a 300 caracteres"
            ))
        );
        assert_eq!(
            new_announcement(&json!({ "title": "Aviso" }), "u-1"),
            Err(AnnouncementError::Invalid(
                "Corpo deve ter pelo menos 1 caractere"
            ))
        );
        assert_eq!(
            new_announcement(&json!({ "title": "Aviso", "body": "" }), "u-1"),
            Err(AnnouncementError::Invalid(
                "Corpo deve ter pelo menos 1 caractere"
            ))
        );
        assert!(
            new_announcement(&json!({ "title": "a".repeat(301), "body": "Texto" }), "u-1").is_err()
        );
    }

    #[test]
    fn a_field_of_the_wrong_type_is_refused_and_a_key_outside_the_schema_is_ignored() {
        assert_eq!(
            new_announcement(&json!({ "title": 7, "body": "Texto" }), "u-1"),
            Err(AnnouncementError::Invalid(
                "Titulo deve ter de 1 a 300 caracteres"
            ))
        );
        assert_eq!(
            new_announcement(
                &json!({ "title": "Aviso", "body": "Texto", "pinned": "sim" }),
                "u-1"
            ),
            Err(AnnouncementError::Invalid(
                "Fixado deve ser verdadeiro ou falso"
            ))
        );

        let novo = new_announcement(
            &json!({ "title": "Aviso", "body": "Texto", "autor": "outro" }),
            "u-1",
        )
        .unwrap();

        assert_eq!(novo.author_id, "u-1");
    }

    #[test]
    fn the_edit_only_touches_what_came() {
        let change = announcement_change(&json!({ "pinned": true })).unwrap();

        assert_eq!(change.pinned, Some(true));
        assert!(change.title.is_none());
        assert!(change.body.is_none());
        assert!(change.tag.is_none());

        assert_eq!(
            announcement_change(&json!({ "title": "" })),
            Err(AnnouncementError::Invalid(
                "Titulo deve ter de 1 a 300 caracteres"
            ))
        );
    }
}
