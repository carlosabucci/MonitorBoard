//! Do token ao usuário: as três recusas do `JwtStrategy` e a conta `pending` que passa.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

mod support;

use std::sync::Arc;

use monitorboard_auth::{AccessTokens, AuthError, Authenticator, TokenError, TokenSettings};
use monitorboard_domain::{AccountStatus, RoleName};
use support::{Contas, conta};
use time::OffsetDateTime;

const SEGREDO: &str = "segredo-de-teste-com-mais-de-32-caracteres";

fn tokens() -> Arc<AccessTokens> {
    Arc::new(
        AccessTokens::new(TokenSettings::new(SEGREDO, Some("Inserth".to_owned()), None).unwrap())
            .unwrap(),
    )
}

fn agora() -> OffsetDateTime {
    OffsetDateTime::from_unix_timestamp(1_800_000_000).unwrap()
}

fn token_de(tokens: &AccessTokens, id: &str) -> String {
    tokens
        .sign(id, "ana@teste.local", "employee", agora())
        .unwrap()
}

#[tokio::test]
async fn a_valid_token_of_an_active_account_returns_the_user() {
    let tokens = tokens();
    let users = Contas::com(vec![conta(
        "u1",
        RoleName::Employee,
        AccountStatus::Active,
        "h",
    )]);
    let auth = Authenticator::new(Arc::clone(&tokens), Arc::new(users));

    let user = auth
        .authenticate(&token_de(&tokens, "u1"), agora())
        .await
        .unwrap();

    assert_eq!(user.id, "u1");
    assert_eq!(user.role, RoleName::Employee);
    assert_eq!(user.dept, "Engenharia");
}

#[tokio::test]
async fn a_suspended_account_is_refused_with_the_nest_wording() {
    let tokens = tokens();
    let users = Contas::com(vec![conta(
        "u1",
        RoleName::Employee,
        AccountStatus::Suspended,
        "h",
    )]);
    let auth = Authenticator::new(Arc::clone(&tokens), Arc::new(users));

    let erro = auth
        .authenticate(&token_de(&tokens, "u1"), agora())
        .await
        .unwrap_err();

    assert_eq!(erro, AuthError::Suspended);
    assert_eq!(erro.to_string(), "Conta suspensa");
}

#[tokio::test]
async fn a_deleted_account_is_refused() {
    let tokens = tokens();
    let users = Contas::com(vec![conta(
        "u1",
        RoleName::Employee,
        AccountStatus::Deleted,
        "h",
    )]);
    let auth = Authenticator::new(Arc::clone(&tokens), Arc::new(users));

    let erro = auth
        .authenticate(&token_de(&tokens, "u1"), agora())
        .await
        .unwrap_err();

    assert_eq!(erro, AuthError::Deleted);
    assert_eq!(erro.to_string(), "Conta removida");
}

#[tokio::test]
async fn a_pending_account_gets_in_and_is_barred_by_permission_later() {
    let tokens = tokens();
    let users = Contas::com(vec![conta(
        "u1",
        RoleName::Pending,
        AccountStatus::Pending,
        "h",
    )]);
    let auth = Authenticator::new(Arc::clone(&tokens), Arc::new(users));

    let user = auth
        .authenticate(&token_de(&tokens, "u1"), agora())
        .await
        .unwrap();

    assert_eq!(user.role, RoleName::Pending);
}

#[tokio::test]
async fn a_sub_that_no_longer_exists_is_a_401() {
    let tokens = tokens();
    let auth = Authenticator::new(Arc::clone(&tokens), Arc::new(Contas::com(Vec::new())));

    let erro = auth
        .authenticate(&token_de(&tokens, "fantasma"), agora())
        .await
        .unwrap_err();

    assert_eq!(erro, AuthError::UserNotFound);
    assert_eq!(erro.to_string(), "Usuário não encontrado");
}

#[tokio::test]
async fn a_malformed_token_is_unauthorized_before_the_database() {
    let tokens = tokens();
    let auth = Authenticator::new(Arc::clone(&tokens), Arc::new(Contas::com(Vec::new())));

    let erro = auth
        .authenticate("nao-e-um-token", agora())
        .await
        .unwrap_err();

    assert!(matches!(erro, AuthError::Token(TokenError::Invalid(_))));
    assert_eq!(erro.to_string(), "Unauthorized");
}

#[tokio::test]
async fn an_expired_token_is_unauthorized() {
    let tokens = tokens();
    let users = Contas::com(vec![conta(
        "u1",
        RoleName::Employee,
        AccountStatus::Active,
        "h",
    )]);
    let auth = Authenticator::new(Arc::clone(&tokens), Arc::new(users));

    let depois = agora() + time::Duration::hours(1);
    let erro = auth
        .authenticate(&token_de(&tokens, "u1"), depois)
        .await
        .unwrap_err();

    assert!(matches!(erro, AuthError::Token(TokenError::Expired)));
    assert_eq!(erro.to_string(), "Unauthorized");
}

#[tokio::test]
async fn a_database_that_does_not_answer_is_not_a_401() {
    let tokens = tokens();
    let auth = Authenticator::new(Arc::clone(&tokens), Arc::new(Contas::indisponivel()));

    let erro = auth
        .authenticate(&token_de(&tokens, "u1"), agora())
        .await
        .unwrap_err();

    assert!(matches!(erro, AuthError::Store(_)), "{erro:?}");
}
