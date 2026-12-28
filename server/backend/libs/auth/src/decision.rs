//! A decisão de permissão, com as mensagens que o `RolesGuard` do Nest responde.
//!
//! A borda não monta lista de cargo: ela declara o que a rota exige ([`Requirement`])
//! e pergunta [`check`]. As regras são as do guard, na mesma ordem.

use monitorboard_domain::{Permission, RoleName, User};

/// O que uma rota exige de quem chama.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Requirement {
    roles: Vec<RoleName>,
    permissions: Vec<Permission>,
}

impl Requirement {
    /// Nada exigido: a rota só precisa de sessão, como um `@Auth()` sem `@Permissions`.
    #[must_use]
    pub fn none() -> Self {
        Self::default()
    }

    /// Exige um destes cargos.
    #[must_use]
    pub fn roles(roles: impl IntoIterator<Item = RoleName>) -> Self {
        Self {
            roles: roles.into_iter().collect(),
            permissions: Vec::new(),
        }
    }

    /// Exige estas permissões, todas.
    #[must_use]
    pub fn permissions(permissions: impl IntoIterator<Item = Permission>) -> Self {
        Self {
            roles: Vec::new(),
            permissions: permissions.into_iter().collect(),
        }
    }

    /// Acrescenta cargos à exigência.
    #[must_use]
    pub fn with_roles(mut self, roles: impl IntoIterator<Item = RoleName>) -> Self {
        self.roles.extend(roles);
        self
    }

    /// Acrescenta permissões à exigência.
    #[must_use]
    pub fn with_permissions(mut self, permissions: impl IntoIterator<Item = Permission>) -> Self {
        self.permissions.extend(permissions);
        self
    }

    /// Se a exigência não pede nada além da sessão.
    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.roles.is_empty() && self.permissions.is_empty()
    }
}

/// Por que a rota recusou, com a mensagem que o cliente lê.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Denial {
    /// Cargo ainda não atribuído: o Nest responde isso antes de olhar o resto.
    Pending,
    /// Cargo fora da lista que a rota aceita.
    Role,
    /// Falta permissão; a mensagem lista as que a rota pede.
    Permission(String),
}

impl Denial {
    /// Texto exato que o guard do Nest responde hoje.
    #[must_use]
    pub fn message(&self) -> String {
        match self {
            Self::Pending => {
                "Seu cargo ainda não foi atribuído. Aguarde aprovação de um administrador."
                    .to_owned()
            }
            Self::Role => "Cargo sem permissão para este recurso".to_owned(),
            Self::Permission(list) => format!("Sem permissão: {list}"),
        }
    }
}

/// Decide se o usuário satisfaz a exigência.
///
/// A ordem é a do `RolesGuard`: cargo `pending` é recusado antes de tudo, `owner`
/// passa por curinga, depois a lista de cargos e por último as permissões.
///
/// # Errors
///
/// Returns [`Denial`] describing which rule refused the user.
pub fn check(user: &User, requirement: &Requirement) -> Result<(), Denial> {
    if requirement.is_empty() {
        return Ok(());
    }

    if user.role == RoleName::Pending {
        return Err(Denial::Pending);
    }

    if user.role == RoleName::Owner {
        return Ok(());
    }

    if !requirement.roles.is_empty() && !requirement.roles.contains(&user.role) {
        return Err(Denial::Role);
    }

    let faltando: Vec<&str> = requirement
        .permissions
        .iter()
        .filter(|permission| !user.role.has_permission(**permission))
        .map(|permission| permission.as_str())
        .collect();

    if faltando.is_empty() {
        Ok(())
    } else {
        Err(Denial::Permission(faltando.join(", ")))
    }
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use monitorboard_domain::{AccountStatus, Permission, RoleName, User};

    use super::{Denial, Requirement, check};

    fn usuario(role: RoleName) -> User {
        User {
            id: "u1".to_owned(),
            email: "ana@teste.local".to_owned(),
            name: "Ana".to_owned(),
            initials: "A".to_owned(),
            dept: String::new(),
            avatar_gradient: String::new(),
            avatar_url: None,
            role,
            account_status: AccountStatus::Active,
            deleted_at: None,
        }
    }

    #[test]
    fn a_route_without_requirement_only_needs_a_session() {
        for role in RoleName::ALL {
            assert!(check(&usuario(role), &Requirement::none()).is_ok());
        }
    }

    #[test]
    fn a_pending_role_is_refused_before_anything_else() {
        let erro = check(
            &usuario(RoleName::Pending),
            &Requirement::permissions([Permission::ViewPayroll]),
        )
        .unwrap_err();

        assert_eq!(erro, Denial::Pending);
        assert_eq!(
            erro.message(),
            "Seu cargo ainda não foi atribuído. Aguarde aprovação de um administrador."
        );
    }

    #[test]
    fn the_owner_passes_every_requirement_by_wildcard() {
        for permission in Permission::ALL {
            assert!(
                check(
                    &usuario(RoleName::Owner),
                    &Requirement::permissions([permission])
                )
                .is_ok(),
                "{permission:?}"
            );
        }
        assert!(
            check(
                &usuario(RoleName::Owner),
                &Requirement::roles([RoleName::Finance])
            )
            .is_ok()
        );
    }

    #[test]
    fn a_role_outside_the_list_is_refused_with_the_guard_wording() {
        let erro = check(
            &usuario(RoleName::Employee),
            &Requirement::roles([RoleName::Finance, RoleName::Admin]),
        )
        .unwrap_err();

        assert_eq!(erro, Denial::Role);
        assert_eq!(erro.message(), "Cargo sem permissão para este recurso");
    }

    #[test]
    fn a_missing_permission_lists_what_the_route_asked_for() {
        let erro = check(
            &usuario(RoleName::Employee),
            &Requirement::permissions([Permission::ViewPayroll, Permission::ManageRoles]),
        )
        .unwrap_err();

        assert_eq!(
            erro,
            Denial::Permission("view:payroll, manage:roles".to_owned())
        );
        assert_eq!(erro.message(), "Sem permissão: view:payroll, manage:roles");
    }

    #[test]
    fn a_permission_the_role_has_passes() {
        assert!(
            check(
                &usuario(RoleName::Finance),
                &Requirement::permissions([Permission::ViewPayroll])
            )
            .is_ok()
        );
    }

    #[test]
    fn roles_and_permissions_are_both_required() {
        let exigencia = Requirement::roles([RoleName::Hr, RoleName::Admin])
            .with_permissions([Permission::ViewPayroll]);

        // Fora da lista de cargos: barra pelo cargo.
        assert_eq!(
            check(&usuario(RoleName::Finance), &exigencia).unwrap_err(),
            Denial::Role
        );
        // Dentro da lista, mas sem a permissão: barra pela permissão.
        assert_eq!(
            check(&usuario(RoleName::Hr), &exigencia).unwrap_err(),
            Denial::Permission("view:payroll".to_owned())
        );
        // Quem tem as duas passa.
        assert!(check(&usuario(RoleName::Admin), &exigencia).is_ok());
    }
}
