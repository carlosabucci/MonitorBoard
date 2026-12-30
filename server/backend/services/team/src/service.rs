//! As regras do time: quem entra na lista, os contadores e o comentário da pessoa.

use std::sync::Arc;

use monitorboard_domain::{
    NewPersonComment, PersonComment, Presence, TeamMember, TeamRepository, TeamStats,
    TeamStoreError,
};
use serde_json::{Map, Value};
use time::OffsetDateTime;

/// Maior comentário aceito, em caracteres.
pub const MAX_COMENTARIO: usize = 2000;

/// Falha do módulo, com a mensagem que o Nest responde no mesmo caso.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum TeamError {
    /// Pessoa que não existe.
    #[error("{0}")]
    NotFound(&'static str),
    /// Corpo fora da regra do schema.
    #[error("{0}")]
    Invalid(&'static str),
    /// O banco não respondeu.
    #[error("banco indisponivel: {0}")]
    Store(String),
}

impl From<TeamStoreError> for TeamError {
    fn from(erro: TeamStoreError) -> Self {
        match erro {
            TeamStoreError::NotFound => Self::NotFound("Pessoa não encontrada"),
            TeamStoreError::Unavailable(motivo) => Self::Store(motivo),
        }
    }
}

/// As regras do time.
#[derive(Clone)]
pub struct TeamService {
    team: Arc<dyn TeamRepository>,
}

impl TeamService {
    /// Junta o repositório do time.
    #[must_use]
    pub fn new(team: Arc<dyn TeamRepository>) -> Self {
        Self { team }
    }

    /// Os membros ativos.
    ///
    /// # Errors
    ///
    /// Returns [`TeamError::Store`] quando o banco não responde.
    pub async fn members(&self) -> Result<Vec<TeamMember>, TeamError> {
        Ok(self.team.members().await?)
    }

    /// Os contadores da página.
    ///
    /// # Errors
    ///
    /// Returns [`TeamError::Store`] quando o banco não responde.
    pub async fn stats(&self) -> Result<TeamStats, TeamError> {
        Ok(self.team.stats().await?)
    }

    /// Os comentários da pessoa, do mais recente para o mais antigo.
    ///
    /// Pessoa que não existe é `404`, e não lista vazia: a página da pessoa some
    /// junto, e uma lista vazia faria a tela dizer "nenhum comentário" para quem
    /// abriu um id errado.
    ///
    /// # Errors
    ///
    /// Returns [`TeamError::NotFound`] quando a pessoa não existe e
    /// [`TeamError::Store`] quando o banco não responde.
    pub async fn comments(&self, subject_id: &str) -> Result<Vec<PersonComment>, TeamError> {
        if !self.team.person_exists(subject_id).await? {
            return Err(TeamError::NotFound("Pessoa não encontrada"));
        }

        Ok(self.team.comments(subject_id).await?)
    }

    /// Grava um comentário na página da pessoa.
    ///
    /// # Errors
    ///
    /// Returns [`TeamError::Invalid`] com a mensagem do schema quando o corpo não
    /// passa, [`TeamError::NotFound`] quando a pessoa não existe e
    /// [`TeamError::Store`] quando o banco não responde.
    pub async fn add_comment(
        &self,
        subject_id: &str,
        author_id: &str,
        corpo: &Value,
        now: OffsetDateTime,
    ) -> Result<PersonComment, TeamError> {
        if !self.team.person_exists(subject_id).await? {
            return Err(TeamError::NotFound("Pessoa não encontrada"));
        }

        let body = comentario(corpo)?;

        Ok(self
            .team
            .create_comment(
                NewPersonComment {
                    subject_id: subject_id.to_owned(),
                    author_id: author_id.to_owned(),
                    body,
                },
                now,
            )
            .await?)
    }

    /// Grava a presença de quem chamou.
    ///
    /// # Errors
    ///
    /// Returns [`TeamError::Invalid`] quando o corpo não traz uma presença da
    /// lista, [`TeamError::NotFound`] quando a conta não existe e
    /// [`TeamError::Store`] quando o banco não responde.
    pub async fn set_status(&self, id: &str, corpo: &Value) -> Result<Presence, TeamError> {
        let status = presenca(corpo)?;

        self.team.set_status(id, status).await?;

        Ok(status)
    }
}

/// O texto do comentário, como o `ComentarioDaPessoaSchema` do Nest.
///
/// # Errors
///
/// Returns [`TeamError::Invalid`] com o motivo da recusa.
pub fn comentario(corpo: &Value) -> Result<String, TeamError> {
    let objeto = corpo
        .as_object()
        .ok_or(TeamError::Invalid("Corpo invalido"))?;

    let body = objeto
        .get("body")
        .and_then(Value::as_str)
        .ok_or(TeamError::Invalid("comentário vazio"))?
        .trim();

    if body.is_empty() {
        return Err(TeamError::Invalid("comentário vazio"));
    }

    if body.chars().count() > MAX_COMENTARIO {
        return Err(TeamError::Invalid("comentário acima de 2000 caracteres"));
    }

    Ok(body.to_owned())
}

/// A presença do corpo do PATCH.
///
/// O Nest não validava esse campo: texto fora da lista ia direto ao Prisma e virava
/// `500`. Aqui é `400`, e o Nest passou a validar igual (mesmo padrão dos itens 15,
/// 16, 20 e 22 do `contract-divergences.md`).
///
/// # Errors
///
/// Returns [`TeamError::Invalid`] quando o corpo não traz uma presença da lista.
pub fn presenca(corpo: &Value) -> Result<Presence, TeamError> {
    let objeto: &Map<String, Value> = corpo
        .as_object()
        .ok_or(TeamError::Invalid("Corpo invalido"))?;

    let valor = objeto
        .get("status")
        .and_then(Value::as_str)
        .ok_or(TeamError::Invalid("status obrigatório"))?;

    Presence::from_db(valor).ok_or(TeamError::Invalid("status fora da lista"))
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use serde_json::json;

    use super::{TeamError, comentario, presenca};

    #[test]
    fn a_comment_is_trimmed_and_needs_text() {
        assert_eq!(
            comentario(&json!({ "body": "  Combinado para segunda.  " })).unwrap(),
            "Combinado para segunda."
        );
        assert_eq!(
            comentario(&json!({ "body": "   " })),
            Err(TeamError::Invalid("comentário vazio"))
        );
        assert_eq!(
            comentario(&json!({})),
            Err(TeamError::Invalid("comentário vazio"))
        );
    }

    #[test]
    fn a_comment_above_the_ceiling_is_refused() {
        let longo = "a".repeat(2001);

        assert_eq!(
            comentario(&json!({ "body": longo })),
            Err(TeamError::Invalid("comentário acima de 2000 caracteres"))
        );
    }

    #[test]
    fn the_presence_has_to_be_one_of_three() {
        assert!(presenca(&json!({ "status": "away" })).is_ok());
        assert_eq!(
            presenca(&json!({ "status": "invisible" })),
            Err(TeamError::Invalid("status fora da lista"))
        );
        assert_eq!(
            presenca(&json!({})),
            Err(TeamError::Invalid("status obrigatório"))
        );
    }
}
