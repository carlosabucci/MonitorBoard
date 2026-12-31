//! Finanças: os agregados da tela, a lista paginada e a escrita dos lançamentos.
//!
//! A conta é a do Nest, número a número: somas em `f64`, `Math.round` (metade para
//! cima) nos inteiros e o arredondamento do `toLocaleString` (metade para longe do
//! zero) no texto. Trocar por decimal mudaria o último centavo que o app mostra, e
//! é justamente o que o teste de contrato pega.

use std::collections::HashMap;
use std::sync::Arc;

use monitorboard_domain::{
    FinanceRepository, FinanceStoreError, FinanceTransaction, NewTransaction, PaymentStatus,
    PayrollUser, TransactionChange, TransactionQuery, TransactionType,
};
use serde_json::{Map, Value};
use time::{Date, OffsetDateTime, macros::format_description};

use crate::dto::{
    HealthResponse, KpiResponse, OverviewResponse, PayrollMemberResponse, PayrollResponse,
    PayrollSummaryResponse, SliceResponse, TransactionListResponse, TransactionResponse,
    TrendPointResponse,
};

/// Maior descrição aceita.
pub const MAX_DESCRIPTION: usize = 500;

/// Categoria padrão.
pub const DEFAULT_CATEGORY: &str = "Geral";

/// Etiqueta padrão.
pub const DEFAULT_TAG: &str = "Geral";

/// Cor padrão da etiqueta.
pub const DEFAULT_TAG_COLOR: &str = "var(--blue)";

/// Tamanho padrão da página.
pub const DEFAULT_LIMIT: i64 = 20;

/// Maior página aceita.
pub const MAX_LIMIT: i64 = 100;

/// Quantos lançamentos a visão geral devolve.
pub const RECENT: usize = 20;

/// Quantos meses a visão geral mostra.
pub const TREND_MONTHS: i64 = 6;

/// O caixa de demonstração que o Nest usa no runway.
const CAIXA: f64 = 420_000.0;

/// Falha no módulo, com a mensagem que o Nest responde no mesmo caso.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum FinanceError {
    /// Lançamento que não existe.
    #[error("Transação não encontrada")]
    NotFound,
    /// Campo fora da regra do schema.
    #[error("{0}")]
    Invalid(&'static str),
    /// O banco não respondeu.
    #[error("banco indisponivel: {0}")]
    Store(String),
}

impl From<FinanceStoreError> for FinanceError {
    fn from(error: FinanceStoreError) -> Self {
        match error {
            FinanceStoreError::NotFound => Self::NotFound,
            FinanceStoreError::Unavailable(motivo) => Self::Store(motivo),
        }
    }
}

/// As regras do módulo.
#[derive(Clone)]
pub struct FinanceService {
    finance: Arc<dyn FinanceRepository>,
}

impl FinanceService {
    /// Junta o repositório de finanças.
    #[must_use]
    pub fn new(finance: Arc<dyn FinanceRepository>) -> Self {
        Self { finance }
    }

    /// Os números do topo, a série de seis meses, os últimos lançamentos e a despesa
    /// por categoria.
    /// # Errors
    ///
    /// Returns [`FinanceError::Store`] when the database does not answer.
    pub async fn overview(&self) -> Result<OverviewResponse, FinanceError> {
        let txs = self.finance.list().await?;

        let (revenue, expenses) = totais(&txs);
        let profit = revenue - expenses;

        Ok(OverviewResponse {
            kpis: KpiResponse {
                mrr: js_round(revenue),
                arr: js_round(revenue * 12.0),
                expenses: js_round(expenses),
                profit: js_round(profit),
                profit_margin: margem(profit, revenue),
            },
            trend: serie_mensal(&txs, TREND_MONTHS),
            transactions: txs.iter().take(RECENT).map(lancamento).collect(),
            by_category: despesa_por_categoria(&txs, expenses),
        })
    }

    /// Os indicadores de saúde, que dependem da folha.
    /// # Errors
    ///
    /// Returns [`FinanceError::Store`] when the database does not answer.
    pub async fn health(&self) -> Result<HealthResponse, FinanceError> {
        let txs = self.finance.list().await?;
        // A folha usa os lançamentos que já estão na mão: sem isso a tabela era lida
        // duas vezes na mesma requisição, uma aqui e outra dentro do `payroll`.
        let folha = self.payroll_from(&txs).await?;

        let (revenue, expenses) = totais(&txs);
        let profit = revenue - expenses;
        let margin = margem(profit, revenue);

        let headcount = folha.summary.headcount;
        let total_payroll = folha.summary.total_payroll;
        let payroll_pct = folha.summary.payroll_pct_revenue;

        let nota = (como_f64(margin) / 30.0) * 40.0
            + ((100.0 - como_f64(payroll_pct)) / 100.0) * 30.0
            + 30.0;

        Ok(HealthResponse {
            revenue: js_round(revenue),
            expenses: js_round(expenses),
            profit: js_round(profit),
            margin,
            cost_per_employee: if headcount > 0 {
                js_round(como_f64(total_payroll) / como_f64(headcount))
            } else {
                0
            },
            headcount,
            health_score: js_round(nota).clamp(0, 100),
            runway: if expenses > 0.0 {
                Some(uma_casa(CAIXA / expenses * 12.0))
            } else {
                None
            },
        })
    }

    /// A série mensal, sem limite de meses.
    ///
    /// # Errors
    ///
    /// Returns [`FinanceError::Store`] when the database does not answer.
    pub async fn trend(&self, meses: i64) -> Result<Vec<TrendPointResponse>, FinanceError> {
        let txs = self.finance.list().await?;

        Ok(serie_mensal(&txs, meses))
    }

    /// A despesa por categoria.
    ///
    /// # Errors
    ///
    /// Returns [`FinanceError::Store`] when the database does not answer.
    pub async fn breakdown(&self) -> Result<Vec<SliceResponse>, FinanceError> {
        let txs = self.finance.list().await?;
        let (_, expenses) = totais(&txs);

        Ok(despesa_por_categoria(&txs, expenses))
    }

    /// As categorias cadastradas.
    ///
    /// # Errors
    ///
    /// Returns [`FinanceError::Store`] when the database does not answer.
    pub async fn categories(&self) -> Result<Vec<String>, FinanceError> {
        Ok(self.finance.categories().await?)
    }

    /// A folha, com o resumo que a tela mostra.
    ///
    /// # Errors
    ///
    /// Returns [`FinanceError::Store`] when the database does not answer.
    pub async fn payroll(&self) -> Result<PayrollResponse, FinanceError> {
        let txs = self.finance.list().await?;

        self.payroll_from(&txs).await
    }

    /// A folha a partir dos lançamentos já lidos: quem já tem a lista não lê de novo.
    async fn payroll_from(
        &self,
        txs: &[FinanceTransaction],
    ) -> Result<PayrollResponse, FinanceError> {
        let usuarios = self.finance.payroll_users().await?;

        let (revenue, _) = totais(txs);

        let members: Vec<PayrollMemberResponse> = usuarios.iter().map(folha).collect();

        let headcount = i64::try_from(members.len()).unwrap_or(0);
        let total_payroll: i64 = members.iter().map(|membro| membro.total_cost).sum();
        let soma_salarios: i64 = members.iter().map(|membro| membro.salary).sum();
        let soma_desempenho: i64 = members.iter().map(|membro| membro.performance).sum();

        Ok(PayrollResponse {
            summary: PayrollSummaryResponse {
                total_payroll,
                avg_salary: if headcount > 0 {
                    js_round(como_f64(soma_salarios) / como_f64(headcount))
                } else {
                    0
                },
                avg_performance: if headcount > 0 {
                    js_round(como_f64(soma_desempenho) / como_f64(headcount))
                } else {
                    0
                },
                payroll_pct_revenue: if revenue > 0.0 {
                    js_round(como_f64(total_payroll) / revenue * 100.0)
                } else {
                    0
                },
                headcount,
            },
            members,
        })
    }

    /// Uma página da lista, com o filtro do `TransactionFilterSchema`.
    ///
    /// # Errors
    ///
    /// Returns [`FinanceError::Invalid`] for a filter out of the schema and
    /// [`FinanceError::Store`] for the database.
    pub async fn transactions<S: std::hash::BuildHasher>(
        &self,
        filtro: &HashMap<String, String, S>,
    ) -> Result<TransactionListResponse, FinanceError> {
        let query = transaction_query::<S>(filtro)?;
        let pagina = self.finance.page(query.clone()).await?;

        Ok(TransactionListResponse {
            data: pagina.rows.iter().map(lancamento).collect(),
            total: pagina.total,
            page: query.page,
            limit: query.limit,
            pages: if query.limit > 0 {
                (pagina.total + query.limit - 1) / query.limit
            } else {
                0
            },
        })
    }

    /// Cria o lançamento.
    ///
    /// # Errors
    ///
    /// Returns [`FinanceError::Invalid`] for a field out of the schema and
    /// [`FinanceError::Store`] for the database.
    pub async fn create(
        &self,
        corpo: &Value,
        autor: &str,
        now: OffsetDateTime,
    ) -> Result<TransactionResponse, FinanceError> {
        let novo = new_transaction(corpo, autor, now)?;

        Ok(lancamento(&self.finance.create(novo, now).await?))
    }

    /// Edita o lançamento.
    ///
    /// # Errors
    ///
    /// Returns [`FinanceError::NotFound`] for a gone transaction and
    /// [`FinanceError::Invalid`] for a field out of the schema.
    pub async fn update(
        &self,
        id: &str,
        corpo: &Value,
        now: OffsetDateTime,
    ) -> Result<TransactionResponse, FinanceError> {
        self.finance.find(id).await?.ok_or(FinanceError::NotFound)?;

        let change = transaction_change(corpo)?;

        Ok(lancamento(&self.finance.update(id, change, now).await?))
    }

    /// Apaga o lançamento.
    ///
    /// # Errors
    ///
    /// Returns [`FinanceError::NotFound`] for a gone transaction.
    pub async fn remove(&self, id: &str) -> Result<String, FinanceError> {
        self.finance.find(id).await?.ok_or(FinanceError::NotFound)?;
        self.finance.delete(id).await?;

        Ok("Transação removida com sucesso".to_owned())
    }
}

/// Traduz o corpo da criação no comando do domínio, com a regra do
/// `TransactionSchema`.
///
/// # Errors
///
/// Returns [`FinanceError::Invalid`] with the message of the rule that failed.
pub fn new_transaction(
    corpo: &Value,
    autor: &str,
    now: OffsetDateTime,
) -> Result<NewTransaction, FinanceError> {
    let objeto = corpo
        .as_object()
        .ok_or(FinanceError::Invalid("Corpo invalido"))?;

    let description = texto(objeto, "description").ok_or(FinanceError::Invalid(
        "Descricao deve ter de 1 a 500 caracteres",
    ))?;
    if description.is_empty() || description.chars().count() > MAX_DESCRIPTION {
        return Err(FinanceError::Invalid(
            "Descricao deve ter de 1 a 500 caracteres",
        ));
    }

    let amount =
        valor(objeto, "amount")?.ok_or(FinanceError::Invalid("Valor deve ser maior que zero"))?;

    let transaction_type = tipo(objeto)?.ok_or(FinanceError::Invalid("Tipo invalido"))?;

    Ok(NewTransaction {
        description,
        amount,
        transaction_type,
        category: texto(objeto, "category").unwrap_or_else(|| DEFAULT_CATEGORY.to_owned()),
        tag: texto(objeto, "tag").unwrap_or_else(|| DEFAULT_TAG.to_owned()),
        tag_color: texto(objeto, "tagColor").unwrap_or_else(|| DEFAULT_TAG_COLOR.to_owned()),
        status: estado_de_pagamento(objeto)?,
        date: data(objeto, now)?,
        created_by_id: autor.to_owned(),
    })
}

/// Traduz o corpo da edição no comando do domínio, com a regra do
/// `TransactionSchema.partial()`.
///
/// # Errors
///
/// Returns [`FinanceError::Invalid`] with the message of the rule that failed.
pub fn transaction_change(corpo: &Value) -> Result<TransactionChange, FinanceError> {
    let objeto = corpo
        .as_object()
        .ok_or(FinanceError::Invalid("Corpo invalido"))?;

    let mut change = TransactionChange::default();

    if let Some(description) = texto(objeto, "description") {
        if description.is_empty() || description.chars().count() > MAX_DESCRIPTION {
            return Err(FinanceError::Invalid(
                "Descricao deve ter de 1 a 500 caracteres",
            ));
        }

        change.description = Some(description);
    }

    change.amount = valor(objeto, "amount")?;
    change.transaction_type = tipo(objeto)?;

    if let Some(category) = texto(objeto, "category") {
        change.category = Some(category);
    }
    if let Some(tag) = texto(objeto, "tag") {
        change.tag = Some(tag);
    }
    change.status = estado_de_pagamento(objeto)?;

    if let Some(cor) = texto(objeto, "tagColor") {
        change.tag_color = Some(cor);
    }
    if objeto.get("date").is_some_and(|date| !date.is_null()) {
        change.date = Some(data(objeto, OffsetDateTime::now_utc())?);
    }

    Ok(change)
}

/// Traduz a query da lista no filtro do domínio, com a regra do
/// `TransactionFilterSchema`.
///
/// # Errors
///
/// Returns [`FinanceError::Invalid`] for a filter out of the schema.
pub fn transaction_query<S: std::hash::BuildHasher>(
    filtro: &HashMap<String, String, S>,
) -> Result<TransactionQuery, FinanceError> {
    let page = inteiro(filtro.get("page"), 1, "page precisa ser um número inteiro")?;
    let limit = inteiro(
        filtro.get("limit"),
        DEFAULT_LIMIT,
        "limit precisa ser um número inteiro",
    )?;

    if !(1..=MAX_LIMIT).contains(&limit) {
        return Err(FinanceError::Invalid("limit deve ficar entre 1 e 100"));
    }
    if page < 1 {
        return Err(FinanceError::Invalid("page deve ser maior que zero"));
    }

    let transaction_type = match filtro.get("type").map(String::as_str) {
        None | Some("all" | "") => None,
        Some(texto) => {
            Some(TransactionType::from_db(texto).ok_or(FinanceError::Invalid("Tipo invalido"))?)
        }
    };

    Ok(TransactionQuery {
        transaction_type,
        category: preenchido(filtro.get("category")),
        search: preenchido(filtro.get("search")),
        from: data_da_query(filtro.get("from"))?,
        to: data_da_query(filtro.get("to"))?,
        page,
        limit,
    })
}

/// Um parâmetro de texto que só conta quando tem conteúdo.
fn preenchido(valor: Option<&String>) -> Option<String> {
    valor
        .filter(|texto| !texto.is_empty())
        .map(|texto| (*texto).clone())
}

/// Um parâmetro inteiro, com o padrão quando ausente.
fn inteiro(valor: Option<&String>, padrao: i64, erro: &'static str) -> Result<i64, FinanceError> {
    match valor.filter(|texto| !texto.is_empty()) {
        Some(texto) => texto
            .parse::<i64>()
            .map_err(|_erro| FinanceError::Invalid(erro)),
        None => Ok(padrao),
    }
}

/// Um campo de texto opcional.
fn texto(objeto: &Map<String, Value>, chave: &str) -> Option<String> {
    objeto.get(chave).and_then(Value::as_str).map(str::to_owned)
}

/// O valor, que precisa ser número positivo.
fn valor(objeto: &Map<String, Value>, chave: &str) -> Result<Option<f64>, FinanceError> {
    match objeto.get(chave).filter(|valor| !valor.is_null()) {
        Some(valor) => {
            let numero = valor
                .as_f64()
                .ok_or(FinanceError::Invalid("Valor deve ser maior que zero"))?;

            if !numero.is_finite() || numero <= 0.0 {
                return Err(FinanceError::Invalid("Valor deve ser maior que zero"));
            }

            Ok(Some(numero))
        }
        None => Ok(None),
    }
}

/// O estado do pagamento, quando veio. Valor fora da lista é 400, como o tipo.
fn estado_de_pagamento(objeto: &Map<String, Value>) -> Result<Option<PaymentStatus>, FinanceError> {
    match objeto.get("status").filter(|valor| !valor.is_null()) {
        Some(valor) => Ok(Some(
            PaymentStatus::from_db(
                valor
                    .as_str()
                    .ok_or(FinanceError::Invalid("Estado de pagamento invalido"))?,
            )
            .ok_or(FinanceError::Invalid("Estado de pagamento invalido"))?,
        )),
        None => Ok(None),
    }
}

/// O tipo, quando veio.
fn tipo(objeto: &Map<String, Value>) -> Result<Option<TransactionType>, FinanceError> {
    match objeto.get("type").filter(|valor| !valor.is_null()) {
        Some(valor) => Ok(Some(
            TransactionType::from_db(
                valor
                    .as_str()
                    .ok_or(FinanceError::Invalid("Tipo invalido"))?,
            )
            .ok_or(FinanceError::Invalid("Tipo invalido"))?,
        )),
        None => Ok(None),
    }
}

/// A data do corpo, com o `z.coerce.date()` do Nest: ISO-8601 ou `AAAA-MM-DD`.
fn data(
    objeto: &Map<String, Value>,
    padrao: OffsetDateTime,
) -> Result<OffsetDateTime, FinanceError> {
    match objeto.get("date").filter(|valor| !valor.is_null()) {
        Some(valor) => {
            let texto = valor
                .as_str()
                .ok_or(FinanceError::Invalid("Data invalida"))?;

            parse_data(texto).ok_or(FinanceError::Invalid("Data invalida"))
        }
        None => Ok(padrao),
    }
}

/// A data de um parâmetro da query.
fn data_da_query(valor: Option<&String>) -> Result<Option<OffsetDateTime>, FinanceError> {
    match preenchido(valor) {
        Some(texto) => parse_data(&texto)
            .map(Some)
            .ok_or(FinanceError::Invalid("Data invalida")),
        None => Ok(None),
    }
}

/// ISO-8601 com fuso, ou `AAAA-MM-DD` à meia-noite UTC, como o `new Date()` do JS.
#[must_use]
pub fn parse_data(texto: &str) -> Option<OffsetDateTime> {
    if let Ok(instante) =
        OffsetDateTime::parse(texto, &time::format_description::well_known::Rfc3339)
    {
        return Some(instante);
    }

    let dia = Date::parse(texto, format_description!("[year]-[month]-[day]")).ok()?;

    Some(dia.midnight().assume_utc())
}

/// A soma de receita e despesa, como o `reduce` do Nest.
fn totais(txs: &[FinanceTransaction]) -> (f64, f64) {
    let revenue: f64 = txs
        .iter()
        .filter(|tx| tx.transaction_type == TransactionType::Revenue)
        .map(|tx| tx.amount)
        .sum();

    let expenses: f64 = txs
        .iter()
        .filter(|tx| tx.transaction_type == TransactionType::Expense)
        .map(|tx| tx.amount)
        .sum();

    (revenue, expenses)
}

/// A margem, em pontos percentuais, sem dividir por zero.
fn margem(profit: f64, revenue: f64) -> i64 {
    if revenue > 0.0 {
        js_round(profit / revenue * 100.0)
    } else {
        0
    }
}

/// A despesa por categoria, da maior para a menor.
fn despesa_por_categoria(txs: &[FinanceTransaction], expenses: f64) -> Vec<SliceResponse> {
    let mut ordem: Vec<String> = Vec::new();
    let mut somas: HashMap<String, f64> = HashMap::new();

    for tx in txs
        .iter()
        .filter(|tx| tx.transaction_type == TransactionType::Expense)
    {
        if !somas.contains_key(&tx.category) {
            ordem.push(tx.category.clone());
        }

        *somas.entry(tx.category.clone()).or_insert(0.0) += tx.amount;
    }

    let mut fatias: Vec<SliceResponse> = ordem
        .into_iter()
        .map(|categoria| {
            let soma = somas.get(&categoria).copied().unwrap_or(0.0);

            SliceResponse {
                val: js_round(soma),
                pct: if expenses > 0.0 {
                    js_round(soma / expenses * 100.0)
                } else {
                    0
                },
                category: categoria,
            }
        })
        .collect();

    // O `sort` do JS é estável: empate mantém a ordem em que a categoria apareceu.
    fatias.sort_by_key(|fatia| std::cmp::Reverse(fatia.val));

    fatias
}

/// A série mensal, com os meses que têm lançamento.
fn serie_mensal(txs: &[FinanceTransaction], meses: i64) -> Vec<TrendPointResponse> {
    let mut ordem: Vec<(i32, u8)> = Vec::new();
    let mut somas: HashMap<(i32, u8), (f64, f64)> = HashMap::new();

    for tx in txs {
        let chave = (tx.date.year(), u8::from(tx.date.month()));

        if !somas.contains_key(&chave) {
            ordem.push(chave);
        }

        let soma = somas.entry(chave).or_insert((0.0, 0.0));

        match tx.transaction_type {
            TransactionType::Revenue => soma.0 += tx.amount,
            TransactionType::Expense => soma.1 += tx.amount,
            TransactionType::Transfer => {}
        }
    }

    ordem.sort_unstable();

    let inicio = if meses > 0 {
        ordem
            .len()
            .saturating_sub(usize::try_from(meses).unwrap_or(0))
    } else {
        0
    };

    ordem
        .into_iter()
        .skip(inicio)
        .map(|chave| {
            let (revenue, expenses) = somas.get(&chave).copied().unwrap_or((0.0, 0.0));

            TrendPointResponse {
                month: mes_ptbr(chave.0, chave.1),
                revenue: js_round(revenue),
                expenses: js_round(expenses),
                profit: js_round(revenue - expenses),
                margin: margem(revenue - expenses, revenue),
            }
        })
        .collect()
}

/// Uma pessoa da folha, com o salário determinístico que o Nest calcula do id.
fn folha(usuario: &PayrollUser) -> PayrollMemberResponse {
    let seed = seed(&usuario.id);
    let base = salario_base(&usuario.role);
    let salary = base + i64::from(seed % 2000);

    let bonus = js_round(como_f64(salary) * 0.15 + f64::from(seed % 1000));
    let commission = if matches!(usuario.role.as_str(), "finance" | "recruiter" | "senior_pm") {
        js_round(como_f64(salary) * 0.3)
    } else {
        0
    };
    let benefits = js_round(como_f64(salary) * 0.12);
    let performance = 70 + i64::from(seed % 25);

    let dept = usuario
        .dept
        .chars()
        .take(3)
        .collect::<String>()
        .to_uppercase();

    PayrollMemberResponse {
        id: usuario.id.clone(),
        name: usuario.name.clone(),
        initials: usuario.initials.clone(),
        avatar_gradient: usuario.avatar_gradient.clone(),
        dept: usuario.dept.clone(),
        role: usuario.role.clone(),
        salary,
        bonus,
        commission,
        benefits,
        status: "active",
        performance,
        hire_date: data_iso(usuario.created_at),
        cost_center: format!("{dept}-001"),
        total_cost: salary + bonus + commission + benefits,
    }
}

/// O `id.charCodeAt(0) + id.charCodeAt(1)` do Nest.
fn seed(id: &str) -> u32 {
    id.chars().take(2).map(u32::from).sum()
}

/// A tabela de salários base do Nest, por cargo.
fn salario_base(role: &str) -> i64 {
    match role {
        "owner" => 30_000,
        "admin" | "tech_lead" => 20_000,
        "manager" | "senior_dev" => 18_000,
        "senior_pm" => 16_000,
        "senior_designer" | "devops" => 15_000,
        "legal" | "team_lead" => 14_000,
        "hr" => 13_000,
        "finance" | "data_analyst" => 12_000,
        "qa_engineer" => 11_000,
        "recruiter" => 10_000,
        "employee" => 8_000,
        "junior_dev" | "junior_pm" => 7_000,
        "junior_designer" => 6_500,
        "intern" => 3_000,
        "pending" => 0,
        _outro => 8_000,
    }
}

/// Um lançamento na resposta, com o texto que o app mostra.
fn lancamento(tx: &FinanceTransaction) -> TransactionResponse {
    TransactionResponse {
        id: tx.id.clone(),
        description: tx.description.clone(),
        amount: tx.amount,
        transaction_type: tx.transaction_type.as_str(),
        category: tx.category.clone(),
        tag: tx.tag.clone(),
        tag_color: tx.tag_color.clone(),
        status: tx.status,
        date: data_ptbr(tx.date),
        raw_date: monitorboard_http::time::iso8601(tx.date),
        val: valor_ptbr(tx.amount, tx.transaction_type),
        created_by_id: tx.created_by_id.clone(),
        created_at: monitorboard_http::time::iso8601(tx.created_at),
    }
}

/// `Math.round`: metade para cima, e não para longe do zero.
#[must_use]
#[allow(clippy::cast_possible_truncation)]
pub fn js_round(valor: f64) -> i64 {
    (valor + 0.5).floor() as i64
}

/// O `+(...).toFixed(1)` do Nest: uma casa, metade para longe do zero.
#[must_use]
pub fn uma_casa(valor: f64) -> f64 {
    (valor * 10.0).round() / 10.0
}

/// Um inteiro como número, para a conta ser a mesma do JavaScript.
#[allow(clippy::cast_precision_loss)]
fn como_f64(valor: i64) -> f64 {
    valor as f64
}

/// `12 de jan.`, o rótulo do dia que o app mostra.
#[must_use]
pub fn data_ptbr(data: OffsetDateTime) -> String {
    format!("{} de {}", data.day(), mes_curto(data.month()))
}

/// `dez. de 26`, o rótulo do mês na série.
#[must_use]
pub fn mes_ptbr(ano: i32, mes: u8) -> String {
    let mes = time::Month::try_from(mes).unwrap_or(time::Month::January);

    format!("{} de {:02}", mes_curto(mes), ano.rem_euclid(100))
}

/// O nome curto do mês, como o `pt-BR` do Node.
fn mes_curto(mes: time::Month) -> &'static str {
    match mes {
        time::Month::January => "jan.",
        time::Month::February => "fev.",
        time::Month::March => "mar.",
        time::Month::April => "abr.",
        time::Month::May => "mai.",
        time::Month::June => "jun.",
        time::Month::July => "jul.",
        time::Month::August => "ago.",
        time::Month::September => "set.",
        time::Month::October => "out.",
        time::Month::November => "nov.",
        time::Month::December => "dez.",
    }
}

/// `AAAA-MM-DD`, como o `toISOString().slice(0, 10)` do Nest.
#[must_use]
pub fn data_iso(data: OffsetDateTime) -> String {
    format!(
        "{:04}-{:02}-{:02}",
        data.year(),
        u8::from(data.month()),
        data.day()
    )
}

/// `+R$ 1.235` ou `−R$ 1.235`, com o arredondamento e o separador do `pt-BR`.
#[must_use]
pub fn valor_ptbr(amount: f64, tipo: TransactionType) -> String {
    let sinal = if tipo == TransactionType::Revenue {
        "+"
    } else {
        "−"
    };

    format!("{sinal}R$ {}", milhar(amount))
}

/// O inteiro com ponto de milhar, como o `toLocaleString('pt-BR')` sem decimais.
#[must_use]
pub fn milhar(valor: f64) -> String {
    #[allow(clippy::cast_possible_truncation)]
    let inteiro = valor.round() as i64;

    let negativo = inteiro < 0;
    let digitos = inteiro.unsigned_abs().to_string();

    let mut saida = String::new();
    for (indice, digito) in digitos.chars().enumerate() {
        if indice > 0 && (digitos.len() - indice) % 3 == 0 {
            saida.push('.');
        }
        saida.push(digito);
    }

    if negativo { format!("-{saida}") } else { saida }
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use serde_json::json;
    use time::macros::datetime;

    use super::{
        FinanceError, data_iso, data_ptbr, js_round, mes_ptbr, milhar, new_transaction, parse_data,
        valor_ptbr,
    };
    use monitorboard_domain::TransactionType;

    #[test]
    fn the_money_label_is_the_pt_br_one_the_app_reads() {
        assert_eq!(valor_ptbr(1234.56, TransactionType::Revenue), "+R$ 1.235");
        assert_eq!(valor_ptbr(1234.56, TransactionType::Expense), "−R$ 1.235");
        assert_eq!(
            valor_ptbr(1_000_000.0, TransactionType::Expense),
            "−R$ 1.000.000"
        );
        assert_eq!(milhar(999.99), "1.000");
        assert_eq!(milhar(0.0), "0");
    }

    #[test]
    fn the_dates_are_the_pt_br_labels() {
        assert_eq!(data_ptbr(datetime!(2026-12-28 12:00 UTC)), "28 de dez.");
        assert_eq!(mes_ptbr(2026, 12), "dez. de 26");
        assert_eq!(data_iso(datetime!(2026-12-28 12:00 UTC)), "2026-12-28");
    }

    #[test]
    fn js_round_goes_half_up_not_away_from_zero() {
        assert_eq!(js_round(2.5), 3);
        assert_eq!(js_round(-2.5), -2);
        assert_eq!(js_round(1234.4), 1234);
    }

    #[test]
    fn a_transaction_needs_a_positive_amount() {
        assert_eq!(
            new_transaction(
                &json!({ "description": "x", "amount": -1.0, "type": "revenue" }),
                "u1",
                datetime!(2026-12-28 12:00 UTC)
            ),
            Err(FinanceError::Invalid("Valor deve ser maior que zero"))
        );
    }

    #[test]
    fn a_new_transaction_defaults_the_labels() {
        let novo = new_transaction(
            &json!({ "description": "Venda", "amount": 1500.0, "type": "revenue" }),
            "u1",
            datetime!(2026-12-28 12:00 UTC),
        )
        .unwrap();

        assert_eq!(novo.category, "Geral");
        assert_eq!(novo.tag, "Geral");
        assert_eq!(novo.tag_color, "var(--blue)");
        assert_eq!(novo.date, datetime!(2026-12-28 12:00 UTC));
        assert_eq!(novo.created_by_id, "u1");
    }

    #[test]
    fn a_date_only_string_is_midnight_utc() {
        assert_eq!(
            parse_data("2026-12-29"),
            Some(datetime!(2026-12-29 00:00 UTC))
        );
        assert_eq!(
            parse_data("2026-12-29T10:00:00-03:00"),
            Some(datetime!(2026-12-29 13:00 UTC))
        );
    }
}
