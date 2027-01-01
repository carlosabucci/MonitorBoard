//! Documentos com vencimento e aceite versionado (#962).
//!
//! O arquivo é o anexo privado da #956; aqui ficam o metadado que o anexo não tem
//! (tipo, de quem é, até quando vale) e o aceite, que é da **versão** e não do
//! documento: publicar a v3 não herda a leitura da v2.

use std::future::Future;
use std::pin::Pin;

use time::OffsetDateTime;

/// O tipo do documento, no enum `DocumentKind` da migração.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum DocumentKind {
    /// Contrato de trabalho.
    Contrato,
    /// Política interna.
    Politica,
    /// Alvará ou licença.
    Licenca,
    /// Certificado.
    Certificado,
    /// Outro.
    Outro,
}

impl DocumentKind {
    /// Os cinco tipos, na ordem do enum.
    pub const ALL: [Self; 5] = [
        Self::Contrato,
        Self::Politica,
        Self::Licenca,
        Self::Certificado,
        Self::Outro,
    ];

    /// O texto que o banco guarda.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Contrato => "contrato",
            Self::Politica => "politica",
            Self::Licenca => "licenca",
            Self::Certificado => "certificado",
            Self::Outro => "outro",
        }
    }

    /// Lê o tipo gravado, recusando o que não está na lista.
    #[must_use]
    pub fn from_db(texto: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|tipo| tipo.as_str() == texto)
    }
}

/// De quem é o documento: da pessoa ou da empresa.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum DocumentScope {
    /// Contrato, documento pessoal: tem titular.
    Pessoa,
    /// Alvará, apólice: é da empresa, não de uma pessoa.
    Empresa,
}

impl DocumentScope {
    /// Os dois escopos, na ordem do enum.
    pub const ALL: [Self; 2] = [Self::Pessoa, Self::Empresa];

    /// O texto que o banco guarda.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Pessoa => "pessoa",
            Self::Empresa => "empresa",
        }
    }

    /// Lê o escopo gravado.
    #[must_use]
    pub fn from_db(texto: &str) -> Option<Self> {
        Self::ALL
            .into_iter()
            .find(|escopo| escopo.as_str() == texto)
    }
}

/// Um documento guardado.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Document {
    /// Id.
    pub id: String,
    /// Título.
    pub title: String,
    /// Tipo.
    pub kind: DocumentKind,
    /// De quem é.
    pub scope: DocumentScope,
    /// A pessoa, quando o escopo é `pessoa`.
    pub subject_id: Option<String>,
    /// O anexo com os bytes.
    pub attachment_id: String,
    /// Versão corrente, começando em 1.
    pub version: i32,
    /// De quando vale.
    pub valid_from: Option<OffsetDateTime>,
    /// Até quando vale: é o campo que faz a feature existir.
    pub expires_at: Option<OffsetDateTime>,
    /// Confidencial: só dono, RH e o titular veem.
    pub confidential: bool,
    /// Exige leitura registrada.
    pub requires_ack: bool,
    /// Quem publicou.
    pub created_by_id: String,
    /// Quando foi criado.
    pub created_at: OffsetDateTime,
    /// Quando mudou pela última vez.
    pub updated_at: OffsetDateTime,
}

/// O documento que está sendo publicado.
#[derive(Debug, Clone)]
pub struct NewDocument {
    /// Título.
    pub title: String,
    /// Tipo.
    pub kind: DocumentKind,
    /// De quem é.
    pub scope: DocumentScope,
    /// A pessoa, quando o escopo é `pessoa`.
    pub subject_id: Option<String>,
    /// O anexo com os bytes.
    pub attachment_id: String,
    /// De quando vale.
    pub valid_from: Option<OffsetDateTime>,
    /// Até quando vale.
    pub expires_at: Option<OffsetDateTime>,
    /// Confidencial.
    pub confidential: bool,
    /// Exige leitura registrada.
    pub requires_ack: bool,
    /// Quem publicou.
    pub created_by_id: String,
    /// O instante da publicação.
    pub now: OffsetDateTime,
}

/// O que a listagem filtra.
#[derive(Debug, Clone, Default)]
pub struct DocumentFilter {
    /// Só deste escopo.
    pub scope: Option<DocumentScope>,
    /// Só deste tipo.
    pub kind: Option<DocumentKind>,
    /// Só o que vence até esta data.
    pub expires_before: Option<OffsetDateTime>,
    /// Só os documentos desta pessoa.
    pub subject_id: Option<String>,
}

/// O pedido de aceite e, depois, a prova de leitura.
///
/// Nasce no `request-ack` com `acked_at` nulo e vira prova quando a pessoa abre o
/// documento. Uma linha, dois estados: pendente é `acked_at` nulo na versão corrente.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DocumentAck {
    /// O documento.
    pub document_id: String,
    /// A pessoa.
    pub user_id: String,
    /// A versão a que o aceite se refere.
    pub version: i32,
    /// Quando foi pedido.
    pub requested_at: OffsetDateTime,
    /// Quando a pessoa leu; nulo enquanto está pendente.
    pub acked_at: Option<OffsetDateTime>,
}

impl DocumentAck {
    /// Se a leitura ainda está pendente.
    #[must_use]
    pub const fn pendente(&self) -> bool {
        self.acked_at.is_none()
    }
}

/// Falha do banco de documentos.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum DocumentStoreError {
    /// O documento não existe.
    NotFound,
    /// O banco não respondeu.
    Unavailable(String),
}

/// A porta de documentos no banco.
pub trait DocumentRepository: Send + Sync {
    /// Grava um documento novo na versão 1.
    fn create(
        &self,
        novo: &NewDocument,
    ) -> Pin<Box<dyn Future<Output = Result<Document, DocumentStoreError>> + Send + '_>>;

    /// Busca pelo id.
    fn find(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Document>, DocumentStoreError>> + Send + '_>>;

    /// Lista pelo filtro, do que vence primeiro para o que vence depois.
    fn list(
        &self,
        filtro: &DocumentFilter,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<Document>, DocumentStoreError>> + Send + '_>>;

    /// Grava o metadado inteiro, como o serviço o montou.
    fn save_metadata(
        &self,
        documento: &Document,
    ) -> Pin<Box<dyn Future<Output = Result<Document, DocumentStoreError>> + Send + '_>>;

    /// Sobe a versão e troca o anexo: o aceite da versão anterior fica para trás.
    fn bump_version(
        &self,
        id: &str,
        attachment_id: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Document, DocumentStoreError>> + Send + '_>>;

    /// Registra o pedido de aceite para cada pessoa; repetir não duplica.
    fn request_ack(
        &self,
        id: &str,
        version: i32,
        user_ids: &[String],
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), DocumentStoreError>> + Send + '_>>;

    /// Marca a leitura de uma pessoa. Repetir não muda o instante já gravado.
    fn ack(
        &self,
        id: &str,
        version: i32,
        user_id: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), DocumentStoreError>> + Send + '_>>;

    /// Todos os pedidos e aceites do documento, de todas as versões.
    fn acks(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<DocumentAck>, DocumentStoreError>> + Send + '_>>;

    /// Os ids, entre estes, em que a pessoa ainda não aceitou a versão corrente.
    ///
    /// É o que a listagem com `pendentes=true` usa no lugar de carregar todos os
    /// aceites de todos os documentos.
    fn pending_ids(
        &self,
        user_id: &str,
        document_ids: &[String],
    ) -> Pin<Box<dyn Future<Output = Result<Vec<String>, DocumentStoreError>> + Send + '_>>;

    /// Se há pedido de aceite para a pessoa na versão corrente do documento.
    fn has_request(
        &self,
        document_id: &str,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<bool, DocumentStoreError>> + Send + '_>>;

    /// Os documentos em que a pessoa tem pedido de aceite, de qualquer versão.
    ///
    /// É o que faz a política da empresa aparecer para quem não é RH: o documento não
    /// é dela, mas o pedido de leitura é.
    fn list_for_user(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<Document>, DocumentStoreError>> + Send + '_>>;

    /// Os documentos que vencem até o instante dado.
    fn expiring(
        &self,
        until: OffsetDateTime,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<Document>, DocumentStoreError>> + Send + '_>>;
}
