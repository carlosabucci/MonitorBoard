//! Senha: bcrypt, o mesmo algoritmo e o mesmo custo que o `bcryptjs` do Nest usa.
//!
//! A conferência roda fora do runtime: bcrypt é caro de propósito, e travar uma
//! thread do tokio por ~100 ms por login seria negar serviço ao resto da fila.

use std::sync::OnceLock;

/// Custo do hash de senha: o `12`, que é o default do `hashPassword` no Nest.
pub const PASSWORD_COST: u32 = 12;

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

/// Confere a senha contra o hash gravado.
///
/// Hash inválido conta como senha errada, como no `bcryptjs`: o cliente recebe a
/// mesma resposta e não descobre que a linha do banco está estranha.
pub async fn verify(plain: String, hash: String) -> bool {
    tokio::task::spawn_blocking(move || bcrypt::verify(plain, &hash).unwrap_or(false))
        .await
        .unwrap_or(false)
}

/// Gera o hash da senha ou do refresh token, no custo pedido.
///
/// # Errors
///
/// Returns [`PasswordError::Hash`] when bcrypt refuses the input.
pub async fn hash(plain: String, cost: u32) -> Result<String, PasswordError> {
    tokio::task::spawn_blocking(move || bcrypt::hash(plain, cost))
        .await
        .map_err(|error| PasswordError::Hash(error.to_string()))?
        .map_err(|error| PasswordError::Hash(error.to_string()))
}

/// Gasta o mesmo tempo de uma conferência real quando o e-mail não existe.
///
/// Sem isso, o tempo de resposta denuncia quais e-mails têm conta. O hash é gerado
/// uma vez, no primeiro uso, com o custo do `dummyHash` do Nest.
pub async fn verify_dummy(plain: String) -> bool {
    static DUMMY: OnceLock<String> = OnceLock::new();

    let hash = DUMMY
        .get_or_init(|| {
            bcrypt::hash("dummy_plaintext", PASSWORD_COST).unwrap_or_else(|_error| {
                String::from("$2b$12$invalidoinvalidoinvalidoinvalidoinvalidoinvalidoinvalidoinva")
            })
        })
        .clone();

    let _ = verify(plain, hash).await;
    false
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::{PASSWORD_COST, REFRESH_COST, hash, strong_password, verify, verify_dummy};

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
    async fn a_password_hashes_and_verifies_with_the_nest_cost() {
        let hash = hash("Senha@123".to_owned(), PASSWORD_COST).await.unwrap();

        assert!(
            hash.starts_with("$2b$12$"),
            "custo 12, como o default do Nest"
        );
        assert!(verify("Senha@123".to_owned(), hash.clone()).await);
        assert!(!verify("Outra@123".to_owned(), hash).await);
    }

    #[tokio::test]
    async fn the_refresh_hash_uses_cost_ten() {
        let hash = hash("refresh".to_owned(), REFRESH_COST).await.unwrap();

        assert!(hash.starts_with("$2b$10$"), "custo 10, como o Nest passa");
        assert!(verify("refresh".to_owned(), hash).await);
    }

    #[tokio::test]
    async fn a_broken_hash_is_a_wrong_password_not_an_error() {
        assert!(!verify("Senha@123".to_owned(), "nao-e-um-hash".to_owned()).await);
    }

    #[tokio::test]
    async fn the_dummy_verification_never_succeeds() {
        assert!(!verify_dummy("Senha@123".to_owned()).await);
        assert!(!verify_dummy("dummy_plaintext".to_owned()).await);
    }
}
