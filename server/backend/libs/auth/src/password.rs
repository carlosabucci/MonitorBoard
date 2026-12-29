//! Senha: Argon2id para a senha do usuário; bcrypt só onde o Nest também usa bcrypt.
//!
//! A senha é Argon2id com os parâmetros do OWASP (`Argon2::default()`: 19 MiB, duas
//! passadas, um fio). O bcrypt continua para dois casos: os segredos curtos que o Nest
//! hasheia com `10` (refresh e código de verificação) e os hashes antigos de senha, que
//! continuam valendo na conferência e são trocados por Argon2id no login seguinte.
//!
//! A conferência roda fora do runtime: os dois algoritmos são caros de propósito, e
//! travar uma thread do tokio por dezenas de milissegundos por login negaria serviço.

use std::sync::OnceLock;

use argon2::password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString};
use argon2::{Argon2, Params};
use secrecy::{ExposeSecret, SecretString};

/// Custo do hash do refresh token: o Nest passa `10` de propósito nesse caso.
pub const REFRESH_COST: u32 = 10;

/// A regra do `strongPassword` do `auth.schema.ts`, com o mesmo texto.
///
/// # Errors
///
/// Returns the message the Nest answers when the password fails a rule.
pub fn strong_password(senha: &str) -> Result<(), &'static str> {
    if senha.len() < 8 {
        return Err("Minimo 8 caracteres");
    }
    if senha.len() > 128 {
        return Err("Maximo 128 caracteres");
    }
    if senha.contains(char::is_whitespace) {
        return Err("Senha nao pode conter espacos");
    }
    if !senha.chars().any(char::is_uppercase) {
        return Err("Necessario letra maiuscula");
    }
    if !senha.chars().any(char::is_lowercase) {
        return Err("Necessario letra minuscula");
    }
    if !senha.chars().any(|c| c.is_ascii_digit()) {
        return Err("Necessario numero");
    }
    if !senha.chars().any(|c| !c.is_alphanumeric()) {
        return Err("Necessario caractere especial");
    }

    Ok(())
}

/// Falha ao gerar um hash.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum PasswordError {
    /// O hash não pôde ser gerado.
    #[error("falha ao gerar o hash: {0}")]
    Hash(String),
}

/// O Argon2id desta build: o `default` da crate, que é o perfil do OWASP.
fn argon2() -> Argon2<'static> {
    Argon2::default()
}

/// Confere a senha contra o hash gravado, seja Argon2id ou bcrypt.
///
/// Hash inválido conta como senha errada, como no `bcryptjs`: o cliente recebe a
/// mesma resposta e não descobre que a linha do banco está estranha.
pub async fn verify(plain: SecretString, hash: String) -> bool {
    tokio::task::spawn_blocking(move || {
        if hash.starts_with("$argon2") {
            PasswordHash::new(&hash).is_ok_and(|parsed| {
                argon2()
                    .verify_password(plain.expose_secret().as_bytes(), &parsed)
                    .is_ok()
            })
        } else {
            bcrypt::verify(plain.expose_secret(), &hash).unwrap_or(false)
        }
    })
    .await
    .unwrap_or(false)
}

/// Gera o hash da senha do usuário: Argon2id com os parâmetros do OWASP.
///
/// # Errors
///
/// Returns [`PasswordError::Hash`] when the salt or the hash fails.
pub async fn hash_password(plain: SecretString) -> Result<String, PasswordError> {
    tokio::task::spawn_blocking(move || {
        let salt = SaltString::generate(&mut argon2::password_hash::rand_core::OsRng);

        argon2()
            .hash_password(plain.expose_secret().as_bytes(), &salt)
            .map(|hash| hash.to_string())
            .map_err(|error| PasswordError::Hash(error.to_string()))
    })
    .await
    .map_err(|error| PasswordError::Hash(error.to_string()))?
}

/// Gera o hash de um segredo curto (refresh, código), no custo pedido do bcrypt.
///
/// # Errors
///
/// Returns [`PasswordError::Hash`] when bcrypt refuses the input.
pub async fn hash(plain: SecretString, cost: u32) -> Result<String, PasswordError> {
    tokio::task::spawn_blocking(move || bcrypt::hash(plain.expose_secret(), cost))
        .await
        .map_err(|error| PasswordError::Hash(error.to_string()))?
        .map_err(|error| PasswordError::Hash(error.to_string()))
}

/// Diz se o hash gravado precisa ser trocado por um Argon2id atual.
///
/// Vale para o hash bcrypt antigo e para um Argon2 com parâmetros mais fracos que os
/// de hoje. O login chama isto depois de conferir a senha, e troca o hash na conta.
#[must_use]
pub fn needs_rehash(hash: &str) -> bool {
    let Ok(parsed) = PasswordHash::new(hash) else {
        // Hash que não parseia não pode ser conferido de novo: gerar um novo resolve.
        return true;
    };

    let atual = Params::default();
    let valor = |nome: &str| {
        parsed
            .params
            .get(nome)
            .and_then(|texto| texto.decimal().ok())
    };

    parsed.algorithm.as_str() != "argon2id"
        || valor("m") != Some(atual.m_cost())
        || valor("t") != Some(atual.t_cost())
        || valor("p") != Some(atual.p_cost())
}

/// Gasta o mesmo tempo de uma conferência real quando o e-mail não existe.
///
/// Sem isso, o tempo de resposta denuncia quais e-mails têm conta. O hash é gerado
/// uma vez, no primeiro uso, com o mesmo Argon2id da senha de verdade.
pub async fn verify_dummy(plain: SecretString) -> bool {
    static DUMMY: OnceLock<String> = OnceLock::new();

    let hash = DUMMY
        .get_or_init(|| {
            let salt = SaltString::generate(&mut argon2::password_hash::rand_core::OsRng);

            argon2()
                .hash_password(b"dummy_plaintext", &salt)
                .map_or_else(|_error| String::new(), |hash| hash.to_string())
        })
        .clone();

    if hash.is_empty() {
        return false;
    }

    let _ = verify(plain, hash).await;
    false
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use secrecy::SecretString;

    use super::{
        REFRESH_COST, hash, hash_password, needs_rehash, strong_password, verify, verify_dummy,
    };

    #[test]
    fn a_strong_password_passes_and_a_weak_one_names_the_rule() {
        assert_eq!(strong_password("Senha@123"), Ok(()));
        assert_eq!(strong_password("Senh@12"), Err("Minimo 8 caracteres"));
        assert_eq!(
            strong_password("senha@123"),
            Err("Necessario letra maiuscula")
        );
        assert_eq!(
            strong_password("Senha 123!"),
            Err("Senha nao pode conter espacos")
        );
        assert_eq!(
            strong_password("Senha1234"),
            Err("Necessario caractere especial")
        );
    }

    #[tokio::test]
    async fn a_password_hashes_with_argon2id_and_verifies() {
        let hash = hash_password(SecretString::from("Senha@123".to_owned()))
            .await
            .unwrap();

        assert!(hash.starts_with("$argon2id$"), "{hash}");
        assert!(verify(SecretString::from("Senha@123".to_owned()), hash.clone()).await);
        assert!(!verify(SecretString::from("Senha@124".to_owned()), hash).await);
    }

    #[tokio::test]
    async fn an_old_bcrypt_hash_still_verifies_and_asks_for_a_rehash() {
        let antigo = hash(SecretString::from("Senha@123".to_owned()), 12)
            .await
            .unwrap();

        assert!(antigo.starts_with("$2b$"), "{antigo}");
        assert!(verify(SecretString::from("Senha@123".to_owned()), antigo.clone()).await);
        assert!(needs_rehash(&antigo), "bcrypt pede troca");

        let novo = hash_password(SecretString::from("Senha@123".to_owned()))
            .await
            .unwrap();
        assert!(!needs_rehash(&novo), "Argon2id atual não pede troca");
    }

    #[test]
    fn a_hash_that_does_not_parse_asks_for_a_rehash() {
        assert!(needs_rehash("nem-parece-hash"));
    }

    #[tokio::test]
    async fn the_short_secret_still_uses_bcrypt_at_the_nest_cost() {
        let hash = hash(SecretString::from("refresh-token".to_owned()), REFRESH_COST)
            .await
            .unwrap();

        assert!(hash.starts_with("$2b$10$"), "{hash}");
        assert!(verify(SecretString::from("refresh-token".to_owned()), hash).await);
    }

    #[tokio::test]
    async fn the_dummy_spends_the_time_of_a_real_check() {
        assert!(!verify_dummy(SecretString::from("qualquer".to_owned())).await);
    }
}
