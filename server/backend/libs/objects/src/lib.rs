//! Balde de objetos S3-compatível: a configuração por ambiente e a URL assinada.
//!
//! O anexo privado (#956) sobe direto do cliente para o balde, com URL assinada que
//! vale minutos: o binário não passa pela API. Assinar é `SigV4`, e a conta é feita
//! aqui, sem SDK — o serviço não fala HTTP com o balde, só entrega a URL.
//!
//! Sem configuração o módulo não sobe: `ObjectStore::from_env` devolve `None` e as
//! rotas de anexo não são montadas. É o que mantém o resto da API de pé numa
//! instalação que não usa anexo.

pub mod config;
pub mod presign;
pub mod probe;

pub use config::{ObjectStore, ObjectStoreError};
pub use presign::{Metodo, presign};
pub use probe::{Probe, ProbeError, probe, tipo_real};
