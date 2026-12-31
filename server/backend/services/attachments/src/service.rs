//! As regras do anexo: o que cada propósito aceita, o que o `complete` confere e
//! quem pode ler.

use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;

use monitorboard_domain::{
    Attachment, AttachmentRepository, AttachmentStoreError, NewAttachment, Purpose,
};
use monitorboard_objects::{Metodo, ObjectStore, Probe, ProbeError, presign, probe as ler_objeto};
use time::OffsetDateTime;

/// Maior nome de arquivo aceito, em caracteres.
pub const MAX_NOME: usize = 200;

/// Falha do módulo, com a mensagem que o cliente lê.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum AttachmentsError {
    /// Anexo que não existe.
    #[error("{0}")]
    NotFound(&'static str),
    /// Quem chamou não é o dono nem tem a permissão do módulo.
    #[error("{0}")]
    Forbidden(&'static str),
    /// Pedido fora da regra.
    #[error("{0}")]
    Invalid(&'static str),
    /// O upload já tinha sido confirmado.
    #[error("{0}")]
    Conflict(&'static str),
    /// O balde não respondeu.
    #[error("{0}")]
    Unavailable(&'static str),
    /// O banco não respondeu.
    #[error("banco indisponivel: {0}")]
    Store(String),
}

impl From<AttachmentStoreError> for AttachmentsError {
    fn from(erro: AttachmentStoreError) -> Self {
        match erro {
            AttachmentStoreError::NotFound => Self::NotFound("Anexo não encontrado"),
            AttachmentStoreError::Conflict => Self::Conflict("Anexo já completado"),
            AttachmentStoreError::Unavailable(motivo) => Self::Store(motivo),
        }
    }
}

/// O que o serviço precisa saber do balde.
///
/// Porta separada da assinatura: assinar é conta pura, ler o objeto é rede. Assim o
/// teste da regra não depende de balde nenhum.
pub trait ObjectProbe: Send + Sync {
    /// Tamanho e primeiros bytes do objeto.
    fn probe(
        &self,
        url: String,
    ) -> Pin<Box<dyn Future<Output = Result<Probe, ProbeError>> + Send + '_>>;
}

/// O leitor de verdade: lê o objeto por uma URL assinada, fora do runtime async.
#[derive(Debug, Clone, Copy, Default)]
pub struct BaldeProbe;

impl ObjectProbe for BaldeProbe {
    fn probe(
        &self,
        url: String,
    ) -> Pin<Box<dyn Future<Output = Result<Probe, ProbeError>> + Send + '_>> {
        Box::pin(async move {
            tokio::task::spawn_blocking(move || ler_objeto(&url))
                .await
                .map_err(|erro| ProbeError::Transport(erro.to_string()))?
        })
    }
}

/// As regras do anexo.
#[derive(Clone)]
pub struct AttachmentsService {
    anexos: Arc<dyn AttachmentRepository>,
    balde: Arc<ObjectStore>,
    probe: Arc<dyn ObjectProbe>,
}

impl AttachmentsService {
    /// Junta o repositório, o balde e o leitor.
    #[must_use]
    pub fn new(
        anexos: Arc<dyn AttachmentRepository>,
        balde: Arc<ObjectStore>,
        probe: Arc<dyn ObjectProbe>,
    ) -> Self {
        Self {
            anexos,
            balde,
            probe,
        }
    }

    /// Assina a URL de upload e cria a linha pendente.
    ///
    /// # Errors
    ///
    /// Returns [`AttachmentsError::Invalid`] quando o propósito, o tipo, o tamanho ou
    /// o nome não passam, e [`AttachmentsError::Store`] quando o banco não responde.
    pub async fn upload_url(
        &self,
        owner_id: &str,
        purpose: &str,
        content_type: &str,
        byte_size: i64,
        filename: &str,
        now: OffsetDateTime,
    ) -> Result<(Attachment, String), AttachmentsError> {
        let proposito = Purpose::from_db(purpose)
            .ok_or(AttachmentsError::Invalid("propósito fora da lista"))?;

        if !proposito.aceita(content_type) {
            return Err(AttachmentsError::Invalid("tipo não aceito para este anexo"));
        }

        if byte_size <= 0 || byte_size > proposito.max_bytes() {
            return Err(AttachmentsError::Invalid("tamanho fora do limite do anexo"));
        }

        let nome = nome_do_arquivo(filename)?;
        let chave = chave_do_objeto(proposito, now);

        let anexo = self
            .anexos
            .create(
                NewAttachment {
                    owner_id: owner_id.to_owned(),
                    purpose: proposito,
                    key: chave.clone(),
                    filename: nome,
                    content_type: content_type.to_owned(),
                    byte_size,
                },
                now,
            )
            .await?;

        let url = presign(
            &self.balde,
            Metodo::Put,
            &chave,
            monitorboard_objects::presign::VALIDADE_UPLOAD,
            &[],
            now,
        );

        Ok((anexo, url))
    }

    /// Confere o que subiu e fecha o anexo.
    ///
    /// O tipo é o dos primeiros bytes, e não o que o cliente declarou; o tamanho é o
    /// do balde, e não o do pedido.
    ///
    /// # Errors
    ///
    /// Returns [`AttachmentsError::Forbidden`] quando quem chama não é o dono,
    /// [`AttachmentsError::Invalid`] no hash malformado ou na divergência de tipo ou
    /// tamanho, [`AttachmentsError::Conflict`] no `complete` repetido,
    /// [`AttachmentsError::NotFound`] quando o objeto não está no balde e
    /// [`AttachmentsError::Unavailable`] quando o balde não responde.
    pub async fn complete(
        &self,
        caller_id: &str,
        id: &str,
        sha256: &str,
        now: OffsetDateTime,
    ) -> Result<Attachment, AttachmentsError> {
        let anexo = self.anexos.find(id).await?;

        if anexo.owner_id != caller_id {
            return Err(AttachmentsError::Forbidden("Anexo de outra pessoa"));
        }

        if anexo.esta_completo() {
            return Err(AttachmentsError::Conflict("Anexo já completado"));
        }

        let hash = sha256.to_lowercase();
        if hash.len() != 64 || !hash.bytes().all(|byte| byte.is_ascii_hexdigit()) {
            return Err(AttachmentsError::Invalid("sha256 inválido"));
        }

        let url = presign(
            &self.balde,
            Metodo::Get,
            &anexo.key,
            monitorboard_objects::presign::VALIDADE_LEITURA,
            &[],
            now,
        );

        let objeto = self.probe.probe(url).await.map_err(|erro| match erro {
            ProbeError::NotFound => AttachmentsError::NotFound("Arquivo não está no balde"),
            ProbeError::Status(_codigo) => {
                AttachmentsError::Unavailable("O balde recusou a leitura")
            }
            ProbeError::Transport(_motivo) => {
                AttachmentsError::Unavailable("O balde não respondeu")
            }
        })?;

        if objeto.byte_size != anexo.byte_size {
            return Err(AttachmentsError::Invalid("tamanho diferente do declarado"));
        }

        let real = monitorboard_objects::tipo_real(&objeto.primeiros)
            .ok_or(AttachmentsError::Invalid("tipo do arquivo não é aceito"))?;

        if real != anexo.content_type {
            return Err(AttachmentsError::Invalid(
                "tipo do arquivo diferente do declarado",
            ));
        }

        if objeto.byte_size > anexo.purpose.max_bytes() {
            return Err(AttachmentsError::Invalid("tamanho fora do limite do anexo"));
        }

        Ok(self
            .anexos
            .complete(id, &hash, objeto.byte_size, now)
            .await?)
    }

    /// Assina a URL de leitura de um anexo completado.
    ///
    /// # Errors
    ///
    /// Returns [`AttachmentsError::NotFound`] quando o anexo não existe ou não foi
    /// completado, [`AttachmentsError::Forbidden`] quando quem chama não é o dono nem
    /// tem a permissão do módulo, e [`AttachmentsError::Store`] quando o banco não
    /// responde.
    pub async fn url(
        &self,
        caller_id: &str,
        pode_ver_tudo: bool,
        id: &str,
        disposition: &str,
        now: OffsetDateTime,
    ) -> Result<String, AttachmentsError> {
        let anexo = self.anexos.find(id).await?;

        if anexo.deleted_at.is_some() || !anexo.esta_completo() {
            return Err(AttachmentsError::NotFound("Anexo não encontrado"));
        }

        if anexo.owner_id != caller_id && !pode_ver_tudo {
            return Err(AttachmentsError::Forbidden("Anexo de outra pessoa"));
        }

        // `inline` abre no navegador; qualquer outro valor baixa, que é o padrão.
        // O nome volta no cabeçalho, e não no caminho: a chave é opaca.
        let como = if disposition == "inline" {
            "inline"
        } else {
            "attachment"
        };
        let nome = format!("{como}; filename=\"{}\"", anexo.filename);

        Ok(presign(
            &self.balde,
            Metodo::Get,
            &anexo.key,
            monitorboard_objects::presign::VALIDADE_LEITURA,
            &[("response-content-disposition", &nome)],
            now,
        ))
    }

    /// Apaga o anexo: marca lógica primeiro, objeto depois.
    ///
    /// # Errors
    ///
    /// Returns [`AttachmentsError::NotFound`] quando o anexo não existe,
    /// [`AttachmentsError::Forbidden`] quando quem chama não é o dono nem tem a
    /// permissão do módulo, e [`AttachmentsError::Store`] quando o banco não responde.
    pub async fn delete(
        &self,
        caller_id: &str,
        pode_apagar: bool,
        id: &str,
        now: OffsetDateTime,
    ) -> Result<(), AttachmentsError> {
        let anexo = self.anexos.find(id).await?;

        if anexo.owner_id != caller_id && !pode_apagar {
            return Err(AttachmentsError::Forbidden("Anexo de outra pessoa"));
        }

        Ok(self.anexos.soft_delete(id, now).await?)
    }
}

/// O nome do arquivo, sem caminho e sem surpresa.
///
/// # Errors
///
/// Returns [`AttachmentsError::Invalid`] quando o nome está vazio ou passa do teto.
pub fn nome_do_arquivo(bruto: &str) -> Result<String, AttachmentsError> {
    let nome = bruto
        .rsplit(['/', '\\'])
        .next()
        .unwrap_or(bruto)
        .trim()
        .to_owned();

    if nome.is_empty() || nome.chars().count() > MAX_NOME {
        return Err(AttachmentsError::Invalid("nome de arquivo inválido"));
    }

    Ok(nome)
}

/// A chave do objeto: `<purpose>/<aaaa>/<mm>/<uuid>`.
///
/// O nome original nunca vira caminho: a chave é opaca, e o nome fica só na linha.
#[must_use]
pub fn chave_do_objeto(purpose: Purpose, now: OffsetDateTime) -> String {
    format!(
        "{}/{:04}/{:02}/{}",
        purpose.as_str(),
        now.year(),
        u8::from(now.month()),
        uuid::Uuid::new_v4()
    )
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use monitorboard_domain::Purpose;
    use time::macros::datetime;

    use super::{AttachmentsError, chave_do_objeto, nome_do_arquivo};

    #[test]
    fn the_file_name_loses_the_path() {
        assert_eq!(nome_do_arquivo("../../etc/passwd").unwrap(), "passwd");
        assert_eq!(
            nome_do_arquivo("C:\\notas\\recibo.pdf").unwrap(),
            "recibo.pdf"
        );
        assert_eq!(
            nome_do_arquivo("   "),
            Err(AttachmentsError::Invalid("nome de arquivo inválido"))
        );
    }

    #[test]
    fn the_key_is_opaque_and_organized_by_month() {
        let chave = chave_do_objeto(Purpose::Recibo, datetime!(2026-12-30 15:00:00 UTC));

        assert!(chave.starts_with("recibo/2026/12/"));
        assert_eq!(chave.split('/').count(), 4);
    }
}
