//! Login, refresh e logout: as mesmas decisões e mensagens do `AuthService` do Nest.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

mod support;

use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;

use monitorboard_auth::{
    AccessTokens, LoginError, LoginOutcome, RefreshError, RefreshTokens, SessionService,
    TokenSettings,
};
use monitorboard_domain::{AccountStatus, RoleName};
use secrecy::SecretString;
use support::{Contas, conta};
use time::{Duration, OffsetDateTime};

const SEGREDO: &str = "segredo-de-teste-com-mais-de-32-caracteres";
const SEGREDO_REFRESH: &str = "segredo-do-refresh-com-mais-de-32-caracteres";
const SENHA: &str = "Senha@123";

fn agora() -> OffsetDateTime {
    OffsetDateTime::from_unix_timestamp(1_800_000_000).unwrap()
}

fn servico(contas: &Contas) -> SessionService {
    let tokens = Arc::new(
        AccessTokens::new(TokenSettings::new(SEGREDO, Some("Inserth".to_owned()), None).unwrap())
            .unwrap(),
    );
    let refresh = Arc::new(
        RefreshTokens::new(
            TokenSettings::new(SEGREDO_REFRESH, Some("Inserth".to_owned()), None).unwrap(),
        )
        .unwrap(),
    );

    SessionService::new(Arc::new(contas.clone()), tokens, refresh)
}

/// Hash de `SENHA`, como o banco guardaria.
async fn hash_da_senha() -> String {
    monitorboard_auth::password::hash_password(SecretString::from(SENHA.to_owned()))
        .await
        .unwrap()
}

async fn com_conta(id: &str, status: AccountStatus) -> (Contas, SessionService) {
    let contas = Contas::com(vec![conta(
        id,
        RoleName::Employee,
        status,
        &hash_da_senha().await,
    )]);
    let servico = servico(&contas);

    (contas, servico)
}

#[tokio::test]
async fn a_good_password_opens_the_session() {
    let (contas, servico) = com_conta("u1", AccountStatus::Active).await;

    let LoginOutcome::Session(sessao) = servico
        .login("u1@teste.local", SENHA, Some("203.0.113.9"), agora())
        .await
        .unwrap()
    else {
        panic!("esperava sessão, não 2FA");
    };

    assert_eq!(sessao.access_token.split('.').count(), 3, "acesso é um JWT");
    assert_eq!(
        sessao.refresh_token.split('.').count(),
        3,
        "refresh é um JWT"
    );
    assert_eq!(sessao.user.id, "u1");
    assert_eq!(sessao.user.dept, "Engenharia");

    // O banco guarda o hash do refresh, nunca o token.
    let guardada = contas.conta("u1");
    let hash = guardada.refresh_token.unwrap();
    assert_ne!(hash, sessao.refresh_token);
    assert!(hash.starts_with("$2"));
    assert_eq!(
        guardada.refresh_token_exp,
        Some(agora() + Duration::days(7))
    );

    // E audita o login.
    let auditoria = contas.ver(|estado| estado.auditoria.clone());
    assert_eq!(auditoria.len(), 1);
    assert_eq!(auditoria[0].action, "login");
    assert_eq!(auditoria[0].ip.as_deref(), Some("203.0.113.9"));
    assert_eq!(auditoria[0].metadata, None);
}

#[tokio::test]
async fn a_wrong_password_counts_an_attempt_and_audits_the_failure() {
    let (contas, servico) = com_conta("u1", AccountStatus::Active).await;

    let erro = servico
        .login("u1@teste.local", "SenhaErrada@1", None, agora())
        .await
        .unwrap_err();

    assert_eq!(erro, LoginError::InvalidCredentials);
    assert_eq!(erro.to_string(), "Email ou senha incorretos");

    let guardada = contas.conta("u1");
    assert_eq!(guardada.failed_login_count, 1);
    assert_eq!(
        guardada.failed_login_reset_at,
        Some(agora() + Duration::minutes(15))
    );
    assert!(
        guardada.refresh_token.is_none(),
        "senha errada não abre sessão"
    );

    let auditoria = contas.ver(|estado| estado.auditoria.clone());
    assert_eq!(auditoria.len(), 1);
    assert_eq!(auditoria[0].action, "login");
    assert_eq!(
        auditoria[0].metadata.as_ref().unwrap()["failed"],
        serde_json::json!(true)
    );
    assert_eq!(auditoria[0].metadata.as_ref().unwrap()["attempt"], 1);
}

#[tokio::test]
async fn an_unknown_email_answers_like_a_wrong_password_and_audits_without_a_user() {
    let contas = Contas::com(Vec::new());
    let servico = servico(&contas);

    let erro = servico
        .login("ninguem@teste.local", "Qualquer@123", None, agora())
        .await
        .unwrap_err();

    assert_eq!(erro, LoginError::InvalidCredentials);

    let auditoria = contas.ver(|estado| estado.auditoria.clone());
    assert_eq!(auditoria.len(), 1);
    assert_eq!(auditoria[0].user_id, None);
    assert_eq!(
        auditoria[0].metadata.as_ref().unwrap()["email"],
        "ninguem@teste.local"
    );
}

#[tokio::test]
async fn a_deleted_account_answers_like_a_wrong_password() {
    let (contas, servico) = com_conta("u1", AccountStatus::Deleted).await;

    let erro = servico
        .login("u1@teste.local", SENHA, None, agora())
        .await
        .unwrap_err();

    assert_eq!(erro, LoginError::InvalidCredentials);
    assert_eq!(contas.conta("u1").failed_login_count, 1);
}

#[tokio::test]
async fn a_suspended_account_is_refused_even_with_the_right_password() {
    let (contas, servico) = com_conta("u1", AccountStatus::Suspended).await;

    let erro = servico
        .login("u1@teste.local", SENHA, None, agora())
        .await
        .unwrap_err();

    assert_eq!(erro, LoginError::Suspended);
    assert_eq!(
        erro.to_string(),
        "Conta suspensa. Entre em contato com o administrador."
    );
    assert_eq!(
        contas.conta("u1").failed_login_count,
        0,
        "suspensa não conta tentativa"
    );
}

#[tokio::test]
async fn the_tenth_failure_locks_the_account_for_fifteen_minutes() {
    // A senha está certa: o bloqueio é a checagem que vem depois dela, como no Nest.
    let contas = Contas::com(vec![{
        let mut conta = conta(
            "u1",
            RoleName::Employee,
            AccountStatus::Active,
            &hash_da_senha().await,
        );
        conta.failed_login_count = 10;
        conta.failed_login_reset_at = Some(agora() + Duration::minutes(5));
        conta
    }]);
    let servico = servico(&contas);

    let erro = servico
        .login("u1@teste.local", SENHA, None, agora())
        .await
        .unwrap_err();

    assert_eq!(erro, LoginError::Locked(15));
    assert_eq!(
        erro.to_string(),
        "Conta bloqueada por excesso de tentativas. Tente novamente em 15 minutos."
    );
}

#[tokio::test]
async fn the_lock_expires_with_the_mark() {
    let contas = Contas::com(vec![{
        let mut conta = conta(
            "u1",
            RoleName::Employee,
            AccountStatus::Active,
            &hash_da_senha().await,
        );
        conta.failed_login_count = 10;
        conta.failed_login_reset_at = Some(agora() - Duration::minutes(1));
        conta
    }]);
    let servico = servico(&contas);

    let resultado = servico.login("u1@teste.local", SENHA, None, agora()).await;

    assert!(matches!(resultado, Ok(LoginOutcome::Session(_))));
    assert_eq!(
        contas.conta("u1").failed_login_count,
        0,
        "login bom zera as tentativas"
    );
}

#[tokio::test]
async fn an_account_with_2fa_gets_a_temporary_token_instead_of_a_session() {
    let contas = Contas::com(vec![{
        let mut conta = conta(
            "u1",
            RoleName::Employee,
            AccountStatus::Active,
            &hash_da_senha().await,
        );
        conta.two_factor_enabled = true;
        conta
    }]);
    let servico = servico(&contas);

    let resultado = servico
        .login("u1@teste.local", SENHA, None, agora())
        .await
        .unwrap();

    let LoginOutcome::TwoFactor(dois_fatores) = resultado else {
        panic!("esperava 2FA");
    };
    assert_eq!(
        dois_fatores.temp_token.split('.').count(),
        3,
        "token temporário é um JWT"
    );
    assert!(
        contas.conta("u1").refresh_token.is_none(),
        "2FA pendente não abre sessão"
    );
}

#[tokio::test]
async fn the_refresh_returns_a_new_access_token() {
    let (contas, servico) = com_conta("u1", AccountStatus::Active).await;

    let LoginOutcome::Session(sessao) = servico
        .login("u1@teste.local", SENHA, None, agora())
        .await
        .unwrap()
    else {
        panic!("esperava sessão");
    };

    let novo = servico
        .refresh(&sessao.refresh_token, agora())
        .await
        .unwrap();

    assert_eq!(novo.split('.').count(), 3, "acesso é um JWT");
    assert_ne!(novo, sessao.access_token, "token novo, com jti novo");
    assert!(contas.conta("u1").refresh_token.is_some());
}

#[tokio::test]
async fn a_refresh_that_does_not_match_the_hash_drops_the_session() {
    let (contas, servico) = com_conta("u1", AccountStatus::Active).await;

    let LoginOutcome::Session(sessao) = servico
        .login("u1@teste.local", SENHA, None, agora())
        .await
        .unwrap()
    else {
        panic!("esperava sessão");
    };

    // Um refresh assinado com o mesmo segredo, mas que nunca foi gravado: é o caso
    // de token roubado e reapresentado.
    let forjado = {
        let refresh = RefreshTokens::new(
            TokenSettings::new(SEGREDO_REFRESH, Some("Inserth".to_owned()), None).unwrap(),
        )
        .unwrap();
        refresh.sign("u1", "outro-jti", agora()).unwrap()
    };

    let erro = servico.refresh(&forjado, agora()).await.unwrap_err();

    assert_eq!(erro, RefreshError::Stolen);
    assert_eq!(erro.to_string(), "Sessão inválida. Faça login novamente.");
    assert!(
        contas.conta("u1").refresh_token.is_none(),
        "sessão derrubada"
    );
    assert_eq!(contas.ver(|estado| estado.refresh_zerado), 1);

    // E o refresh legítimo, que estava na mão do cliente, também morreu.
    assert!(
        servico
            .refresh(&sessao.refresh_token, agora())
            .await
            .is_err()
    );
}

#[tokio::test]
async fn a_garbage_refresh_is_refused_before_the_database() {
    let contas = Contas::com(Vec::new());
    let servico = servico(&contas);

    let erro = servico
        .refresh("nao-e-um-refresh", agora())
        .await
        .unwrap_err();

    assert_eq!(erro, RefreshError::Invalid);
    assert_eq!(erro.to_string(), "Sessão inválida ou expirada");
}

#[tokio::test]
async fn a_refresh_past_the_stored_expiry_asks_for_a_new_login() {
    let (contas, servico) = com_conta("u1", AccountStatus::Active).await;

    let LoginOutcome::Session(sessao) = servico
        .login("u1@teste.local", SENHA, None, agora())
        .await
        .unwrap()
    else {
        panic!("esperava sessão");
    };

    // A validade gravada vence antes do token: é a checagem de `refreshTokenExp`.
    let depois = agora() + Duration::days(8);
    let erro = servico
        .refresh(&sessao.refresh_token, depois)
        .await
        .unwrap_err();

    assert!(
        matches!(erro, RefreshError::Invalid | RefreshError::Expired),
        "{erro:?}"
    );
    assert!(contas.conta("u1").refresh_token.is_some() || erro == RefreshError::Invalid);
}

#[tokio::test]
async fn logout_clears_the_session_and_audits() {
    let (contas, servico) = com_conta("u1", AccountStatus::Active).await;

    servico.logout("u1", Some("203.0.113.9")).await.unwrap();

    assert!(contas.conta("u1").refresh_token.is_none());
    let auditoria = contas.ver(|estado| estado.auditoria.clone());
    assert_eq!(auditoria.len(), 1);
    assert_eq!(auditoria[0].action, "logout");
    assert_eq!(auditoria[0].user_id.as_deref(), Some("u1"));
}

#[tokio::test]
async fn a_database_that_does_not_answer_is_not_a_wrong_password() {
    let servico = servico(&Contas::indisponivel());

    let erro = servico
        .login("u1@teste.local", SENHA, None, agora())
        .await
        .unwrap_err();

    assert!(matches!(erro, LoginError::Store(_)), "{erro:?}");
}

/// Hash bcrypt antigo continua valendo e é trocado por Argon2id no login.
#[tokio::test]
async fn an_old_bcrypt_hash_logs_in_and_gets_rehashed() {
    let antigo = monitorboard_auth::password::hash(SecretString::from(SENHA.to_owned()), 12)
        .await
        .unwrap();
    assert!(antigo.starts_with("$2b$"), "semeado com bcrypt");

    let mut conta = conta("u1", RoleName::Employee, AccountStatus::Active, &antigo);
    conta.password_hash = antigo;
    let contas = Contas::com(vec![conta]);
    let servico = servico(&contas);

    let resultado = servico.login("u1@teste.local", SENHA, None, agora()).await;

    assert!(matches!(resultado, Ok(LoginOutcome::Session(_))));

    let gravado = contas.conta("u1").password_hash;
    assert!(
        gravado.starts_with("$argon2id$"),
        "o hash antigo vira Argon2id: {gravado}"
    );
    assert!(
        monitorboard_auth::password::verify(SecretString::from(SENHA.to_owned()), gravado).await,
        "a senha continua valendo depois da troca"
    );
}

/// A tabela de sessões por dispositivo, em memória, para os testes do login.
#[derive(Clone, Default)]
struct Sessoes {
    linhas: Arc<std::sync::Mutex<Vec<monitorboard_domain::DeviceSession>>>,
}

impl monitorboard_domain::SessionRepository for Sessoes {
    fn open(
        &self,
        _user_id: &str,
        sessao: &monitorboard_domain::DeviceSession,
    ) -> Pin<Box<dyn Future<Output = Result<(), monitorboard_domain::UserStoreError>> + Send + '_>>
    {
        self.linhas.lock().unwrap().push(sessao.clone());

        Box::pin(async { Ok(()) })
    }

    fn find(
        &self,
        session_id: &str,
    ) -> Pin<
        Box<
            dyn Future<
                    Output = Result<
                        Option<monitorboard_domain::DeviceSession>,
                        monitorboard_domain::UserStoreError,
                    >,
                > + Send
                + '_,
        >,
    > {
        let achada = self
            .linhas
            .lock()
            .unwrap()
            .iter()
            .find(|linha| linha.id == session_id)
            .cloned();

        Box::pin(async move { Ok(achada) })
    }

    fn touch(
        &self,
        session_id: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), monitorboard_domain::UserStoreError>> + Send + '_>>
    {
        if let Some(linha) = self
            .linhas
            .lock()
            .unwrap()
            .iter_mut()
            .find(|linha| linha.id == session_id)
        {
            linha.last_used_at = Some(now);
        }

        Box::pin(async { Ok(()) })
    }

    fn close(
        &self,
        session_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), monitorboard_domain::UserStoreError>> + Send + '_>>
    {
        self.linhas
            .lock()
            .unwrap()
            .retain(|linha| linha.id != session_id);

        Box::pin(async { Ok(()) })
    }

    fn close_others(
        &self,
        _user_id: &str,
        keep: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), monitorboard_domain::UserStoreError>> + Send + '_>>
    {
        self.linhas.lock().unwrap().retain(|linha| linha.id == keep);

        Box::pin(async { Ok(()) })
    }

    fn list(
        &self,
        _user_id: &str,
    ) -> Pin<
        Box<
            dyn Future<
                    Output = Result<
                        Vec<monitorboard_domain::DeviceSession>,
                        monitorboard_domain::UserStoreError,
                    >,
                > + Send
                + '_,
        >,
    > {
        let linhas = self.linhas.lock().unwrap().clone();

        Box::pin(async move { Ok(linhas) })
    }
}

#[tokio::test]
async fn the_login_opens_a_device_session_and_the_refresh_uses_it() {
    let (_contas, servico) = com_conta("u1", AccountStatus::Active).await;
    let sessoes = Sessoes::default();
    let servico = servico.with_devices(Arc::new(sessoes.clone()));

    let Ok(LoginOutcome::Session(sessao)) = servico
        .login("u1@teste.local", SENHA, Some("203.0.113.9"), agora())
        .await
    else {
        panic!("login deveria abrir a sessão");
    };

    let abertas = sessoes.linhas.lock().unwrap().clone();
    assert_eq!(abertas.len(), 1, "uma linha por login");
    assert_eq!(abertas[0].ip.as_deref(), Some("203.0.113.9"));

    let access = servico
        .refresh(&sessao.refresh_token, agora())
        .await
        .unwrap();
    assert!(access.len() > 10, "access novo: {access}");
    assert!(
        sessoes.linhas.lock().unwrap()[0].last_used_at.is_some(),
        "o refresh marca o uso da sessão"
    );

    servico.logout("u1", None).await.unwrap();
    assert!(
        sessoes.linhas.lock().unwrap().is_empty(),
        "o logout fecha a sessão do dispositivo"
    );
}

#[tokio::test]
async fn a_suspended_account_cannot_refresh_and_the_session_dies_with_it() {
    let (contas, servico) = com_conta("u1", AccountStatus::Active).await;

    let Ok(LoginOutcome::Session(sessao)) =
        servico.login("u1@teste.local", SENHA, None, agora()).await
    else {
        panic!("login deveria abrir a sessão");
    };

    // A suspensão acontece depois do login, que é o caso que escapava: o refresh
    // continuava entregando token novo para uma conta já suspensa.
    contas.definir_status("u1", AccountStatus::Suspended);

    let erro = servico
        .refresh(&sessao.refresh_token, agora())
        .await
        .unwrap_err();

    assert_eq!(erro, RefreshError::Suspended);
    assert_eq!(
        erro.to_string(),
        "Conta suspensa. Entre em contato com o administrador."
    );
    assert!(
        contas.conta("u1").refresh_token.is_none(),
        "a sessão da coluna única é encerrada junto com a recusa"
    );

    // E o mesmo token, reapresentado, também não passa.
    assert!(
        servico
            .refresh(&sessao.refresh_token, agora())
            .await
            .is_err()
    );
}

#[tokio::test]
async fn a_deleted_account_cannot_refresh_and_does_not_learn_why() {
    let (contas, servico) = com_conta("u1", AccountStatus::Active).await;

    let Ok(LoginOutcome::Session(sessao)) =
        servico.login("u1@teste.local", SENHA, None, agora()).await
    else {
        panic!("login deveria abrir a sessão");
    };

    contas.definir_status("u1", AccountStatus::Deleted);

    let erro = servico
        .refresh(&sessao.refresh_token, agora())
        .await
        .unwrap_err();

    assert_eq!(erro, RefreshError::Deleted);
    assert_eq!(erro.to_string(), "Sessão inválida. Faça login novamente.");
    assert!(contas.conta("u1").refresh_token.is_none());
}

#[tokio::test]
async fn a_suspended_account_also_loses_the_device_sessions() {
    let (contas, servico) = com_conta("u1", AccountStatus::Active).await;
    let sessoes = Sessoes::default();
    let servico = servico.with_devices(Arc::new(sessoes.clone()));

    let Ok(LoginOutcome::Session(sessao)) = servico
        .login("u1@teste.local", SENHA, Some("203.0.113.9"), agora())
        .await
    else {
        panic!("login deveria abrir a sessão");
    };

    assert_eq!(sessoes.linhas.lock().unwrap().len(), 1);

    contas.definir_status("u1", AccountStatus::Suspended);

    let erro = servico
        .refresh(&sessao.refresh_token, agora())
        .await
        .unwrap_err();

    assert_eq!(erro, RefreshError::Suspended);
    assert!(
        sessoes.linhas.lock().unwrap().is_empty(),
        "a sessão do dispositivo é fechada junto com a recusa"
    );
}
