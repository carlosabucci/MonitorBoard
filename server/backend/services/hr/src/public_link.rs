//! Link público de candidatura (#966).
//!
//! A rota não pede sessão: o token na URL é a credencial. Por isso três cuidados moram
//! aqui — o link é revogável e expira junto com a vaga, a candidatura exige consentimento
//! com prazo, e a porta tem limite de requisição por IP e por token.

use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use monitorboard_domain::{HiringPublicLink, HrRepository, NewCandidate, PublicOpening};
use serde_json::{Map, Value};
use time::{Duration, OffsetDateTime};
use uuid::Uuid;

/// Quanto tempo o dado do candidato fica guardado, em dias.
///
/// Doze meses é o prazo que a política de retenção da empresa usa para candidatura não
/// aprovada; o número fica aqui, com nome, para a conversa ser sobre ele e não sobre um
/// literal perdido no meio do código.
pub const RETENCAO_DIAS: i64 = 365;

/// Quantas candidaturas um mesmo IP pode mandar na janela.
pub const LIMITE_POR_IP: usize = 5;

/// Quantas candidaturas um mesmo link aceita na janela.
pub const LIMITE_POR_TOKEN: usize = 30;

/// Tamanho da janela do limite, em minutos.
pub const JANELA_MINUTOS: i64 = 10;

/// Maior nome aceito.
pub const MAX_NOME: usize = 200;

/// Maior e-mail aceito.
pub const MAX_EMAIL: usize = 320;

/// Maior telefone aceito.
pub const MAX_TELEFONE: usize = 40;

/// Maior link de perfil aceito.
pub const MAX_PERFIL: usize = 500;

/// Falha do link público, com a mensagem que o candidato lê.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum PublicLinkError {
    /// A vaga não existe.
    #[error("Vaga não encontrada")]
    NotFound,
    /// O link existe mas a vaga fechou.
    #[error("Vaga encerrada")]
    Closed,
    /// O corpo não passa na validação.
    #[error("{0}")]
    Invalid(&'static str),
    /// Requisição demais em pouco tempo.
    #[error("Muitas tentativas, tente mais tarde")]
    TooMany,
    /// O banco não respondeu.
    #[error("banco indisponivel: {0}")]
    Store(String),
}

impl From<monitorboard_domain::HrStoreError> for PublicLinkError {
    fn from(erro: monitorboard_domain::HrStoreError) -> Self {
        match erro {
            monitorboard_domain::HrStoreError::NotFound => Self::NotFound,
            monitorboard_domain::HrStoreError::Unavailable(motivo) => Self::Store(motivo),
        }
    }
}

/// O limitador de requisições da porta pública.
///
/// Em memória, por processo: é o suficiente para segurar robô de formulário, e não vira
/// dependência de infraestrutura nova. Num deploy com mais de uma instância o limite é por
/// instância — se um dia precisar ser global, é aqui que ele muda.
#[derive(Clone, Default)]
pub struct Limitador {
    marcas: Arc<Mutex<HashMap<String, Vec<OffsetDateTime>>>>,
}

impl Limitador {
    /// Conta a requisição e diz se ela passou.
    ///
    /// # Errors
    ///
    /// [`PublicLinkError::TooMany`] quando a chave estourou o limite na janela.
    pub fn permitir(
        &self,
        chave: &str,
        limite: usize,
        now: OffsetDateTime,
    ) -> Result<(), PublicLinkError> {
        let mut marcas = self
            .marcas
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        let janela = now - Duration::minutes(JANELA_MINUTOS);

        let da_chave = marcas.entry(chave.to_owned()).or_default();
        da_chave.retain(|marca| *marca > janela);

        if da_chave.len() >= limite {
            return Err(PublicLinkError::TooMany);
        }

        da_chave.push(now);

        Ok(())
    }

    /// Esquece as marcas de uma chave, para o teste não depender de relógio.
    pub fn limpar(&self, chave: &str) {
        let mut marcas = self
            .marcas
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        marcas.remove(chave);
    }
}

/// As regras do link público.
#[derive(Clone)]
pub struct PublicLinkService {
    hr: Arc<dyn HrRepository>,
    limitador: Limitador,
}

impl PublicLinkService {
    /// Junta o repositório de RH e o limitador.
    #[must_use]
    pub fn new(hr: Arc<dyn HrRepository>) -> Self {
        Self {
            hr,
            limitador: Limitador::default(),
        }
    }

    /// Cria (ou rotaciona) o link público da vaga.
    ///
    /// # Errors
    ///
    /// [`PublicLinkError::NotFound`] quando a vaga não existe, e
    /// [`PublicLinkError::Store`] quando o banco não responde.
    pub async fn create(
        &self,
        role_id: &str,
        expires_at: Option<OffsetDateTime>,
        now: OffsetDateTime,
    ) -> Result<(HiringPublicLink, String), PublicLinkError> {
        let vaga = self
            .hr
            .hiring()
            .await?
            .into_iter()
            .find(|vaga| vaga.id == role_id)
            .ok_or(PublicLinkError::NotFound)?;

        if !vaga.open {
            return Err(PublicLinkError::Closed);
        }

        let token = Uuid::new_v4().simple().to_string();
        let link = self
            .hr
            .create_public_link(&vaga.id, &token, expires_at, now)
            .await?;

        let caminho = format!("{LINK}/{}", link.token);

        Ok((link, caminho))
    }

    /// O link vivo da vaga, se houver.
    ///
    /// # Errors
    ///
    /// [`PublicLinkError::Store`] quando o banco não responde.
    pub async fn current(
        &self,
        role_id: &str,
    ) -> Result<Option<HiringPublicLink>, PublicLinkError> {
        Ok(self.hr.public_link(role_id).await?)
    }

    /// Revoga o link da vaga.
    ///
    /// # Errors
    ///
    /// [`PublicLinkError::NotFound`] quando a vaga não tinha link vivo.
    pub async fn revoke(&self, role_id: &str, now: OffsetDateTime) -> Result<(), PublicLinkError> {
        if self.hr.revoke_public_link(role_id, now).await? {
            return Ok(());
        }

        Err(PublicLinkError::NotFound)
    }

    /// A vaga de um token, para a página pública.
    ///
    /// # Errors
    ///
    /// [`PublicLinkError::NotFound`] para token inválido, revogado ou vencido — a mesma
    /// resposta nos três casos, para não revelar se o token existiu.
    pub async fn opening(
        &self,
        token: &str,
        now: OffsetDateTime,
    ) -> Result<PublicOpening, PublicLinkError> {
        let abertura = self
            .hr
            .opening_by_token(token, now)
            .await?
            .ok_or(PublicLinkError::NotFound)?;

        if !abertura.open {
            return Err(PublicLinkError::Closed);
        }

        Ok(abertura)
    }

    /// Registra a candidatura que chegou pelo link.
    ///
    /// # Errors
    ///
    /// [`PublicLinkError::Invalid`] quando o corpo não passa (inclusive sem
    /// consentimento), [`PublicLinkError::TooMany`] quando a porta está sob ataque e
    /// [`PublicLinkError::NotFound`] para token inválido.
    pub async fn apply(
        &self,
        token: &str,
        corpo: &Value,
        ip: &str,
        now: OffsetDateTime,
    ) -> Result<(), PublicLinkError> {
        // O limite vem antes de qualquer leitura do banco: é o que segura o robô.
        self.limitador
            .permitir(&format!("ip:{ip}"), LIMITE_POR_IP, now)?;
        self.limitador
            .permitir(&format!("token:{token}"), LIMITE_POR_TOKEN, now)?;

        let objeto = corpo
            .as_object()
            .ok_or(PublicLinkError::Invalid("Corpo invalido"))?;

        // Campo armadilha: robô preenche o que está escondido, gente não. A resposta é a
        // mesma de uma candidatura aceita, para o robô não aprender a regra.
        if objeto
            .get("website")
            .and_then(Value::as_str)
            .is_some_and(|valor| !valor.trim().is_empty())
        {
            return Ok(());
        }

        let abertura = self.opening(token, now).await?;

        if !consentiu(objeto)? {
            return Err(PublicLinkError::Invalid(
                "Consentimento obrigatorio para guardar a candidatura",
            ));
        }

        let novo = NewCandidate {
            role_id: abertura.role_id,
            name: texto(objeto, "name", MAX_NOME, "Nome obrigatorio")?,
            email: email(objeto)?,
            phone: opcional(objeto, "phone", MAX_TELEFONE)?,
            linkedin_url: opcional(objeto, "linkedinUrl", MAX_PERFIL)?,
            resume_attachment_id: opcional(objeto, "resumeAttachmentId", 64)?,
            source: "site".to_owned(),
            consent_at: now,
            retention_until: now + Duration::days(RETENCAO_DIAS),
            now,
        };

        // Candidatura repetida não é erro para quem se candidatou de novo: a resposta é a
        // mesma, e a vaga não ganha dois registros da mesma pessoa.
        self.hr.create_candidate(&novo).await?;

        Ok(())
    }
}

/// O caminho público do formulário, sem o esquema e o host.
const LINK: &str = "/api/v1/public/vagas";

/// O consentimento: obrigatório e booleano.
fn consentiu(objeto: &Map<String, Value>) -> Result<bool, PublicLinkError> {
    match objeto.get("consent") {
        Some(Value::Bool(consentiu)) => Ok(*consentiu),
        Some(Value::Null) | None => Ok(false),
        Some(_outro) => Err(PublicLinkError::Invalid("Consentimento invalido")),
    }
}

/// Um texto obrigatório, já sem espaço nas pontas.
fn texto(
    objeto: &Map<String, Value>,
    campo: &str,
    limite: usize,
    mensagem: &'static str,
) -> Result<String, PublicLinkError> {
    let valor = objeto
        .get(campo)
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|valor| !valor.is_empty())
        .ok_or(PublicLinkError::Invalid(mensagem))?;

    if valor.chars().count() > limite {
        return Err(PublicLinkError::Invalid("Campo acima do limite"));
    }

    Ok(valor.to_owned())
}

/// Um texto opcional: vazio vira ausente.
fn opcional(
    objeto: &Map<String, Value>,
    campo: &str,
    limite: usize,
) -> Result<Option<String>, PublicLinkError> {
    let Some(valor) = objeto.get(campo).filter(|valor| !valor.is_null()) else {
        return Ok(None);
    };

    let texto = valor
        .as_str()
        .ok_or(PublicLinkError::Invalid("Campo invalido"))?
        .trim();

    if texto.is_empty() {
        return Ok(None);
    }

    if texto.chars().count() > limite {
        return Err(PublicLinkError::Invalid("Campo acima do limite"));
    }

    Ok(Some(texto.to_owned()))
}

/// O e-mail, com a conferência mínima que evita lixo no banco.
fn email(objeto: &Map<String, Value>) -> Result<String, PublicLinkError> {
    let email = texto(objeto, "email", MAX_EMAIL, "E-mail obrigatorio")?;

    let (antes, depois) = email
        .split_once('@')
        .ok_or(PublicLinkError::Invalid("E-mail invalido"))?;

    if antes.is_empty() || !depois.contains('.') || depois.starts_with('.') {
        return Err(PublicLinkError::Invalid("E-mail invalido"));
    }

    Ok(email.to_lowercase())
}
