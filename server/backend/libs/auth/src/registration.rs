//! Registro em duas etapas: o `register` e o `verifyRegister` do `AuthService`.
//!
//! A etapa 1 não grava nada no banco: valida o convite, confere se o e-mail está
//! livre, guarda o hash da senha e o hash do código dentro de um `pendingToken` de
//! 10 minutos, e devolve o código em claro para o chamador mandar por e-mail. A
//! etapa 2 confere o token e o código, revalida e-mail e convite (os 10 minutos
//! abrem espaço para outra pessoa usar o mesmo convite), cria a conta `pending` e
//! marca o convite como usado. É a mesma ordem e as mesmas mensagens do Nest.

use monitorboard_domain::{AuditEntry, Invite, NewUser, UserStoreError};
use time::{Duration, OffsetDateTime};
use uuid::Uuid;

use crate::login::SessionService;
use crate::password;
use crate::token::{PENDING_SUBJECT, PendingClaims, TokenError};
use secrecy::SecretString;

/// Validade do `pendingToken`, o mesmo `PENDING_REG_TTL` do Nest.
pub const PENDING_TTL: Duration = Duration::minutes(10);

/// Custo do hash do código de verificação, o `10` que o Nest passa nesse caso.
pub const CODE_COST: u32 = 10;

/// Falha no registro, com a mensagem que o Nest responde no mesmo caso.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum RegistrationError {
    /// Convite que não existe.
    #[error("Código de convite inválido")]
    InvalidInvite,
    /// Convite já usado.
    #[error("Código de convite já utilizado")]
    InviteUsed,
    /// Convite revogado.
    #[error("Código de convite revogado")]
    InviteRevoked,
    /// Convite vencido.
    #[error("Código de convite expirado")]
    InviteExpired,
    /// E-mail já cadastrado.
    #[error("Email já cadastrado")]
    EmailTaken,
    /// Senha fora da regra.
    #[error("{0}")]
    WeakPassword(&'static str),
    /// `pendingToken` vencido ou inválido.
    #[error("Token expirado ou inválido. Refaça o cadastro.")]
    InvalidPendingToken,
    /// Código de seis dígitos errado.
    #[error("Código de verificação incorreto.")]
    WrongCode,
    /// O banco não respondeu.
    #[error("banco indisponivel: {0}")]
    Store(String),
}

impl From<UserStoreError> for RegistrationError {
    fn from(error: UserStoreError) -> Self {
        Self::Store(error.to_string())
    }
}

impl From<TokenError> for RegistrationError {
    fn from(_error: TokenError) -> Self {
        Self::InvalidPendingToken
    }
}

/// O que a etapa 1 devolve: o token da etapa 2 e o código a enviar por e-mail.
#[derive(Debug, Clone)]
pub struct PendingRegistration {
    /// Token que o cliente manda de volta na etapa 2.
    pub pending_token: String,
    /// Código de seis dígitos, em claro, só para o envio.
    pub code: String,
    /// E-mail de destino.
    pub email: String,
    /// Nome exibido, já sem espaços nas pontas.
    pub name: String,
}

/// A conta que a etapa 2 criou.
#[derive(Debug, Clone)]
pub struct Registered {
    /// Id da conta nova.
    pub id: String,
    /// E-mail confirmado.
    pub email: String,
    /// Nome exibido.
    pub name: String,
}

impl SessionService {
    /// Etapa 1: valida convite e e-mail, e devolve o código que vai por e-mail.
    ///
    /// `master` é o `COMPANY_INVITE_CODE` do ambiente: quando confere, dispensa convite
    /// gravado no banco, como no Nest.
    ///
    /// # Errors
    ///
    /// Returns [`RegistrationError`] with the message the Nest answers for the same case.
    pub async fn register(
        &self,
        email: &str,
        name: &str,
        password: &str,
        invite_code: &str,
        master: Option<&str>,
        now: OffsetDateTime,
    ) -> Result<PendingRegistration, RegistrationError> {
        let code = invite_code.to_uppercase();
        let is_master = master.is_some_and(|master| master.trim().to_uppercase() == code);

        if !is_master {
            self.usable_invite(&code, now).await?;
        }

        if self.users.find_by_email(email).await?.is_some() {
            return Err(RegistrationError::EmailTaken);
        }

        password::strong_password(password).map_err(RegistrationError::WeakPassword)?;

        let verification_code = six_digits();
        let name = name.trim();

        let password_hash = password::hash_password(SecretString::from(password.to_owned()))
            .await
            .map_err(|error| RegistrationError::Store(error.to_string()))?;
        let code_hash = password::hash(SecretString::from(verification_code.clone()), CODE_COST)
            .await
            .map_err(|error| RegistrationError::Store(error.to_string()))?;

        let pending_token = self.tokens.sign_pending(
            PendingClaims {
                sub: PENDING_SUBJECT.to_owned(),
                email: email.to_owned(),
                name: name.to_owned(),
                password_hash,
                invite_code: code,
                code: code_hash,
                iss: String::new(),
                aud: String::new(),
                exp: 0,
            },
            PENDING_TTL,
            now,
        )?;

        Ok(PendingRegistration {
            pending_token,
            code: verification_code,
            email: email.to_owned(),
            name: name.to_owned(),
        })
    }

    /// Etapa 2: confere o código e cria a conta `pending`, com o e-mail confirmado.
    ///
    /// # Errors
    ///
    /// Returns [`RegistrationError`] with the message the Nest answers for the same case.
    pub async fn verify_registration(
        &self,
        pending_token: &str,
        code: &str,
        master: Option<&str>,
        ip: Option<&str>,
        now: OffsetDateTime,
    ) -> Result<Registered, RegistrationError> {
        let claims = self.tokens.verify_pending(pending_token, now)?;

        if !password::verify(SecretString::from(code.to_owned()), claims.code.clone()).await {
            self.users
                .audit(AuditEntry {
                    user_id: None,
                    action: "register",
                    resource: "auth",
                    resource_id: None,
                    ip: ip.map(str::to_owned),
                    metadata: Some(serde_json::json!({
                        "failed": true,
                        "reason": "invalid_verification_code",
                        "email": claims.email,
                    })),
                })
                .await?;

            return Err(RegistrationError::WrongCode);
        }

        if self.users.find_by_email(&claims.email).await?.is_some() {
            return Err(RegistrationError::EmailTaken);
        }

        let is_master =
            master.is_some_and(|master| master.trim().to_uppercase() == claims.invite_code);
        let invite = if is_master {
            None
        } else {
            Some(self.usable_invite(&claims.invite_code, now).await?)
        };

        let id = Uuid::now_v7().to_string();
        let initials = initials(&claims.name);
        let avatar_gradient = avatar_gradient();

        self.users
            .create_user(NewUser {
                id: id.clone(),
                email: claims.email.clone(),
                password_hash: claims.password_hash,
                name: claims.name.clone(),
                initials,
                avatar_gradient,
            })
            .await?;

        if invite.is_some() {
            self.users.consume_invite(&claims.invite_code, &id).await?;
        }

        self.users
            .audit(AuditEntry {
                user_id: Some(id.clone()),
                action: "register",
                resource: "auth",
                resource_id: None,
                ip: ip.map(str::to_owned),
                metadata: None,
            })
            .await?;

        Ok(Registered {
            id,
            email: claims.email,
            name: claims.name,
        })
    }

    /// O convite do código, recusado com a mensagem certa quando não serve.
    async fn usable_invite(
        &self,
        code: &str,
        now: OffsetDateTime,
    ) -> Result<Invite, RegistrationError> {
        let invite = self
            .users
            .find_invite(code)
            .await?
            .ok_or(RegistrationError::InvalidInvite)?;

        if invite.used_at.is_some() {
            return Err(RegistrationError::InviteUsed);
        }
        if invite.revoked_at.is_some() {
            return Err(RegistrationError::InviteRevoked);
        }
        if !invite.is_usable(now) {
            return Err(RegistrationError::InviteExpired);
        }

        Ok(invite)
    }
}

/// Código de seis dígitos, como o `Math.random` do Nest sorteia.
///
/// O sorteio vem de um UUID v4 (`getrandom`). Os bytes 6 e 8 do v4 são versão e
/// variante, então o código usa os quatro primeiros e ignora os fixos; o v7 não
/// serve aqui porque começa pelo relógio, e dois cadastros no mesmo segundo
/// receberiam o mesmo código.
fn six_digits() -> String {
    let bytes = Uuid::new_v4().into_bytes();
    let sorteio = u32::from_be_bytes([bytes[0], bytes[1], bytes[2], bytes[3]]);

    format!("{:06}", 100_000 + sorteio % 900_000)
}

/// Iniciais do avatar: a primeira e a última parte do nome, como no Nest.
fn initials(name: &str) -> String {
    let parts: Vec<&str> = name.split_whitespace().collect();

    if parts.len() >= 2 {
        let primeira = parts.first().and_then(|parte| parte.chars().next());
        let ultima = parts.last().and_then(|parte| parte.chars().next());

        if let (Some(primeira), Some(ultima)) = (primeira, ultima) {
            return format!("{primeira}{ultima}").to_uppercase();
        }
    }

    name.chars().take(2).collect::<String>().to_uppercase()
}

/// Um dos cinco gradientes que o Nest sorteia.
fn avatar_gradient() -> String {
    const GRADIENTES: [&str; 5] = [
        "linear-gradient(135deg,#0071e3,#5856d6)",
        "linear-gradient(135deg,#28cd41,#0071e3)",
        "linear-gradient(135deg,#af52de,#5856d6)",
        "linear-gradient(135deg,#ff9500,#ff3b30)",
        "linear-gradient(135deg,#32ade6,#28cd41)",
    ];

    let bytes = Uuid::new_v4().into_bytes();
    let escolha = usize::from(bytes[9]) % GRADIENTES.len();

    GRADIENTES[escolha].to_owned()
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::{avatar_gradient, initials, six_digits};

    #[test]
    fn initials_use_the_first_and_last_name() {
        assert_eq!(initials("Carlos Abucci"), "CA");
        assert_eq!(initials("Ana Paula Souza"), "AS");
        assert_eq!(initials("Carlos"), "CA");
        assert_eq!(initials("ab"), "AB");
    }

    #[test]
    fn the_code_has_six_digits_and_never_starts_with_zero() {
        for _ in 0..50 {
            let code = six_digits();

            assert_eq!(code.len(), 6);
            assert!(code.chars().all(|digito| digito.is_ascii_digit()));
            assert!(!code.starts_with('0'));
        }
    }

    #[test]
    fn the_gradient_is_one_of_the_five_the_nest_uses() {
        for _ in 0..20 {
            assert!(avatar_gradient().starts_with("linear-gradient(135deg,#"));
        }
    }
}
