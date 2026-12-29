//! Segredo TOTP cifrado no banco: `enc:v1:` mais o texto cifrado em base64.
//!
//! A chave vem de `TOTP_ENC_KEY`, que a subida exige. O valor guardado é
//! `enc:v1:` + base64(nonce de 12 bytes || ChaCha20-Poly1305 do segredo). O prefixo
//! carrega a versão do formato, para uma troca futura de algoritmo não precisar
//! adivinhar o que está na coluna.
//!
//! Um valor sem o prefixo é o formato antigo, em texto claro, e **não abre**: aceitá-lo
//! manteria o segundo fator inteiro legível no banco. Quem tem linha antiga roda a
//! migração (`encrypt-totp`) ou recadastra o segundo fator; até lá a verificação
//! responde indisponível.

use base64::Engine;
use base64::engine::general_purpose::STANDARD as BASE64;
use chacha20poly1305::aead::{Aead, KeyInit, OsRng};
use chacha20poly1305::{AeadCore, ChaCha20Poly1305, Key, Nonce};
use sha2::{Digest, Sha256};

/// O prefixo que marca um segredo cifrado por este módulo.
pub const PREFIX: &str = "enc:v1:";

/// Falha ao montar a chave ou ao cifrar.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum SecretError {
    /// A chave do ambiente é curta demais.
    #[error("TOTP_ENC_KEY tem menos de {0} caracteres")]
    WeakKey(usize),
    /// O cifrador recusou o texto.
    #[error("falha ao cifrar o segredo")]
    Encrypt,
}

/// A chave do segredo TOTP, derivada do valor do ambiente.
///
/// O valor pode ter qualquer tamanho a partir do mínimo; a chave de 32 bytes é o
/// SHA-256 dele, então uma frase longa serve e uma curta é recusada.
#[derive(Clone)]
pub struct TotpKey {
    chave: Key,
}

/// Mínimo de caracteres que o ambiente precisa ter na `TOTP_ENC_KEY`.
pub const MIN_KEY_LEN: usize = 32;

impl TotpKey {
    /// Deriva a chave do valor do ambiente.
    ///
    /// # Errors
    ///
    /// Returns [`SecretError::WeakKey`] when the value is shorter than [`MIN_KEY_LEN`].
    pub fn from_env_value(valor: &str) -> Result<Self, SecretError> {
        let valor = valor.trim();

        if valor.chars().count() < MIN_KEY_LEN {
            return Err(SecretError::WeakKey(MIN_KEY_LEN));
        }

        let resumo = Sha256::digest(valor.as_bytes());

        Ok(Self {
            chave: *Key::from_slice(&resumo),
        })
    }

    /// Cifra o segredo e devolve o valor com o prefixo, como vai para o banco.
    ///
    /// # Errors
    ///
    /// Returns [`SecretError::Encrypt`] when the cipher refuses the input.
    pub fn encrypt(&self, claro: &str) -> Result<String, SecretError> {
        let cifrador = ChaCha20Poly1305::new(&self.chave);
        let nonce = ChaCha20Poly1305::generate_nonce(&mut OsRng);
        let cifrado = cifrador
            .encrypt(&nonce, claro.as_bytes())
            .map_err(|_error| SecretError::Encrypt)?;

        let mut junto = nonce.to_vec();
        junto.extend_from_slice(&cifrado);

        Ok(format!("{PREFIX}{}", BASE64.encode(junto)))
    }

    /// Abre o valor guardado, que precisa estar cifrado.
    ///
    /// Devolve `None` quando o valor não abre: sem o prefixo (formato antigo em texto
    /// claro), com chave errada ou com conteúdo corrompido. Quem chama trata como
    /// segredo indisponível, sem dizer qual dos casos foi.
    #[must_use]
    pub fn decrypt(&self, guardado: &str) -> Option<String> {
        let corpo = guardado.strip_prefix(PREFIX)?;

        let bytes = BASE64.decode(corpo).ok()?;
        if bytes.len() <= 12 {
            return None;
        }

        let (nonce, cifrado) = bytes.split_at(12);
        let cifrador = ChaCha20Poly1305::new(&self.chave);
        let claro = cifrador.decrypt(Nonce::from_slice(nonce), cifrado).ok()?;

        String::from_utf8(claro).ok()
    }

    /// Diz se o valor guardado já está cifrado por este módulo.
    #[must_use]
    pub fn is_encrypted(guardado: &str) -> bool {
        guardado.starts_with(PREFIX)
    }
}

impl std::fmt::Debug for TotpKey {
    fn fmt(&self, destino: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        destino.write_str("TotpKey(**)")
    }
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::{MIN_KEY_LEN, PREFIX, SecretError, TotpKey};

    fn chave() -> TotpKey {
        TotpKey::from_env_value(&"k".repeat(MIN_KEY_LEN)).unwrap()
    }

    #[test]
    fn the_key_refuses_a_short_value() {
        assert_eq!(
            TotpKey::from_env_value("curta").unwrap_err(),
            SecretError::WeakKey(MIN_KEY_LEN)
        );
    }

    /// Valor cifrado pela API em Nest (`totp-secret.ts`), com a mesma chave: as
    /// duas metades do produto precisam abrir o mesmo banco.
    #[test]
    fn opens_a_secret_encrypted_by_the_nest_api() {
        let chave = chave();
        let do_nest = "enc:v1:2yj6CDEVvwLxtJLTca/3zdTJ8Zy+9yR3BVodWOMqrKCZc80+CKHkqhySNIc=";

        assert_eq!(chave.decrypt(do_nest).as_deref(), Some("JBSWY3DPEHPK3PXP"));
    }

    #[test]
    fn a_secret_goes_in_encrypted_and_comes_back_the_same() {
        let chave = chave();
        let guardado = chave.encrypt("JBSWY3DPEHPK3PXP").unwrap();

        assert!(guardado.starts_with(PREFIX), "{guardado}");
        assert!(!guardado.contains("JBSWY3DPEHPK3PXP"), "sem texto claro");
        assert_eq!(
            chave.decrypt(&guardado).as_deref(),
            Some("JBSWY3DPEHPK3PXP")
        );
    }

    #[test]
    fn the_same_secret_twice_gives_different_values() {
        let chave = chave();

        assert_ne!(
            chave.encrypt("JBSWY3DPEHPK3PXP").unwrap(),
            chave.encrypt("JBSWY3DPEHPK3PXP").unwrap(),
            "nonce novo a cada cifragem"
        );
    }

    /// Linha antiga em texto claro **não** abre: o segundo fator não pode valer a
    /// partir de um valor legível no banco. A saída é migrar ou recadastrar.
    #[test]
    fn an_old_plaintext_secret_does_not_read() {
        let chave = chave();

        assert_eq!(chave.decrypt("JBSWY3DPEHPK3PXP"), None);
        assert!(!TotpKey::is_encrypted("JBSWY3DPEHPK3PXP"));
    }

    #[test]
    fn another_key_does_not_open_the_value() {
        let guardado = chave().encrypt("JBSWY3DPEHPK3PXP").unwrap();
        let outra = TotpKey::from_env_value(&"z".repeat(MIN_KEY_LEN)).unwrap();

        assert_eq!(outra.decrypt(&guardado), None);
    }

    #[test]
    fn a_corrupted_value_does_not_open() {
        let chave = chave();

        assert_eq!(chave.decrypt("enc:v1:nada-de-base64"), None);
        assert_eq!(
            chave.decrypt("enc:v1:YWJj"),
            None,
            "curto demais para o nonce"
        );
    }
}
