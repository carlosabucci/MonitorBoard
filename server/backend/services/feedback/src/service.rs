//! Feedback: o relato e a lista de acesso que decide quem vê.
//!
//! Duas regras mandam no módulo. A lista de acesso é a fronteira de privacidade: só
//! o owner concede e revoga, e quem não está na lista recebe 403 em tudo. O feedback
//! é sobre pessoas: só o owner muda status, e quem apagou é o autor enquanto aberto.

use std::sync::Arc;

use monitorboard_domain::{
    AccessEntry, EligibleUser, Feedback, FeedbackRepository, FeedbackStoreError, FeedbackView,
    GrantedEntry, NewFeedback, PRIORITIES, RoleName, STATUS, TYPES,
};
use serde_json::{Map, Value};
use time::OffsetDateTime;

/// Menor título aceito.
pub const MIN_TITLE: usize = 3;

/// Maior título aceito.
pub const MAX_TITLE: usize = 300;

/// Menor relato aceito.
pub const MIN_DESCRIPTION: usize = 10;

/// Maior relato aceito.
pub const MAX_DESCRIPTION: usize = 5000;

/// Prioridade padrão.
pub const DEFAULT_PRIORITY: &str = "medium";

/// A mensagem de quem não está na lista.
pub const NO_ACCESS: &str = "Acesso restrito — solicite permissão ao owner";

/// A mensagem de quem não é owner.
pub const OWNER_ONLY: &str = "Apenas o owner pode realizar esta ação";

/// Falha no módulo, com a mensagem que o Nest responde no mesmo caso.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum FeedbackError {
    /// Registro que não existe.
    #[error("{0}")]
    NotFound(&'static str),
    /// Quem chamou não pode fazer isso.
    #[error("{0}")]
    Forbidden(&'static str),
    /// O registro já existe.
    #[error("{0}")]
    Conflict(&'static str),
    /// Corpo fora do schema, com um item por campo.
    #[error("{}", .0.join("; "))]
    Invalid(Vec<String>),
    /// O banco não respondeu.
    #[error("banco indisponivel: {0}")]
    Store(String),
}

impl From<FeedbackStoreError> for FeedbackError {
    fn from(error: FeedbackStoreError) -> Self {
        match error {
            FeedbackStoreError::NotFound => Self::NotFound("Feedback não encontrado"),
            outro => Self::Store(outro.to_string()),
        }
    }
}

/// O estado do módulo: as regras e a porta do banco.
#[derive(Clone)]
pub struct FeedbackService {
    repo: Arc<dyn FeedbackRepository>,
}

impl FeedbackService {
    /// O serviço sobre um repositório.
    #[must_use]
    pub fn new(repo: Arc<dyn FeedbackRepository>) -> Self {
        Self { repo }
    }

    /// Se quem chamou vê o módulo. Owner sempre vê, e o resto depende da lista.
    ///
    /// # Errors
    ///
    /// Devolve [`FeedbackError::Store`] quando o banco não responde.
    pub async fn check_access(
        &self,
        user_id: &str,
        role: RoleName,
    ) -> Result<(bool, bool), FeedbackError> {
        if role == RoleName::Owner {
            return Ok((true, true));
        }

        let tem = self.repo.has_access(user_id).await?;

        Ok((tem, false))
    }

    /// A lista de acesso. Só o owner lê.
    ///
    /// # Errors
    ///
    /// Devolve [`FeedbackError::Forbidden`] para quem não é owner.
    pub async fn access_list(&self, role: RoleName) -> Result<Vec<AccessEntry>, FeedbackError> {
        only_owner(role)?;

        Ok(self.repo.access_list().await?)
    }

    /// Os usuários elegíveis a receber acesso. Só o owner lê.
    ///
    /// # Errors
    ///
    /// Devolve [`FeedbackError::Forbidden`] para quem não é owner.
    pub async fn eligible_users(&self, role: RoleName) -> Result<Vec<EligibleUser>, FeedbackError> {
        only_owner(role)?;

        Ok(self.repo.eligible_users().await?)
    }

    /// Concede acesso a alguém. O owner já tem acesso irrestrito, então é erro.
    ///
    /// # Errors
    ///
    /// Devolve [`FeedbackError::Forbidden`] para quem não é owner ou para o próprio
    /// owner, [`FeedbackError::NotFound`] quando a conta não existe e
    /// [`FeedbackError::Conflict`] quando a pessoa já está na lista.
    pub async fn grant(
        &self,
        user_id: &str,
        granted_by: &str,
        role: RoleName,
        now: OffsetDateTime,
    ) -> Result<GrantedEntry, FeedbackError> {
        only_owner(role)?;

        if user_id == granted_by {
            return Err(FeedbackError::Forbidden("O owner já tem acesso irrestrito"));
        }

        if !self.repo.user_exists(user_id).await? {
            return Err(FeedbackError::NotFound("Usuário não encontrado"));
        }

        if self.repo.find_access(user_id).await?.is_some() {
            return Err(FeedbackError::Conflict("Usuário já tem acesso"));
        }

        Ok(self.repo.grant(user_id, granted_by, now).await?)
    }

    /// Revoga o acesso de alguém.
    ///
    /// # Errors
    ///
    /// Devolve [`FeedbackError::Forbidden`] para quem não é owner e
    /// [`FeedbackError::NotFound`] quando a pessoa não está na lista.
    pub async fn revoke(
        &self,
        user_id: &str,
        role: RoleName,
    ) -> Result<&'static str, FeedbackError> {
        only_owner(role)?;

        if self.repo.find_access(user_id).await?.is_none() {
            return Err(FeedbackError::NotFound("Acesso não encontrado"));
        }

        self.repo.revoke(user_id).await?;

        Ok("Acesso revogado com sucesso")
    }

    /// Os feedbacks visíveis. Quem não está na lista não vê nenhum.
    ///
    /// # Errors
    ///
    /// Devolve [`FeedbackError::Forbidden`] com a mensagem do pedido de acesso.
    pub async fn list(
        &self,
        user_id: &str,
        role: RoleName,
    ) -> Result<Vec<FeedbackView>, FeedbackError> {
        self.assert_access(user_id, role).await?;

        Ok(self.repo.list().await?)
    }

    /// Cria um feedback.
    ///
    /// # Errors
    ///
    /// Devolve [`FeedbackError::Forbidden`] sem acesso e [`FeedbackError::Invalid`]
    /// com um item por campo fora do schema.
    pub async fn create(
        &self,
        corpo: &Value,
        author_id: &str,
        role: RoleName,
        now: OffsetDateTime,
    ) -> Result<FeedbackView, FeedbackError> {
        self.assert_access(author_id, role).await?;

        let novo = novo_feedback(corpo, author_id)?;

        Ok(self.repo.create(novo, now).await?)
    }

    /// Muda o status. Só o owner muda.
    ///
    /// # Errors
    ///
    /// Devolve [`FeedbackError::Forbidden`] para quem não é owner ou com status fora
    /// da lista, e [`FeedbackError::NotFound`] quando o feedback não existe.
    pub async fn update_status(
        &self,
        id: &str,
        corpo: &Value,
        role: RoleName,
        now: OffsetDateTime,
    ) -> Result<Feedback, FeedbackError> {
        only_owner(role)?;

        let status = corpo.get("status").and_then(Value::as_str).unwrap_or("");

        if !STATUS.contains(&status) {
            return Err(FeedbackError::Forbidden(
                "Status inválido. Use: open, in_progress, resolved, closed",
            ));
        }

        if self.repo.find(id).await?.is_none() {
            return Err(FeedbackError::NotFound("Feedback não encontrado"));
        }

        Ok(self.repo.update_status(id, status, now).await?)
    }

    /// Apaga o feedback: o owner apaga qualquer um, o autor apaga o próprio aberto.
    ///
    /// # Errors
    ///
    /// Devolve [`FeedbackError::NotFound`] quando o feedback não existe e
    /// [`FeedbackError::Forbidden`] quando quem chamou não pode apagar.
    pub async fn delete(
        &self,
        id: &str,
        requester_id: &str,
        role: RoleName,
    ) -> Result<&'static str, FeedbackError> {
        let feedback = self
            .repo
            .find(id)
            .await?
            .ok_or(FeedbackError::NotFound("Feedback não encontrado"))?;

        let pode = role == RoleName::Owner
            || (feedback.author_id == requester_id && feedback.status == "open");

        if !pode {
            return Err(FeedbackError::Forbidden(
                "Sem permissão para deletar este feedback",
            ));
        }

        self.repo.delete(id).await?;

        Ok("Feedback removido")
    }

    /// A fronteira de privacidade do módulo.
    async fn assert_access(&self, user_id: &str, role: RoleName) -> Result<(), FeedbackError> {
        let (tem, _) = self.check_access(user_id, role).await?;

        if tem {
            Ok(())
        } else {
            Err(FeedbackError::Forbidden(NO_ACCESS))
        }
    }
}

/// Só o owner passa.
///
/// # Errors
///
/// Devolve [`FeedbackError::Forbidden`] com a mensagem do guard para qualquer outro
/// cargo.
pub fn only_owner(role: RoleName) -> Result<(), FeedbackError> {
    if role == RoleName::Owner {
        Ok(())
    } else {
        Err(FeedbackError::Forbidden(OWNER_ONLY))
    }
}

/// O corpo do `POST`, validado como o `CreateFeedbackSchema` do Nest.
///
/// # Errors
///
/// Devolve [`FeedbackError::Invalid`] com um item por campo fora do schema.
pub fn novo_feedback(corpo: &Value, author_id: &str) -> Result<NewFeedback, FeedbackError> {
    let Some(campos) = corpo.as_object() else {
        return Err(FeedbackError::Invalid(vec![
            "body: Expected object".to_owned(),
        ]));
    };

    let mut erros = Vec::new();

    let titulo = texto(campos, "title", MIN_TITLE, MAX_TITLE, &mut erros);
    let descricao = texto(
        campos,
        "description",
        MIN_DESCRIPTION,
        MAX_DESCRIPTION,
        &mut erros,
    );
    let tipo = escolha(campos, "type", &TYPES, None, &mut erros);
    let prioridade = escolha(
        campos,
        "priority",
        &PRIORITIES,
        Some(DEFAULT_PRIORITY),
        &mut erros,
    );

    if !erros.is_empty() {
        return Err(FeedbackError::Invalid(erros));
    }

    Ok(NewFeedback {
        title: titulo.unwrap_or_default(),
        description: descricao.unwrap_or_default(),
        kind: tipo.unwrap_or_default(),
        priority: prioridade.unwrap_or_default(),
        author_id: author_id.to_owned(),
    })
}

/// Um campo de texto com mínimo e máximo.
fn texto(
    campos: &Map<String, Value>,
    nome: &str,
    minimo: usize,
    maximo: usize,
    erros: &mut Vec<String>,
) -> Option<String> {
    match campos.get(nome) {
        Some(Value::String(valor)) => {
            let tamanho = valor.chars().count();

            if tamanho < minimo {
                erros.push(format!("{nome}: precisa de pelo menos {minimo} caracteres"));
                return None;
            }

            if tamanho > maximo {
                erros.push(format!("{nome}: aceita no máximo {maximo} caracteres"));
                return None;
            }

            Some(valor.clone())
        }
        Some(_) => {
            erros.push(format!("{nome}: esperava texto"));
            None
        }
        None => {
            erros.push(format!("{nome}: obrigatório"));
            None
        }
    }
}

/// Um campo de escolha entre valores fixos, com padrão opcional.
fn escolha(
    campos: &Map<String, Value>,
    nome: &str,
    aceitos: &[&str],
    padrao: Option<&str>,
    erros: &mut Vec<String>,
) -> Option<String> {
    match campos.get(nome) {
        Some(Value::String(valor)) if aceitos.contains(&valor.as_str()) => Some(valor.clone()),
        Some(Value::String(valor)) => {
            erros.push(format!(
                "{nome}: valor inválido ({valor}). Use: {}",
                aceitos.join(", ")
            ));
            None
        }
        Some(_) => {
            erros.push(format!("{nome}: esperava texto"));
            None
        }
        None => {
            if let Some(valor) = padrao {
                return Some(valor.to_owned());
            }

            erros.push(format!("{nome}: obrigatório"));
            None
        }
    }
}
