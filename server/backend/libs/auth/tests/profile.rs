//! Perfil da própria conta e troca de senha, com as mensagens do Nest.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

mod support;

use std::sync::Arc;

use monitorboard_auth::{
    AccessTokens, ProfileError, RefreshTokens, SessionService, TokenSettings, password,
};
use monitorboard_domain::{AccountStatus, RoleName};
use secrecy::SecretString;
use support::{Contas, conta};
use time::OffsetDateTime;

const SEGREDO: &str = "segredo-de-teste-com-mais-de-32-caracteres";
const SEGREDO_REFRESH: &str = "segredo-do-refresh-com-mais-de-32-caracteres";
const SENHA: &str = "Senha@123";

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

async fn hash_da_senha() -> String {
    password::hash_password(SecretString::from(SENHA.to_owned()))
        .await
        .unwrap()
}

async fn com_conta() -> (Contas, SessionService) {
    let contas = Contas::com(vec![conta(
        "u1",
        RoleName::Employee,
        AccountStatus::Active,
        &hash_da_senha().await,
    )]);

    (contas.clone(), servico(&contas))
}

#[tokio::test]
async fn me_returns_the_profile_the_app_shows() {
    let (_contas, servico) = com_conta().await;

    let perfil = servico.me("u1").await.unwrap();

    assert_eq!(perfil.id, "u1");
    assert_eq!(perfil.email, "u1@teste.local");
    assert_eq!(perfil.dept, "Engenharia");
    assert_eq!(perfil.role, RoleName::Employee);
    assert_eq!(perfil.status, "online");
}

#[tokio::test]
async fn me_of_an_account_that_is_gone_is_404() {
    let (_contas, servico) = com_conta().await;

    let erro = servico.me("fantasma").await.unwrap_err();

    assert_eq!(erro, ProfileError::NotFound);
    assert_eq!(erro.to_string(), "Usuário não encontrado");
}

#[tokio::test]
async fn a_wrong_current_password_is_refused_with_the_nest_message() {
    let (contas, servico) = com_conta().await;

    let erro = servico
        .change_password("u1", "Errada@123", "NovaSenha@456", None)
        .await
        .unwrap_err();

    assert_eq!(erro, ProfileError::WrongPassword);
    assert_eq!(erro.to_string(), "Senha atual incorreta");
    // O hash não muda: a senha antiga continua valendo.
    let guardada = contas.conta("u1");
    assert!(
        password::verify(SecretString::from(SENHA.to_owned()), guardada.password_hash).await,
        "nada muda quando a senha atual não confere"
    );
}

#[tokio::test]
async fn the_new_password_follows_the_schema_rules_with_the_same_wording() {
    let (_contas, servico) = com_conta().await;

    for (fraca, esperado) in [
        ("Ab1@", "Minimo 8 caracteres"),
        ("senha@123", "Necessario letra maiuscula"),
        ("SENHA@123", "Necessario letra minuscula"),
        ("SenhaForte@", "Necessario numero"),
        ("SenhaForte1", "Necessario caractere especial"),
        ("Senha @123", "Senha nao pode conter espacos"),
    ] {
        let erro = servico
            .change_password("u1", SENHA, fraca, None)
            .await
            .unwrap_err();

        assert_eq!(erro, ProfileError::WeakPassword(esperado), "senha {fraca}");
        assert_eq!(erro.to_string(), esperado);
    }
}

#[tokio::test]
async fn the_same_password_is_refused() {
    let (_contas, servico) = com_conta().await;

    let erro = servico
        .change_password("u1", SENHA, SENHA, None)
        .await
        .unwrap_err();

    assert_eq!(erro, ProfileError::SamePassword);
    assert_eq!(erro.to_string(), "Nova senha deve ser diferente da atual");
}

#[tokio::test]
async fn a_good_change_replaces_the_hash_drops_the_session_and_audits() {
    let (contas, servico) = com_conta().await;

    // Sessão aberta antes da troca.
    servico
        .login("u1@teste.local", SENHA, None, OffsetDateTime::now_utc())
        .await
        .unwrap();
    assert!(contas.conta("u1").refresh_token.is_some());

    servico
        .change_password("u1", SENHA, "NovaSenha@456", Some("203.0.113.9"))
        .await
        .unwrap();

    let guardada = contas.conta("u1");
    assert!(
        guardada.refresh_token.is_none(),
        "trocar a senha derruba a sessão"
    );
    assert!(
        password::verify(
            SecretString::from("NovaSenha@456".to_owned()),
            guardada.password_hash.clone()
        )
        .await,
        "o hash novo confere a senha nova"
    );
    assert!(
        !password::verify(SecretString::from(SENHA.to_owned()), guardada.password_hash).await,
        "a senha antiga não confere mais"
    );

    let auditoria = contas.ver(|estado| estado.auditoria.clone());
    assert_eq!(auditoria.len(), 2, "um login e uma troca de senha");
    assert_eq!(auditoria[1].action, "password_change");
    assert_eq!(auditoria[1].ip.as_deref(), Some("203.0.113.9"));
}
