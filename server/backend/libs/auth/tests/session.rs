//! Do token ao usuário: as três recusas do `JwtStrategy` e a conta `pending` que passa.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;

use monitorboard_auth::{AccessTokens, AuthError, Authenticator, TokenError, TokenSettings};
use monitorboard_domain::{Account, AccountStatus, RoleName, User, UserRepository, UserStoreError};
use time::OffsetDateTime;

type Resposta<T> = Pin<Box<dyn Future<Output = Result<T, UserStoreError>> + Send>>;

/// Repositório de mentira: devolve as contas que o teste montou.
struct Contas {
    contas: Vec<Account>,
    falhar: bool,
}

impl Contas {
    fn com(contas: Vec<Account>) -> Arc<Self> {
        Arc::new(Self {
            contas,
            falhar: false,
        })
    }

    fn indisponivel() -> Arc<Self> {
        Arc::new(Self {
            contas: Vec::new(),
            falhar: true,
        })
    }
}

impl UserRepository for Contas {
    fn find_by_email(&self, _email: &str) -> Resposta<Option<Account>> {
        Box::pin(async { Ok(None) })
    }

    fn find_by_id(&self, id: &str) -> Resposta<Option<Account>> {
        let id = id.to_owned();
        let contas = self.contas.clone();
        let falhar = self.falhar;
        Box::pin(async move {
            if falhar {
                return Err(UserStoreError::Unavailable("caiu".to_owned()));
            }
            Ok(contas.into_iter().find(|c| c.user.id == id))
        })
    }

    fn store_refresh_token(
        &self,
        _user_id: &str,
        _token: &str,
        _expires_at: Option<OffsetDateTime>,
    ) -> Resposta<()> {
        Box::pin(async { Ok(()) })
    }

    fn clear_refresh_token(&self, _user_id: &str) -> Resposta<()> {
        Box::pin(async { Ok(()) })
    }

    fn count_active_owners(&self) -> Resposta<i64> {
        Box::pin(async { Ok(1) })
    }

    fn delete_own_account(
        &self,
        _user_id: &str,
        _now: OffsetDateTime,
        _ip: Option<&str>,
    ) -> Resposta<()> {
        Box::pin(async { Ok(()) })
    }
}

const SEGREDO: &str = "segredo-de-teste-com-mais-de-32-caracteres";

fn tokens() -> Arc<AccessTokens> {
    Arc::new(
        AccessTokens::new(TokenSettings::new(SEGREDO, Some("Inserth".to_owned()), None).unwrap())
            .unwrap(),
    )
}

fn conta(id: &str, role: RoleName, status: AccountStatus) -> Account {
    Account {
        user: User {
            id: id.to_owned(),
            email: format!("{id}@teste.local"),
            name: "Ana".to_owned(),
            initials: "A".to_owned(),
            role,
            account_status: status,
            deleted_at: None,
        },
        password_hash: "hash".to_owned(),
        refresh_token: None,
        refresh_token_exp: None,
        failed_login_count: 0,
    }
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
    let users = Contas::com(vec![conta("u1", RoleName::Employee, AccountStatus::Active)]);
    let auth = Authenticator::new(Arc::clone(&tokens), users);

    let user = auth
        .authenticate(&token_de(&tokens, "u1"), agora())
        .await
        .unwrap();

    assert_eq!(user.id, "u1");
    assert_eq!(user.role, RoleName::Employee);
}

#[tokio::test]
async fn a_suspended_account_is_refused_with_the_nest_wording() {
    let tokens = tokens();
    let users = Contas::com(vec![conta(
        "u1",
        RoleName::Employee,
        AccountStatus::Suspended,
    )]);
    let auth = Authenticator::new(Arc::clone(&tokens), users);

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
    )]);
    let auth = Authenticator::new(Arc::clone(&tokens), users);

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
    let users = Contas::com(vec![conta("u1", RoleName::Pending, AccountStatus::Pending)]);
    let auth = Authenticator::new(Arc::clone(&tokens), users);

    let user = auth
        .authenticate(&token_de(&tokens, "u1"), agora())
        .await
        .unwrap();

    assert_eq!(user.role, RoleName::Pending);
}

#[tokio::test]
async fn a_sub_that_no_longer_exists_is_a_401() {
    let tokens = tokens();
    let auth = Authenticator::new(Arc::clone(&tokens), Contas::com(Vec::new()));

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
    let auth = Authenticator::new(Arc::clone(&tokens), Contas::com(Vec::new()));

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
    let users = Contas::com(vec![conta("u1", RoleName::Employee, AccountStatus::Active)]);
    let auth = Authenticator::new(Arc::clone(&tokens), users);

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
    let auth = Authenticator::new(Arc::clone(&tokens), Contas::indisponivel());

    let erro = auth
        .authenticate(&token_de(&tokens, "u1"), agora())
        .await
        .unwrap_err();

    assert!(matches!(erro, AuthError::Store(_)), "{erro:?}");
}
