//! O que as rotas do anexo recebem e devolvem.

use serde::Serialize;

/// O pedido de URL de upload.
#[derive(Debug, Clone)]
pub struct UploadUrlRequest {
    /// Para que serve.
    pub purpose: String,
    /// Tipo declarado pelo cliente; o `complete` confere o real.
    pub content_type: String,
    /// Tamanho declarado; o `complete` confere.
    pub byte_size: i64,
    /// Nome original do arquivo.
    pub filename: String,
}

/// A URL de upload assinada.
#[derive(Debug, Clone, Serialize)]
pub struct UploadUrlResponse {
    /// Id do anexo criado.
    #[serde(rename = "attachmentId")]
    pub attachment_id: String,
    /// URL para o `PUT` do arquivo, direto no balde.
    #[serde(rename = "uploadUrl")]
    pub upload_url: String,
    /// Quando a URL deixa de valer.
    #[serde(rename = "expiresAt")]
    pub expires_at: String,
}

/// O `complete`: o hash do que subiu.
#[derive(Debug, Clone, Serialize)]
pub struct CompleteResponse {
    /// Id.
    pub id: String,
    /// Tamanho conferido no balde.
    #[serde(rename = "byteSize")]
    pub byte_size: i64,
    /// Tipo conferido pelos primeiros bytes.
    #[serde(rename = "contentType")]
    pub content_type: String,
}

/// A URL de leitura assinada.
#[derive(Debug, Clone, Serialize)]
pub struct UrlResponse {
    /// URL assinada.
    pub url: String,
    /// Quando ela deixa de valer.
    #[serde(rename = "expiresAt")]
    pub expires_at: String,
}
