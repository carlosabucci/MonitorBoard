//! Segundo fator: setup, ativação, desativação e a segunda etapa do login.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

mod support;

use std::sync::Arc;

use monitorboard_auth::{
    AccessTokens, LoginOutcome, RefreshTokens, SessionService, TokenSettings, Totp, TwoFactorError,
};
use monitorboard_domain::{AccountStatus, RoleName};
use secrecy::SecretString;
use support::{Contas, conta};
use time::OffsetDateTime;

const SEGREDO: &str = "segredo-de-teste-com-mais-de-32-caracteres";
const SEGREDO_REFRESH: &str = "segredo-do-refresh-com-mais-de-32-caracteres";
const SENHA: &str = "Senha@123";

fn agora() -> OffsetDateTime {
    OffsetDateTime::from_unix_timestamp(1_800_000_000).unwrap()
}

fn unix() -> u64 {
    u64::try_from(agora().unix_timestamp()).unwrap()
}

/// Chave de teste: os testes de 2FA rodam como produção, com o segredo cifrado.
fn chave_de_teste() -> std::sync::Arc<monitorboard_auth::secrets::TotpKey> {
    std::sync::Arc::new(
        monitorboard_auth::secrets::TotpKey::from_env_value(&"k".repeat(32)).unwrap(),
    )
}

/// Serviço sem chave de criptografia: só para o teste de falha fechada.
fn servico_sem_chave(contas: &Contas) -> SessionService {
    servico_base(contas)
}

fn servico(contas: &Contas) -> SessionService {
    servico_base(contas).with_totp_key(chave_de_teste())
}

fn servico_base(contas: &Contas) -> SessionService {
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

async fn com_conta() -> (Contas, SessionService) {
    let hash = monitorboard_auth::password::hash_password(SecretString::from(SENHA.to_owned()))
        .await
        .unwrap();
    let contas = Contas::com(vec![conta(
        "u1",
        RoleName::Employee,
        AccountStatus::Active,
        &hash,
    )]);

    (contas.clone(), servico(&contas))
}

/// Código do instante do teste, gerado pelo mesmo TOTP que a conta gravou.
fn codigo(segredo: &str) -> String {
    Totp::from_secret(segredo, "Inserth", "u1@teste.local")
        .unwrap()
        .code_at(unix())
}

#[tokio::test]
async fn the_setup_returns_a_secret_and_a_qr_without_enabling_anything() {
    let (contas, servico) = com_conta().await;

    let setup = servico.setup_two_factor("u1", "Inserth").await.unwrap();

    assert_eq!(setup.secret.len(), 32);
    assert!(setup.qr_code.starts_with("data:image/png;base64,"));
    let guardado = contas.conta("u1").two_factor_secret.unwrap();
    assert!(
        guardado.starts_with("enc:v1:"),
        "o segredo fica gravado desde o setup, cifrado: {guardado}"
    );
    assert_ne!(guardado, setup.secret, "sem o segredo em claro no banco");
    assert!(
        !contas.conta("u1").two_factor_enabled,
        "setup não liga o 2FA"
    );
}

#[tokio::test]
async fn the_setup_is_refused_when_the_second_factor_is_already_on() {
    let (_contas, servico) = com_conta().await;
    let setup = servico.setup_two_factor("u1", "Inserth").await.unwrap();
    servico
        .enable_two_factor("u1", &codigo(&setup.secret), None, agora())
        .await
        .unwrap();

    let erro = servico.setup_two_factor("u1", "Inserth").await.unwrap_err();

    assert_eq!(erro, TwoFactorError::AlreadyEnabled);
    assert_eq!(erro.to_string(), "2FA já está ativo");
}

#[tokio::test]
async fn enabling_needs_the_setup_first() {
    let (_contas, servico) = com_conta().await;

    let erro = servico
        .enable_two_factor("u1", "123456", None, agora())
        .await
        .unwrap_err();

    assert_eq!(erro, TwoFactorError::NotStarted);
    assert_eq!(erro.to_string(), "Inicie o setup do 2FA primeiro");
}

#[tokio::test]
async fn a_good_code_enables_the_second_factor_and_audits() {
    let (contas, servico) = com_conta().await;
    let setup = servico.setup_two_factor("u1", "Inserth").await.unwrap();

    servico
        .enable_two_factor("u1", &codigo(&setup.secret), Some("203.0.113.9"), agora())
        .await
        .unwrap();

    assert!(contas.conta("u1").two_factor_enabled);
    let auditoria = contas.ver(|estado| estado.auditoria.clone());
    assert_eq!(auditoria.last().unwrap().action, "totp_enable");
    assert_eq!(auditoria.last().unwrap().ip.as_deref(), Some("203.0.113.9"));
}

#[tokio::test]
async fn a_wrong_code_does_not_enable_anything() {
    let (contas, servico) = com_conta().await;
    servico.setup_two_factor("u1", "Inserth").await.unwrap();

    let erro = servico
        .enable_two_factor("u1", "000000", None, agora())
        .await
        .unwrap_err();

    assert_eq!(erro, TwoFactorError::InvalidCode);
    assert_eq!(erro.to_string(), "Código inválido");
    assert!(!contas.conta("u1").two_factor_enabled);
}

#[tokio::test]
async fn disabling_needs_the_second_factor_on() {
    let (_contas, servico) = com_conta().await;

    let erro = servico
        .disable_two_factor("u1", "123456", None, agora())
        .await
        .unwrap_err();

    assert_eq!(erro, TwoFactorError::NotEnabled);
    assert_eq!(erro.to_string(), "2FA não está ativo");
}

#[tokio::test]
async fn a_good_code_disables_the_second_factor_and_erases_the_secret() {
    let (contas, servico) = com_conta().await;
    let setup = servico.setup_two_factor("u1", "Inserth").await.unwrap();
    servico
        .enable_two_factor("u1", &codigo(&setup.secret), None, agora())
        .await
        .unwrap();

    servico
        .disable_two_factor("u1", &codigo(&setup.secret), None, agora())
        .await
        .unwrap();

    let guardada = contas.conta("u1");
    assert!(!guardada.two_factor_enabled);
    assert_eq!(guardada.two_factor_secret, None, "desligar apaga o segredo");
    assert_eq!(
        contas
            .ver(|estado| estado.auditoria.clone())
            .last()
            .unwrap()
            .action,
        "totp_disable"
    );
}

#[tokio::test]
async fn a_wrong_code_does_not_disable() {
    let (contas, servico) = com_conta().await;
    let setup = servico.setup_two_factor("u1", "Inserth").await.unwrap();
    servico
        .enable_two_factor("u1", &codigo(&setup.secret), None, agora())
        .await
        .unwrap();

    let erro = servico
        .disable_two_factor("u1", "000000", None, agora())
        .await
        .unwrap_err();

    assert_eq!(erro, TwoFactorError::InvalidTwoFactorCode);
    assert_eq!(erro.to_string(), "Código 2FA inválido");
    assert!(contas.conta("u1").two_factor_enabled);
}

#[tokio::test]
async fn the_second_step_opens_the_session_with_a_good_code() {
    let (contas, servico) = com_conta().await;
    let setup = servico.setup_two_factor("u1", "Inserth").await.unwrap();
    servico
        .enable_two_factor("u1", &codigo(&setup.secret), None, agora())
        .await
        .unwrap();

    // Login com a senha: a conta tem 2FA, então vem token temporário.
    let LoginOutcome::TwoFactor(dois_fatores) = servico
        .login("u1@teste.local", SENHA, None, agora())
        .await
        .unwrap()
    else {
        panic!("esperava token temporário");
    };

    let sessao = servico
        .verify_two_factor(
            &dois_fatores.temp_token,
            &codigo(&setup.secret),
            None,
            agora(),
        )
        .await
        .unwrap();

    assert_eq!(sessao.user.id, "u1");
    assert_eq!(sessao.access_token.split('.').count(), 3);
    assert!(contas.conta("u1").refresh_token.is_some());
}

#[tokio::test]
async fn a_wrong_code_in_the_second_step_audits_the_failure() {
    let (contas, servico) = com_conta().await;
    let setup = servico.setup_two_factor("u1", "Inserth").await.unwrap();
    servico
        .enable_two_factor("u1", &codigo(&setup.secret), None, agora())
        .await
        .unwrap();

    let LoginOutcome::TwoFactor(dois_fatores) = servico
        .login("u1@teste.local", SENHA, None, agora())
        .await
        .unwrap()
    else {
        panic!("esperava token temporário");
    };

    let erro = servico
        .verify_two_factor(&dois_fatores.temp_token, "000000", None, agora())
        .await
        .unwrap_err();

    assert_eq!(erro, TwoFactorError::InvalidTwoFactorCode);
    let auditoria = contas.ver(|estado| estado.auditoria.clone());
    let ultima = auditoria.last().unwrap();
    assert_eq!(
        ultima.metadata.as_ref().unwrap()["reason"],
        serde_json::json!("2fa_invalid")
    );
    assert!(
        contas.conta("u1").refresh_token.is_none(),
        "não abre sessão"
    );
}

#[tokio::test]
async fn an_access_token_is_not_a_temporary_token() {
    let (_contas, servico) = com_conta().await;
    let setup = servico.setup_two_factor("u1", "Inserth").await.unwrap();

    // Token de acesso comum (sem `step: 2fa`) não vale na segunda etapa.
    let tokens =
        AccessTokens::new(TokenSettings::new(SEGREDO, Some("Inserth".to_owned()), None).unwrap())
            .unwrap();
    let acesso = tokens
        .sign("u1", "u1@teste.local", "employee", agora())
        .unwrap();

    let erro = servico
        .verify_two_factor(&acesso, &codigo(&setup.secret), None, agora())
        .await
        .unwrap_err();

    // O Nest separa os dois casos: token de outro tipo tem mensagem própria.
    assert_eq!(erro, TwoFactorError::WrongEndpoint);
    assert_eq!(erro.to_string(), "Token inválido para este endpoint");
}

/// Com a chave ligada, o segredo vai cifrado para o banco e continua conferindo.
#[tokio::test]
async fn the_secret_goes_to_the_database_encrypted() {
    let chave = std::sync::Arc::new(
        monitorboard_auth::secrets::TotpKey::from_env_value(&"k".repeat(32)).unwrap(),
    );
    let (contas, servico) = com_conta().await;
    let servico = servico.with_totp_key(chave);

    let setup = servico.setup_two_factor("u1", "Inserth").await.unwrap();
    let guardado = contas.conta("u1").two_factor_secret.clone().unwrap();

    assert!(
        guardado.starts_with("enc:v1:"),
        "segredo guardado cifrado: {guardado}"
    );
    assert!(!guardado.contains(&setup.secret), "sem o segredo em claro");

    // O código do segredo continua ligando o 2FA, porque a leitura abre o valor.
    servico
        .enable_two_factor("u1", &codigo(&setup.secret), None, agora())
        .await
        .unwrap();

    assert!(contas.conta("u1").two_factor_enabled);
}

/// Chave diferente da que cifrou não abre: indisponível, não "sem segredo".
///
/// É configuração do servidor (chave rotacionada sem migração), então a resposta
/// própria evita dizer à pessoa que ela não tem 2FA quando ela tem.
#[tokio::test]
async fn another_key_cannot_open_the_stored_secret() {
    let (contas, _base) = com_conta().await;
    let chave = std::sync::Arc::new(
        monitorboard_auth::secrets::TotpKey::from_env_value(&"k".repeat(32)).unwrap(),
    );
    let com_chave = servico(&contas).with_totp_key(std::sync::Arc::clone(&chave));

    let setup = com_chave.setup_two_factor("u1", "Inserth").await.unwrap();

    let outra = servico(&contas).with_totp_key(std::sync::Arc::new(
        monitorboard_auth::secrets::TotpKey::from_env_value(&"z".repeat(32)).unwrap(),
    ));

    let erro = outra
        .enable_two_factor("u1", &codigo(&setup.secret), None, agora())
        .await
        .unwrap_err();

    assert_eq!(erro, TwoFactorError::UnreadableSecret);
}

/// Sem a chave o serviço não grava o segredo em texto claro: falha fechada.
#[tokio::test]
async fn without_the_key_the_secret_is_not_stored_in_plain_text() {
    let (contas, _com_chave) = com_conta().await;
    let servico = servico_sem_chave(&contas);

    let erro = servico.setup_two_factor("u1", "Inserth").await.unwrap_err();

    assert!(
        matches!(erro, TwoFactorError::MissingKey),
        "esperava MissingKey, veio {erro:?}"
    );
    assert_eq!(
        contas.conta("u1").two_factor_secret,
        None,
        "nada de segredo em claro no banco"
    );
}

/// Sem a chave o serviço também não **lê**: conferir código contra um segredo em
/// texto claro deixaria o segundo fator valendo a partir do banco.
#[tokio::test]
async fn without_the_key_the_stored_secret_is_not_read() {
    let (contas, com_chave) = com_conta().await;
    let setup = com_chave.setup_two_factor("u1", "Inserth").await.unwrap();
    com_chave
        .enable_two_factor("u1", &codigo(&setup.secret), None, agora())
        .await
        .unwrap();

    let sem_chave = servico_sem_chave(&contas);

    let erro = sem_chave
        .disable_two_factor("u1", &codigo(&setup.secret), None, agora())
        .await
        .unwrap_err();

    assert!(
        matches!(erro, TwoFactorError::MissingKey),
        "esperava MissingKey na leitura, veio {erro:?}"
    );
    assert!(
        contas.conta("u1").two_factor_enabled,
        "sem chave nada muda no banco"
    );
}
