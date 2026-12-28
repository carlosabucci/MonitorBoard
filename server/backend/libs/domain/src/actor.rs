//! Quem está pedindo e o que essa pessoa pode ver.
//!
//! Até a #20 existir, o processo recebe a identidade pronta (ver
//! `services/tasks/src/identity.rs`); a regra de cargo mora aqui, junto do
//! domínio, e não depende de onde a identidade veio.

/// Quem pediu a rota: o usuário e o cargo que o token carrega.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Actor {
    /// Identificador do usuário.
    pub id: String,
    /// Nome do cargo (`owner`, `admin`, `manager`, `employee`, `pending`, ...).
    pub role: String,
}

impl Actor {
    /// Monta o ator a partir do id e do cargo.
    #[must_use]
    pub fn new(id: impl Into<String>, role: impl Into<String>) -> Self {
        Self {
            id: id.into(),
            role: role.into(),
        }
    }

    /// Cargos que enxergam as tarefas de todo mundo, o mesmo conjunto do `TasksService`.
    #[must_use]
    pub fn is_admin(&self) -> bool {
        matches!(self.role.as_str(), "owner" | "admin" | "manager")
    }
}

/// Recorte da listagem: tudo, ou só o que o usuário criou ou recebeu.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum TaskScope {
    /// Todas as tarefas não removidas.
    All,
    /// Só as tarefas em que o usuário é responsável ou criador.
    Mine(String),
}

impl TaskScope {
    /// Recorte que o ator pode ver: cargo de administração vê tudo, o resto vê o próprio.
    #[must_use]
    pub fn for_actor(actor: &Actor) -> Self {
        if actor.is_admin() {
            Self::All
        } else {
            Self::Mine(actor.id.clone())
        }
    }
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::{Actor, TaskScope};

    #[test]
    fn owner_admin_and_manager_see_everything() {
        for role in ["owner", "admin", "manager"] {
            let actor = Actor::new("u-1", role);
            assert!(actor.is_admin(), "cargo {role}");
            assert_eq!(TaskScope::for_actor(&actor), TaskScope::All);
        }
    }

    #[test]
    fn employee_and_pending_see_only_their_own() {
        for role in ["employee", "pending", "viewer"] {
            let actor = Actor::new("u-2", role);
            assert!(!actor.is_admin(), "cargo {role}");
            assert_eq!(
                TaskScope::for_actor(&actor),
                TaskScope::Mine("u-2".to_owned())
            );
        }
    }
}
