//! Calendário: os eventos do usuário, com criador e participantes.
//!
//! O evento guarda `date` como texto `AAAA-MM-DD` e `time`/`endTime` como texto
//! `HH:MM`, que é o que o Prisma guarda hoje e o que o app lê. Quem converte para o
//! fuso do cliente é o app: a API devolve o texto, sem inventar instante.
//!
//! A lista é uma consulta só: participantes vêm de um `json_agg` correlacionado, não
//! de uma consulta por evento.

use std::future::Future;
use std::pin::Pin;

use serde::{Deserialize, Serialize};
use time::OffsetDateTime;

/// Tipo do evento, como o enum `CalendarEventType` do Prisma.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CalendarEventType {
    /// Compromisso comum.
    Event,
    /// Reunião.
    Meeting,
}

impl CalendarEventType {
    /// O texto que o banco guarda.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Event => "event",
            Self::Meeting => "meeting",
        }
    }

    /// O tipo a partir do texto do banco.
    #[must_use]
    pub fn from_db(valor: &str) -> Option<Self> {
        match valor {
            "event" => Some(Self::Event),
            "meeting" => Some(Self::Meeting),
            _outro => None,
        }
    }
}

/// Quem criou o evento: o `creator.select` do Nest, sem o avatar.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CalendarPerson {
    /// Id.
    pub id: String,
    /// Nome exibido.
    pub name: String,
    /// Iniciais.
    pub initials: String,
}

/// Um participante do evento: o `attendees.select` do Nest, com o avatar.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CalendarParticipant {
    /// Id.
    pub id: String,
    /// Nome exibido.
    pub name: String,
    /// Iniciais.
    pub initials: String,
    /// Gradiente do avatar.
    #[serde(rename = "avatarGradient")]
    pub avatar_gradient: String,
}

/// Um evento como o banco o guarda.
#[derive(Debug, Clone, PartialEq)]
pub struct CalendarEvent {
    /// Id.
    pub id: String,
    /// Título.
    pub title: String,
    /// Descrição.
    pub description: Option<String>,
    /// Dia, `AAAA-MM-DD`.
    pub date: String,
    /// Hora de início, `HH:MM`.
    pub time: Option<String>,
    /// Hora de fim, `HH:MM`.
    pub end_time: Option<String>,
    /// Cor do evento na grade.
    pub color: String,
    /// Tipo.
    pub event_type: CalendarEventType,
    /// Criação.
    pub created_at: Option<OffsetDateTime>,
    /// Última alteração.
    pub updated_at: Option<OffsetDateTime>,
    /// Quem criou.
    pub creator: Option<CalendarPerson>,
    /// Os participantes, sem o criador a menos que ele tenha sido incluído.
    pub attendees: Vec<CalendarParticipant>,
}

/// O token do feed iCal de uma pessoa (#1066).
///
/// O token é a credencial do feed: quem tem a URL vê o calendário, e por isso ele é
/// revogável. Revogado não some da tabela — fica o registro de quando o feed caiu.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CalendarFeed {
    /// Id.
    pub id: String,
    /// De quem é o calendário.
    pub user_id: String,
    /// O segredo que vai na URL.
    pub token: String,
    /// Quando foi criado.
    pub created_at: OffsetDateTime,
    /// Quando foi revogado; nulo enquanto vale.
    pub revoked_at: Option<OffsetDateTime>,
}

impl CalendarFeed {
    /// Se o token ainda vale.
    #[must_use]
    pub const fn vivo(&self) -> bool {
        self.revoked_at.is_none()
    }
}

/// O que a criação pede.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NewCalendarEvent {
    /// Título.
    pub title: String,
    /// Descrição.
    pub description: Option<String>,
    /// Dia.
    pub date: String,
    /// Início.
    pub time: Option<String>,
    /// Fim.
    pub end_time: Option<String>,
    /// Cor.
    pub color: String,
    /// Tipo.
    pub event_type: CalendarEventType,
    /// Quem cria.
    pub creator_id: String,
    /// Quem participa, já com o criador incluído.
    pub attendee_ids: Vec<String>,
}

/// O que a edição pode mudar. `None` não mexe.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct CalendarEventChange {
    /// Título.
    pub title: Option<String>,
    /// Descrição.
    pub description: Option<String>,
    /// Dia.
    pub date: Option<String>,
    /// Início.
    pub time: Option<String>,
    /// Fim.
    pub end_time: Option<String>,
    /// Cor.
    pub color: Option<String>,
    /// Tipo.
    pub event_type: Option<CalendarEventType>,
}

/// Uma leva de notificações iguais para vários participantes.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CalendarNotification {
    /// Quem recebe.
    pub user_ids: Vec<String>,
    /// Título.
    pub title: String,
    /// Corpo.
    pub body: String,
    /// Ícone.
    pub icon: String,
    /// Fundo do ícone.
    pub icon_bg: String,
    /// Cor do ícone.
    pub icon_color: String,
    /// O evento que gerou a notificação.
    pub event_id: String,
}

/// A linha que a criação do evento deixa no mural de atividades.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CalendarActivity {
    /// Quem fez.
    pub user_id: String,
    /// O texto, com os pedaços em destaque entre chaves.
    pub text: String,
    /// Os pedaços em destaque.
    pub bold_parts: Vec<String>,
    /// Cor do ponto.
    pub dot_color: String,
    /// O evento.
    pub event_id: String,
}

/// Falha ao ler ou gravar eventos.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum CalendarStoreError {
    /// O banco não respondeu ou recusou a consulta.
    #[error("banco indisponivel: {0}")]
    Unavailable(String),
    /// O evento não existe (ou já foi removido).
    #[error("evento não encontrado")]
    NotFound,
}

/// Port: eventos do calendário. O adapter vive na borda.
pub trait CalendarRepository: Send + Sync {
    /// Os eventos vivos em que o usuário é criador ou participante, do dia mais
    /// antigo para o mais novo, cada um com criador e participantes numa consulta só.
    fn list_for_user(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<CalendarEvent>, CalendarStoreError>> + Send + '_>>;

    /// Um evento vivo pelo id.
    fn find(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<CalendarEvent>, CalendarStoreError>> + Send + '_>>;

    /// Os ids das contas vivas: o destino de um evento sem participantes escolhidos.
    fn active_user_ids(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<String>, CalendarStoreError>> + Send + '_>>;

    /// Cria o token do feed, revogando o anterior da mesma pessoa.
    fn create_feed(
        &self,
        user_id: &str,
        token: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<CalendarFeed, CalendarStoreError>> + Send + '_>>;

    /// O feed vivo do token, se ainda valer.
    fn find_feed(
        &self,
        token: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<CalendarFeed>, CalendarStoreError>> + Send + '_>>;

    /// Revoga o feed vivo da pessoa. `false` quando ela não tinha um.
    fn revoke_feed(
        &self,
        user_id: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<bool, CalendarStoreError>> + Send + '_>>;

    /// Cria o evento com os participantes.
    fn create(
        &self,
        novo: NewCalendarEvent,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<CalendarEvent, CalendarStoreError>> + Send + '_>>;

    /// Aplica a edição e devolve o evento novo.
    fn update(
        &self,
        id: &str,
        change: CalendarEventChange,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<CalendarEvent, CalendarStoreError>> + Send + '_>>;

    /// Marca o evento como removido, guardando a linha.
    fn soft_delete(
        &self,
        id: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), CalendarStoreError>> + Send + '_>>;

    /// Grava uma notificação para cada destinatário.
    fn notify(
        &self,
        notification: CalendarNotification,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), CalendarStoreError>> + Send + '_>>;

    /// Apaga as notificações ligadas ao evento.
    fn clear_notifications(
        &self,
        event_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), CalendarStoreError>> + Send + '_>>;

    /// Cancela o evento numa transação só: apaga as notificações antigas, grava a de
    /// cancelamento para os destinatários e faz o soft delete. Fora de uma transação, uma
    /// falha no meio deixaria o evento removido sem o aviso (#466).
    fn cancel_event(
        &self,
        event_id: &str,
        notification: CalendarNotification,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), CalendarStoreError>> + Send + '_>>;

    /// Grava a linha de atividade da criação.
    fn record_activity(
        &self,
        activity: CalendarActivity,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), CalendarStoreError>> + Send + '_>>;
}
