//! Pessoas: as regras do `UsersService` do Nest, com as mesmas mensagens.
//!
//! A ordem das checagens é a da produção: a conta tem que existir, depois vêm as
//! proibições do admin contra si mesmo, e só então a escrita. Toda ação
//! administrativa grava auditoria com autor e alvo, e a troca de cargo avisa a
//! pessoa afetada.

use std::sync::Arc;

use monitorboard_domain::{
    PeopleAudit, PeoplePage, PeopleQuery, PeopleRepository, PeopleStoreError, Person, PersonChange,
    RoleName,
};
use serde_json::{Value, json};
use time::OffsetDateTime;

/// Maior valor aceito em `avatarUrl`: o mesmo teto do `UpdateUserSchema`.
pub const MAX_AVATAR_URL: usize = 1_100_000;

/// Maior valor aceito em `dept`.
pub const MAX_DEPT: usize = 100;

/// Menor nome aceito.
pub const MIN_NAME: usize = 2;

/// Maior nome aceito.
pub const MAX_NAME: usize = 100;

/// Falha no módulo, com a mensagem que o Nest responde no mesmo caso.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum PeopleError {
    /// Conta que não existe ou já foi removida.
    #[error("Usuário não encontrado")]
    NotFound,
    /// O admin tentou mudar o próprio cargo.
    #[error("Não pode alterar o próprio cargo")]
    OwnRole,
    /// O admin tentou suspender a própria conta.
    #[error("Não pode suspender a própria conta")]
    OwnSuspend,
    /// O admin tentou remover a própria conta por esta rota.
    #[error("Não pode remover a própria conta")]
    OwnDelete,
    /// O último owner tentou se excluir.
    #[error("O último owner da conta não pode se excluir")]
    LastOwner,
    /// Campo fora da regra do schema.
    #[error("{0}")]
    Invalid(&'static str),
    /// O banco não respondeu.
    #[error("banco indisponivel: {0}")]
    Store(String),
}

impl From<PeopleStoreError> for PeopleError {
    fn from(error: PeopleStoreError) -> Self {
        match error {
            PeopleStoreError::NotFound => Self::NotFound,
            PeopleStoreError::Unavailable(motivo) => Self::Store(motivo),
        }
    }
}

/// As regras do módulo.
#[derive(Clone)]
pub struct PeopleService {
    people: Arc<dyn PeopleRepository>,
}

impl PeopleService {
    /// Junta o repositório de pessoas.
    #[must_use]
    pub fn new(people: Arc<dyn PeopleRepository>) -> Self {
        Self { people }
    }

    /// Uma página da listagem, com o total do filtro.
    ///
    /// # Errors
    ///
    /// Returns [`PeopleError::Store`] when the database does not answer.
    pub async fn list(&self, query: PeopleQuery) -> Result<PeoplePage, PeopleError> {
        Ok(self.people.list(query).await?)
    }

    /// Quem está com cargo `pending`.
    ///
    /// # Errors
    ///
    /// Returns [`PeopleError::Store`] when the database does not answer.
    pub async fn pending(&self) -> Result<Vec<Person>, PeopleError> {
        Ok(self.people.pending().await?)
    }

    /// Uma pessoa pelo id.
    ///
    /// # Errors
    ///
    /// Returns [`PeopleError::NotFound`] when the account does not exist or was removed.
    pub async fn find(&self, id: &str) -> Result<Person, PeopleError> {
        self.people.find(id).await?.ok_or(PeopleError::NotFound)
    }

    /// Aplica a edição de perfil e audita.
    ///
    /// # Errors
    ///
    /// Returns [`PeopleError::NotFound`] for a gone account, [`PeopleError::Invalid`]
    /// for a field out of the schema, and [`PeopleError::Store`] for the database.
    pub async fn update(
        &self,
        id: &str,
        corpo: &Value,
        actor_id: &str,
        ip: Option<&str>,
    ) -> Result<Person, PeopleError> {
        self.find(id).await?;
        let change = person_change(corpo)?;

        let atualizado = self.people.update(id, change.clone()).await?;

        self.people
            .audit(PeopleAudit {
                actor_id: actor_id.to_owned(),
                action: "user_update",
                target_id: id.to_owned(),
                ip: ip.map(str::to_owned),
                old_value: None,
                new_value: Some(json!({
                    "name": change.name,
                    "dept": change.dept,
                    "avatarGradient": change.avatar_gradient,
                })),
                metadata: None,
            })
            .await?;

        Ok(atualizado)
    }

    /// Troca o cargo, audita e avisa a pessoa.
    ///
    /// # Errors
    ///
    /// Returns [`PeopleError::OwnRole`] when the actor targets itself,
    /// [`PeopleError::NotFound`] for a gone account and [`PeopleError::Invalid`] for
    /// an unknown role.
    pub async fn assign_role(
        &self,
        id: &str,
        role: &str,
        actor_id: &str,
        ip: Option<&str>,
    ) -> Result<Person, PeopleError> {
        if id == actor_id {
            return Err(PeopleError::OwnRole);
        }

        let atual = self.find(id).await?;
        let novo = RoleName::from_db(role).ok_or(PeopleError::Invalid("Cargo inválido"))?;

        let atualizado = self.people.assign_role(id, novo).await?;

        self.people
            .audit(PeopleAudit {
                actor_id: actor_id.to_owned(),
                action: "role_change",
                target_id: id.to_owned(),
                ip: ip.map(str::to_owned),
                old_value: Some(json!({ "roleName": atual.role.as_str() })),
                new_value: Some(json!({ "roleName": novo.as_str() })),
                metadata: None,
            })
            .await?;

        self.people
            .notify(
                id,
                "Cargo atribuído",
                &format!("Seu cargo foi definido: {}", novo.as_str()),
            )
            .await?;

        Ok(atualizado)
    }

    /// Suspende a conta e derruba a sessão.
    ///
    /// # Errors
    ///
    /// Returns [`PeopleError::OwnSuspend`] when the actor targets itself and
    /// [`PeopleError::NotFound`] for a gone account.
    pub async fn suspend(
        &self,
        id: &str,
        actor_id: &str,
        ip: Option<&str>,
    ) -> Result<Person, PeopleError> {
        if id == actor_id {
            return Err(PeopleError::OwnSuspend);
        }

        self.find(id).await?;
        let suspensa = self.people.suspend(id).await?;

        self.people
            .audit(PeopleAudit {
                actor_id: actor_id.to_owned(),
                action: "user_suspend",
                target_id: id.to_owned(),
                ip: ip.map(str::to_owned),
                old_value: None,
                new_value: None,
                metadata: None,
            })
            .await?;

        Ok(suspensa)
    }

    /// Reativa a conta.
    ///
    /// # Errors
    ///
    /// Returns [`PeopleError::NotFound`] for a gone account.
    pub async fn restore(
        &self,
        id: &str,
        actor_id: &str,
        ip: Option<&str>,
    ) -> Result<Person, PeopleError> {
        self.find(id).await?;
        let ativa = self.people.restore(id).await?;

        self.people
            .audit(PeopleAudit {
                actor_id: actor_id.to_owned(),
                action: "user_update",
                target_id: id.to_owned(),
                ip: ip.map(str::to_owned),
                old_value: None,
                new_value: None,
                metadata: Some(json!({ "restored": true })),
            })
            .await?;

        Ok(ativa)
    }

    /// Remove a conta de outra pessoa, guardando a linha.
    ///
    /// # Errors
    ///
    /// Returns [`PeopleError::OwnDelete`] when the actor targets itself and
    /// [`PeopleError::NotFound`] for a gone account.
    pub async fn soft_delete(
        &self,
        id: &str,
        actor_id: &str,
        ip: Option<&str>,
        now: OffsetDateTime,
    ) -> Result<String, PeopleError> {
        if id == actor_id {
            return Err(PeopleError::OwnDelete);
        }

        self.find(id).await?;
        self.people.soft_delete(id, now).await?;

        self.people
            .audit(PeopleAudit {
                actor_id: actor_id.to_owned(),
                action: "user_delete",
                target_id: id.to_owned(),
                ip: ip.map(str::to_owned),
                old_value: None,
                new_value: None,
                metadata: None,
            })
            .await?;

        Ok("Usuário removido".to_owned())
    }

    /// Exclui a própria conta, com a trava do último owner.
    ///
    /// # Errors
    ///
    /// Returns [`PeopleError::NotFound`] for a gone account, [`PeopleError::LastOwner`]
    /// when the owner is the last one, and [`PeopleError::Store`] for the database.
    pub async fn delete_own(
        &self,
        id: &str,
        ip: Option<&str>,
        now: OffsetDateTime,
    ) -> Result<String, PeopleError> {
        let pessoa = self.find(id).await?;

        if pessoa.role == RoleName::Owner && self.people.other_active_owners(id).await? == 0 {
            return Err(PeopleError::LastOwner);
        }

        self.people.soft_delete(id, now).await?;

        self.people
            .audit(PeopleAudit {
                actor_id: id.to_owned(),
                action: "user_delete",
                target_id: id.to_owned(),
                ip: ip.map(str::to_owned),
                old_value: None,
                new_value: None,
                metadata: Some(json!({ "self": true })),
            })
            .await?;

        Ok("Conta removida".to_owned())
    }

    /// As preferências de quem chamou.
    ///
    /// # Errors
    ///
    /// Returns [`PeopleError::NotFound`] when the account is gone.
    pub async fn preferences(&self, id: &str) -> Result<Value, PeopleError> {
        self.people
            .preferences(id)
            .await?
            .ok_or(PeopleError::NotFound)
    }

    /// Grava as preferências mesclando com o que já está gravado: `PATCH` com uma
    /// chave só preserva as outras, igual ao Nest. O merge é raso de propósito: um objeto
    /// aninhado que venha no corpo substitui o objeto inteiro, que é o que a #151 pede e o
    /// que o app usa (tema, densidade, notificações).
    ///
    /// O teto de 16 KB é medido no banco, na mesma instrução do merge, com a mesma função
    /// que o Nest usa: uma medida só para as duas APIs.
    ///
    /// # Errors
    ///
    /// Returns [`PeopleError::Invalid`] for a body that is not an object or for a merged
    /// result above the size ceiling, and [`PeopleError::NotFound`] when the account is
    /// gone.
    pub async fn update_preferences(&self, id: &str, corpo: &Value) -> Result<Value, PeopleError> {
        if !corpo.is_object() {
            return Err(PeopleError::Invalid("Preferências precisam ser um objeto"));
        }

        let mescladas = self
            .people
            .merge_preferences(
                id,
                corpo.clone(),
                i64::try_from(MAX_PREFERENCES).unwrap_or(i64::MAX),
            )
            .await?;

        if let Some(valor) = mescladas {
            return Ok(valor);
        }

        // Nenhuma linha tocada: ou a conta não existe, ou o resultado passaria do teto.
        match self.people.preferences(id).await? {
            Some(_) => Err(PeopleError::Invalid("Preferências acima do tamanho máximo")),
            None => Err(PeopleError::NotFound),
        }
    }
}

/// Teto do JSON de preferências: 16 KB, o mesmo que a issue pede.
pub const MAX_PREFERENCES: usize = 16 * 1024;

/// Traduz o corpo do `PATCH /users/:id` no comando do domínio, com a regra do
/// `UpdateUserSchema`. Campo ausente não muda; `avatarUrl: null` limpa.
///
/// # Errors
///
/// Returns [`PeopleError::Invalid`] with the message of the rule that failed.
pub fn person_change(corpo: &Value) -> Result<PersonChange, PeopleError> {
    let objeto = corpo
        .as_object()
        .ok_or(PeopleError::Invalid("Corpo invalido"))?;

    let mut change = PersonChange::default();

    if let Some(nome) = objeto.get("name").filter(|valor| !valor.is_null()) {
        let nome = nome
            .as_str()
            .ok_or(PeopleError::Invalid("Nome invalido"))?
            .to_owned();
        let aparado = nome.trim();

        if aparado.chars().count() < MIN_NAME {
            return Err(PeopleError::Invalid(
                "Nome deve ter pelo menos 2 caracteres",
            ));
        }
        if aparado.chars().count() > MAX_NAME {
            return Err(PeopleError::Invalid(
                "Nome deve ter no maximo 100 caracteres",
            ));
        }

        change.initials = Some(initials(aparado));
        change.name = Some(aparado.to_owned());
    }

    if let Some(dept) = objeto.get("dept").filter(|valor| !valor.is_null()) {
        let dept = dept
            .as_str()
            .ok_or(PeopleError::Invalid("Departamento invalido"))?;

        if dept.chars().count() > MAX_DEPT {
            return Err(PeopleError::Invalid(
                "Departamento deve ter no maximo 100 caracteres",
            ));
        }

        change.dept = Some(dept.to_owned());
    }

    if let Some(gradiente) = objeto
        .get("avatarGradient")
        .filter(|valor| !valor.is_null())
    {
        let gradiente = gradiente
            .as_str()
            .ok_or(PeopleError::Invalid("Gradiente invalido"))?;

        change.avatar_gradient = Some(gradiente.to_owned());
    }

    if let Some(foto) = objeto.get("avatarUrl") {
        if foto.is_null() {
            change.avatar_url = Some(None);
        } else {
            let foto = foto.as_str().ok_or(PeopleError::Invalid("Foto invalida"))?;

            if foto.len() > MAX_AVATAR_URL {
                return Err(PeopleError::Invalid("Foto acima do tamanho maximo"));
            }

            change.avatar_url = Some(Some(foto.to_owned()));
        }
    }

    Ok(change)
}

/// Iniciais do avatar: a primeira e a última parte do nome, como no Nest.
fn initials(name: &str) -> String {
    let partes: Vec<&str> = name.split(' ').filter(|parte| !parte.is_empty()).collect();

    if partes.len() >= 2 {
        let primeira = partes.first().and_then(|parte| parte.chars().next());
        let ultima = partes.last().and_then(|parte| parte.chars().next());

        if let (Some(primeira), Some(ultima)) = (primeira, ultima) {
            return format!("{primeira}{ultima}").to_uppercase();
        }
    }

    name.chars().take(2).collect::<String>().to_uppercase()
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use serde_json::json;

    use super::{PeopleError, initials, person_change};

    #[test]
    fn a_name_change_recomputes_the_initials() {
        let change = person_change(&json!({ "name": "Ana Paula Souza" })).unwrap();

        assert_eq!(change.name.as_deref(), Some("Ana Paula Souza"));
        assert_eq!(change.initials.as_deref(), Some("AS"));
    }

    #[test]
    fn a_null_avatar_clears_the_photo_and_an_absent_one_keeps_it() {
        assert_eq!(
            person_change(&json!({ "avatarUrl": null }))
                .unwrap()
                .avatar_url,
            Some(None)
        );
        assert_eq!(
            person_change(&json!({ "avatarUrl": "https://x/y.png" }))
                .unwrap()
                .avatar_url,
            Some(Some("https://x/y.png".to_owned()))
        );
        assert_eq!(person_change(&json!({})).unwrap().avatar_url, None);
    }

    #[test]
    fn a_short_name_is_refused_with_the_schema_message() {
        assert_eq!(
            person_change(&json!({ "name": "A" })),
            Err(PeopleError::Invalid(
                "Nome deve ter pelo menos 2 caracteres"
            ))
        );
    }

    #[test]
    fn initials_use_the_first_and_last_part() {
        assert_eq!(initials("Carlos Abucci"), "CA");
        assert_eq!(initials("Ana Paula Souza"), "AS");
        assert_eq!(initials("Carlos"), "CA");
    }
}
