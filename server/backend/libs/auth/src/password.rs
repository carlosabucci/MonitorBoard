//! Senha: bcrypt, o mesmo algoritmo e o mesmo custo que o `bcryptjs` do Nest usa.
//!
//! A conferência roda fora do runtime: bcrypt é caro de propósito, e travar uma
//! thread do tokio por ~100 ms por login seria negar serviço ao resto da fila.

use std::sync::OnceLock;

/// Custo do hash de senha, o mesmo `10` do `hashPassword` do Nest.
pub const COST: u32 = 10;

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

/// Gera o hash da senha ou do refresh token.
///
/// # Errors
///
/// Returns [`PasswordError::Hash`] when bcrypt refuses the input.
pub async fn hash(plain: String) -> Result<String, PasswordError> {
    tokio::task::spawn_blocking(move || bcrypt::hash(plain, COST))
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
            bcrypt::hash("dummy_plaintext", 12).unwrap_or_else(|_error| {
                String::from("$2b$12$invalidoinvalidoinvalidoinvalidoinvalidoinvalidoinvalidoinva")
            })
        })
        .clone();

    let _ = verify(plain, hash).await;
    false
}
