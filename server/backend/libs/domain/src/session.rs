//! Sessão por dispositivo: a tabela `Session`, separada da coluna única em `User`.
//!
//! O Nest ainda lê `User.refreshToken`, então o Rust grava a linha aqui **e** mantém a
//! coluna em dia. Quem lê a sessão é o refresh: o token carrega o `jti`, que é o id da
//! linha, e a conferência do hash continua sendo a mesma do bcrypt.

use std::future::Future;
use std::pin::Pin;

use time::OffsetDateTime;

use crate::UserStoreError;

/// Uma sessão aberta, como o `GET /auth/sessions` e o refresh precisam dela.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DeviceSession {
    /// Id da linha, que vai no `jti` do refresh.
    pub id: String,
    /// Hash bcrypt do refresh token.
    pub refresh_token_hash: String,
    /// Até quando vale.
    pub expires_at: OffsetDateTime,
    /// IP de quem abriu.
    pub ip: Option<String>,
    /// Agente de quem abriu.
    pub user_agent: Option<String>,
    /// Último uso, quando o refresh renovou o acesso.
    pub last_used_at: Option<OffsetDateTime>,
}

/// O que a sessão por dispositivo precisa do banco.
pub trait SessionRepository: Send + Sync {
    /// Abre a sessão de um login.
    fn open(
        &self,
        user_id: &str,
        sessao: &DeviceSession,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>>;

    /// A sessão com este id, se existir.
    fn find(
        &self,
        session_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<DeviceSession>, UserStoreError>> + Send + '_>>;

    /// Marca o último uso, depois de um refresh que deu certo.
    fn touch(
        &self,
        session_id: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>>;

    /// Fecha a sessão (logout do dispositivo).
    fn close(
        &self,
        session_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>>;

    /// Fecha todas as sessões da conta, menos a que fica.
    fn close_others(
        &self,
        user_id: &str,
        keep: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>>;
}
