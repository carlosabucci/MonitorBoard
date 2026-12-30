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

    /// As sessões abertas da conta, da mais recente para a mais antiga.
    fn list(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<DeviceSession>, UserStoreError>> + Send + '_>>;
}

/// Nome do navegador, a partir do agente.
///
/// A regra é a mesma do `shared/utils/user-agent.ts` do Nest: as duas APIs listam a
/// mesma linha com o mesmo rótulo, senão o contrato diverge.
#[must_use]
pub fn browser_of(user_agent: Option<&str>) -> String {
    let agente = user_agent.unwrap_or_default();

    let navegador = if agente.contains("Edg/") {
        "Edge"
    } else if agente.contains("OPR/") || agente.contains("Opera") {
        "Opera"
    } else if agente.contains("Firefox/") {
        "Firefox"
    } else if agente.contains("Chrome/") || agente.contains("Chromium/") {
        "Chrome"
    } else if agente.contains("Safari/") {
        "Safari"
    } else {
        "Desconhecido"
    };

    navegador.to_owned()
}

/// Nome do sistema, a partir do agente. Mesma regra do Nest.
#[must_use]
pub fn os_of(user_agent: Option<&str>) -> String {
    let agente = user_agent.unwrap_or_default();

    let sistema = if agente.contains("Windows") {
        "Windows"
    } else if agente.contains("Android") {
        "Android"
    } else if agente.contains("iPhone") || agente.contains("iPad") || agente.contains("iPod") {
        "iOS"
    } else if agente.contains("Mac OS X") || agente.contains("Macintosh") {
        "macOS"
    } else if agente.contains("Linux") {
        "Linux"
    } else {
        "Desconhecido"
    };

    sistema.to_owned()
}
