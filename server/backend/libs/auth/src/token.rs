//! Assinatura e conferência do token de acesso (HS256).

use jsonwebtoken::{Algorithm, DecodingKey, EncodingKey, Header, Validation};
use time::{Duration, OffsetDateTime};
use uuid::Uuid;

use crate::claims::AccessClaims;

/// Menor segredo aceito, o mesmo mínimo que a validação de ambiente do Nest exige.
pub const MIN_SECRET_LEN: usize = 32;

/// Público fixo que o Nest grava em todo token.
pub const AUDIENCE: &str = "inserth-client";

/// Emissor usado quando `APP_NAME` não está definido, igual ao default do Nest.
pub const DEFAULT_ISSUER: &str = "Inserth";

/// Validade padrão do token de acesso, a mesma de `JWT_EXPIRES_IN`.
pub const DEFAULT_TTL: Duration = Duration::minutes(15);

/// O `sub` que o `pendingToken` do registro carrega.
pub const PENDING_SUBJECT: &str = "pending_registration";

/// Dados que o `pendingToken` leva da primeira para a segunda etapa do registro.
///
/// O Nest assina o mesmo conjunto: nada é gravado no banco antes do código conferir.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct PendingClaims {
    /// Sempre [`PENDING_SUBJECT`].
    pub sub: String,
    /// E-mail pedido.
    pub email: String,
    /// Nome exibido, já sem espaços nas pontas.
    pub name: String,
    /// Hash da senha, para não viajar em claro.
    #[serde(rename = "passwordHash")]
    pub password_hash: String,
    /// Convite que o pedido usou, para revalidar na etapa 2.
    #[serde(rename = "inviteCode")]
    pub invite_code: String,
    /// Hash do código de seis dígitos.
    pub code: String,
    /// Emissor.
    pub iss: String,
    /// Público.
    pub aud: String,
    /// Vencimento.
    pub exp: i64,
}

/// Falha ao assinar ou conferir um token.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum TokenError {
    /// O segredo é curto demais para assinar com segurança.
    #[error("JWT_SECRET precisa de pelo menos {MIN_SECRET_LEN} caracteres")]
    WeakSecret,
    /// O token expirou.
    #[error("token expirado")]
    Expired,
    /// O token é temporário de 2FA e não serve como acesso geral.
    #[error("Token temporário de 2FA não pode ser usado como acesso geral")]
    Temporary2fa,
    /// O token é válido, mas não é o desta rota.
    #[error("Token inválido para este endpoint")]
    NotTwoFactor,
    /// Assinatura, emissor, público ou claims não conferem.
    #[error("token inválido: {0}")]
    Invalid(String),
}

/// Como assinar e conferir: segredo, emissor, público e validade.
#[derive(Debug, Clone)]
pub struct TokenSettings {
    secret: String,
    issuer: String,
    audience: String,
    ttl: Duration,
}

impl TokenSettings {
    /// Monta a configuração e recusa segredo curto.
    ///
    /// # Errors
    ///
    /// Returns [`TokenError::WeakSecret`] when the secret has fewer than
    /// [`MIN_SECRET_LEN`] characters.
    pub fn new(
        secret: impl Into<String>,
        issuer: Option<String>,
        ttl: Option<Duration>,
    ) -> Result<Self, TokenError> {
        let secret = secret.into();
        if secret.len() < MIN_SECRET_LEN {
            return Err(TokenError::WeakSecret);
        }

        Ok(Self {
            secret,
            issuer: issuer.unwrap_or_else(|| DEFAULT_ISSUER.to_owned()),
            audience: AUDIENCE.to_owned(),
            ttl: ttl.unwrap_or(DEFAULT_TTL),
        })
    }

    /// Emissor que vai no token e é exigido na volta.
    #[must_use]
    pub fn issuer(&self) -> &str {
        &self.issuer
    }

    /// Público que vai no token e é exigido na volta.
    #[must_use]
    pub fn audience(&self) -> &str {
        &self.audience
    }

    /// Validade aplicada a um token novo.
    #[must_use]
    pub const fn ttl(&self) -> Duration {
        self.ttl
    }

    /// Segredo em uso, para quem precisa derivar outra chave do mesmo material.
    #[must_use]
    pub fn secret(&self) -> &str {
        &self.secret
    }
}

/// Assinador e verificador do token de acesso.
#[derive(Clone)]
pub struct AccessTokens {
    settings: TokenSettings,
    encoding: EncodingKey,
    decoding: DecodingKey,
}

impl AccessTokens {
    /// Prepara as chaves a partir da configuração.
    ///
    /// # Errors
    ///
    /// Returns [`TokenError::WeakSecret`] when the secret is too short.
    pub fn new(settings: TokenSettings) -> Result<Self, TokenError> {
        let encoding = EncodingKey::from_secret(settings.secret.as_bytes())
            .map_err(|error| TokenError::Invalid(error.to_string()))?;
        let decoding = DecodingKey::from_secret(settings.secret.as_bytes())
            .map_err(|error| TokenError::Invalid(error.to_string()))?;

        Ok(Self {
            settings,
            encoding,
            decoding,
        })
    }

    /// Configuração em uso.
    #[must_use]
    pub const fn settings(&self) -> &TokenSettings {
        &self.settings
    }

    /// Assina o token de acesso de um usuário, com `jti` novo e validade da configuração.
    ///
    /// # Errors
    ///
    /// Returns [`TokenError::Invalid`] when the claims cannot be serialized.
    pub fn sign(
        &self,
        user_id: &str,
        email: &str,
        role_name: &str,
        now: OffsetDateTime,
    ) -> Result<String, TokenError> {
        self.sign_with_session(user_id, email, role_name, &Uuid::now_v7().to_string(), now)
    }

    /// Assina o token de acesso com o id da sessão no `jti`.
    ///
    /// É ele que diz qual linha de `Session` é a atual: `GET /auth/sessions` marca
    /// essa e o logout por dispositivo não deixa encerrar a própria.
    ///
    /// # Errors
    ///
    /// Returns [`TokenError::Invalid`] when the claims cannot be serialized.
    pub fn sign_with_session(
        &self,
        user_id: &str,
        email: &str,
        role_name: &str,
        session_id: &str,
        now: OffsetDateTime,
    ) -> Result<String, TokenError> {
        let claims = AccessClaims {
            sub: user_id.to_owned(),
            email: email.to_owned(),
            role_name: role_name.to_owned(),
            iss: self.settings.issuer.clone(),
            aud: self.settings.audience.clone(),
            exp: (now + self.settings.ttl).unix_timestamp(),
            jti: Some(session_id.to_owned()),
            step: None,
        };

        jsonwebtoken::encode(&Header::new(Algorithm::HS256), &claims, &self.encoding)
            .map_err(|error| TokenError::Invalid(error.to_string()))
    }

    /// Assina o token temporário de 2FA: vale como prova da primeira etapa, não como sessão.
    ///
    /// # Errors
    ///
    /// Returns [`TokenError::Invalid`] when the claims cannot be serialized.
    pub fn sign_temporary(
        &self,
        user_id: &str,
        ttl: Duration,
        now: OffsetDateTime,
    ) -> Result<String, TokenError> {
        let claims = AccessClaims {
            sub: user_id.to_owned(),
            email: String::new(),
            role_name: String::new(),
            iss: self.settings.issuer.clone(),
            aud: self.settings.audience.clone(),
            exp: (now + ttl).unix_timestamp(),
            jti: Some(Uuid::now_v7().to_string()),
            step: Some(crate::claims::STEP_2FA.to_owned()),
        };

        jsonwebtoken::encode(&Header::new(Algorithm::HS256), &claims, &self.encoding)
            .map_err(|error| TokenError::Invalid(error.to_string()))
    }

    /// Assina o `pendingToken` do registro, válido pelo tempo pedido.
    ///
    /// # Errors
    ///
    /// Returns [`TokenError::Invalid`] when the claims cannot be serialized.
    pub fn sign_pending(
        &self,
        claims: PendingClaims,
        ttl: Duration,
        now: OffsetDateTime,
    ) -> Result<String, TokenError> {
        let claims = PendingClaims {
            iss: self.settings.issuer.clone(),
            aud: self.settings.audience.clone(),
            exp: (now + ttl).unix_timestamp(),
            ..claims
        };

        jsonwebtoken::encode(&Header::new(Algorithm::HS256), &claims, &self.encoding)
            .map_err(|error| TokenError::Invalid(error.to_string()))
    }

    /// Confere o `pendingToken` do registro: assinatura, emissor, público e validade.
    ///
    /// # Errors
    ///
    /// Returns [`TokenError::Expired`] past `exp` and [`TokenError::Invalid`] for anything
    /// else, including a token signed for another subject.
    pub fn verify_pending(
        &self,
        token: &str,
        now: OffsetDateTime,
    ) -> Result<PendingClaims, TokenError> {
        let mut validation = Validation::new(Algorithm::HS256);
        validation.set_audience(&[self.settings.audience.as_str()]);
        validation.set_issuer(&[self.settings.issuer.as_str()]);
        validation.set_required_spec_claims(&["exp", "iss", "aud", "sub"]);
        validation.leeway = 0;

        let decoded = jsonwebtoken::decode::<PendingClaims>(token, &self.decoding, &validation)
            .map_err(|error| match error.kind() {
                jsonwebtoken::errors::ErrorKind::ExpiredSignature => TokenError::Expired,
                other => TokenError::Invalid(format!("{other:?}")),
            })?;

        if decoded.claims.sub != PENDING_SUBJECT {
            return Err(TokenError::Invalid("nao e token de registro".to_owned()));
        }

        if decoded.claims.exp <= now.unix_timestamp() {
            return Err(TokenError::Expired);
        }

        Ok(decoded.claims)
    }

    /// Confere um token temporário de 2FA: só ele serve, e só na etapa de verificação.
    ///
    /// # Errors
    ///
    /// Returns [`TokenError::Expired`] past `exp`, and [`TokenError::Invalid`] for a token
    /// that is not a 2FA step token.
    pub fn verify_temporary(
        &self,
        token: &str,
        now: OffsetDateTime,
    ) -> Result<AccessClaims, TokenError> {
        let mut validation = Validation::new(Algorithm::HS256);
        validation.set_audience(&[self.settings.audience.as_str()]);
        validation.set_issuer(&[self.settings.issuer.as_str()]);
        validation.set_required_spec_claims(&["exp", "iss", "aud", "sub"]);
        validation.leeway = 0;

        let decoded = jsonwebtoken::decode::<AccessClaims>(token, &self.decoding, &validation)
            .map_err(|error| match error.kind() {
                jsonwebtoken::errors::ErrorKind::ExpiredSignature => TokenError::Expired,
                other => TokenError::Invalid(format!("{other:?}")),
            })?;

        if !decoded.claims.is_temporary_2fa() {
            return Err(TokenError::NotTwoFactor);
        }

        if decoded.claims.exp <= now.unix_timestamp() {
            return Err(TokenError::Expired);
        }

        Ok(decoded.claims)
    }

    /// Confere assinatura, emissor, público, validade e recusa token temporário de 2FA.
    ///
    /// # Errors
    ///
    /// Returns [`TokenError::Expired`] for a token past its `exp`,
    /// [`TokenError::Temporary2fa`] for a login-step token, and
    /// [`TokenError::Invalid`] for anything else.
    pub fn verify(&self, token: &str, now: OffsetDateTime) -> Result<AccessClaims, TokenError> {
        let mut validation = Validation::new(Algorithm::HS256);
        validation.set_audience(&[self.settings.audience.as_str()]);
        validation.set_issuer(&[self.settings.issuer.as_str()]);
        validation.set_required_spec_claims(&["exp", "iss", "aud", "sub"]);
        validation.leeway = 0;

        let decoded = jsonwebtoken::decode::<AccessClaims>(token, &self.decoding, &validation)
            .map_err(|error| match error.kind() {
                jsonwebtoken::errors::ErrorKind::ExpiredSignature => TokenError::Expired,
                other => TokenError::Invalid(format!("{other:?}")),
            })?;

        if decoded.claims.is_temporary_2fa() {
            return Err(TokenError::Temporary2fa);
        }

        // O `exp` já foi conferido pelo `jsonwebtoken`; a checagem com o relógio do
        // processo existe para o teste poder passar um instante e para o leeway ser 0.
        if decoded.claims.exp <= now.unix_timestamp() {
            return Err(TokenError::Expired);
        }

        Ok(decoded.claims)
    }
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use time::{Duration, OffsetDateTime};

    use super::{AccessTokens, TokenError, TokenSettings};
    use crate::claims::AccessClaims;

    fn tokens() -> AccessTokens {
        let settings = TokenSettings::new(
            "segredo-de-teste-com-mais-de-32-caracteres",
            Some("MonitorBoard".to_owned()),
            Some(Duration::minutes(15)),
        )
        .unwrap();

        AccessTokens::new(settings).unwrap()
    }

    fn agora() -> OffsetDateTime {
        OffsetDateTime::from_unix_timestamp(1_800_000_000).unwrap()
    }

    #[test]
    fn a_token_with_only_sub_is_accepted_like_the_nest_accepts_it() {
        let tokens = tokens();
        let agora = agora();
        let claims = serde_json::json!({
            "sub": "u1",
            "iss": "MonitorBoard",
            "aud": crate::token::AUDIENCE,
            "exp": (agora + Duration::minutes(5)).unix_timestamp(),
        });

        let token = jsonwebtoken::encode(
            &jsonwebtoken::Header::new(jsonwebtoken::Algorithm::HS256),
            &claims,
            &jsonwebtoken::EncodingKey::from_secret(
                "segredo-de-teste-com-mais-de-32-caracteres".as_bytes(),
            )
            .unwrap(),
        )
        .unwrap();

        let verificado = tokens.verify(&token, agora).unwrap();

        assert_eq!(verificado.sub, "u1");
        assert_eq!(verificado.email, "");
        assert_eq!(verificado.role_name, "");
    }

    #[test]
    fn a_token_round_trips_with_the_nest_claims() {
        let tokens = tokens();
        let token = tokens
            .sign("u1", "ana@teste.local", "employee", agora())
            .unwrap();

        let claims = tokens.verify(&token, agora()).unwrap();

        assert_eq!(claims.sub, "u1");
        assert_eq!(claims.email, "ana@teste.local");
        assert_eq!(claims.role_name, "employee");
        assert_eq!(claims.iss, "MonitorBoard");
        assert_eq!(claims.aud, "inserth-client");
        assert_eq!(
            claims.exp,
            (agora() + Duration::minutes(15)).unix_timestamp()
        );
        assert!(
            claims.jti.is_some(),
            "todo token leva jti, como o uuidv4 do Nest"
        );
        assert!(claims.step.is_none());
    }

    #[test]
    fn the_serialized_names_are_the_ones_the_nest_reads() {
        let tokens = tokens();
        let token = tokens
            .sign("u1", "ana@teste.local", "employee", agora())
            .unwrap();
        assert_eq!(
            jsonwebtoken::decode_header(&token).unwrap().alg,
            jsonwebtoken::Algorithm::HS256
        );

        let payload = token.split('.').nth(1).unwrap();
        let value: serde_json::Value = serde_json::from_slice(&base64_url(payload)).unwrap();
        assert_eq!(value["roleName"], "employee");
        assert_eq!(value["sub"], "u1");
        assert_eq!(value["iss"], "MonitorBoard");
        assert_eq!(value["aud"], "inserth-client");
        assert!(value.get("role_name").is_none(), "camelCase, como o Nest");
    }

    fn base64_url(payload: &str) -> Vec<u8> {
        // Sem dependência de base64: decodifica à mão o alfabeto url-safe.
        const ALPHABET: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
        let mut bits = 0_u32;
        let mut count = 0_u32;
        let mut out = Vec::new();

        for byte in payload.bytes() {
            let value = u32::try_from(ALPHABET.iter().position(|c| *c == byte).unwrap()).unwrap();
            bits = ((bits << 6) | value) & 0x00ff_ffff;
            count += 6;
            if count >= 8 {
                count -= 8;
                let octeto = (bits >> count) & 0xff;
                out.push(u8::try_from(octeto).unwrap());
            }
        }

        out
    }

    #[test]
    fn an_expired_token_is_refused() {
        let tokens = tokens();
        let token = tokens
            .sign("u1", "ana@teste.local", "employee", agora())
            .unwrap();

        let depois = agora() + Duration::minutes(16);
        assert_eq!(tokens.verify(&token, depois), Err(TokenError::Expired));
    }

    #[test]
    fn a_token_from_another_issuer_is_refused() {
        let outro = AccessTokens::new(
            TokenSettings::new(
                "segredo-de-teste-com-mais-de-32-caracteres",
                Some("OutraEmpresa".to_owned()),
                None,
            )
            .unwrap(),
        )
        .unwrap();
        let token = outro
            .sign("u1", "ana@teste.local", "employee", agora())
            .unwrap();

        let erro = tokens().verify(&token, agora()).unwrap_err();
        assert!(matches!(erro, TokenError::Invalid(_)), "{erro:?}");
    }

    #[test]
    fn a_token_signed_with_another_secret_is_refused() {
        let outro = AccessTokens::new(
            TokenSettings::new("outro-segredo-com-mais-de-32-caracteres!!", None, None).unwrap(),
        )
        .unwrap();
        let token = outro
            .sign("u1", "ana@teste.local", "employee", agora())
            .unwrap();

        let erro = tokens().verify(&token, agora()).unwrap_err();
        assert!(matches!(erro, TokenError::Invalid(_)), "{erro:?}");
    }

    #[test]
    fn a_temporary_2fa_token_is_not_a_session() {
        let tokens = tokens();
        let claims = AccessClaims {
            sub: "u1".to_owned(),
            email: "ana@teste.local".to_owned(),
            role_name: "employee".to_owned(),
            iss: tokens.settings().issuer().to_owned(),
            aud: tokens.settings().audience().to_owned(),
            exp: (agora() + Duration::minutes(5)).unix_timestamp(),
            jti: None,
            step: Some("2fa".to_owned()),
        };
        let token = jsonwebtoken::encode(
            &jsonwebtoken::Header::new(jsonwebtoken::Algorithm::HS256),
            &claims,
            &jsonwebtoken::EncodingKey::from_secret(b"segredo-de-teste-com-mais-de-32-caracteres")
                .unwrap(),
        )
        .unwrap();

        assert_eq!(
            tokens.verify(&token, agora()),
            Err(TokenError::Temporary2fa)
        );
    }

    #[test]
    fn a_short_secret_is_refused_at_boot() {
        assert_eq!(
            TokenSettings::new("curto", None, None).unwrap_err(),
            TokenError::WeakSecret
        );
    }

    #[test]
    fn the_defaults_are_the_ones_the_nest_uses() {
        let settings =
            TokenSettings::new("segredo-de-teste-com-mais-de-32-caracteres", None, None).unwrap();

        assert_eq!(settings.issuer(), "Inserth");
        assert_eq!(settings.audience(), "inserth-client");
        assert_eq!(settings.ttl(), Duration::minutes(15));
    }
}
