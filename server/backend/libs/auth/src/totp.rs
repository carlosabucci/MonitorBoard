//! TOTP do segundo fator, compatível com o `speakeasy` que o Nest usa.
//!
//! Os parâmetros são os do `speakeasy.totp`: SHA1, 6 dígitos, passo de 30 s e
//! `window: 1` — ou seja, o código vale no intervalo atual e nos vizinhos, que é o
//! `skew` do `totp-rs`. O segredo tem 32 caracteres base32 (160 bits), o `length: 32`
//! do `generateSecret`, e é gravado em `User.twoFactorSecret`.

use totp_rs::{Algorithm, Builder, Secret, Totp as Inner};

/// Dígitos do código.
pub const DIGITS: u8 = 6;

/// Passo, em segundos.
pub const STEP: u64 = 30;

/// Tolerância em passos: a `window: 1` do speakeasy.
pub const SKEW: u16 = 1;

/// Caracteres base32 do segredo, como no `generateSecret`.
pub const SECRET_CHARS: usize = 32;

/// Emissor usado quando o ambiente não define `TOTP_ISSUER`, igual ao default do Nest.
pub const DEFAULT_ISSUER: &str = "Inserth";

/// Falha ao montar o TOTP ou o QR.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum TotpError {
    /// O segredo gravado não é base32 válido.
    #[error("segredo TOTP invalido: {0}")]
    Secret(String),
    /// O QR não pôde ser gerado.
    #[error("falha ao gerar o QR: {0}")]
    Qr(String),
}

/// O autenticador de uma conta.
#[derive(Clone)]
pub struct Totp {
    inner: Inner,
}

impl Totp {
    /// Monta o TOTP a partir do segredo gravado.
    ///
    /// # Errors
    ///
    /// Returns [`TotpError::Secret`] when the stored secret is not valid base32.
    pub fn from_secret(
        secret_base32: &str,
        issuer: &str,
        account: &str,
    ) -> Result<Self, TotpError> {
        let secret = Secret::try_from_base32(secret_base32)
            .map_err(|error| TotpError::Secret(error.to_string()))?;

        let inner = Builder::new()
            .with_algorithm(Algorithm::SHA1)
            .with_digits(DIGITS)
            .with_skew(SKEW)
            .with_step_duration(STEP)
            .with_secret(secret)
            .with_issuer(Some(issuer))
            .with_account_name(account)
            .build()
            .map_err(|error| TotpError::Secret(error.to_string()))?;

        Ok(Self { inner })
    }

    /// Gera um segredo novo, com 32 caracteres, e devolve o TOTP já montado.
    ///
    /// # Errors
    ///
    /// Returns [`TotpError::Secret`] when the generated secret cannot be encoded.
    pub fn generate(issuer: &str, account: &str) -> Result<(String, Self), TotpError> {
        // 160 bits em base32 são exatamente 32 caracteres, como no `length: 32`.
        let segredo = Secret::generate().to_base32();

        let totp = Self::from_secret(&segredo, issuer, account)?;

        Ok((segredo, totp))
    }

    /// URL `otpauth://totp/...` que o app transforma em QR.
    ///
    /// # Errors
    ///
    /// Returns [`TotpError::Qr`] when the URL cannot be built.
    pub fn otpauth_url(&self) -> Result<String, TotpError> {
        self.inner
            .to_url()
            .map_err(|error| TotpError::Qr(error.to_string()))
    }

    /// Confere o código no instante dado, com a tolerância de um passo.
    #[must_use]
    pub fn verify(&self, code: &str, unix: u64) -> bool {
        let code = code.trim();
        if code.len() != usize::from(DIGITS) || !code.chars().all(|c| c.is_ascii_digit()) {
            return false;
        }

        self.inner.check(code, unix).is_some()
    }

    /// Código do instante dado, para o teste conferir o caminho inteiro.
    #[must_use]
    pub fn code_at(&self, unix: u64) -> String {
        self.inner.generate(unix).to_string()
    }

    /// QR do `otpauth` como data URL PNG, o mesmo formato que o `QRCode.toDataURL` do Nest.
    ///
    /// # Errors
    ///
    /// Returns [`TotpError::Qr`] when the code cannot be rendered.
    pub fn qr_data_url(&self) -> Result<String, TotpError> {
        let base64 = self
            .inner
            .to_qr_base64()
            .map_err(|error| TotpError::Qr(error.to_string()))?;

        if base64.starts_with("data:") {
            Ok(base64)
        } else {
            Ok(format!("data:image/png;base64,{base64}"))
        }
    }
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::{DIGITS, SECRET_CHARS, Totp};

    #[test]
    fn the_secret_has_the_length_the_nest_generates() {
        let (secret, _totp) = Totp::generate("Inserth", "ana@teste.local").unwrap();

        assert_eq!(secret.len(), SECRET_CHARS);
        assert!(
            secret
                .chars()
                .all(|c| c.is_ascii_uppercase() || c.is_ascii_digit() || c == '='),
            "base32 maiúsculo: {secret}"
        );
    }

    #[test]
    fn a_generated_code_verifies_and_a_wrong_one_does_not() {
        let (secret, totp) = Totp::generate("Inserth", "ana@teste.local").unwrap();
        let agora = 1_800_000_000_u64;
        let code = totp.code_at(agora);
        assert_eq!(code.len(), usize::from(DIGITS));

        let conferidor = Totp::from_secret(&secret, "Inserth", "ana@teste.local").unwrap();
        assert!(conferidor.verify(&code, agora));
        assert!(
            conferidor.verify(&code, agora + 30),
            "janela de um passo aceita o vizinho"
        );
        assert!(
            !conferidor.verify(&code, agora + 120),
            "longe demais é recusado"
        );
        assert!(
            !conferidor.verify("12345", agora),
            "cinco dígitos não é código"
        );
        assert!(!conferidor.verify("abcdef", agora), "letra não é código");
    }

    #[test]
    fn the_otpauth_url_carries_issuer_and_account() {
        let (_secret, totp) = Totp::generate("MonitorBoard", "ana@teste.local").unwrap();
        let url = totp.otpauth_url().unwrap();

        assert!(url.starts_with("otpauth://totp/"), "{url}");
        assert!(url.contains("issuer=MonitorBoard"), "{url}");
        assert!(url.contains("ana"), "{url}");
    }

    #[test]
    fn the_qr_is_a_png_data_url_like_the_nest_returns() {
        let (_secret, totp) = Totp::generate("Inserth", "ana@teste.local").unwrap();
        let url = totp.qr_data_url().unwrap();

        assert!(url.starts_with("data:image/png;base64,"), "{url}");
        assert!(url.len() > 500, "o PNG tem conteúdo");
    }

    #[test]
    fn a_broken_secret_is_an_error_not_a_panic() {
        assert!(Totp::from_secret("nao-e-base32!!", "Inserth", "ana").is_err());
    }
}
