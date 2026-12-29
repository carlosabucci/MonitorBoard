//! Redefinição de senha por e-mail: o pedido do link e a troca da senha.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

mod support;

use std::collections::HashMap;
use std::future::Future;
use std::pin::Pin;
use std::sync::{Arc, Mutex};

use monitorboard_auth::{
    AccessTokens, RESET_TOKEN_TTL, RefreshTokens, ResetError, SessionService, TokenSettings,
    password,
};
use monitorboard_domain::{
    Account, AccountStatus, PasswordResetRepository, RoleName, UserStoreError,
};
use secrecy::SecretString;
use support::{Contas, conta};
use time::OffsetDateTime;

const SEGREDO: &str = "segredo-de-teste-com-mais-de-32-caracteres";
const SEGREDO_REFRESH: &str = "segredo-do-refresh-com-mais-de-32-caracteres";
const SENHA: &str = "Senha@123";
const SENHA_NOVA: &str = "Outra@456";

type Resposta<T> = Pin<Box<dyn Future<Output = Result<T, UserStoreError>> + Send>>;

/// A porta da redefinição em memória, sobre as contas do suporte.
#[derive(Clone)]
struct Tokens {
    contas: Contas,
    guardados: Arc<Mutex<HashMap<String, (String, OffsetDateTime)>>>,
    trocadas: Arc<Mutex<Vec<(String, String)>>>,
}

impl Tokens {
    fn nova(contas: &Contas) -> Self {
        Self {
            contas: contas.clone(),
            guardados: Arc::new(Mutex::new(HashMap::new())),
            trocadas: Arc::new(Mutex::new(Vec::new())),
        }
    }

    fn guardado(&self, token: &str) -> Option<(String, OffsetDateTime)> {
        self.guardados.lock().unwrap().get(token).cloned()
    }
}

impl PasswordResetRepository for Tokens {
    fn start(&self, user_id: &str, token: &str, expires_at: OffsetDateTime) -> Resposta<()> {
        self.guardados
            .lock()
            .unwrap()
            .insert(token.to_owned(), (user_id.to_owned(), expires_at));

        Box::pin(async { Ok(()) })
    }

    fn find_by_token(&self, token: &str, now: OffsetDateTime) -> Resposta<Option<Account>> {
        let achado = match self.guardado(token) {
            Some((user_id, expira)) if expira > now => Some(self.contas.conta(&user_id)),
            _ => None,
        };

        Box::pin(async move { Ok(achado) })
    }

    fn reset_password(&self, user_id: &str, password_hash: &str) -> Resposta<()> {
        self.trocadas
            .lock()
            .unwrap()
            .push((user_id.to_owned(), password_hash.to_owned()));

        Box::pin(async { Ok(()) })
    }
}

fn servico(contas: &Contas, tokens: &Tokens) -> SessionService {
    let acesso = Arc::new(
        AccessTokens::new(TokenSettings::new(SEGREDO, Some("Inserth".to_owned()), None).unwrap())
            .unwrap(),
    );
    let refresh = Arc::new(
        RefreshTokens::new(
            TokenSettings::new(SEGREDO_REFRESH, Some("Inserth".to_owned()), None).unwrap(),
        )
        .unwrap(),
    );

    SessionService::new(Arc::new(contas.clone()), acesso, refresh)
        .with_password_reset(Arc::new(tokens.clone()))
}

async fn hash_da_senha() -> String {
    password::hash_password(SecretString::from(SENHA.to_owned()))
        .await
        .unwrap()
}

async fn com_conta() -> (Contas, Tokens, SessionService) {
    let contas = Contas::com(vec![conta(
        "u1",
        RoleName::Employee,
        AccountStatus::Active,
        &hash_da_senha().await,
    )]);
    let tokens = Tokens::nova(&contas);

    let servico = servico(&contas, &tokens);

    (contas, tokens, servico)
}

#[tokio::test]
async fn a_request_for_an_unknown_email_answers_nothing_and_writes_nothing() {
    let (contas, tokens, servico) = com_conta().await;
    let agora = OffsetDateTime::now_utc();

    let pedido = servico
        .request_password_reset("ninguem@teste.local", agora, None)
        .await
        .unwrap();

    assert!(pedido.is_none(), "e-mail sem conta não gera token");
    assert!(tokens.guardados.lock().unwrap().is_empty());
    assert_eq!(contas.ver(|estado| estado.auditoria.len()), 0);
}

#[tokio::test]
async fn a_request_for_a_known_email_stores_the_token_and_audits_it() {
    let (contas, tokens, servico) = com_conta().await;
    let agora = OffsetDateTime::now_utc();

    let pedido = servico
        .request_password_reset("  U1@Teste.Local ", agora, Some("10.0.0.1"))
        .await
        .unwrap()
        .expect("a conta existe");

    assert_eq!(pedido.email, "u1@teste.local");
    assert_eq!(pedido.token.len(), 36, "o token é um uuid");

    let (dono, expira) = tokens
        .guardado(&pedido.token)
        .expect("o token foi guardado");
    assert_eq!(dono, "u1");
    assert_eq!(expira, agora + RESET_TOKEN_TTL);

    let auditoria = contas.ver(|estado| estado.auditoria.clone());
    assert_eq!(auditoria.len(), 1);
    assert_eq!(auditoria[0].action, "password_change");
    assert_eq!(
        auditoria[0].metadata,
        Some(serde_json::json!({ "phase": "request" }))
    );
    assert_eq!(auditoria[0].ip.as_deref(), Some("10.0.0.1"));
}

#[tokio::test]
async fn the_reset_trades_the_password_and_consumes_the_token() {
    let (contas, tokens, servico) = com_conta().await;
    let agora = OffsetDateTime::now_utc();

    let pedido = servico
        .request_password_reset("u1@teste.local", agora, None)
        .await
        .unwrap()
        .expect("a conta existe");

    let feito = servico
        .reset_password(&pedido.token, SENHA_NOVA, agora, None)
        .await
        .unwrap();

    assert_eq!(feito.email, "u1@teste.local");
    assert!(feito.token.is_empty(), "a troca não devolve link");

    let trocadas = tokens.trocadas.lock().unwrap().clone();
    assert_eq!(trocadas.len(), 1);
    assert!(
        password::verify(
            SecretString::from(SENHA_NOVA.to_owned()),
            trocadas[0].1.clone()
        )
        .await,
        "o hash gravado é o da senha nova"
    );

    let auditoria = contas.ver(|estado| estado.auditoria.clone());
    assert_eq!(auditoria.len(), 2);
    assert_eq!(
        auditoria[1].metadata,
        Some(serde_json::json!({ "phase": "reset" }))
    );

    // O mesmo token não serve duas vezes: o adaptador real apaga a coluna.
    tokens.guardados.lock().unwrap().clear();
    let segunda = servico
        .reset_password(&pedido.token, SENHA_NOVA, agora, None)
        .await;

    assert_eq!(segunda, Err(ResetError::InvalidToken));
}

#[tokio::test]
async fn an_expired_token_is_refused() {
    let (_contas, tokens, servico) = com_conta().await;
    let agora = OffsetDateTime::now_utc();

    servico
        .request_password_reset("u1@teste.local", agora, None)
        .await
        .unwrap();

    let token = tokens
        .guardados
        .lock()
        .unwrap()
        .keys()
        .next()
        .cloned()
        .unwrap();
    let depois = agora + RESET_TOKEN_TTL + time::Duration::minutes(1);

    let erro = servico
        .reset_password(&token, SENHA_NOVA, depois, None)
        .await
        .unwrap_err();

    assert_eq!(erro, ResetError::InvalidToken);
    assert_eq!(erro.to_string(), "Token inválido ou expirado");
}

#[tokio::test]
async fn a_weak_password_keeps_the_token_valid() {
    let (_contas, tokens, servico) = com_conta().await;
    let agora = OffsetDateTime::now_utc();

    let pedido = servico
        .request_password_reset("u1@teste.local", agora, None)
        .await
        .unwrap()
        .expect("a conta existe");

    let erro = servico
        .reset_password(&pedido.token, "senha", agora, None)
        .await
        .unwrap_err();

    assert_eq!(erro, ResetError::WeakPassword("Minimo 8 caracteres"));
    assert!(
        tokens.guardado(&pedido.token).is_some(),
        "a senha fraca não consome o link"
    );
}

#[tokio::test]
async fn without_the_port_the_flow_refuses_instead_of_accepting() {
    let contas = Contas::com(vec![conta(
        "u1",
        RoleName::Employee,
        AccountStatus::Active,
        &hash_da_senha().await,
    )]);
    let acesso = Arc::new(
        AccessTokens::new(TokenSettings::new(SEGREDO, Some("Inserth".to_owned()), None).unwrap())
            .unwrap(),
    );
    let refresh = Arc::new(
        RefreshTokens::new(
            TokenSettings::new(SEGREDO_REFRESH, Some("Inserth".to_owned()), None).unwrap(),
        )
        .unwrap(),
    );
    let servico = SessionService::new(Arc::new(contas), acesso, refresh);

    let erro = servico
        .request_password_reset("u1@teste.local", OffsetDateTime::now_utc(), None)
        .await
        .unwrap_err();

    assert_eq!(erro, ResetError::NotConfigured);
}
