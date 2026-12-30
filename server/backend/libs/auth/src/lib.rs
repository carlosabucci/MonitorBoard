//! Token de acesso e decisão de permissão.
//!
//! O `NestJS` assina um JWT HS256 com `sub`, `email` e `roleName`, valida `iss` e
//! `aud`, e resolve o usuário no banco a cada requisição. Este crate faz o mesmo,
//! em duas partes: [`AccessTokens`] assina e confere o token; [`Authenticator`]
//! confere o token **e** o estado da conta, e devolve o usuário. A decisão de
//! permissão fica em [`check`], longe da borda, para ser testável sem HTTP.

pub mod claims;
pub mod decision;
pub mod login;
pub mod password;
pub mod password_reset;
pub mod profile;
pub mod refresh;
pub mod registration;
pub mod secrets;
pub mod session;
pub mod token;
pub mod totp;
pub mod two_factor;

pub use claims::AccessClaims;
pub use decision::{Denial, Requirement, check};
pub use login::{
    DeviceError, LoginError, LoginOutcome, RefreshError, Session, SessionService, TwoFactor,
};
pub use password_reset::{RESET_TOKEN_TTL, ResetError, ResetMail};
pub use profile::ProfileError;
pub use refresh::RefreshTokens;
pub use registration::{PendingRegistration, Registered, RegistrationError};
pub use session::{AuthError, Authenticator};
pub use token::{AccessTokens, PendingClaims, TokenError, TokenSettings};
pub use totp::{Totp, TotpError};
pub use two_factor::{TwoFactorError, TwoFactorSetup};
