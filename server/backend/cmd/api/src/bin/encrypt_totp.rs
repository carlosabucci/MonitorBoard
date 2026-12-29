//! Migração manual: cifra os segredos TOTP que ainda estão em texto claro.
//!
//! Roda **à mão**, uma vez, com `DATABASE_URL` e `TOTP_ENC_KEY` no ambiente:
//!
//! ```text
//! cargo run -p monitorboard-api --bin encrypt-totp
//! ```
//!
//! Nunca roda na subida nem no deploy: o processo da API lê os dois formatos, então a
//! migração pode acontecer em qualquer momento depois do deploy, com a calma de quem
//! escolheu a hora. O comando é idempotente: só toca em linha sem o prefixo `enc:v1:`.

use std::error::Error;

use monitorboard_auth::secrets::TotpKey;
use monitorboard_storage::UserStore;
use monitorboard_storage::postgres::Database;

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error + Send + Sync>> {
    let url = std::env::var("DATABASE_URL")?;
    let chave = TotpKey::from_env_value(&std::env::var("TOTP_ENC_KEY")?)?;

    let banco = Database::connect(&url).await?;
    let usuarios = UserStore::new(banco.pool().clone());

    let pendentes = usuarios.segredos_em_texto_claro().await?;
    let total = pendentes.len();

    println!("segredos em texto claro: {total}");

    let mut cifrados = 0_usize;

    for (user_id, claro) in pendentes {
        let guardado = chave.encrypt(&claro)?;
        usuarios.gravar_segredo_cifrado(&user_id, &guardado).await?;
        cifrados += 1;
    }

    println!("cifrados agora: {cifrados}");

    Ok(())
}
