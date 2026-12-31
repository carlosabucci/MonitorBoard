//! RH: notas, vagas, pulse e kudos.
//!
//! Tudo aqui é dado de pessoa, então a leitura inteira exige `view:hr_notes` — é o
//! `@Auth` da classe no Nest, inclusive nas rotas de kudo. O que não tem fonte no
//! banco (categoria do kudo, reação) volta `null`: zero seria informação falsa.

use std::future::Future;
use std::pin::Pin;

use serde_json::Value;
use time::OffsetDateTime;

/// Uma nota de RH como o banco a guarda.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct HrNote {
    /// Id.
    pub id: String,
    /// De quem é a nota.
    pub subject_id: String,
    /// Quem escreveu.
    pub author_id: String,
    /// Título.
    pub title: String,
    /// Corpo.
    pub body: String,
    /// Se é privada.
    pub private: bool,
    /// Criação.
    pub created_at: OffsetDateTime,
    /// Última alteração.
    pub updated_at: OffsetDateTime,
}

/// Uma pessoa, no resumo que a nota e o ranking mostram.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct HrPerson {
    /// Id.
    pub id: String,
    /// Nome.
    pub name: String,
    /// Iniciais.
    pub initials: String,
}

/// A nota com as duas pessoas que a tela mostra.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct HrNoteView {
    /// A nota.
    pub note: HrNote,
    /// De quem é.
    pub subject: Option<HrPerson>,
    /// Quem escreveu.
    pub author: Option<HrPerson>,
}

/// O que a criação de nota pede.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NewHrNote {
    /// De quem é.
    pub subject_id: String,
    /// Título.
    pub title: String,
    /// Corpo.
    pub body: String,
    /// Se é privada.
    pub private: bool,
    /// Quem escreveu.
    pub author_id: String,
}

/// Etapa da vaga, como o enum `HiringStage` do Prisma.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum HiringStage {
    /// Triagem.
    Screening,
    /// Técnica.
    Technical,
    /// Entrevista.
    Interview,
    /// Proposta.
    Offer,
    /// Contratado.
    Hired,
    /// Recusado.
    Rejected,
}

impl HiringStage {
    /// O texto que o banco guarda.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Screening => "screening",
            Self::Technical => "technical",
            Self::Interview => "interview",
            Self::Offer => "offer",
            Self::Hired => "hired",
            Self::Rejected => "rejected",
        }
    }

    /// A etapa a partir do texto do banco.
    #[must_use]
    pub fn from_db(valor: &str) -> Option<Self> {
        match valor {
            "screening" => Some(Self::Screening),
            "technical" => Some(Self::Technical),
            "interview" => Some(Self::Interview),
            "offer" => Some(Self::Offer),
            "hired" => Some(Self::Hired),
            "rejected" => Some(Self::Rejected),
            _outro => None,
        }
    }
}

/// Uma vaga como o banco a guarda.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct HiringRole {
    /// Id.
    pub id: String,
    /// Título.
    pub title: String,
    /// Departamento.
    pub dept: String,
    /// Etapa.
    pub stage: HiringStage,
    /// Candidatos.
    pub candidates: i32,
    /// Prazo.
    pub deadline: Option<OffsetDateTime>,
    /// Urgência.
    pub urgency: String,
    /// Cor da urgência.
    pub urgency_color: String,
    /// Se está aberta.
    pub open: bool,
    /// Anúncio da vaga: o link que a tela abre.
    pub link_vaga: Option<String>,
    /// País do contrato, ISO 3166-1 alpha-2. É o que decide a lista de contratos.
    pub pais: Option<String>,
    /// Unidade federativa do contrato.
    pub regiao: Option<String>,
    /// Contrato do país (`clt`, `pj`, `w2`...).
    pub tipo_contrato: Option<String>,
    /// Como o trabalho acontece: `remoto`, `hibrido` ou `presencial`.
    pub modelo_trabalho: Option<String>,
    /// Cidade onde a pessoa precisa estar. Remota não exige.
    pub cidade: Option<String>,
    /// Senioridade, no vocabulário da empresa.
    pub senioridade: Option<String>,
    /// Lista curta de stack e requisitos, na ordem digitada.
    pub requisitos: Vec<String>,
    /// Remuneração mínima, inteiro na unidade principal da moeda.
    pub remuneracao_min: Option<i32>,
    /// Remuneração máxima, quando a vaga anuncia faixa.
    pub remuneracao_max: Option<i32>,
    /// Moeda do valor (`BRL`, `USD`).
    pub moeda: Option<String>,
    /// Período do valor: `hora`, `dia`, `mes` ou `ano`.
    pub periodo_remuneracao: Option<String>,
    /// Criação.
    pub created_at: OffsetDateTime,
    /// Última alteração.
    pub updated_at: OffsetDateTime,
}

/// O que a criação de vaga pede.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NewHiringRole {
    /// Título.
    pub title: String,
    /// Departamento.
    pub dept: String,
    /// Etapa.
    pub stage: HiringStage,
    /// Candidatos.
    pub candidates: i32,
    /// Prazo.
    pub deadline: Option<OffsetDateTime>,
    /// Urgência.
    pub urgency: String,
    /// Cor da urgência.
    pub urgency_color: String,
    /// Se está aberta.
    pub open: bool,
    /// Anúncio da vaga.
    pub link_vaga: Option<String>,
    /// País do contrato.
    pub pais: Option<String>,
    /// Unidade federativa.
    pub regiao: Option<String>,
    /// Contrato do país.
    pub tipo_contrato: Option<String>,
    /// Como o trabalho acontece.
    pub modelo_trabalho: Option<String>,
    /// Cidade onde a pessoa trabalha.
    pub cidade: Option<String>,
    /// Senioridade.
    pub senioridade: Option<String>,
    /// Requisitos, na ordem digitada e sem repetido.
    pub requisitos: Vec<String>,
    /// Remuneração mínima.
    pub remuneracao_min: Option<i32>,
    /// Remuneração máxima.
    pub remuneracao_max: Option<i32>,
    /// Moeda do valor.
    pub moeda: Option<String>,
    /// Período do valor.
    pub periodo_remuneracao: Option<String>,
}

/// O que a edição da vaga pode mudar. `None` não mexe.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct HiringRoleChange {
    /// Título.
    pub title: Option<String>,
    /// Departamento.
    pub dept: Option<String>,
    /// Etapa.
    pub stage: Option<HiringStage>,
    /// Candidatos.
    pub candidates: Option<i32>,
    /// Prazo.
    pub deadline: Option<OffsetDateTime>,
    /// Urgência.
    pub urgency: Option<String>,
    /// Cor da urgência.
    pub urgency_color: Option<String>,
    /// Se está aberta.
    pub open: Option<bool>,
    /// Anúncio da vaga.
    pub link_vaga: Option<String>,
    /// País do contrato.
    pub pais: Option<String>,
    /// Unidade federativa.
    pub regiao: Option<String>,
    /// Contrato do país.
    pub tipo_contrato: Option<String>,
    /// Como o trabalho acontece.
    pub modelo_trabalho: Option<String>,
    /// Cidade onde a pessoa trabalha.
    pub cidade: Option<String>,
    /// Senioridade.
    pub senioridade: Option<String>,
    /// Requisitos, quando vieram.
    pub requisitos: Option<Vec<String>>,
    /// Remuneração mínima.
    pub remuneracao_min: Option<i32>,
    /// Remuneração máxima.
    pub remuneracao_max: Option<i32>,
    /// Moeda do valor.
    pub moeda: Option<String>,
    /// Período do valor.
    pub periodo_remuneracao: Option<String>,
}

/// Categoria do kudo (#1129), no enum `CategoriaDeKudo` do Prisma.
///
/// Lista fechada e a mesma do web: o app monta o rótulo de cada valor a partir de um
/// mapa, e um valor fora daqui viraria pílula vazia em vez de erro.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum CategoriaDeKudo {
    /// Inovação.
    Inovacao,
    /// Colaboração.
    Colaboracao,
    /// Liderança.
    Lideranca,
    /// Resultado.
    Resultado,
    /// Apoio.
    Apoio,
    /// Qualidade.
    Qualidade,
}

impl CategoriaDeKudo {
    /// As seis categorias, na ordem do enum.
    pub const ALL: [Self; 6] = [
        Self::Inovacao,
        Self::Colaboracao,
        Self::Lideranca,
        Self::Resultado,
        Self::Apoio,
        Self::Qualidade,
    ];

    /// O texto que o banco guarda.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Inovacao => "inovacao",
            Self::Colaboracao => "colaboracao",
            Self::Lideranca => "lideranca",
            Self::Resultado => "resultado",
            Self::Apoio => "apoio",
            Self::Qualidade => "qualidade",
        }
    }

    /// A categoria a partir do texto do banco ou do corpo.
    #[must_use]
    pub fn from_db(raw: &str) -> Option<Self> {
        Self::ALL
            .into_iter()
            .find(|categoria| categoria.as_str() == raw)
    }
}

/// Um kudo como o banco o guarda.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Kudos {
    /// Id.
    pub id: String,
    /// Quem deu.
    pub giver_id: String,
    /// Quem recebeu.
    pub to_id: String,
    /// Mensagem.
    pub message: String,
    /// Categoria, nula nos kudos anteriores à #1129.
    pub categoria: Option<CategoriaDeKudo>,
    /// Quando.
    pub created_at: OffsetDateTime,
}

/// Um kudo do mês, no recorte que o agregado precisa.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct KudoDoMes {
    /// Quem recebeu.
    pub to_id: String,
    /// Categoria, quando tem.
    pub categoria: Option<CategoriaDeKudo>,
}

/// Quantos kudos do mês caíram em cada categoria.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct CategoriaDoMes {
    /// A categoria.
    pub categoria: CategoriaDeKudo,
    /// Quantos kudos.
    pub kudos: i64,
}

/// O kudo com as duas pessoas que a tela mostra.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct KudosView {
    /// O kudo.
    pub kudos: Kudos,
    /// Quem deu.
    pub giver: Option<HrPerson>,
    /// Quem recebeu.
    pub receiver: Option<HrPerson>,
}

/// Quantos respondentes o pulse precisa para o número sair.
///
/// Abaixo disso o resultado agregado identifica quem respondeu, e a pesquisa
/// deixa de ser anônima (#158 §7).
pub const MIN_RESPONDENTES_PULSE: i32 = 3;

/// A pesquisa de pulse como o banco a guarda.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PulseSurvey {
    /// Id.
    pub id: String,
    /// Semana.
    pub week: i32,
    /// Ano.
    pub year: i32,
    /// Satisfação.
    pub satisfaction: i32,
    /// Carga de trabalho.
    pub workload: i32,
    /// Reconhecimento.
    pub recognition: i32,
    /// Alinhamento.
    pub alignment: i32,
    /// Quantos responderam.
    pub response_count: i32,
    /// Quantos eram esperados.
    pub total_expected: i32,
    /// Criação.
    pub created_at: OffsetDateTime,
}

impl PulseSurvey {
    /// Se os números desta pesquisa podem sair para a tela.
    #[must_use]
    pub fn publica(&self) -> bool {
        self.response_count >= MIN_RESPONDENTES_PULSE
    }
}

/// O link público de candidatura de uma vaga (#966).
///
/// O token na URL é a credencial do candidato: a rota não pede sessão, e por isso o link
/// é revogável e tem prazo. Ele também deixa de valer quando a vaga fecha — essa parte é
/// regra de leitura, não coluna, para não depender de alguém lembrar de revogar.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct HiringPublicLink {
    /// Id.
    pub id: String,
    /// A vaga.
    pub role_id: String,
    /// O segredo que vai na URL.
    pub token: String,
    /// Quando foi criado.
    pub created_at: OffsetDateTime,
    /// Até quando vale, quando o RH marcou prazo.
    pub expires_at: Option<OffsetDateTime>,
    /// Quando foi revogado; nulo enquanto vale.
    pub revoked_at: Option<OffsetDateTime>,
}

impl HiringPublicLink {
    /// Se o link ainda vale no instante dado.
    #[must_use]
    pub fn vivo(&self, now: OffsetDateTime) -> bool {
        self.revoked_at.is_none() && self.expires_at.is_none_or(|ate| ate > now)
    }
}

/// A vaga como o candidato a vê: só o que pode ser público.
///
/// Sem id interno, sem contagem de candidato e sem lista de quem já se candidatou: o token
/// não expõe identificador nem movimento da vaga.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PublicRole {
    /// Título.
    pub title: String,
    /// Departamento.
    pub dept: String,
    /// Como o trabalho acontece.
    pub modelo_trabalho: Option<String>,
    /// Contrato (`clt`, `pj`, `w2`...).
    pub tipo_contrato: Option<String>,
    /// Cidade, quando a vaga exige uma.
    pub cidade: Option<String>,
    /// Senioridade.
    pub senioridade: Option<String>,
    /// Requisitos, na ordem digitada.
    pub requisitos: Vec<String>,
    /// Remuneração mínima.
    pub remuneracao_min: Option<i32>,
    /// Remuneração máxima.
    pub remuneracao_max: Option<i32>,
    /// Moeda.
    pub moeda: Option<String>,
    /// País do contrato.
    pub pais: Option<String>,
}

/// O que a rota pública devolve: a vaga e se ela ainda aceita candidatura.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PublicOpening {
    /// A vaga, no recorte público.
    pub role: PublicRole,
    /// A vaga em si.
    pub role_id: String,
    /// Se a vaga está aberta. Fechada, o link não serve para nada.
    pub open: bool,
}

/// A candidatura que chega pelo link público.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NewCandidate {
    /// A vaga.
    pub role_id: String,
    /// Nome.
    pub name: String,
    /// E-mail de contato.
    pub email: String,
    /// Telefone, quando informado.
    pub phone: Option<String>,
    /// Perfil, quando informado.
    pub linkedin_url: Option<String>,
    /// Currículo, quando enviado pelo caminho do anexo privado.
    pub resume_attachment_id: Option<String>,
    /// De onde veio: `site` no link público.
    pub source: String,
    /// Quando a pessoa consentiu.
    pub consent_at: OffsetDateTime,
    /// Até quando o dado pode ficar guardado.
    pub retention_until: OffsetDateTime,
    /// O instante da candidatura.
    pub now: OffsetDateTime,
}

/// A linha de auditoria que o RH grava ao remover uma nota.
///
/// A nota de RH é o dado mais sensível do sistema: quem apagou, o quê e quando
/// ficam em `AuditLog`, com o mesmo desenho do `PeopleAudit` das pessoas.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct HrAudit {
    /// Quem apagou.
    pub actor_id: String,
    /// Ação, como o enum `AuditAction` do Prisma escreve.
    pub action: &'static str,
    /// Id da nota removida.
    pub note_id: String,
    /// A nota como estava, para o rastro.
    pub old_value: Option<Value>,
}

/// Falha ao ler ou gravar no RH.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum HrStoreError {
    /// O banco não respondeu ou recusou a consulta.
    #[error("banco indisponivel: {0}")]
    Unavailable(String),
    /// O registro não existe.
    #[error("registro não encontrado")]
    NotFound,
}

/// Port: RH. O adapter vive na borda.
pub trait HrRepository: Send + Sync {
    /// As notas, todas ou de uma pessoa, da mais recente para a mais antiga.
    fn notes(
        &self,
        subject_id: Option<&str>,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<HrNoteView>, HrStoreError>> + Send + '_>>;

    /// Uma nota pelo id.
    fn find_note(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<HrNote>, HrStoreError>> + Send + '_>>;

    /// Se a conta existe.
    fn user_exists(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<bool, HrStoreError>> + Send + '_>>;

    /// Cria a nota.
    fn create_note(
        &self,
        nova: NewHrNote,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<HrNote, HrStoreError>> + Send + '_>>;

    /// Apaga a nota e grava o rastro da remoção, na mesma transação.
    ///
    /// Um sem o outro não pode acontecer: nota de RH não pode sumir sem rastro,
    /// nem o rastro pode apontar para nota que continua no banco.
    fn delete_note(
        &self,
        id: &str,
        entry: HrAudit,
    ) -> Pin<Box<dyn Future<Output = Result<(), HrStoreError>> + Send + '_>>;

    /// As vagas, da mais recente para a mais antiga.
    fn hiring(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<HiringRole>, HrStoreError>> + Send + '_>>;

    /// Cria a vaga.
    fn create_hiring(
        &self,
        nova: NewHiringRole,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<HiringRole, HrStoreError>> + Send + '_>>;

    /// Aplica a edição da vaga.
    fn update_hiring(
        &self,
        id: &str,
        change: HiringRoleChange,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<HiringRole, HrStoreError>> + Send + '_>>;

    /// A última pesquisa de pulse.
    fn latest_survey(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Option<PulseSurvey>, HrStoreError>> + Send + '_>>;

    /// Os últimos kudos, do mais recente para o mais antigo.
    fn latest_kudos(
        &self,
        limite: i64,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<KudosView>, HrStoreError>> + Send + '_>>;

    /// Os kudos desde o instante, no recorte do agregado do mês.
    fn kudos_since(
        &self,
        desde: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<KudoDoMes>, HrStoreError>> + Send + '_>>;

    /// Quantas contas ativas existem.
    /// Cria (ou rotaciona) o link público da vaga.
    fn create_public_link(
        &self,
        role_id: &str,
        token: &str,
        expires_at: Option<OffsetDateTime>,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<HiringPublicLink, HrStoreError>> + Send + '_>>;

    /// O link público vivo da vaga, se houver.
    fn public_link(
        &self,
        role_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<HiringPublicLink>, HrStoreError>> + Send + '_>>;

    /// Revoga o link vivo da vaga. `false` quando não havia um.
    fn revoke_public_link(
        &self,
        role_id: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<bool, HrStoreError>> + Send + '_>>;

    /// A vaga de um token vivo, no recorte público.
    fn opening_by_token(
        &self,
        token: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Option<PublicOpening>, HrStoreError>> + Send + '_>>;

    /// Grava a candidatura. `false` quando a pessoa já se candidatou a esta vaga.
    fn create_candidate(
        &self,
        novo: &NewCandidate,
    ) -> Pin<Box<dyn Future<Output = Result<bool, HrStoreError>> + Send + '_>>;

    fn active_user_count(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<i64, HrStoreError>> + Send + '_>>;

    /// As pessoas de uma lista de ids.
    fn people_by_ids(
        &self,
        ids: &[String],
    ) -> Pin<Box<dyn Future<Output = Result<Vec<HrPerson>, HrStoreError>> + Send + '_>>;

    /// Grava o kudo.
    fn create_kudos(
        &self,
        giver_id: &str,
        to_id: &str,
        message: &str,
        categoria: Option<CategoriaDeKudo>,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Kudos, HrStoreError>> + Send + '_>>;
}
