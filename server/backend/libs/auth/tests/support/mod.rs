//! Repositório de mentira, com estado: os testes de sessão precisam ver o efeito.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic, dead_code)]

use std::future::Future;
use std::pin::Pin;
use std::sync::{Arc, Mutex};

use monitorboard_domain::{
    Account, AccountStatus, AuditEntry, Invite, NewUser, RoleName, User, UserProfile,
    UserRepository, UserStoreError,
};
use time::OffsetDateTime;

type Resposta<T> = Pin<Box<dyn Future<Output = Result<T, UserStoreError>> + Send>>;

/// Estado observável depois da chamada.
#[derive(Debug, Default)]
pub struct Estado {
    /// Contas, na ordem em que foram criadas.
    pub contas: Vec<Account>,
    /// Linhas de auditoria gravadas.
    pub auditoria: Vec<AuditEntry>,
    /// Quantas vezes o refresh foi zerado.
    pub refresh_zerado: usize,
    /// Convites que o teste plantou.
    pub convites: Vec<Invite>,
    /// Contas que o registro pediu para criar.
    pub criadas: Vec<NewUser>,
}

/// Repositório de mentira.
#[derive(Clone)]
pub struct Contas {
    estado: Arc<Mutex<Estado>>,
    falhar: bool,
}

impl Contas {
    /// Com as contas do teste.
    #[must_use]
    pub fn com(contas: Vec<Account>) -> Self {
        Self {
            estado: Arc::new(Mutex::new(Estado {
                contas,
                ..Estado::default()
            })),
            falhar: false,
        }
    }

    /// Igual, mas toda leitura devolve indisponibilidade.
    #[must_use]
    pub fn indisponivel() -> Self {
        Self {
            estado: Arc::new(Mutex::new(Estado::default())),
            falhar: true,
        }
    }

    /// Roda um fecho sobre o estado atual.
    pub fn ver<T>(&self, ler: impl FnOnce(&Estado) -> T) -> T {
        let estado = self.estado.lock().unwrap();
        ler(&estado)
    }

    /// Troca o estado da conta, como a suspensão pela administração faria.
    pub fn definir_status(&self, id: &str, status: AccountStatus) {
        let mut estado = self.estado.lock().unwrap();

        if let Some(conta) = estado.contas.iter_mut().find(|conta| conta.user.id == id) {
            conta.user.account_status = status;
        }
    }

    /// A conta pelo id, do jeito que o banco devolveria agora.
    pub fn conta(&self, id: &str) -> Account {
        self.ver(|estado| {
            estado
                .contas
                .iter()
                .find(|c| c.user.id == id)
                .cloned()
                .unwrap()
        })
    }
}

impl UserRepository for Contas {
    fn find_by_email(&self, email: &str) -> Resposta<Option<Account>> {
        let email = email.to_owned();
        let estado = Arc::clone(&self.estado);
        let falhar = self.falhar;

        Box::pin(async move {
            if falhar {
                return Err(UserStoreError::Unavailable("caiu".to_owned()));
            }
            let guarda = estado.lock().unwrap();
            Ok(guarda
                .contas
                .iter()
                .find(|c| c.user.email == email)
                .cloned())
        })
    }

    fn find_by_id(&self, id: &str) -> Resposta<Option<Account>> {
        let id = id.to_owned();
        let estado = Arc::clone(&self.estado);
        let falhar = self.falhar;

        Box::pin(async move {
            if falhar {
                return Err(UserStoreError::Unavailable("caiu".to_owned()));
            }
            let guarda = estado.lock().unwrap();
            Ok(guarda.contas.iter().find(|c| c.user.id == id).cloned())
        })
    }

    fn store_refresh_token(
        &self,
        user_id: &str,
        token: &str,
        expires_at: Option<OffsetDateTime>,
    ) -> Resposta<()> {
        let user_id = user_id.to_owned();
        let token = token.to_owned();
        let estado = Arc::clone(&self.estado);

        Box::pin(async move {
            let mut guarda = estado.lock().unwrap();
            if let Some(conta) = guarda.contas.iter_mut().find(|c| c.user.id == user_id) {
                conta.refresh_token = Some(token);
                conta.refresh_token_exp = expires_at;
            }
            Ok(())
        })
    }

    fn clear_refresh_token(&self, user_id: &str) -> Resposta<()> {
        let user_id = user_id.to_owned();
        let estado = Arc::clone(&self.estado);

        Box::pin(async move {
            let mut guarda = estado.lock().unwrap();
            guarda.refresh_zerado += 1;
            if let Some(conta) = guarda.contas.iter_mut().find(|c| c.user.id == user_id) {
                conta.refresh_token = None;
                conta.refresh_token_exp = None;
            }
            Ok(())
        })
    }

    fn count_active_owners(&self) -> Resposta<i64> {
        Box::pin(async { Ok(1) })
    }

    fn find_sessions(
        &self,
        user_id: &str,
    ) -> Pin<
        Box<
            dyn Future<
                    Output = Result<
                        Option<(
                            monitorboard_domain::CurrentSession,
                            Vec<monitorboard_domain::LoginHistoryEntry>,
                        )>,
                        UserStoreError,
                    >,
                > + Send
                + '_,
        >,
    > {
        let user_id = user_id.to_owned();
        let estado = Arc::clone(&self.estado);

        Box::pin(async move {
            let guarda = estado.lock().unwrap();
            let Some(conta) = guarda.contas.iter().find(|c| c.user.id == user_id) else {
                return Ok(None);
            };

            let expira = conta.refresh_token_exp;
            let agora = OffsetDateTime::now_utc();

            Ok(Some((
                monitorboard_domain::CurrentSession {
                    ip_address: Some("203.0.113.9".to_owned()),
                    last_seen_at: Some(agora),
                    expires_at: expira,
                    is_active: expira.is_some_and(|quando| agora < quando),
                },
                vec![monitorboard_domain::LoginHistoryEntry {
                    id: "audit-1".to_owned(),
                    ip_address: Some("203.0.113.9".to_owned()),
                    user_agent: None,
                    created_at: Some(agora),
                    failed: false,
                }],
            )))
        })
    }

    fn set_two_factor(&self, user_id: &str, secret: Option<&str>, enabled: bool) -> Resposta<()> {
        let user_id = user_id.to_owned();
        let secret = secret.map(str::to_owned);
        let estado = Arc::clone(&self.estado);

        Box::pin(async move {
            let mut guarda = estado.lock().unwrap();
            if let Some(conta) = guarda.contas.iter_mut().find(|c| c.user.id == user_id) {
                conta.two_factor_secret = secret;
                conta.two_factor_enabled = enabled;
            }
            Ok(())
        })
    }

    fn find_profile(&self, user_id: &str) -> Resposta<Option<UserProfile>> {
        let user_id = user_id.to_owned();
        let estado = Arc::clone(&self.estado);

        Box::pin(async move {
            let guarda = estado.lock().unwrap();
            Ok(guarda
                .contas
                .iter()
                .find(|c| c.user.id == user_id)
                .map(|c| UserProfile {
                    id: c.user.id.clone(),
                    email: c.user.email.clone(),
                    name: c.user.name.clone(),
                    initials: c.user.initials.clone(),
                    dept: c.user.dept.clone(),
                    role: c.user.role,
                    status: "online".to_owned(),
                    avatar_gradient: c.user.avatar_gradient.clone(),
                    avatar_url: c.user.avatar_url.clone(),
                    two_factor_enabled: c.two_factor_enabled,
                    email_verified: true,
                    last_login_at: None,
                    created_at: None,
                }))
        })
    }

    fn set_password(&self, user_id: &str, password_hash: &str) -> Resposta<()> {
        let user_id = user_id.to_owned();
        let password_hash = password_hash.to_owned();
        let estado = Arc::clone(&self.estado);

        Box::pin(async move {
            let mut guarda = estado.lock().unwrap();
            if let Some(conta) = guarda.contas.iter_mut().find(|c| c.user.id == user_id) {
                conta.password_hash = password_hash;
                conta.refresh_token = None;
                conta.refresh_token_exp = None;
            }
            Ok(())
        })
    }

    fn record_login(
        &self,
        user_id: &str,
        refresh_hash: &str,
        refresh_expires_at: OffsetDateTime,
        _ip: Option<&str>,
    ) -> Resposta<Option<String>> {
        let user_id = user_id.to_owned();
        let refresh_hash = refresh_hash.to_owned();
        let estado = Arc::clone(&self.estado);

        Box::pin(async move {
            let mut guarda = estado.lock().unwrap();
            if let Some(conta) = guarda.contas.iter_mut().find(|c| c.user.id == user_id) {
                conta.refresh_token = Some(refresh_hash);
                conta.refresh_token_exp = Some(refresh_expires_at);
            }
            Ok(None)
        })
    }

    fn record_failed_login(
        &self,
        user_id: &str,
        now: OffsetDateTime,
        _ip: Option<&str>,
        lockout_minutes: i64,
    ) -> Resposta<()> {
        let user_id = user_id.to_owned();
        let estado = Arc::clone(&self.estado);

        Box::pin(async move {
            let mut guarda = estado.lock().unwrap();
            if let Some(conta) = guarda.contas.iter_mut().find(|c| c.user.id == user_id) {
                conta.failed_login_count += 1;
                conta.failed_login_reset_at = Some(now + time::Duration::minutes(lockout_minutes));
            }
            Ok(())
        })
    }

    fn reset_failed_attempts(&self, user_id: &str) -> Resposta<()> {
        let user_id = user_id.to_owned();
        let estado = Arc::clone(&self.estado);

        Box::pin(async move {
            let mut guarda = estado.lock().unwrap();
            if let Some(conta) = guarda.contas.iter_mut().find(|c| c.user.id == user_id) {
                conta.failed_login_count = 0;
                conta.failed_login_reset_at = None;
            }
            Ok(())
        })
    }

    fn end_session(&self, user_id: &str) -> Resposta<()> {
        let user_id = user_id.to_owned();
        let estado = Arc::clone(&self.estado);

        Box::pin(async move {
            let mut guarda = estado.lock().unwrap();
            if let Some(conta) = guarda.contas.iter_mut().find(|c| c.user.id == user_id) {
                conta.refresh_token = None;
                conta.refresh_token_exp = None;
            }
            Ok(())
        })
    }

    fn audit(&self, entry: AuditEntry) -> Resposta<()> {
        let estado = Arc::clone(&self.estado);

        Box::pin(async move {
            estado.lock().unwrap().auditoria.push(entry);
            Ok(())
        })
    }

    fn delete_own_account(
        &self,
        user_id: &str,
        now: OffsetDateTime,
        _ip: Option<&str>,
    ) -> Resposta<()> {
        let user_id = user_id.to_owned();
        let estado = Arc::clone(&self.estado);

        Box::pin(async move {
            let mut guarda = estado.lock().unwrap();
            if let Some(conta) = guarda.contas.iter_mut().find(|c| c.user.id == user_id) {
                conta.user.account_status = AccountStatus::Deleted;
                conta.user.deleted_at = Some(now);
                conta.refresh_token = None;
            }
            Ok(())
        })
    }

    fn find_invite(&self, code: &str) -> Resposta<Option<Invite>> {
        let code = code.to_owned();
        let estado = Arc::clone(&self.estado);

        Box::pin(async move {
            let guarda = estado.lock().unwrap();

            Ok(guarda
                .convites
                .iter()
                .find(|convite| convite.code == code)
                .cloned())
        })
    }

    fn consume_invite(&self, code: &str, _user_id: &str) -> Resposta<()> {
        let code = code.to_owned();
        let estado = Arc::clone(&self.estado);

        Box::pin(async move {
            let mut guarda = estado.lock().unwrap();
            if let Some(convite) = guarda
                .convites
                .iter_mut()
                .find(|convite| convite.code == code)
            {
                convite.used_at = Some(OffsetDateTime::now_utc());
            }

            Ok(())
        })
    }

    fn create_user(&self, draft: NewUser) -> Resposta<()> {
        let estado = Arc::clone(&self.estado);

        Box::pin(async move {
            estado.lock().unwrap().criadas.push(draft);

            Ok(())
        })
    }
}

/// Conta de teste com senha já hasheada.
#[must_use]
pub fn conta(id: &str, role: RoleName, status: AccountStatus, senha_hash: &str) -> Account {
    Account {
        user: User {
            id: id.to_owned(),
            email: format!("{id}@teste.local"),
            name: "Ana".to_owned(),
            initials: "A".to_owned(),
            dept: "Engenharia".to_owned(),
            avatar_gradient: "linear-gradient(135deg,#0071e3,#5856d6)".to_owned(),
            avatar_url: None,
            role,
            account_status: status,
            deleted_at: None,
        },
        password_hash: senha_hash.to_owned(),
        refresh_token: None,
        refresh_token_exp: None,
        failed_login_count: 0,
        failed_login_reset_at: None,
        two_factor_enabled: false,
        two_factor_secret: None,
        last_login_ip: None,
    }
}
