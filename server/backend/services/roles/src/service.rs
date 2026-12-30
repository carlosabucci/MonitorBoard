//! Cargos: a matriz que já vive em `monitorboard_domain::role`, só formatada.
//!
//! Não há tabela nem repositório: o `roles.service.ts` do Nest também lê a constante
//! `ROLE_PERMISSIONS`/`ROLE_META`, e a matriz do domínio do Rust é a mesma lista.

use monitorboard_domain::{Permission, RoleName};

/// Todas as permissões que um cargo concede, na ordem do contrato.
///
/// O `owner` responde `["*"]`, como o `ROLE_PERMISSIONS` do Nest: é o curinga que o
/// app usa para esconder a lista e mostrar "todas".
#[must_use]
pub fn permissions_of(role: RoleName) -> Vec<&'static str> {
    if role == RoleName::Owner {
        return vec!["*"];
    }

    role.permissions()
        .iter()
        .map(|permission| permission.as_str())
        .collect()
}

/// Se o cargo tem a permissão. Cargo ou permissão fora da lista é `false`, como no
/// `hasPermission` do Nest, que compara strings.
#[must_use]
pub fn check(role: &str, permission: &str) -> bool {
    let Some(role) = RoleName::from_db(role) else {
        return false;
    };
    let Some(permission) = Permission::from_db(permission) else {
        return false;
    };

    role.has_permission(permission)
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use monitorboard_domain::RoleName;

    use super::{check, permissions_of};

    #[test]
    fn the_owner_answers_the_wildcard_and_a_dev_answers_the_list() {
        assert_eq!(permissions_of(RoleName::Owner), vec!["*"]);
        assert_eq!(
            permissions_of(RoleName::SeniorDev),
            vec!["approve:pr", "approve:deploy"]
        );
        assert_eq!(permissions_of(RoleName::Intern), Vec::<&str>::new());
    }

    #[test]
    fn the_check_follows_the_matrix_and_refuses_what_it_does_not_know() {
        assert!(check("owner", "delete:any"));
        assert!(check("admin", "manage:roles"));
        assert!(!check("employee", "manage:users"));
        assert!(!check("nao-existe", "manage:users"));
        assert!(!check("admin", "nao:existe"));
    }
}
