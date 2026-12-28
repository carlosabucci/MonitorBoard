//! Adapter que grava cada mensagem num diretório, sem entregar.
//!
//! O arquivo é um `.eml` mínimo (destinatário, assunto, corpo), nomeado pelo instante
//! e por um contador: dois envios no mesmo segundo não se sobrescrevem. Serve para
//! desenvolvimento e para teste, onde o código de verificação precisa ser lido de
//! algum lugar.

use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};

use monitorboard_domain::{MailError, MailTransport};
use time::OffsetDateTime;

/// Grava as mensagens num diretório em vez de entregá-las.
pub struct OutboxMailer {
    dir: PathBuf,
    sequencia: AtomicU64,
}

impl OutboxMailer {
    /// Aponta o outbox para um diretório; ele é criado no primeiro envio.
    #[must_use]
    pub fn new(dir: impl Into<PathBuf>) -> Self {
        Self {
            dir: dir.into(),
            sequencia: AtomicU64::new(0),
        }
    }

    /// Diretório onde as mensagens são gravadas.
    #[must_use]
    pub fn dir(&self) -> &std::path::Path {
        &self.dir
    }

    fn nome(&self) -> String {
        let ordem = self.sequencia.fetch_add(1, Ordering::Relaxed);
        let agora = OffsetDateTime::now_utc().unix_timestamp_nanos();

        format!("{agora}-{ordem}.eml")
    }
}

impl MailTransport for OutboxMailer {
    fn send<'a>(
        &'a self,
        to: &'a str,
        subject: &'a str,
        body: &'a str,
    ) -> std::pin::Pin<Box<dyn std::future::Future<Output = Result<(), MailError>> + Send + 'a>>
    {
        let to = to.to_owned();
        let subject = subject.to_owned();
        let body = body.to_owned();
        let dir = self.dir.clone();
        let nome = self.nome();

        Box::pin(async move {
            tokio::fs::create_dir_all(&dir)
                .await
                .map_err(|error| MailError::Transport(error.to_string()))?;

            let conteudo = format!("To: {to}\nSubject: {subject}\n\n{body}\n");
            let caminho = dir.join(nome);

            tokio::fs::write(&caminho, conteudo)
                .await
                .map_err(|error| MailError::Transport(error.to_string()))?;

            tracing::info!(para = %to, assunto = %subject, arquivo = %caminho.display(), "email gravado no outbox (sem entrega)");

            Ok(())
        })
    }
}
