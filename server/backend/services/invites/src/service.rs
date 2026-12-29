//! Convites: as regras do `InviteService` do Nest, com as mesmas mensagens.
//!
//! O módulo gera código no formato `ABCD-1234`, lista com estado calculado, conta os
//! números da tela, revoga um ou todos os ativos e limpa os expirados. A unicidade
//! do código é da constraint do banco: a geração tenta de novo quando o insert bate
//! na chave, e desiste com a mensagem do 409 depois de dez tentativas.

use std::sync::Arc;

use monitorboard_auth::Authenticator;
use monitorboard_domain::{
    InviteRecord, InviteRepository, InviteStats, InviteStatus, InviteStoreError, InviteUser,
};
use time::{Duration, OffsetDateTime};
use uuid::Uuid;

/// Expiração padrão, a mesma do `GenerateInviteSchema`.
pub const DEFAULT_HOURS: i64 = 48;

/// Menor prazo aceito.
pub const MIN_HOURS: i64 = 1;

/// Maior prazo aceito: 30 dias.
pub const MAX_HOURS: i64 = 720;

/// Quantas vezes a geração tenta antes de desistir.
pub const MAX_ATTEMPTS: u32 = 10;

/// Falha no módulo, com a mensagem que o Nest responde no mesmo caso.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum InviteError {
    /// Código que não existe.
    #[error("Código de convite não encontrado")]
    NotFound,
    /// Já foi usado: não dá para revogar.
    #[error("Código já foi utilizado e não pode ser revogado")]
    AlreadyUsed,
    /// Já foi revogado.
    #[error("Código já foi revogado")]
    AlreadyRevoked,
    /// Não saiu um código único em dez tentativas.
    #[error("Não foi possível gerar um código único. Tente novamente.")]
    Duplicate,
    /// Prazo fora da faixa aceita.
    #[error("{0}")]
    InvalidHours(&'static str),
    /// O banco não respondeu.
    #[error("banco indisponivel: {0}")]
    Store(String),
}

impl From<InviteStoreError> for InviteError {
    fn from(error: InviteStoreError) -> Self {
        match error {
            InviteStoreError::Duplicate => Self::Duplicate,
            InviteStoreError::Unavailable(motivo) => Self::Store(motivo),
        }
    }
}

/// O convite recém-gerado.
#[derive(Debug, Clone)]
pub struct GeneratedInvite {
    /// Código no formato `ABCD-1234`.
    pub code: String,
    /// Quando vence.
    pub expires_at: OffsetDateTime,
    /// Anotação de quem gerou.
    pub note: Option<String>,
    /// Quando foi criado.
    pub created_at: OffsetDateTime,
}

/// As regras do módulo.
#[derive(Clone)]
pub struct InvitesService {
    invites: Arc<dyn InviteRepository>,
    authenticator: Option<Authenticator>,
}

impl InvitesService {
    /// Junta o repositório de convites.
    #[must_use]
    pub fn new(invites: Arc<dyn InviteRepository>) -> Self {
        Self {
            invites,
            authenticator: None,
        }
    }

    /// Liga quem lê o token: sem isso a rota não consegue exigir sessão.
    #[must_use]
    pub fn with_authenticator(mut self, authenticator: Authenticator) -> Self {
        self.authenticator = Some(authenticator);
        self
    }

    /// Quem lê o token, quando a composição ligou o autenticador.
    #[must_use]
    pub fn authenticator(&self) -> Option<&Authenticator> {
        self.authenticator.as_ref()
    }

    /// Gera um código e grava; bate na constraint e tenta de novo, até dez vezes.
    ///
    /// # Errors
    ///
    /// Returns [`InviteError::InvalidHours`] for a window out of range,
    /// [`InviteError::Duplicate`] when ten codes in a row already existed, and
    /// [`InviteError::Store`] when the database does not answer.
    pub async fn generate(
        &self,
        hours: i64,
        note: Option<String>,
        created_by: &str,
        now: OffsetDateTime,
    ) -> Result<GeneratedInvite, InviteError> {
        if hours < MIN_HOURS {
            return Err(InviteError::InvalidHours("Mínimo de 1 hora"));
        }
        if hours > MAX_HOURS {
            return Err(InviteError::InvalidHours("Máximo de 720 horas (30 dias)"));
        }

        let expires_at = now + Duration::hours(hours);

        for _tentativa in 0..MAX_ATTEMPTS {
            let code = generate_code();

            match self
                .invites
                .create(&code, expires_at, note.as_deref(), created_by, now)
                .await
            {
                Ok(()) => {
                    return Ok(GeneratedInvite {
                        code,
                        expires_at,
                        note,
                        created_at: now,
                    });
                }
                Err(InviteStoreError::Duplicate) => {}
                Err(outro) => return Err(outro.into()),
            }
        }

        Err(InviteError::Duplicate)
    }

    /// Todos os convites, do mais novo para o mais antigo.
    ///
    /// # Errors
    ///
    /// Returns [`InviteError::Store`] when the database does not answer.
    pub async fn list(&self) -> Result<Vec<InviteRecord>, InviteError> {
        Ok(self.invites.list().await?)
    }

    /// Um convite pelo código, em maiúsculas.
    ///
    /// # Errors
    ///
    /// Returns [`InviteError::NotFound`] when the code does not exist.
    pub async fn find(&self, code: &str) -> Result<InviteRecord, InviteError> {
        self.invites
            .find(&code.to_uppercase())
            .await?
            .ok_or(InviteError::NotFound)
    }

    /// Os números do topo da tela.
    ///
    /// # Errors
    ///
    /// Returns [`InviteError::Store`] when the database does not answer.
    pub async fn stats(&self, now: OffsetDateTime) -> Result<InviteStats, InviteError> {
        Ok(self.invites.stats(now).await?)
    }

    /// Revoga um código, com as três recusas do Nest na mesma ordem.
    ///
    /// # Errors
    ///
    /// Returns [`InviteError::NotFound`] for an unknown code,
    /// [`InviteError::AlreadyUsed`] and [`InviteError::AlreadyRevoked`] for a code that
    /// cannot be revoked any more, and [`InviteError::Store`] for the database.
    pub async fn revoke(
        &self,
        code: &str,
        revoked_by: &str,
        now: OffsetDateTime,
    ) -> Result<String, InviteError> {
        let code = code.to_uppercase();
        let registro = self.find(&code).await?;

        if registro.used_at.is_some() {
            return Err(InviteError::AlreadyUsed);
        }
        if registro.revoked_at.is_some() {
            return Err(InviteError::AlreadyRevoked);
        }

        if !self.invites.revoke(&code, revoked_by, now).await? {
            // Outra requisição revogou ou usou o código entre a leitura e a escrita.
            return Err(InviteError::AlreadyRevoked);
        }

        Ok(format!("Código {code} revogado com sucesso"))
    }

    /// Revoga todos os ativos, devolvendo quantos foram.
    ///
    /// # Errors
    ///
    /// Returns [`InviteError::Store`] when the database does not answer.
    pub async fn revoke_all(
        &self,
        revoked_by: &str,
        now: OffsetDateTime,
    ) -> Result<u64, InviteError> {
        Ok(self.invites.revoke_all(revoked_by, now).await?)
    }

    /// Apaga os expirados que nunca foram usados nem revogados.
    ///
    /// # Errors
    ///
    /// Returns [`InviteError::Store`] when the database does not answer.
    pub async fn cleanup(&self, now: OffsetDateTime) -> Result<u64, InviteError> {
        Ok(self.invites.cleanup(now).await?)
    }
}

/// Quem criou o convite, para a resposta do `POST`.
#[must_use]
pub fn status_of(registro: &InviteRecord, now: OffsetDateTime) -> InviteStatus {
    registro.status(now)
}

/// O criador, quando a lista trouxe.
#[must_use]
pub fn created_by(registro: &InviteRecord) -> Option<&InviteUser> {
    registro.created_by.as_ref()
}

/// Código novo: quatro letras, hífen e quatro dígitos, como o Nest sorteia.
///
/// O sorteio usa os bytes de um UUID v4, que vêm de `getrandom`: é CSPRNG, sem
/// dependência nova. Os índices pulam os bytes 6 e 8, que o v4 usa para versão e
/// variante; um v7 não serve, porque começa pelo relógio e dois códigos no mesmo
/// segundo sairiam iguais.
fn generate_code() -> String {
    const LETRAS: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const DIGITOS: &[u8] = b"0123456789";
    const SORTEIO: [usize; 8] = [0, 1, 2, 3, 9, 10, 11, 12];

    let bytes = Uuid::new_v4().into_bytes();
    let mut code = String::with_capacity(9);

    for indice in &SORTEIO[..4] {
        code.push(char::from(
            LETRAS[usize::from(bytes[*indice]) % LETRAS.len()],
        ));
    }

    code.push('-');

    for indice in &SORTEIO[4..] {
        code.push(char::from(
            DIGITOS[usize::from(bytes[*indice]) % DIGITOS.len()],
        ));
    }

    code
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::generate_code;

    #[test]
    fn the_code_is_four_letters_a_dash_and_four_digits() {
        for _ in 0..100 {
            let code = generate_code();
            let bytes = code.as_bytes();

            assert_eq!(code.len(), 9, "codigo com 9 caracteres: {code}");
            assert!(bytes[..4].iter().all(u8::is_ascii_uppercase));
            assert_eq!(bytes[4], b'-');
            assert!(bytes[5..].iter().all(u8::is_ascii_digit));
        }
    }

    #[test]
    fn two_codes_in_a_row_differ() {
        assert_ne!(generate_code(), generate_code());
    }
}
