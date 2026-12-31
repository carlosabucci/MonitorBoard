//! Documentos: publicação, versão, vencimento e aceite (#962).
//!
//! O arquivo é o anexo privado da #956; aqui ficam o metadado, a versão e o aceite.
//! Quem publica é o RH; quem lê é o titular, o RH e quem recebeu pedido de aceite.

use std::sync::Arc;

use monitorboard_domain::{
    AttachmentRepository, Document, DocumentFilter, DocumentKind, DocumentRepository,
    DocumentScope, DocumentStoreError, NewDocument,
};
use monitorboard_objects::presign::{VALIDADE_LEITURA, presign};
use monitorboard_objects::{Metodo, ObjectStore};
use serde_json::{Map, Value};
use time::{Date, OffsetDateTime, macros::format_description};

/// Maior título de documento aceito, em caracteres.
pub const MAX_TITULO_DOCUMENTO: usize = 200;

/// Falha do módulo, com a mensagem que o cliente lê.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum DocumentsError {
    /// O corpo não passa na validação.
    #[error("{0}")]
    Invalid(&'static str),
    /// Quem chamou não pode ver ou publicar este documento.
    #[error("{0}")]
    Forbidden(&'static str),
    /// Documento que não existe.
    #[error("{0}")]
    NotFound(&'static str),
    /// O balde não está configurado nesta instalação.
    #[error("{0}")]
    NoBucket(&'static str),
    /// O banco não respondeu.
    #[error("{0}")]
    Unavailable(&'static str),
}

impl From<DocumentStoreError> for DocumentsError {
    fn from(erro: DocumentStoreError) -> Self {
        match erro {
            DocumentStoreError::NotFound => Self::NotFound("Documento nao encontrado"),
            // O motivo fica no log do adapter: para o cliente é indisponibilidade.
            DocumentStoreError::Unavailable(_motivo) => Self::Unavailable("Banco indisponivel"),
        }
    }
}

/// Quem está olhando os documentos.
#[derive(Debug, Clone)]
pub struct Viewer {
    /// Id de quem chamou.
    pub id: String,
    /// Publica, versiona, pede aceite e vê os documentos de todo mundo.
    pub gestor: bool,
}

impl Viewer {
    /// Monta o ponto de vista a partir de quem chamou e da permissão de gestão.
    #[must_use]
    pub fn new(id: &str, gestor: bool) -> Self {
        Self {
            id: id.to_owned(),
            gestor,
        }
    }
}

/// As regras do documento.
#[derive(Clone)]
pub struct DocumentsService {
    documentos: Arc<dyn DocumentRepository>,
    anexos: Arc<dyn AttachmentRepository>,
    balde: Option<Arc<ObjectStore>>,
}

impl DocumentsService {
    /// Junta o repositório de documentos, o de anexos e o balde.
    #[must_use]
    pub fn new(
        documentos: Arc<dyn DocumentRepository>,
        anexos: Arc<dyn AttachmentRepository>,
        balde: Option<Arc<ObjectStore>>,
    ) -> Self {
        Self {
            documentos,
            anexos,
            balde,
        }
    }

    /// Publica o documento na versão 1.
    ///
    /// # Errors
    ///
    /// [`DocumentsError::Invalid`] quando o corpo não passa, [`DocumentsError::Forbidden`]
    /// quando quem chama não é do RH e [`DocumentsError::Unavailable`] quando o banco
    /// não responde.
    pub async fn create(
        &self,
        corpo: &Value,
        autor_id: &str,
        now: OffsetDateTime,
    ) -> Result<Document, DocumentsError> {
        let objeto = corpo
            .as_object()
            .ok_or(DocumentsError::Invalid("Corpo invalido"))?;

        let title = texto(objeto, "title", MAX_TITULO_DOCUMENTO)?;
        let kind = tipo(objeto)?;
        let scope = escopo(objeto)?;
        let subject_id = assunto(objeto, scope)?;
        let attachment_id = objeto
            .get("attachmentId")
            .and_then(Value::as_str)
            .filter(|valor| !valor.is_empty())
            .ok_or(DocumentsError::Invalid("Anexo obrigatorio"))?
            .to_owned();

        self.conferir_anexo(&attachment_id).await?;

        let valid_from = data(objeto, "validFrom")?;
        let expires_at = data(objeto, "expiresAt")?;

        if matches!((valid_from, expires_at), (Some(de), Some(ate)) if de > ate) {
            return Err(DocumentsError::Invalid("Validade termina antes de comecar"));
        }

        let novo = NewDocument {
            title,
            kind,
            scope,
            subject_id,
            attachment_id,
            valid_from,
            expires_at,
            // Contrato e documento pessoal são confidenciais por padrão: o silêncio do
            // cliente não pode expor o contrato de alguém para o time inteiro.
            confidential: objeto
                .get("confidential")
                .and_then(Value::as_bool)
                .unwrap_or(true),
            requires_ack: objeto
                .get("requiresAck")
                .and_then(Value::as_bool)
                .unwrap_or(false),
            created_by_id: autor_id.to_owned(),
            now,
        };

        Ok(self.documentos.create(&novo).await?)
    }

    /// Lista o que quem chamou pode ver.
    ///
    /// # Errors
    ///
    /// [`DocumentsError::Unavailable`] quando o banco não responde.
    pub async fn list(
        &self,
        filtro: &DocumentFilter,
        quem: &Viewer,
        pendentes: bool,
    ) -> Result<Vec<Document>, DocumentsError> {
        if quem.gestor {
            return Ok(self.documentos.list(filtro).await?);
        }

        // Quem não é do RH vê o que é dela e o que pediram para ela ler. Sem a segunda
        // parte, a política da empresa ficaria invisível justamente para quem tem de ler.
        let mut proprios = filtro.clone();
        proprios.subject_id = Some(quem.id.clone());

        let mut vistos: Vec<Document> = self.documentos.list(&proprios).await?;

        for documento in self.documentos.list_for_user(&quem.id).await? {
            if !vistos.iter().any(|visto| visto.id == documento.id) {
                vistos.push(documento);
            }
        }

        // O pedido de aceite vence o filtro: quem pede "pendentes" quer só o que falta ler.
        if pendentes {
            let mut faltando = Vec::new();

            for documento in vistos {
                let pendente = self
                    .documentos
                    .acks(&documento.id)
                    .await?
                    .into_iter()
                    .find(|aceite| aceite.user_id == quem.id && aceite.version == documento.version)
                    .is_some_and(|aceite| aceite.pendente());

                if pendente {
                    faltando.push(documento);
                }
            }

            return Ok(faltando);
        }

        Ok(vistos)
    }

    /// Um documento, se quem chamou pode vê-lo.
    ///
    /// # Errors
    ///
    /// [`DocumentsError::NotFound`] quando não existe e [`DocumentsError::Forbidden`]
    /// quando existe e não é de quem chamou.
    pub async fn get(&self, id: &str, quem: &Viewer) -> Result<Document, DocumentsError> {
        let documento = self
            .documentos
            .find(id)
            .await?
            .ok_or(DocumentsError::NotFound("Documento nao encontrado"))?;

        if !pode_ver(&documento, quem) && !self.tem_pedido(&documento, &quem.id).await? {
            return Err(DocumentsError::Forbidden("Documento de outra pessoa"));
        }

        Ok(documento)
    }

    /// Muda o metadado. O arquivo só muda pela versão nova.
    ///
    /// # Errors
    ///
    /// As mesmas de [`DocumentsService::get`], mais [`DocumentsError::Invalid`] no corpo.
    pub async fn update(
        &self,
        id: &str,
        corpo: &Value,
        now: OffsetDateTime,
    ) -> Result<Document, DocumentsError> {
        let objeto = corpo
            .as_object()
            .ok_or(DocumentsError::Invalid("Corpo invalido"))?;

        let mut documento = self
            .documentos
            .find(id)
            .await?
            .ok_or(DocumentsError::NotFound("Documento nao encontrado"))?;

        if objeto.contains_key("title") {
            documento.title = texto(objeto, "title", MAX_TITULO_DOCUMENTO)?;
        }

        if objeto.contains_key("kind") {
            documento.kind = tipo(objeto)?;
        }

        if objeto.contains_key("validFrom") {
            documento.valid_from = data(objeto, "validFrom")?;
        }

        if objeto.contains_key("expiresAt") {
            documento.expires_at = data(objeto, "expiresAt")?;
        }

        if let Some(confidencial) = objeto.get("confidential").and_then(Value::as_bool) {
            documento.confidential = confidencial;
        }

        if let Some(exige) = objeto.get("requiresAck").and_then(Value::as_bool) {
            documento.requires_ack = exige;
        }

        if matches!((documento.valid_from, documento.expires_at), (Some(de), Some(ate)) if de > ate)
        {
            return Err(DocumentsError::Invalid("Validade termina antes de comecar"));
        }

        documento.updated_at = now;

        Ok(self.documentos.save_metadata(&documento).await?)
    }

    /// Sobe a versão com um anexo novo; o aceite da versão anterior fica no histórico.
    ///
    /// # Errors
    ///
    /// [`DocumentsError::NotFound`] quando o documento não existe e
    /// [`DocumentsError::Invalid`] quando o anexo não serve.
    pub async fn new_version(
        &self,
        id: &str,
        corpo: &Value,
        now: OffsetDateTime,
    ) -> Result<Document, DocumentsError> {
        let attachment_id = corpo
            .get("attachmentId")
            .and_then(Value::as_str)
            .filter(|valor| !valor.is_empty())
            .ok_or(DocumentsError::Invalid("Anexo obrigatorio"))?;

        let documento = self
            .documentos
            .find(id)
            .await?
            .ok_or(DocumentsError::NotFound("Documento nao encontrado"))?;

        self.conferir_anexo(attachment_id).await?;

        if documento.attachment_id == attachment_id {
            return Err(DocumentsError::Invalid("Anexo igual ao da versao atual"));
        }

        Ok(self.documentos.bump_version(id, attachment_id, now).await?)
    }

    /// Pede o aceite da versão corrente para cada pessoa da lista.
    ///
    /// # Errors
    ///
    /// [`DocumentsError::Invalid`] quando a lista está vazia ou fora do formato, e
    /// [`DocumentsError::NotFound`] quando o documento não existe.
    pub async fn request_ack(
        &self,
        id: &str,
        corpo: &Value,
        now: OffsetDateTime,
    ) -> Result<Vec<String>, DocumentsError> {
        let documento = self
            .documentos
            .find(id)
            .await?
            .ok_or(DocumentsError::NotFound("Documento nao encontrado"))?;

        let lista = corpo
            .get("userIds")
            .and_then(Value::as_array)
            .ok_or(DocumentsError::Invalid("Lista de pessoas obrigatoria"))?;

        let mut ids = Vec::with_capacity(lista.len());

        for valor in lista {
            let id = valor
                .as_str()
                .filter(|valor| !valor.is_empty())
                .ok_or(DocumentsError::Invalid("Pessoa invalida"))?;

            if !ids.iter().any(|visto| visto == id) {
                ids.push(id.to_owned());
            }
        }

        if ids.is_empty() {
            return Err(DocumentsError::Invalid("Lista de pessoas obrigatoria"));
        }

        self.documentos
            .request_ack(&documento.id, documento.version, &ids, now)
            .await?;

        Ok(ids)
    }

    /// Registra que quem chamou leu a versão corrente.
    ///
    /// # Errors
    ///
    /// [`DocumentsError::Forbidden`] quando o documento não é visível para quem chama.
    pub async fn ack(
        &self,
        id: &str,
        quem: &Viewer,
        now: OffsetDateTime,
    ) -> Result<Document, DocumentsError> {
        let documento = self.get(id, quem).await?;

        self.documentos
            .ack(&documento.id, documento.version, &quem.id, now)
            .await?;

        Ok(documento)
    }

    /// Os aceites do documento, para a tela mostrar quem já leu.
    ///
    /// Quem não é do RH vê só o próprio: a lista de todo mundo é do RH, mas negar o
    /// próprio aceite a quem leu seria esconder dele o que ele mesmo fez.
    ///
    /// # Errors
    ///
    /// [`DocumentsError::Unavailable`] quando o banco não responde.
    pub async fn acks(
        &self,
        id: &str,
        quem: &Viewer,
    ) -> Result<Vec<monitorboard_domain::DocumentAck>, DocumentsError> {
        let aceites = self.documentos.acks(id).await?;

        if quem.gestor {
            return Ok(aceites);
        }

        Ok(aceites
            .into_iter()
            .filter(|aceite| aceite.user_id == quem.id)
            .collect())
    }

    /// Os documentos que vencem nos próximos dias.
    ///
    /// # Errors
    ///
    /// [`DocumentsError::Invalid`] quando a janela não faz sentido e
    /// [`DocumentsError::Unavailable`] quando o banco não responde.
    pub async fn expiring(
        &self,
        dias: Option<i64>,
        now: OffsetDateTime,
    ) -> Result<Vec<Document>, DocumentsError> {
        let dias = dias.unwrap_or(60);

        if !(1..=365).contains(&dias) {
            return Err(DocumentsError::Invalid("Janela de vencimento invalida"));
        }

        let until = now + time::Duration::days(dias);

        Ok(self.documentos.expiring(until, now).await?)
    }

    /// A URL assinada do arquivo, válida por 60 segundos.
    ///
    /// # Errors
    ///
    /// [`DocumentsError::NoBucket`] quando o balde não está configurado,
    /// [`DocumentsError::NotFound`] quando o anexo não existe ou não foi completado, e
    /// [`DocumentsError::Forbidden`] quando o documento não é visível para quem chama.
    pub async fn download(
        &self,
        id: &str,
        quem: &Viewer,
        now: OffsetDateTime,
    ) -> Result<(String, OffsetDateTime), DocumentsError> {
        let documento = self.get(id, quem).await?;

        let balde = self
            .balde
            .as_ref()
            .ok_or(DocumentsError::NoBucket("Balde nao configurado"))?;

        let anexo = self
            .anexos
            .find(&documento.attachment_id)
            .await
            .map_err(|_erro| DocumentsError::NotFound("Arquivo nao encontrado"))?;

        if anexo.deleted_at.is_some() || !anexo.esta_completo() {
            return Err(DocumentsError::NotFound("Arquivo nao encontrado"));
        }

        // O nome volta no cabeçalho: a chave no balde é opaca de propósito.
        let nome = format!("attachment; filename=\"{}\"", anexo.filename);

        let url = presign(
            balde,
            Metodo::Get,
            &anexo.key,
            VALIDADE_LEITURA,
            &[("response-content-disposition", &nome)],
            now,
        );

        Ok((
            url,
            now + time::Duration::seconds(i64::try_from(VALIDADE_LEITURA).unwrap_or(60)),
        ))
    }

    /// Confere que o anexo existe, está completo e não foi apagado.
    async fn conferir_anexo(&self, id: &str) -> Result<(), DocumentsError> {
        let anexo = self
            .anexos
            .find(id)
            .await
            .map_err(|_erro| DocumentsError::Invalid("Anexo nao encontrado"))?;

        if anexo.deleted_at.is_some() || !anexo.esta_completo() {
            return Err(DocumentsError::Invalid("Anexo nao encontrado"));
        }

        Ok(())
    }

    /// Se há pedido de aceite para a pessoa na versão corrente.
    async fn tem_pedido(
        &self,
        documento: &Document,
        user_id: &str,
    ) -> Result<bool, DocumentsError> {
        Ok(self
            .documentos
            .acks(&documento.id)
            .await?
            .into_iter()
            .any(|aceite| aceite.user_id == user_id && aceite.version == documento.version))
    }
}

/// Quem vê o documento sem pedido de aceite: o RH, e o titular do documento de pessoa.
fn pode_ver(documento: &Document, quem: &Viewer) -> bool {
    if quem.gestor {
        return true;
    }

    documento.scope == DocumentScope::Pessoa
        && documento.subject_id.as_deref() == Some(quem.id.as_str())
}

/// Um texto obrigatório do corpo, já sem espaço nas pontas.
fn texto(
    objeto: &Map<String, Value>,
    campo: &str,
    limite: usize,
) -> Result<String, DocumentsError> {
    let valor = objeto
        .get(campo)
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|valor| !valor.is_empty())
        .ok_or(DocumentsError::Invalid("Titulo obrigatorio"))?;

    if valor.chars().count() > limite {
        return Err(DocumentsError::Invalid("Titulo acima de 200 caracteres"));
    }

    Ok(valor.to_owned())
}

/// O tipo, que é lista fechada.
fn tipo(objeto: &Map<String, Value>) -> Result<DocumentKind, DocumentsError> {
    objeto
        .get("kind")
        .and_then(Value::as_str)
        .and_then(DocumentKind::from_db)
        .ok_or(DocumentsError::Invalid("Tipo de documento invalido"))
}

/// O escopo, que é lista fechada.
fn escopo(objeto: &Map<String, Value>) -> Result<DocumentScope, DocumentsError> {
    objeto
        .get("scope")
        .and_then(Value::as_str)
        .and_then(DocumentScope::from_db)
        .ok_or(DocumentsError::Invalid("Escopo de documento invalido"))
}

/// A pessoa, obrigatória no escopo `pessoa` e proibida no `empresa`.
fn assunto(
    objeto: &Map<String, Value>,
    scope: DocumentScope,
) -> Result<Option<String>, DocumentsError> {
    let pessoa = objeto
        .get("subjectId")
        .and_then(Value::as_str)
        .filter(|valor| !valor.is_empty())
        .map(str::to_owned);

    match (scope, pessoa) {
        (DocumentScope::Pessoa, Some(id)) => Ok(Some(id)),
        (DocumentScope::Pessoa, None) => Err(DocumentsError::Invalid("Pessoa obrigatoria")),
        (DocumentScope::Empresa, None) => Ok(None),
        (DocumentScope::Empresa, Some(_id)) => Err(DocumentsError::Invalid(
            "Documento da empresa nao tem pessoa",
        )),
    }
}

/// A data que vem na query string, no mesmo formato do corpo.
#[must_use]
pub fn data_da_query(texto: &str) -> Option<OffsetDateTime> {
    if let Ok(instante) =
        OffsetDateTime::parse(texto, &time::format_description::well_known::Rfc3339)
    {
        return Some(instante);
    }

    Date::parse(texto, format_description!("[year]-[month]-[day]"))
        .ok()
        .map(|dia| dia.midnight().assume_utc())
}

/// ISO-8601 com fuso, ou `AAAA-MM-DD` à meia-noite UTC.
fn data(
    objeto: &Map<String, Value>,
    campo: &str,
) -> Result<Option<OffsetDateTime>, DocumentsError> {
    let Some(valor) = objeto.get(campo).filter(|valor| !valor.is_null()) else {
        return Ok(None);
    };

    let texto = valor
        .as_str()
        .ok_or(DocumentsError::Invalid("Data invalida"))?;

    if let Ok(instante) =
        OffsetDateTime::parse(texto, &time::format_description::well_known::Rfc3339)
    {
        return Ok(Some(instante));
    }

    let dia = Date::parse(texto, format_description!("[year]-[month]-[day]"))
        .map_err(|_erro| DocumentsError::Invalid("Data invalida"))?;

    Ok(Some(dia.midnight().assume_utc()))
}
