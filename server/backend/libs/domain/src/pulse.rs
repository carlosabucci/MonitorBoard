//! Ciclos de pulse: uma rodada da pesquisa, com as perguntas e os convidados dela (#1073).
//!
//! O `PulseSurvey` guarda o agregado da semana; o ciclo guarda a rodada: quais perguntas
//! foram feitas, com que escala, para quem, e o que cada pessoa respondeu. É o que
//! permite comparar dois ciclos sem comparar coisas diferentes.

use std::collections::HashMap;
use std::future::Future;
use std::pin::Pin;

use time::OffsetDateTime;

/// Se o ciclo aceita resposta.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum PulseCycleStatus {
    /// Recebe resposta.
    Aberto,
    /// Fechado: o que entrou fica, e nada novo entra.
    Fechado,
}

impl PulseCycleStatus {
    /// Os dois estados, na ordem do enum.
    pub const ALL: [Self; 2] = [Self::Aberto, Self::Fechado];

    /// O texto que o banco guarda.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Aberto => "aberto",
            Self::Fechado => "fechado",
        }
    }

    /// Lê o estado gravado.
    #[must_use]
    pub fn from_db(texto: &str) -> Option<Self> {
        Self::ALL
            .into_iter()
            .find(|estado| estado.as_str() == texto)
    }
}

/// Um ciclo de pesquisa.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PulseCycle {
    /// Id.
    pub id: String,
    /// Nome, como o RH o chamou ("2027-Q1").
    pub name: String,
    /// Quando começou.
    pub starts_at: OffsetDateTime,
    /// Quando termina, se já foi marcado.
    pub ends_at: Option<OffsetDateTime>,
    /// Aberto ou fechado.
    pub status: PulseCycleStatus,
    /// Quem abriu.
    pub created_by_id: Option<String>,
    /// Criação.
    pub created_at: OffsetDateTime,
    /// Quando fechou.
    pub closed_at: Option<OffsetDateTime>,
}

impl PulseCycle {
    /// Se aceita resposta nova.
    #[must_use]
    pub const fn aberto(&self) -> bool {
        matches!(self.status, PulseCycleStatus::Aberto)
    }
}

/// Uma pergunta, congelada no ciclo.
///
/// O texto e a nota máxima são cópia: mudar o cadastro depois não muda o que foi
/// perguntado, senão a comparação entre ciclos passaria a somar escalas diferentes.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PulseCycleQuestion {
    /// Id.
    pub id: String,
    /// O ciclo.
    pub cycle_id: String,
    /// Ordem na tela, começando em 1.
    pub position: i32,
    /// O texto perguntado.
    pub text: String,
    /// A maior nota possível nesta pergunta.
    pub max_score: i32,
}

/// Uma resposta, já sem quem respondeu.
///
/// A pessoa fica no banco (é ela que responde uma vez por pergunta), mas o que sai do
/// store para o cálculo é só a nota: agregado que carrega o nome não é anônimo.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct PulseCycleScore {
    /// A pergunta.
    pub position: i32,
    /// A nota dada.
    pub score: i32,
    /// A maior nota possível na pergunta.
    pub max_score: i32,
}

/// A pergunta de um ciclo novo.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NewPulseQuestion {
    /// Ordem na tela.
    pub position: i32,
    /// O texto.
    pub text: String,
    /// A maior nota possível.
    pub max_score: i32,
}

/// O ciclo que está sendo aberto.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NewPulseCycle {
    /// Nome.
    pub name: String,
    /// Quando começa.
    pub starts_at: OffsetDateTime,
    /// Quando termina.
    pub ends_at: Option<OffsetDateTime>,
    /// Quem abriu.
    pub created_by_id: Option<String>,
    /// As perguntas, congeladas.
    pub questions: Vec<NewPulseQuestion>,
    /// Os convidados, congelados.
    pub guests: Vec<String>,
    /// O instante da abertura.
    pub now: OffsetDateTime,
}

/// O que a lista de ciclos mostra por ciclo.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct PulseCycleCounts {
    /// Quantos convidados o ciclo teve.
    pub guests: i64,
    /// Quantas pessoas responderam.
    pub respondents: i64,
}

/// Os números de cada ciclo, por id do ciclo.
pub type PulseCountsByCycle = HashMap<String, PulseCycleCounts>;

/// As notas de cada ciclo, por id do ciclo.
pub type PulseScoresByCycle = HashMap<String, Vec<PulseCycleScore>>;

/// Falha do store de ciclos.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PulseCycleStoreError {
    /// O ciclo não existe.
    NotFound,
    /// O banco não respondeu.
    Unavailable(String),
}

/// A porta dos ciclos no banco.
pub trait PulseCycleRepository: Send + Sync {
    /// Abre o ciclo: fecha o aberto, grava as perguntas e os convidados.
    fn create(
        &self,
        novo: &NewPulseCycle,
    ) -> Pin<Box<dyn Future<Output = Result<PulseCycle, PulseCycleStoreError>> + Send + '_>>;

    /// O ciclo pelo id.
    fn find(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<PulseCycle>, PulseCycleStoreError>> + Send + '_>>;

    /// O ciclo aberto, se houver.
    fn open(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Option<PulseCycle>, PulseCycleStoreError>> + Send + '_>>;

    /// Todos os ciclos, do mais recente para o mais antigo.
    fn list(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<PulseCycle>, PulseCycleStoreError>> + Send + '_>>;

    /// As perguntas do ciclo, na ordem da tela.
    fn questions(
        &self,
        cycle_id: &str,
    ) -> Pin<
        Box<dyn Future<Output = Result<Vec<PulseCycleQuestion>, PulseCycleStoreError>> + Send + '_>,
    >;

    /// Quantos convidados e quantas pessoas responderam.
    fn counts(
        &self,
        cycle_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<PulseCycleCounts, PulseCycleStoreError>> + Send + '_>>;

    /// As notas do ciclo, por pergunta, sem identificar quem respondeu.
    fn scores(
        &self,
        cycle_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<PulseCycleScore>, PulseCycleStoreError>> + Send + '_>>;

    /// Quantos convidados e quantas pessoas responderam, por ciclo, numa consulta só.
    ///
    /// Existe para a listagem não pagar duas idas ao banco por ciclo; o mapa é a chave
    /// que o serviço já tem em mãos.
    fn counts_many(
        &self,
        cycle_ids: &[String],
    ) -> Pin<Box<dyn Future<Output = Result<PulseCountsByCycle, PulseCycleStoreError>> + Send + '_>>;

    /// As notas de cada ciclo, por pergunta, sem identificar quem respondeu.
    fn scores_many(
        &self,
        cycle_ids: &[String],
    ) -> Pin<Box<dyn Future<Output = Result<PulseScoresByCycle, PulseCycleStoreError>> + Send + '_>>;

    /// Se a pessoa foi convidada para o ciclo.
    fn is_guest(
        &self,
        cycle_id: &str,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<bool, PulseCycleStoreError>> + Send + '_>>;

    /// Grava (ou corrige) a resposta de uma pessoa numa pergunta.
    fn answer(
        &self,
        cycle_id: &str,
        question_id: &str,
        user_id: &str,
        score: i32,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), PulseCycleStoreError>> + Send + '_>>;
}
