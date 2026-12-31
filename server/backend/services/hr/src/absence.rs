//! Férias e ausências: pedido, decisão, saldo e quem está fora (#957).
//!
//! Duas regras mandam no resto: ausência é dia (o número de dias úteis é calculado aqui,
//! nunca vem do cliente), e `ausencia_medica` não sai com tipo para quem não é do RH —
//! é dado sensível, e a tela mostra "Indisponível".

use std::sync::Arc;

use monitorboard_domain::{
    Absence, AbsenceFilter, AbsenceKind, AbsenceRepository, AbsenceRule, AbsenceStatus, AwayToday,
    NewAbsence,
};
use serde_json::{Map, Value};
use time::{Date, Duration, OffsetDateTime, Weekday, macros::format_description};

/// Maior texto de observação aceito.
pub const MAX_NOTA: usize = 500;

/// Falha do módulo, com a mensagem que o cliente lê.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum AbsenceError {
    /// O corpo não passa na validação.
    #[error("{0}")]
    Invalid(&'static str),
    /// Quem chamou não pode ver ou decidir isto.
    #[error("{0}")]
    Forbidden(&'static str),
    /// A ausência não existe (ou já foi decidida).
    #[error("{0}")]
    NotFound(&'static str),
    /// O banco não respondeu.
    #[error("{0}")]
    Unavailable(&'static str),
}

impl From<monitorboard_domain::AbsenceStoreError> for AbsenceError {
    fn from(erro: monitorboard_domain::AbsenceStoreError) -> Self {
        match erro {
            monitorboard_domain::AbsenceStoreError::NotFound => {
                Self::NotFound("Ausencia nao encontrada")
            }
            monitorboard_domain::AbsenceStoreError::Unavailable(_motivo) => {
                Self::Unavailable("Banco indisponivel")
            }
        }
    }
}

/// Quem está olhando as ausências.
#[derive(Debug, Clone)]
pub struct Viewer {
    /// Id de quem chamou.
    pub id: String,
    /// Vê o tipo de todo mundo, decide e edita a regra.
    pub rh: bool,
}

impl Viewer {
    /// Monta o ponto de vista.
    #[must_use]
    pub fn new(id: &str, rh: bool) -> Self {
        Self {
            id: id.to_owned(),
            rh,
        }
    }
}

/// O saldo de uma pessoa.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Balance {
    /// Dias de direito na regra de férias.
    pub accrued_days: i32,
    /// Dias de férias já aprovados.
    pub taken_days: i32,
    /// Dias de férias ainda pendentes de decisão.
    pub pending_days: i32,
    /// O que sobra.
    pub available_days: i32,
}

/// O pedido criado, com o aviso de sobreposição.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CreatedAbsence {
    /// A ausência.
    pub absence: Absence,
    /// Outras ausências da mesma pessoa que cruzam o período. Aviso, não bloqueio.
    pub overlaps: Vec<Absence>,
}

/// As regras das ausências.
#[derive(Clone)]
pub struct AbsencesService {
    ausencias: Arc<dyn AbsenceRepository>,
}

impl AbsencesService {
    /// Junta o repositório.
    #[must_use]
    pub fn new(ausencias: Arc<dyn AbsenceRepository>) -> Self {
        Self { ausencias }
    }

    /// Abre o pedido.
    ///
    /// # Errors
    ///
    /// [`AbsenceError::Invalid`] quando o período não faz sentido ou fere a regra, e
    /// [`AbsenceError::Forbidden`] quando alguém pede por outra pessoa sem ser do RH.
    pub async fn create(
        &self,
        corpo: &Value,
        quem: &Viewer,
        now: OffsetDateTime,
    ) -> Result<CreatedAbsence, AbsenceError> {
        let objeto = corpo
            .as_object()
            .ok_or(AbsenceError::Invalid("Corpo invalido"))?;

        let user_id = match objeto
            .get("userId")
            .and_then(Value::as_str)
            .filter(|valor| !valor.is_empty())
        {
            // Pedir férias para outra pessoa é ato de RH: o pedido é da pessoa, e o nome
            // dela não pode virar rascunho de quem tem a sessão.
            Some(outra) if outra != quem.id => {
                if !quem.rh {
                    return Err(AbsenceError::Forbidden(
                        "So o RH abre pedido para outra pessoa",
                    ));
                }
                outra.to_owned()
            }
            _outra => quem.id.clone(),
        };

        let kind = tipo(objeto)?;
        let start_date = data(objeto, "startDate")?;
        let end_date = data(objeto, "endDate")?;

        if end_date < start_date {
            return Err(AbsenceError::Invalid("Fim antes do comeco"));
        }

        let dias = dias_uteis(start_date, end_date);

        if dias == 0 {
            return Err(AbsenceError::Invalid("Periodo sem dia util"));
        }

        let regra = self.regra(kind).await?;
        let hoje = now.date();

        // Antecedência: pedido para amanhã fura a regra da empresa, e quem pede pelo app
        // recebe o motivo em vez de um pedido que o RH vai recusar depois.
        if !quem.rh || user_id == quem.id {
            let limite = hoje + Duration::days(i64::from(regra.min_notice_days));

            if start_date < limite && start_date >= hoje {
                return Err(AbsenceError::Invalid("Pedido sem a antecedencia minima"));
            }
        }

        let pendentes = self.ausencias.pending_days(&user_id).await?;

        if pendentes + dias > regra.max_pending_days {
            return Err(AbsenceError::Invalid(
                "Dias pendentes acima do limite da regra",
            ));
        }

        let novo = NewAbsence {
            user_id,
            kind,
            start_date,
            end_date,
            days: dias,
            note: objeto
                .get("note")
                .and_then(Value::as_str)
                .map(str::trim)
                .filter(|texto| !texto.is_empty())
                .map(|texto| texto.chars().take(MAX_NOTA).collect()),
            now,
        };

        let absence = self.ausencias.create(&novo).await?;

        // Sobreposição avisa e não bloqueia: duas pessoas de férias no mesmo time é
        // decisão do gestor, não regra do sistema.
        let overlaps = self
            .ausencias
            .list(&AbsenceFilter {
                user_id: Some(absence.user_id.clone()),
                ..AbsenceFilter::default()
            })
            .await?
            .into_iter()
            .filter(|outra| {
                outra.id != absence.id
                    && matches!(
                        outra.status,
                        AbsenceStatus::Solicitado | AbsenceStatus::Aprovado
                    )
                    && outra.start_date <= absence.end_date
                    && outra.end_date >= absence.start_date
            })
            .collect();

        Ok(CreatedAbsence { absence, overlaps })
    }

    /// Lista as ausências que quem chamou pode ver.
    ///
    /// # Errors
    ///
    /// [`AbsenceError::Unavailable`] quando o banco não responde.
    pub async fn list(
        &self,
        filtro: &AbsenceFilter,
        quem: &Viewer,
    ) -> Result<Vec<Absence>, AbsenceError> {
        let mut filtro = filtro.clone();

        // Quem não é do RH só vê o que é seu: a lista de ausências do time inteiro é do
        // gestor, e o gestor aqui é o RH.
        if !quem.rh {
            filtro.user_id = Some(quem.id.clone());
        }

        Ok(self.ausencias.list(&filtro).await?)
    }

    /// A decisão sobre um pedido.
    ///
    /// # Errors
    ///
    /// [`AbsenceError::Forbidden`] quando quem decide é quem pediu ou não é do RH, e
    /// [`AbsenceError::NotFound`] quando o pedido já foi decidido.
    pub async fn decide(
        &self,
        id: &str,
        corpo: &Value,
        quem: &Viewer,
        now: OffsetDateTime,
    ) -> Result<Absence, AbsenceError> {
        if !quem.rh {
            return Err(AbsenceError::Forbidden("So o RH decide ausencia"));
        }

        let ausencia = self
            .ausencias
            .find(id)
            .await?
            .ok_or(AbsenceError::NotFound("Ausencia nao encontrada"))?;

        // Ninguém decide o próprio pedido: é a mesma regra da fila de aprovação.
        if ausencia.user_id == quem.id {
            return Err(AbsenceError::Forbidden("Ninguem decide o proprio pedido"));
        }

        let decisao = corpo
            .get("decision")
            .and_then(Value::as_str)
            .and_then(AbsenceStatus::from_db)
            .filter(|estado| matches!(estado, AbsenceStatus::Aprovado | AbsenceStatus::Recusado))
            .ok_or(AbsenceError::Invalid("Decisao invalida"))?;

        Ok(self.ausencias.decide(id, decisao, &quem.id, now).await?)
    }

    /// Cancela o próprio pedido, enquanto pendente.
    ///
    /// # Errors
    ///
    /// [`AbsenceError::NotFound`] quando não é de quem chamou ou já foi decidido.
    pub async fn cancel(
        &self,
        id: &str,
        quem: &Viewer,
        now: OffsetDateTime,
    ) -> Result<Absence, AbsenceError> {
        Ok(self.ausencias.cancel(id, &quem.id, now).await?)
    }

    /// O saldo de férias de uma pessoa.
    ///
    /// # Errors
    ///
    /// [`AbsenceError::Forbidden`] quando alguém pede o saldo de outra pessoa sem ser RH.
    pub async fn balance(&self, user_id: &str, quem: &Viewer) -> Result<Balance, AbsenceError> {
        if user_id != quem.id && !quem.rh {
            return Err(AbsenceError::Forbidden("Saldo de outra pessoa"));
        }

        let regra = self.regra(AbsenceKind::Ferias).await?;
        let aprovadas = self.ausencias.approved_for(user_id).await?;

        let taken_days: i32 = aprovadas
            .iter()
            .filter(|ausencia| ausencia.kind == AbsenceKind::Ferias)
            .map(|ausencia| ausencia.days)
            .sum();

        let pending_days = self.ausencias.pending_days(user_id).await?;

        Ok(Balance {
            accrued_days: regra.entitlement_days,
            taken_days,
            pending_days,
            available_days: (regra.entitlement_days - taken_days).max(0),
        })
    }

    /// Quem está fora no dia.
    ///
    /// O tipo só sai para o RH; para os outros o registro vem sem tipo, e a tela mostra
    /// "Indisponível".
    ///
    /// # Errors
    ///
    /// [`AbsenceError::Unavailable`] quando o banco não responde.
    pub async fn away(&self, dia: Date, quem: &Viewer) -> Result<Vec<AwayToday>, AbsenceError> {
        let fora = self.ausencias.away_on(dia).await?;

        Ok(fora
            .into_iter()
            .map(|mut pessoa| {
                if !quem.rh && pessoa.user_id != quem.id {
                    pessoa.kind = None;
                }
                pessoa
            })
            .collect())
    }

    /// A regra de cada tipo.
    ///
    /// # Errors
    ///
    /// [`AbsenceError::Unavailable`] quando o banco não responde.
    pub async fn rules(&self) -> Result<Vec<AbsenceRule>, AbsenceError> {
        Ok(self.ausencias.rules().await?)
    }

    /// Grava a regra de um tipo.
    ///
    /// # Errors
    ///
    /// [`AbsenceError::Invalid`] quando algum número não faz sentido.
    pub async fn save_rule(
        &self,
        corpo: &Value,
        now: OffsetDateTime,
    ) -> Result<Vec<AbsenceRule>, AbsenceError> {
        let lista = corpo
            .as_array()
            .ok_or(AbsenceError::Invalid("Lista de regras obrigatoria"))?;

        for valor in lista {
            let objeto = valor
                .as_object()
                .ok_or(AbsenceError::Invalid("Regra invalida"))?;

            let rule = AbsenceRule {
                kind: tipo(objeto)?,
                entitlement_days: numero(objeto, "entitlementDays", 0, 365)?,
                accrual_months: numero(objeto, "accrualMonths", 1, 60)?,
                min_notice_days: numero(objeto, "minNoticeDays", 0, 365)?,
                max_pending_days: numero(objeto, "maxPendingDays", 0, 365)?,
                updated_at: now,
            };

            self.ausencias.save_rule(&rule, now).await?;
        }

        self.rules().await
    }

    /// A regra de um tipo, ou a de férias como último recurso.
    async fn regra(&self, kind: AbsenceKind) -> Result<AbsenceRule, AbsenceError> {
        let regras = self.ausencias.rules().await?;

        regras
            .iter()
            .find(|regra| regra.kind == kind)
            .or_else(|| regras.first())
            .copied()
            .ok_or(AbsenceError::Unavailable("Regra de ausencia ausente"))
    }
}

/// Dias úteis entre duas datas, inclusivas.
///
/// Sábado e domingo não contam. Feriado não entra ainda: a empresa não tem calendário de
/// feriados cadastrado, e chutar feriado nacional daria número errado com cara de certo.
#[must_use]
pub fn dias_uteis(inicio: Date, fim: Date) -> i32 {
    let mut dia = inicio;
    let mut uteis = 0;

    while dia <= fim {
        if !matches!(dia.weekday(), Weekday::Saturday | Weekday::Sunday) {
            uteis += 1;
        }

        let Some(seguinte) = dia.next_day() else {
            break;
        };

        dia = seguinte;
    }

    uteis
}

/// O tipo do corpo.
fn tipo(objeto: &Map<String, Value>) -> Result<AbsenceKind, AbsenceError> {
    objeto
        .get("kind")
        .and_then(Value::as_str)
        .and_then(AbsenceKind::from_db)
        .ok_or(AbsenceError::Invalid("Tipo de ausencia invalido"))
}

/// Uma data do corpo, `AAAA-MM-DD`.
fn data(objeto: &Map<String, Value>, campo: &str) -> Result<Date, AbsenceError> {
    let texto = objeto
        .get(campo)
        .and_then(Value::as_str)
        .ok_or(AbsenceError::Invalid("Data obrigatoria"))?;

    Date::parse(texto, format_description!("[year]-[month]-[day]"))
        .map_err(|_erro| AbsenceError::Invalid("Data invalida"))
}

/// Um número inteiro do corpo, dentro da faixa.
fn numero(
    objeto: &Map<String, Value>,
    campo: &str,
    minimo: i32,
    maximo: i32,
) -> Result<i32, AbsenceError> {
    let valor = objeto
        .get(campo)
        .and_then(Value::as_i64)
        .and_then(|valor| i32::try_from(valor).ok())
        .ok_or(AbsenceError::Invalid("Numero obrigatorio"))?;

    if !(minimo..=maximo).contains(&valor) {
        return Err(AbsenceError::Invalid("Numero fora da faixa"));
    }

    Ok(valor)
}
