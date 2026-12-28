//! Refresh token: JWT com segredo próprio, guardado no banco só como hash.
//!
//! O Nest assina o refresh com `JWT_REFRESH_SECRET` (outro segredo, de propósito) e
//! grava `bcrypt(token)` na coluna `User.refreshToken`. Quem apresenta o token
//! precisa bater com o hash; se não bater, a sessão é derrubada — é a defesa contra
//! refresh roubado.

use jsonwebtoken::{Algorithm, DecodingKey, EncodingKey, Header, Validation};
use serde::{Deserialize, Serialize};
use time::{Duration, OffsetDateTime};

use crate::token::{TokenError, TokenSettings};

/// Validade padrão do refresh, a mesma de `JWT_REFRESH_EXPIRES_IN`.
pub const DEFAULT_TTL: Duration = Duration::days(7);

/// Conteúdo do refresh token.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct RefreshClaims {
    /// Id do usuário.
    pub sub: String,
    /// Identificador do token.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub jti: Option<String>,
    /// Emissor.
    pub iss: String,
    /// Público.
    pub aud: String,
    /// Expiração, em segundos desde a época.
    pub exp: i64,
}

/// Assinador e verificador do refresh token.
#[derive(Clone)]
pub struct RefreshTokens {
    settings: TokenSettings,
    encoding: EncodingKey,
    decoding: DecodingKey,
}

impl RefreshTokens {
    /// Prepara as chaves do refresh.
    ///
    /// # Errors
    ///
    /// Returns [`TokenError::WeakSecret`] when the secret is too short.
    pub fn new(settings: TokenSettings) -> Result<Self, TokenError> {
        let encoding = EncodingKey::from_secret(settings.secret().as_bytes())
            .map_err(|error| TokenError::Invalid(error.to_string()))?;
        let decoding = DecodingKey::from_secret(settings.secret().as_bytes())
            .map_err(|error| TokenError::Invalid(error.to_string()))?;

        Ok(Self {
            settings,
            encoding,
            decoding,
        })
    }

    /// Validade em uso.
    #[must_use]
    pub const fn ttl(&self) -> Duration {
        self.settings.ttl()
    }

    /// Assina o refresh de uma sessão.
    ///
    /// # Errors
    ///
    /// Returns [`TokenError::Invalid`] when the claims cannot be serialized.
    pub fn sign(
        &self,
        user_id: &str,
        jti: &str,
        now: OffsetDateTime,
    ) -> Result<String, TokenError> {
        let claims = RefreshClaims {
            sub: user_id.to_owned(),
            jti: Some(jti.to_owned()),
            iss: self.settings.issuer().to_owned(),
            aud: self.settings.audience().to_owned(),
            exp: (now + self.settings.ttl()).unix_timestamp(),
        };

        jsonwebtoken::encode(&Header::new(Algorithm::HS256), &claims, &self.encoding)
            .map_err(|error| TokenError::Invalid(error.to_string()))
    }

    /// Confere assinatura, emissor, público e validade.
    ///
    /// # Errors
    ///
    /// Returns [`TokenError::Expired`] past `exp` and [`TokenError::Invalid`] otherwise.
    pub fn verify(&self, token: &str, now: OffsetDateTime) -> Result<RefreshClaims, TokenError> {
        let mut validation = Validation::new(Algorithm::HS256);
        validation.set_audience(&[self.settings.audience()]);
        validation.set_issuer(&[self.settings.issuer()]);
        validation.set_required_spec_claims(&["exp", "iss", "aud", "sub"]);
        validation.leeway = 0;

        let decoded = jsonwebtoken::decode::<RefreshClaims>(token, &self.decoding, &validation)
            .map_err(|error| match error.kind() {
                jsonwebtoken::errors::ErrorKind::ExpiredSignature => TokenError::Expired,
                other => TokenError::Invalid(format!("{other:?}")),
            })?;

        if decoded.claims.exp <= now.unix_timestamp() {
            return Err(TokenError::Expired);
        }

        Ok(decoded.claims)
    }
}
