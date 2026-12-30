//! Resposta das rotas de finanças, com os nomes e os formatos que o app já lê.
//!
//! Os agregados (visão geral, saúde, folha) nascem aqui porque são só o formato de
//! saída de um cálculo: não existe linha de banco para eles no domínio.

use monitorboard_domain::PaymentStatus;
use serde::{Serialize, Serializer};

/// Serializa um número como o JavaScript: inteiro sem `.0`, decimal como está.
///
/// # Errors
///
/// Returns the serializer error.
pub fn numero<S: Serializer>(valor: &f64, serializer: S) -> Result<S::Ok, S::Error> {
    if valor.fract() == 0.0 && valor.abs() < 9.0e15 {
        #[allow(clippy::cast_possible_truncation)]
        return serializer.serialize_i64(*valor as i64);
    }

    serializer.serialize_f64(*valor)
}

/// Um lançamento na resposta, como o `_formatTx` do Nest.
#[derive(Debug, Clone, Serialize)]
pub struct TransactionResponse {
    /// Id.
    pub id: String,
    /// Descrição.
    pub description: String,
    /// Valor, em número: é o que o Nest devolve.
    #[serde(serialize_with = "numero")]
    pub amount: f64,
    /// Tipo.
    #[serde(rename = "type")]
    pub transaction_type: &'static str,
    /// Categoria.
    pub category: String,
    /// Etiqueta.
    pub tag: String,
    /// Cor da etiqueta.
    #[serde(rename = "tagColor")]
    pub tag_color: String,
    /// Estado do pagamento: `paid` ou `pending`. Nulo = não definido.
    pub status: Option<PaymentStatus>,
    /// Data, no rótulo pt-BR que o app mostra.
    pub date: String,
    /// A mesma data em ISO.
    #[serde(rename = "rawDate")]
    pub raw_date: String,
    /// O valor com sinal e moeda.
    pub val: String,
    /// Quem lançou.
    #[serde(rename = "createdById")]
    pub created_by_id: Option<String>,
    /// Criação.
    #[serde(rename = "createdAt")]
    pub created_at: String,
}

/// Os quatro números do topo da tela.
#[derive(Debug, Clone, Serialize)]
pub struct KpiResponse {
    /// Receita do período.
    pub mrr: i64,
    /// Receita anualizada.
    pub arr: i64,
    /// Despesa.
    pub expenses: i64,
    /// Lucro.
    pub profit: i64,
    /// Margem, em pontos percentuais.
    #[serde(rename = "profitMargin")]
    pub profit_margin: i64,
}

/// Um mês da série.
#[derive(Debug, Clone, Serialize)]
pub struct TrendPointResponse {
    /// O mês, no rótulo pt-BR.
    pub month: String,
    /// Receita.
    pub revenue: i64,
    /// Despesa.
    pub expenses: i64,
    /// Lucro.
    pub profit: i64,
    /// Margem.
    pub margin: i64,
}

/// Uma fatia do gráfico de despesas.
#[derive(Debug, Clone, Serialize)]
pub struct SliceResponse {
    /// Categoria.
    pub category: String,
    /// Valor.
    pub val: i64,
    /// Fatia, em pontos percentuais.
    pub pct: i64,
}

/// A visão geral.
#[derive(Debug, Clone, Serialize)]
pub struct OverviewResponse {
    /// Os números do topo.
    pub kpis: KpiResponse,
    /// A série mensal.
    pub trend: Vec<TrendPointResponse>,
    /// Os últimos lançamentos.
    pub transactions: Vec<TransactionResponse>,
    /// A despesa por categoria.
    #[serde(rename = "byCategory")]
    pub by_category: Vec<SliceResponse>,
}

/// Os indicadores de saúde.
#[derive(Debug, Clone, Serialize)]
pub struct HealthResponse {
    /// Receita.
    pub revenue: i64,
    /// Despesa.
    pub expenses: i64,
    /// Lucro.
    pub profit: i64,
    /// Margem.
    pub margin: i64,
    /// Custo por pessoa.
    #[serde(rename = "costPerEmployee")]
    pub cost_per_employee: i64,
    /// Quantas pessoas.
    pub headcount: i64,
    /// A nota de saúde.
    #[serde(rename = "healthScore")]
    pub health_score: i64,
    /// Meses de caixa no ritmo de despesa atual; `null` sem despesa.
    #[serde(serialize_with = "runway")]
    pub runway: Option<f64>,
}

/// Serializa o runway como o `+(...).toFixed(1)` do Nest, e `null`.
///
/// O `&Option<f64>` é a assinatura que o `serialize_with` do serde exige.
#[allow(clippy::ref_option)]
fn runway<S: Serializer>(valor: &Option<f64>, serializer: S) -> Result<S::Ok, S::Error> {
    match valor {
        Some(valor) => numero(valor, serializer),
        None => serializer.serialize_none(),
    }
}

/// Uma pessoa da folha.
#[derive(Debug, Clone, Serialize)]
pub struct PayrollMemberResponse {
    /// Id.
    pub id: String,
    /// Nome.
    pub name: String,
    /// Iniciais.
    pub initials: String,
    /// Gradiente do avatar.
    #[serde(rename = "avatarGradient")]
    pub avatar_gradient: String,
    /// Departamento.
    pub dept: String,
    /// Cargo.
    pub role: String,
    /// Salário.
    pub salary: i64,
    /// Bônus.
    pub bonus: i64,
    /// Comissão.
    pub commission: i64,
    /// Benefícios.
    pub benefits: i64,
    /// Estado.
    pub status: &'static str,
    /// Desempenho, de 0 a 100.
    pub performance: i64,
    /// Data de entrada, `AAAA-MM-DD`.
    #[serde(rename = "hireDate")]
    pub hire_date: String,
    /// Centro de custo.
    #[serde(rename = "costCenter")]
    pub cost_center: String,
    /// Custo total.
    #[serde(rename = "totalCost")]
    pub total_cost: i64,
}

/// O resumo da folha.
#[derive(Debug, Clone, Serialize)]
pub struct PayrollSummaryResponse {
    /// Custo total.
    #[serde(rename = "totalPayroll")]
    pub total_payroll: i64,
    /// Salário médio.
    #[serde(rename = "avgSalary")]
    pub avg_salary: i64,
    /// Desempenho médio.
    #[serde(rename = "avgPerformance")]
    pub avg_performance: i64,
    /// A folha como porcentagem da receita.
    #[serde(rename = "payrollPctRevenue")]
    pub payroll_pct_revenue: i64,
    /// Quantas pessoas.
    pub headcount: i64,
}

/// A folha inteira.
#[derive(Debug, Clone, Serialize)]
pub struct PayrollResponse {
    /// As pessoas.
    pub members: Vec<PayrollMemberResponse>,
    /// O resumo.
    pub summary: PayrollSummaryResponse,
}

/// Uma página da lista de lançamentos.
#[derive(Debug, Clone, Serialize)]
pub struct TransactionListResponse {
    /// As linhas.
    pub data: Vec<TransactionResponse>,
    /// Quantas existem no filtro.
    pub total: i64,
    /// A página.
    pub page: i64,
    /// O tamanho da página.
    pub limit: i64,
    /// Quantas páginas existem.
    pub pages: i64,
}
