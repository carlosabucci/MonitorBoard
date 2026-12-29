//! Redefinição de senha: o token que o e-mail carrega e a troca da senha.
//!
//! O token é opaco para o domínio (um uuid em texto) e mora na própria linha da
//! conta, como no `User.passwordResetToken` do Prisma. A porta existe separada do
//! [`crate::UserRepository`] porque só o fluxo de redefinição precisa dela: os
//! outros módulos seguem sem saber que ela existe.

use std::future::Future;
use std::pin::Pin;

use time::OffsetDateTime;

use crate::{Account, UserStoreError};

/// O que o fluxo de redefinição precisa do banco.
pub trait PasswordResetRepository: Send + Sync {
    /// Guarda o token e o vencimento na conta.
    fn start(
        &self,
        user_id: &str,
        token: &str,
        expires_at: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>>;

    /// A conta cujo token é este e ainda não venceu.
    fn find_by_token(
        &self,
        token: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Account>, UserStoreError>> + Send + '_>>;

    /// Troca a senha, derruba a sessão aberta e apaga o token numa escrita só.
    fn reset_password(
        &self,
        user_id: &str,
        password_hash: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>>;
}
