//! Ciclos de pulse: abrir, listar, comparar e responder (#1073).
//!
//! O ciclo congela perguntas e convidados. É o que permite comparar duas rodadas sem
//! comparar coisas diferentes, e é o que dá à taxa de resposta um denominador honesto:
//! quem foi convidado naquele ciclo, não a equipe de hoje.

use std::sync::Arc;

use monitorboard_domain::{
    MIN_RESPONDENTES_PULSE, NewPulseCycle, NewPulseQuestion, PulseCycle, PulseCycleCounts,
    PulseCycleQuestion, PulseCycleRepository, PulseCycleScore, PulseCycleStatus,
    PulseCycleStoreError,
};
use serde_json::{Map, Value};
use time::{OffsetDateTime, macros::format_description};

/// Maior nome de ciclo aceito.
pub const MAX_NOME_CICLO: usize = 120;

/// Maior texto de pergunta aceito.
pub const MAX_TEXTO_PERGUNTA: usize = 300;

/// Maior nota de uma pergunta.
pub const MAX_NOTA_PERGUNTA: i32 = 10;

/// Falha do módulo, com a mensagem que o cliente lê.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum PulseError {
    /// O corpo não passa na validação.
    #[error("{0}")]
    Invalid(&'static str),
    /// Quem chamou não foi convidado para este ciclo.
    #[error("{0}")]
    Forbidden(&'static str),
    /// O ciclo não existe.
    #[error("{0}")]
    NotFound(&'static str),
    /// O ciclo está fechado e não recebe resposta.
    #[error("{0}")]
    Closed(&'static str),
    /// O banco não respondeu.
    #[error("{0}")]
    Unavailable(&'static str),
}

impl From<PulseCycleStoreError> for PulseError {
    fn from(erro: PulseCycleStoreError) -> Self {
        match erro {
            PulseCycleStoreError::NotFound => Self::NotFound("Ciclo nao encontrado"),
            // O motivo fica no log do adapter: para o cliente é indisponibilidade.
            PulseCycleStoreError::Unavailable(_motivo) => Self::Unavailable("Banco indisponivel"),
        }
    }
}

/// Um ciclo com os números que a lista mostra.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PulseCycleSummary {
    /// O ciclo.
    pub cycle: PulseCycle,
    /// Convidados e respondentes.
    pub counts: PulseCycleCounts,
    /// eNPS do ciclo; nulo com respondentes de menos, para não identificar ninguém.
    pub enps: Option<i32>,
    /// A média geral, de 0 a 100.
    pub average: Option<i32>,
}

/// A nota de uma pergunta num ciclo, para a comparação lado a lado.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct QuestionScore {
    /// Ordem da pergunta.
    pub position: i32,
    /// O texto congelado no ciclo.
    pub text: String,
    /// A média, de 0 a 100; nula com respondentes de menos.
    pub score: Option<i32>,
}

/// Um lado da comparação.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ComparedCycle {
    /// O ciclo.
    pub cycle: PulseCycle,
    /// As perguntas, na ordem, com a nota de cada uma.
    pub questions: Vec<QuestionScore>,
}

/// Os dois ciclos lado a lado.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Comparison {
    /// O ciclo pedido.
    pub cycle: ComparedCycle,
    /// O ciclo com que se compara.
    pub against: ComparedCycle,
}

/// As regras dos ciclos.
#[derive(Clone)]
pub struct PulseCyclesService {
    ciclos: Arc<dyn PulseCycleRepository>,
}

impl PulseCyclesService {
    /// Junta o repositório de ciclos.
    #[must_use]
    pub fn new(ciclos: Arc<dyn PulseCycleRepository>) -> Self {
        Self { ciclos }
    }

    /// Abre um ciclo, fechando o anterior.
    ///
    /// # Errors
    ///
    /// [`PulseError::Invalid`] quando o corpo não passa e [`PulseError::Unavailable`]
    /// quando o banco não responde.
    pub async fn create(
        &self,
        corpo: &Value,
        autor_id: &str,
        now: OffsetDateTime,
    ) -> Result<PulseCycle, PulseError> {
        let objeto = corpo
            .as_object()
            .ok_or(PulseError::Invalid("Corpo invalido"))?;

        let name = texto(objeto, "name", MAX_NOME_CICLO, "Nome obrigatorio")?;
        let starts_at = data(objeto, "startsAt")?.unwrap_or(now);
        let ends_at = data(objeto, "endsAt")?;

        if ends_at.is_some_and(|fim| fim < starts_at) {
            return Err(PulseError::Invalid("Fim antes do comeco"));
        }

        let questions = perguntas(objeto)?;
        let guests = convidados(objeto)?;

        let novo = NewPulseCycle {
            name,
            starts_at,
            ends_at,
            created_by_id: Some(autor_id.to_owned()),
            questions,
            guests,
            now,
        };

        Ok(self.ciclos.create(&novo).await?)
    }

    /// Os ciclos, do mais recente para o mais antigo.
    ///
    /// # Errors
    ///
    /// [`PulseError::Unavailable`] quando o banco não responde.
    pub async fn list(&self) -> Result<Vec<PulseCycleSummary>, PulseError> {
        let ciclos = self.ciclos.list().await?;
        let ids: Vec<String> = ciclos.iter().map(|ciclo| ciclo.id.clone()).collect();

        // Três consultas fixas, independente do número de ciclos: a lista, os números
        // de todos e as notas de todos.
        let mut numeros = self.ciclos.counts_many(&ids).await?;
        let mut notas = self.ciclos.scores_many(&ids).await?;

        Ok(ciclos
            .into_iter()
            .map(|ciclo| {
                let counts = numeros.remove(&ciclo.id).unwrap_or_default();
                let scores = notas.remove(&ciclo.id).unwrap_or_default();

                resumo_com(ciclo, counts, &scores)
            })
            .collect())
    }

    /// Um ciclo com os números dele.
    ///
    /// # Errors
    ///
    /// [`PulseError::NotFound`] quando o ciclo não existe.
    pub async fn show(&self, id: &str) -> Result<PulseCycleSummary, PulseError> {
        let ciclo = self
            .ciclos
            .find(id)
            .await?
            .ok_or(PulseError::NotFound("Ciclo nao encontrado"))?;

        self.resumo(ciclo).await
    }

    /// O ciclo aberto, se houver.
    ///
    /// # Errors
    ///
    /// [`PulseError::Unavailable`] quando o banco não responde.
    pub async fn open(&self) -> Result<Option<PulseCycleSummary>, PulseError> {
        match self.ciclos.open().await? {
            Some(ciclo) => Ok(Some(self.resumo(ciclo).await?)),
            None => Ok(None),
        }
    }

    /// As perguntas de um ciclo.
    ///
    /// # Errors
    ///
    /// [`PulseError::Unavailable`] quando o banco não responde.
    pub async fn questions(&self, id: &str) -> Result<Vec<PulseCycleQuestion>, PulseError> {
        Ok(self.ciclos.questions(id).await?)
    }

    /// Os dois ciclos lado a lado, pergunta a pergunta.
    ///
    /// # Errors
    ///
    /// [`PulseError::NotFound`] quando um dos ciclos não existe.
    pub async fn compare(&self, id: &str, com: &str) -> Result<Comparison, PulseError> {
        Ok(Comparison {
            cycle: self.lado(id).await?,
            against: self.lado(com).await?,
        })
    }

    /// Grava a resposta de uma pessoa.
    ///
    /// # Errors
    ///
    /// [`PulseError::Closed`] quando o ciclo não aceita mais resposta,
    /// [`PulseError::Forbidden`] quando a pessoa não foi convidada e
    /// [`PulseError::Invalid`] quando a nota ou a pergunta não batem.
    pub async fn answer(
        &self,
        cycle_id: &str,
        corpo: &Value,
        user_id: &str,
        now: OffsetDateTime,
    ) -> Result<(), PulseError> {
        let ciclo = self
            .ciclos
            .find(cycle_id)
            .await?
            .ok_or(PulseError::NotFound("Ciclo nao encontrado"))?;

        if ciclo.status != PulseCycleStatus::Aberto {
            return Err(PulseError::Closed("Ciclo fechado"));
        }

        if !self.ciclos.is_guest(cycle_id, user_id).await? {
            return Err(PulseError::Forbidden(
                "Voce nao foi convidado para este ciclo",
            ));
        }

        let objeto = corpo
            .as_object()
            .ok_or(PulseError::Invalid("Corpo invalido"))?;

        let pergunta_id = objeto
            .get("questionId")
            .and_then(Value::as_str)
            .filter(|valor| !valor.is_empty())
            .ok_or(PulseError::Invalid("Pergunta obrigatoria"))?;

        let score = objeto
            .get("score")
            .and_then(Value::as_i64)
            .and_then(|valor| i32::try_from(valor).ok())
            .ok_or(PulseError::Invalid("Nota obrigatoria"))?;

        let pergunta = self
            .ciclos
            .questions(cycle_id)
            .await?
            .into_iter()
            .find(|pergunta| pergunta.id == pergunta_id)
            .ok_or(PulseError::Invalid("Pergunta de outro ciclo"))?;

        if score < 0 || score > pergunta.max_score {
            return Err(PulseError::Invalid("Nota fora da escala"));
        }

        Ok(self
            .ciclos
            .answer(cycle_id, pergunta_id, user_id, score, now)
            .await?)
    }

    /// O resumo de um ciclo já carregado.
    async fn resumo(&self, ciclo: PulseCycle) -> Result<PulseCycleSummary, PulseError> {
        let counts = self.ciclos.counts(&ciclo.id).await?;
        let notas = self.ciclos.scores(&ciclo.id).await?;

        Ok(resumo_com(ciclo, counts, &notas))
    }

    /// As perguntas de um ciclo com a nota de cada uma.
    ///
    /// É o que a comparação usa dos dois lados, e o que a tela do pulse lê quando pede
    /// `?cycle=<id>`.
    ///
    /// # Errors
    ///
    /// [`PulseError::NotFound`] quando o ciclo não existe.
    pub async fn questions_with_scores(&self, id: &str) -> Result<ComparedCycle, PulseError> {
        self.lado(id).await
    }

    /// Um lado da comparação.
    async fn lado(&self, id: &str) -> Result<ComparedCycle, PulseError> {
        let ciclo = self
            .ciclos
            .find(id)
            .await?
            .ok_or(PulseError::NotFound("Ciclo nao encontrado"))?;

        let perguntas = self.ciclos.questions(&ciclo.id).await?;
        let notas = self.ciclos.scores(&ciclo.id).await?;

        Ok(ComparedCycle {
            cycle: ciclo,
            questions: perguntas
                .iter()
                .map(|pergunta| QuestionScore {
                    position: pergunta.position,
                    text: pergunta.text.clone(),
                    score: nota_da_pergunta(&notas, pergunta),
                })
                .collect(),
        })
    }
}

/// A nota de uma pergunta, de 0 a 100, escondida quando há respondentes de menos.
fn nota_da_pergunta(notas: &[PulseCycleScore], pergunta: &PulseCycleQuestion) -> Option<i32> {
    let da_pergunta: Vec<&PulseCycleScore> = notas
        .iter()
        .filter(|nota| nota.position == pergunta.position)
        .collect();

    if i32::try_from(da_pergunta.len()).unwrap_or(0) < MIN_RESPONDENTES_PULSE {
        return None;
    }

    Some(media(&da_pergunta, pergunta.max_score))
}

/// A média geral do ciclo, de 0 a 100.
fn media_geral(notas: &[PulseCycleScore]) -> Option<i32> {
    if i32::try_from(notas.len()).unwrap_or(0) < MIN_RESPONDENTES_PULSE {
        return None;
    }

    let soma: i32 = notas
        .iter()
        .map(|nota| nota.score * 100 / nota.max_score)
        .sum();

    i32::try_from(notas.len()).ok().map(|total| soma / total)
}

/// O eNPS do ciclo, calculado na primeira pergunta.
///
/// A primeira pergunta é a de recomendação, como na pesquisa de eNPS: quem dá nota a
/// partir de 90% da escala é promotor, quem dá até 60% é detrator. A escala é a do
/// ciclo, congelada, então um ciclo de 0 a 5 e outro de 0 a 10 comparam no mesmo número.
fn enps(notas: &[PulseCycleScore]) -> Option<i32> {
    let da_primeira: Vec<&PulseCycleScore> =
        notas.iter().filter(|nota| nota.position == 1).collect();
    let total = i32::try_from(da_primeira.len()).ok()?;

    if total < MIN_RESPONDENTES_PULSE {
        return None;
    }

    let promotores = da_primeira
        .iter()
        .filter(|nota| nota.score * 10 >= nota.max_score * 9)
        .count();
    let detratores = da_primeira
        .iter()
        .filter(|nota| nota.score * 10 <= nota.max_score * 6)
        .count();

    let promotores = i32::try_from(promotores).ok()?;
    let detratores = i32::try_from(detratores).ok()?;

    Some((promotores - detratores) * 100 / total)
}

/// A média das notas de uma pergunta, de 0 a 100.
fn media(notas: &[&PulseCycleScore], max_score: i32) -> i32 {
    let total = i32::try_from(notas.len()).unwrap_or(1).max(1);
    let soma: i32 = notas
        .iter()
        .map(|nota| nota.score * 100 / max_score.max(1))
        .sum();

    soma / total
}

/// Um texto obrigatório do corpo.
fn texto(
    objeto: &Map<String, Value>,
    campo: &str,
    limite: usize,
    mensagem: &'static str,
) -> Result<String, PulseError> {
    let valor = objeto
        .get(campo)
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|valor| !valor.is_empty())
        .ok_or(PulseError::Invalid(mensagem))?;

    if valor.chars().count() > limite {
        return Err(PulseError::Invalid("Texto acima do limite"));
    }

    Ok(valor.to_owned())
}

/// As perguntas do ciclo novo, com a posição atribuída pela ordem do corpo.
fn perguntas(objeto: &Map<String, Value>) -> Result<Vec<NewPulseQuestion>, PulseError> {
    let lista = objeto
        .get("questions")
        .and_then(Value::as_array)
        .ok_or(PulseError::Invalid("Perguntas obrigatorias"))?;

    if lista.is_empty() {
        return Err(PulseError::Invalid("Perguntas obrigatorias"));
    }

    let mut perguntas = Vec::with_capacity(lista.len());

    for (indice, valor) in lista.iter().enumerate() {
        let pergunta = valor
            .as_object()
            .ok_or(PulseError::Invalid("Pergunta invalida"))?;

        let text = texto(
            pergunta,
            "text",
            MAX_TEXTO_PERGUNTA,
            "Texto da pergunta obrigatorio",
        )?;

        let max_score = pergunta
            .get("maxScore")
            .and_then(Value::as_i64)
            .and_then(|valor| i32::try_from(valor).ok())
            .unwrap_or(MAX_NOTA_PERGUNTA);

        if !(1..=MAX_NOTA_PERGUNTA).contains(&max_score) {
            return Err(PulseError::Invalid("Escala invalida"));
        }

        let position =
            i32::try_from(indice + 1).map_err(|_erro| PulseError::Invalid("Perguntas demais"))?;

        perguntas.push(NewPulseQuestion {
            position,
            text,
            max_score,
        });
    }

    Ok(perguntas)
}

/// Os convidados do ciclo novo.
fn convidados(objeto: &Map<String, Value>) -> Result<Vec<String>, PulseError> {
    let lista = objeto
        .get("guests")
        .and_then(Value::as_array)
        .ok_or(PulseError::Invalid("Convidados obrigatorios"))?;

    let mut convidados: Vec<String> = Vec::with_capacity(lista.len());

    for valor in lista {
        let id = valor
            .as_str()
            .filter(|valor| !valor.is_empty())
            .ok_or(PulseError::Invalid("Convidado invalido"))?;

        if !convidados.iter().any(|visto| visto == id) {
            convidados.push(id.to_owned());
        }
    }

    if convidados.is_empty() {
        return Err(PulseError::Invalid("Convidados obrigatorios"));
    }

    Ok(convidados)
}

/// ISO-8601 com fuso, ou `AAAA-MM-DD` à meia-noite UTC.
fn data(objeto: &Map<String, Value>, campo: &str) -> Result<Option<OffsetDateTime>, PulseError> {
    let Some(valor) = objeto.get(campo).filter(|valor| !valor.is_null()) else {
        return Ok(None);
    };

    let texto = valor.as_str().ok_or(PulseError::Invalid("Data invalida"))?;

    if let Ok(instante) =
        OffsetDateTime::parse(texto, &time::format_description::well_known::Rfc3339)
    {
        return Ok(Some(instante));
    }

    let dia = time::Date::parse(texto, format_description!("[year]-[month]-[day]"))
        .map_err(|_erro| PulseError::Invalid("Data invalida"))?;

    Ok(Some(dia.midnight().assume_utc()))
}

/// Monta o resumo de um ciclo com os números e as notas já em mãos.
fn resumo_com(
    ciclo: PulseCycle,
    counts: PulseCycleCounts,
    notas: &[PulseCycleScore],
) -> PulseCycleSummary {
    PulseCycleSummary {
        enps: enps(notas),
        average: media_geral(notas),
        cycle: ciclo,
        counts,
    }
}
