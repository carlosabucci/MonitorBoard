//! Relatórios: as linhas cruas de que os agregados da tela são feitos.
//!
//! O módulo não guarda nada: ele lê tarefas, lançamentos, contas, mensagens e a
//! última pesquisa de pulse, e monta os números. O port devolve as linhas, não os
//! agregados, porque a conta é regra e mora no serviço — o adapter só lê.

use std::future::Future;
use std::pin::Pin;

use serde::{Deserialize, Serialize};
use time::OffsetDateTime;

use crate::finance::TransactionType;

/// Um lançamento, só o que os relatórios somam.
#[derive(Debug, Clone, PartialEq)]
pub struct ReportTransaction {
    /// Valor.
    pub amount: f64,
    /// Tipo.
    pub transaction_type: TransactionType,
    /// Categoria.
    pub category: String,
    /// Quando aconteceu.
    pub date: OffsetDateTime,
}

/// Uma conta ativa, com o que a tabela de desempenho mostra.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ReportUser {
    /// Id.
    pub id: String,
    /// Nome.
    pub name: String,
    /// Iniciais.
    pub initials: String,
    /// Departamento.
    pub dept: String,
    /// Cargo, no texto do banco.
    pub role: String,
    /// Gradiente do avatar.
    pub avatar_gradient: String,
}

/// Uma tarefa viva, só o que os relatórios contam.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ReportTask {
    /// Quem é o responsável.
    pub assignee_id: Option<String>,
    /// Estado, no texto do banco.
    pub status: String,
    /// Prazo.
    pub due_date: Option<OffsetDateTime>,
    /// Quando foi concluída.
    pub completed_at: Option<OffsetDateTime>,
    /// Quando foi criada.
    pub created_at: OffsetDateTime,
}

impl ReportTask {
    /// A tarefa conta como feita pelo estado ou pela data de conclusão, como no Nest.
    #[must_use]
    pub fn is_done(&self) -> bool {
        self.status == "done" || self.completed_at.is_some()
    }
}

/// Uma mensagem viva, só o que os relatórios contam.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ReportMessage {
    /// Quem mandou.
    pub sender_id: String,
    /// Quando.
    pub created_at: OffsetDateTime,
}

/// A última pesquisa de pulse respondida.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ReportSurvey {
    /// Satisfação, que é o NPS.
    pub satisfaction: i32,
    /// Quantos responderam.
    pub response_count: i32,
    /// Quantos eram esperados.
    pub total_expected: i32,
    /// Semana.
    pub week: i32,
    /// Ano.
    pub year: i32,
}

/// Falha ao ler os dados dos relatórios.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum ReportStoreError {
    /// O banco não respondeu ou recusou a consulta.
    #[error("banco indisponivel: {0}")]
    Unavailable(String),
}

/// Port: leitura dos relatórios. O adapter vive na borda.
pub trait ReportRepository: Send + Sync {
    /// Todos os lançamentos, do mais recente para o mais antigo.
    fn transactions(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<ReportTransaction>, ReportStoreError>> + Send + '_>>;

    /// As contas ativas.
    fn active_users(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<ReportUser>, ReportStoreError>> + Send + '_>>;

    /// As tarefas vivas.
    fn tasks(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<ReportTask>, ReportStoreError>> + Send + '_>>;

    /// As mensagens vivas.
    fn messages(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<ReportMessage>, ReportStoreError>> + Send + '_>>;

    /// As tarefas criadas ou concluídas desde o instante, sem filtro de removida:
    /// é o que o gráfico de atividade conta no Nest.
    fn activity_tasks(
        &self,
        desde: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<ReportTask>, ReportStoreError>> + Send + '_>>;

    /// As mensagens desde o instante, sem filtro de removida.
    fn activity_messages(
        &self,
        desde: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<ReportMessage>, ReportStoreError>> + Send + '_>>;

    /// A última pesquisa de pulse, quando existe.
    fn latest_survey(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Option<ReportSurvey>, ReportStoreError>> + Send + '_>>;

    /// Quantos feedbacks estão abertos ou em andamento.
    fn open_feedback(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<i64, ReportStoreError>> + Send + '_>>;
}
