//! Férias e ausências: o pedido, a decisão e o saldo (#957).
//!
//! Ausência é **dia**, não intervalo de minutos: as datas são inclusivas e o número de
//! dias é calculado no servidor a partir da regra da empresa, nunca enviado pelo cliente.
//!
//! `AusenciaMedica` é dado pessoal sensível (LGPD art. 5º, II): o modelo guarda só o tipo
//! e as datas, e a visibilidade é regra do serviço — o domínio só sabe dizer o que é
//! sensível.

use std::future::Future;
use std::pin::Pin;

use time::{Date, OffsetDateTime};

/// O tipo de afastamento.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum AbsenceKind {
    /// Férias.
    Ferias,
    /// Folga.
    Folga,
    /// Licença.
    Licenca,
    /// Ausência médica: sensível, e por isso o tipo não sai para quem não é do RH.
    AusenciaMedica,
}

impl AbsenceKind {
    /// Os quatro tipos, na ordem do enum.
    pub const ALL: [Self; 4] = [
        Self::Ferias,
        Self::Folga,
        Self::Licenca,
        Self::AusenciaMedica,
    ];

    /// O texto que o banco guarda.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Ferias => "ferias",
            Self::Folga => "folga",
            Self::Licenca => "licenca",
            Self::AusenciaMedica => "ausencia_medica",
        }
    }

    /// Lê o tipo gravado.
    #[must_use]
    pub fn from_db(texto: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|tipo| tipo.as_str() == texto)
    }

    /// Se o tipo é dado sensível e não pode sair para quem não é do RH.
    #[must_use]
    pub const fn sensivel(self) -> bool {
        matches!(self, Self::AusenciaMedica)
    }
}

/// Onde o pedido está.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum AbsenceStatus {
    /// Esperando decisão.
    Solicitado,
    /// Aprovado.
    Aprovado,
    /// Recusado.
    Recusado,
    /// Cancelado por quem pediu.
    Cancelado,
}

impl AbsenceStatus {
    /// Os quatro estados, na ordem do enum.
    pub const ALL: [Self; 4] = [
        Self::Solicitado,
        Self::Aprovado,
        Self::Recusado,
        Self::Cancelado,
    ];

    /// O texto que o banco guarda.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Solicitado => "solicitado",
            Self::Aprovado => "aprovado",
            Self::Recusado => "recusado",
            Self::Cancelado => "cancelado",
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

/// Uma ausência como o banco a guarda.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Absence {
    /// Id.
    pub id: String,
    /// De quem é.
    pub user_id: String,
    /// Tipo.
    pub kind: AbsenceKind,
    /// Primeiro dia, inclusive.
    pub start_date: Date,
    /// Último dia, inclusive.
    pub end_date: Date,
    /// Dias úteis, calculados pelo servidor.
    pub days: i32,
    /// Onde está.
    pub status: AbsenceStatus,
    /// Texto livre de quem pediu.
    pub note: Option<String>,
    /// Quem decidiu.
    pub approved_by_id: Option<String>,
    /// Quando decidiu.
    pub approved_at: Option<OffsetDateTime>,
    /// Criação.
    pub created_at: OffsetDateTime,
    /// Última alteração.
    pub updated_at: OffsetDateTime,
}

/// O pedido que está sendo aberto.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NewAbsence {
    /// De quem é.
    pub user_id: String,
    /// Tipo.
    pub kind: AbsenceKind,
    /// Primeiro dia, inclusive.
    pub start_date: Date,
    /// Último dia, inclusive.
    pub end_date: Date,
    /// Dias úteis, calculados pelo serviço.
    pub days: i32,
    /// Texto livre.
    pub note: Option<String>,
    /// O instante do pedido.
    pub now: OffsetDateTime,
}

/// O que a listagem filtra.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct AbsenceFilter {
    /// Só deste estado.
    pub status: Option<AbsenceStatus>,
    /// Só o que termina a partir daqui.
    pub from: Option<Date>,
    /// Só o que começa até aqui.
    pub to: Option<Date>,
    /// Só desta pessoa.
    pub user_id: Option<String>,
}

/// A regra da empresa para um tipo de ausência.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct AbsenceRule {
    /// Tipo.
    pub kind: AbsenceKind,
    /// Dias de direito por período aquisitivo.
    pub entitlement_days: i32,
    /// Tamanho do período aquisitivo, em meses.
    pub accrual_months: i32,
    /// Antecedência mínima do pedido, em dias.
    pub min_notice_days: i32,
    /// Quantos dias podem ficar pendentes ao mesmo tempo.
    pub max_pending_days: i32,
    /// Última alteração.
    pub updated_at: OffsetDateTime,
}

/// Quem está fora num dia.
///
/// Sem tipo para quem não é do RH: a tela mostra "Indisponível", e o nome só existe para
/// o gestor saber com quem não contar naquele dia.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AwayToday {
    /// A pessoa.
    pub user_id: String,
    /// Nome, quando quem lê pode ver.
    pub name: String,
    /// Quando volta.
    pub back_on: Date,
    /// O tipo, quando quem lê pode ver; `None` para ausência médica de terceiro.
    pub kind: Option<AbsenceKind>,
}

/// Falha do store de ausências.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum AbsenceStoreError {
    /// A ausência não existe.
    NotFound,
    /// O banco não respondeu.
    Unavailable(String),
}

/// A porta das ausências no banco.
pub trait AbsenceRepository: Send + Sync {
    /// Grava o pedido.
    fn create(
        &self,
        novo: &NewAbsence,
    ) -> Pin<Box<dyn Future<Output = Result<Absence, AbsenceStoreError>> + Send + '_>>;

    /// Uma ausência pelo id.
    fn find(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Absence>, AbsenceStoreError>> + Send + '_>>;

    /// Lista pelo filtro, da mais recente para a mais antiga.
    fn list(
        &self,
        filtro: &AbsenceFilter,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<Absence>, AbsenceStoreError>> + Send + '_>>;

    /// Grava a decisão.
    fn decide(
        &self,
        id: &str,
        status: AbsenceStatus,
        approved_by: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Absence, AbsenceStoreError>> + Send + '_>>;

    /// Cancela o pedido de quem pediu.
    fn cancel(
        &self,
        id: &str,
        user_id: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Absence, AbsenceStoreError>> + Send + '_>>;

    /// As aprovadas de uma pessoa: a matéria-prima do saldo.
    fn approved_for(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<Absence>, AbsenceStoreError>> + Send + '_>>;

    /// Quantos dias estão pendentes de decisão para a pessoa.
    fn pending_days(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<i32, AbsenceStoreError>> + Send + '_>>;

    /// Quem está fora no dia, com nome.
    fn away_on(
        &self,
        dia: Date,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<AwayToday>, AbsenceStoreError>> + Send + '_>>;

    /// A regra de cada tipo.
    fn rules(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<AbsenceRule>, AbsenceStoreError>> + Send + '_>>;

    /// Grava a regra de um tipo.
    fn save_rule(
        &self,
        rule: &AbsenceRule,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<AbsenceRule, AbsenceStoreError>> + Send + '_>>;
}
