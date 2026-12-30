//! RH: notas, vagas, pulse e kudos.

use std::collections::HashMap;
use std::sync::Arc;

use monitorboard_domain::{
    HiringRole, HiringRoleChange, HiringStage, HrAudit, HrNote, HrNoteView, HrPerson, HrRepository,
    HrStoreError, Kudos, NewHiringRole, NewHrNote, PulseSurvey,
};
use serde_json::{Map, Value};
use time::{Date, OffsetDateTime};

use crate::dto::{
    AgregadosResponse, KudosViewResponse, PulseResponse, SurveyResponse, TopResponse,
};

/// Maior título aceito.
pub const MAX_TITLE: usize = 300;

/// Quantos kudos a tela mostra.
pub const RECENT_KUDOS: i64 = 10;

/// Quantas pessoas entram no topo de reconhecimento.
pub const TOP: usize = 5;

/// Etapa padrão da vaga.
pub const DEFAULT_STAGE: HiringStage = HiringStage::Screening;

/// Urgência padrão.
pub const DEFAULT_URGENCY: &str = "Normal";

/// Cor padrão da urgência.
pub const DEFAULT_URGENCY_COLOR: &str = "var(--blue)";

/// Falha no módulo, com a mensagem que o Nest responde no mesmo caso.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum HrError {
    /// Registro que não existe.
    #[error("{0}")]
    NotFound(&'static str),
    /// Quem chamou não é o autor.
    #[error("{0}")]
    Forbidden(&'static str),
    /// Campo fora da regra do schema.
    #[error("{0}")]
    Invalid(&'static str),
    /// O banco não respondeu.
    #[error("banco indisponivel: {0}")]
    Store(String),
}

impl From<HrStoreError> for HrError {
    fn from(error: HrStoreError) -> Self {
        match error {
            HrStoreError::NotFound => Self::NotFound("Nota não encontrada"),
            HrStoreError::Unavailable(motivo) => Self::Store(motivo),
        }
    }
}

/// As regras do módulo.
#[derive(Clone)]
pub struct HrService {
    hr: Arc<dyn HrRepository>,
}

impl HrService {
    /// Junta o repositório de RH.
    #[must_use]
    pub fn new(hr: Arc<dyn HrRepository>) -> Self {
        Self { hr }
    }

    /// As notas, todas ou de uma pessoa.
    ///
    /// # Errors
    ///
    /// Returns [`HrError::Store`] when the database does not answer.
    pub async fn notes(&self, subject_id: Option<&str>) -> Result<Vec<HrNoteView>, HrError> {
        Ok(self.hr.notes(subject_id).await?)
    }

    /// Cria a nota, depois de conferir que a pessoa existe.
    ///
    /// # Errors
    ///
    /// Returns [`HrError::NotFound`] for an unknown subject and
    /// [`HrError::Invalid`] for a field out of the schema.
    pub async fn create_note(
        &self,
        corpo: &Value,
        author_id: &str,
        now: OffsetDateTime,
    ) -> Result<HrNote, HrError> {
        let nova = new_note(corpo, author_id)?;

        if !self.hr.user_exists(&nova.subject_id).await? {
            return Err(HrError::NotFound("Usuário não encontrado"));
        }

        Ok(self.hr.create_note(nova, now).await?)
    }

    /// Apaga a nota, só se quem chamou é o autor.
    ///
    /// # Errors
    ///
    /// Returns [`HrError::NotFound`] for a gone note and [`HrError::Forbidden`] when
    /// the caller is not the author.
    pub async fn delete_note(&self, id: &str, requester: &str) -> Result<String, HrError> {
        let nota = self
            .hr
            .find_note(id)
            .await?
            .ok_or(HrError::NotFound("Nota não encontrada"))?;

        if nota.author_id != requester {
            return Err(HrError::Forbidden("Apenas o autor pode remover"));
        }

        // A remoção de nota de RH deixa rastro: quem apagou, de quem era e qual
        // era o título (#158 §7). O corpo da nota não vai para a auditoria. O
        // `AuditLog` é a tabela que o Nest já usa para isso, e a gravação é na
        // mesma transação do delete — uma sem a outra não pode acontecer.
        self.hr
            .delete_note(
                id,
                HrAudit {
                    actor_id: requester.to_owned(),
                    action: "hr_note_delete",
                    note_id: id.to_owned(),
                    old_value: Some(serde_json::json!({
                        "subjectId": nota.subject_id,
                        "title": nota.title,
                    })),
                },
            )
            .await?;

        Ok("Nota removida".to_owned())
    }

    /// As vagas.
    ///
    /// # Errors
    ///
    /// Returns [`HrError::Store`] when the database does not answer.
    pub async fn hiring(&self) -> Result<Vec<HiringRole>, HrError> {
        Ok(self.hr.hiring().await?)
    }

    /// Cria a vaga.
    ///
    /// # Errors
    ///
    /// Returns [`HrError::Invalid`] for a field out of the schema and
    /// [`HrError::Store`] for the database.
    pub async fn create_hiring(
        &self,
        corpo: &Value,
        now: OffsetDateTime,
    ) -> Result<HiringRole, HrError> {
        let nova = new_hiring(corpo)?;

        Ok(self.hr.create_hiring(nova, now).await?)
    }

    /// Edita a vaga.
    ///
    /// # Errors
    ///
    /// Returns [`HrError::NotFound`] for a gone role and [`HrError::Invalid`] for a
    /// field out of the schema.
    pub async fn update_hiring(
        &self,
        id: &str,
        corpo: &Value,
        now: OffsetDateTime,
    ) -> Result<HiringRole, HrError> {
        let change = hiring_change(corpo)?;

        self.hr
            .update_hiring(id, change, now)
            .await
            .map_err(|erro| match erro {
                HrStoreError::NotFound => HrError::NotFound("Vaga não encontrada"),
                outro @ HrStoreError::Unavailable(_) => HrError::from(outro),
            })
    }

    /// O pulse: pesquisa mais recente, últimos kudos e os agregados.
    ///
    /// # Errors
    ///
    /// Returns [`HrError::Store`] when the database does not answer.
    pub async fn pulse(&self) -> Result<PulseResponse, HrError> {
        let survey = self.hr.latest_survey().await?;
        let kudos = self.hr.latest_kudos(RECENT_KUDOS).await?;
        let inicio_mes = inicio_do_mes(OffsetDateTime::now_utc());
        let do_mes = self.hr.kudos_since(inicio_mes).await?;
        let pessoas_total = self.hr.active_user_count().await?;

        Ok(PulseResponse {
            survey: survey.as_ref().map(SurveyResponse::from),
            kudos: kudos.iter().map(KudosViewResponse::from).collect(),
            agregados: agregados(&do_mes, pessoas_total, survey.as_ref(), &*self.hr).await?,
        })
    }

    /// Dá kudos a alguém.
    ///
    /// # Errors
    ///
    /// Returns [`HrError::Invalid`] when the body has no recipient or message and
    /// [`HrError::Store`] for the database.
    pub async fn kudos(
        &self,
        giver_id: &str,
        corpo: &Value,
        now: OffsetDateTime,
    ) -> Result<Kudos, HrError> {
        let objeto = corpo
            .as_object()
            .ok_or(HrError::Invalid("Corpo invalido"))?;

        let to_id = objeto
            .get("toId")
            .and_then(Value::as_str)
            .ok_or(HrError::Invalid("Destinatario obrigatorio"))?;
        let message = objeto
            .get("message")
            .and_then(Value::as_str)
            .ok_or(HrError::Invalid("Mensagem obrigatoria"))?;

        Ok(self.hr.create_kudos(giver_id, to_id, message, now).await?)
    }
}

/// Os agregados do pulse, com o topo de quem mais recebeu kudo no mês.
async fn agregados(
    do_mes: &[String],
    pessoas_total: i64,
    survey: Option<&PulseSurvey>,
    hr: &dyn HrRepository,
) -> Result<AgregadosResponse, HrError> {
    let mut ordem: Vec<String> = Vec::new();
    let mut contagem: HashMap<String, i64> = HashMap::new();

    for id in do_mes {
        if !contagem.contains_key(id) {
            ordem.push(id.clone());
        }

        *contagem.entry(id.clone()).or_insert(0) += 1;
    }

    let mut ranking: Vec<(String, i64)> = ordem
        .into_iter()
        .map(|id| {
            let total = contagem.get(&id).copied().unwrap_or(0);

            (id, total)
        })
        .collect();

    // O `sort` do JS é estável: empate mantém quem recebeu primeiro.
    ranking.sort_by_key(|(_, total)| std::cmp::Reverse(*total));
    ranking.truncate(TOP);

    let ids: Vec<String> = ranking.iter().map(|(id, _)| id.clone()).collect();
    let pessoas = hr.people_by_ids(&ids).await?;

    let top_reconhecidos = ranking
        .into_iter()
        .map(|(id, total)| {
            let pessoa: Option<&HrPerson> = pessoas.iter().find(|pessoa| pessoa.id == id);

            TopResponse {
                id,
                nome: pessoa.map_or_else(|| "—".to_owned(), |pessoa| pessoa.name.clone()),
                iniciais: pessoa.map_or_else(String::new, |pessoa| pessoa.initials.clone()),
                kudos: total,
            }
        })
        .collect();

    Ok(AgregadosResponse {
        total_mes: i64::try_from(do_mes.len()).unwrap_or(0),
        pessoas_reconhecidas: i64::try_from(contagem.len()).unwrap_or(0),
        pessoas_total,
        top_reconhecidos,
        // A saúde do time é a satisfação da última pesquisa, mas ela só sai com
        // respondentes suficientes: abaixo do mínimo o número identifica quem
        // respondeu (#158 §7).
        saude: survey
            .filter(|pesquisa| pesquisa.publica())
            .map(|pesquisa| pesquisa.satisfaction),
        categorias_mes: None,
        reacoes_enviadas: None,
    })
}

/// A meia-noite UTC do primeiro dia do mês, como o `new Date(ano, mês, 1)` do Nest.
#[must_use]
pub fn inicio_do_mes(agora: OffsetDateTime) -> OffsetDateTime {
    let primeiro = Date::from_calendar_date(agora.year(), agora.month(), 1)
        .unwrap_or_else(|_erro| agora.date());

    primeiro.midnight().assume_utc()
}

/// Traduz o corpo da nota no comando do domínio, com a regra do `HrNoteSchema`.
///
/// # Errors
///
/// Returns [`HrError::Invalid`] with the message of the rule that failed.
pub fn new_note(corpo: &Value, author_id: &str) -> Result<NewHrNote, HrError> {
    let objeto = corpo
        .as_object()
        .ok_or(HrError::Invalid("Corpo invalido"))?;

    let subject_id = objeto
        .get("subjectId")
        .and_then(Value::as_str)
        .ok_or(HrError::Invalid("Pessoa da nota obrigatoria"))?;
    if !monitorboard_domain::uuid_like(subject_id) {
        return Err(HrError::Invalid("Pessoa da nota invalida"));
    }

    let title = objeto
        .get("title")
        .and_then(Value::as_str)
        .ok_or(HrError::Invalid("Titulo deve ter de 1 a 300 caracteres"))?;
    if title.is_empty() || title.chars().count() > MAX_TITLE {
        return Err(HrError::Invalid("Titulo deve ter de 1 a 300 caracteres"));
    }

    let body = objeto
        .get("body")
        .and_then(Value::as_str)
        .filter(|texto| !texto.is_empty())
        .ok_or(HrError::Invalid("Texto da nota obrigatorio"))?;

    let private = objeto
        .get("private")
        .and_then(Value::as_bool)
        .unwrap_or(true);

    Ok(NewHrNote {
        subject_id: subject_id.to_owned(),
        title: title.to_owned(),
        body: body.to_owned(),
        private,
        author_id: author_id.to_owned(),
    })
}

/// Traduz o corpo da vaga no comando do domínio, com a regra do `HiringRoleSchema`.
///
/// # Errors
///
/// Returns [`HrError::Invalid`] with the message of the rule that failed.
pub fn new_hiring(corpo: &Value) -> Result<NewHiringRole, HrError> {
    let objeto = corpo
        .as_object()
        .ok_or(HrError::Invalid("Corpo invalido"))?;

    let title = objeto
        .get("title")
        .and_then(Value::as_str)
        .ok_or(HrError::Invalid("Titulo deve ter de 1 a 300 caracteres"))?;
    if title.is_empty() || title.chars().count() > MAX_TITLE {
        return Err(HrError::Invalid("Titulo deve ter de 1 a 300 caracteres"));
    }

    let dept = objeto
        .get("dept")
        .and_then(Value::as_str)
        .filter(|texto| !texto.is_empty())
        .ok_or(HrError::Invalid("Departamento obrigatorio"))?;

    let stage = etapa(objeto)?.unwrap_or(DEFAULT_STAGE);
    let candidates = candidatos(objeto)?.unwrap_or(0);

    Ok(NewHiringRole {
        title: title.to_owned(),
        dept: dept.to_owned(),
        stage,
        candidates,
        deadline: prazo(objeto)?,
        urgency: texto(objeto, "urgency").unwrap_or_else(|| DEFAULT_URGENCY.to_owned()),
        urgency_color: texto(objeto, "urgencyColor")
            .unwrap_or_else(|| DEFAULT_URGENCY_COLOR.to_owned()),
        open: objeto.get("open").and_then(Value::as_bool).unwrap_or(true),
    })
}

/// Traduz o corpo da edição da vaga, com a regra do `HiringRoleSchema.partial()`.
///
/// # Errors
///
/// Returns [`HrError::Invalid`] with the message of the rule that failed.
pub fn hiring_change(corpo: &Value) -> Result<HiringRoleChange, HrError> {
    let objeto = corpo
        .as_object()
        .ok_or(HrError::Invalid("Corpo invalido"))?;

    let mut change = HiringRoleChange::default();

    if let Some(title) = texto(objeto, "title") {
        if title.is_empty() || title.chars().count() > MAX_TITLE {
            return Err(HrError::Invalid("Titulo deve ter de 1 a 300 caracteres"));
        }

        change.title = Some(title);
    }

    change.dept = texto(objeto, "dept");
    change.stage = etapa(objeto)?;
    change.candidates = candidatos(objeto)?;
    change.urgency = texto(objeto, "urgency");
    change.urgency_color = texto(objeto, "urgencyColor");
    change.open = objeto.get("open").and_then(Value::as_bool);

    if objeto.get("deadline").is_some_and(|valor| !valor.is_null()) {
        change.deadline = prazo(objeto)?;
    }

    Ok(change)
}

/// Um campo de texto opcional.
fn texto(objeto: &Map<String, Value>, chave: &str) -> Option<String> {
    objeto.get(chave).and_then(Value::as_str).map(str::to_owned)
}

/// A etapa, quando veio.
fn etapa(objeto: &Map<String, Value>) -> Result<Option<HiringStage>, HrError> {
    match objeto.get("stage").filter(|valor| !valor.is_null()) {
        Some(valor) => Ok(Some(
            HiringStage::from_db(valor.as_str().ok_or(HrError::Invalid("Etapa invalida"))?)
                .ok_or(HrError::Invalid("Etapa invalida"))?,
        )),
        None => Ok(None),
    }
}

/// Os candidatos, quando vieram.
fn candidatos(objeto: &Map<String, Value>) -> Result<Option<i32>, HrError> {
    let Some(valor) = objeto.get("candidates").filter(|valor| !valor.is_null()) else {
        return Ok(None);
    };

    let numero = valor
        .as_i64()
        .ok_or(HrError::Invalid("Candidatos invalidos"))?;

    if numero < 0 {
        return Err(HrError::Invalid("Candidatos invalidos"));
    }

    i32::try_from(numero)
        .map(Some)
        .map_err(|_erro| HrError::Invalid("Candidatos invalidos"))
}

/// O prazo, que o schema aceita como data e hora ISO.
fn prazo(objeto: &Map<String, Value>) -> Result<Option<OffsetDateTime>, HrError> {
    let Some(valor) = objeto.get("deadline").filter(|valor| !valor.is_null()) else {
        return Ok(None);
    };

    let texto = valor.as_str().ok_or(HrError::Invalid("Prazo invalido"))?;

    OffsetDateTime::parse(texto, &time::format_description::well_known::Rfc3339)
        .map(Some)
        .map_err(|_erro| HrError::Invalid("Prazo invalido"))
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use serde_json::json;
    use time::macros::datetime;

    use super::{HrError, inicio_do_mes, new_hiring, new_note};

    #[test]
    fn a_note_needs_a_person_a_title_and_a_body() {
        assert_eq!(
            new_note(&json!({ "title": "x", "body": "y" }), "u1"),
            Err(HrError::Invalid("Pessoa da nota obrigatoria"))
        );
        assert_eq!(
            new_note(
                &json!({ "subjectId": "11111111-1111-4111-8111-111111111111", "title": "x" }),
                "u1"
            ),
            Err(HrError::Invalid("Texto da nota obrigatorio"))
        );
    }

    #[test]
    fn a_note_is_private_by_default() {
        let nova = new_note(
            &json!({
                "subjectId": "11111111-1111-4111-8111-111111111111",
                "title": "Feedback",
                "body": "Bom trabalho",
            }),
            "u2",
        )
        .unwrap();

        assert!(nova.private);
        assert_eq!(nova.author_id, "u2");
    }

    #[test]
    fn a_hiring_role_defaults_the_stage_and_the_urgency() {
        let nova = new_hiring(&json!({ "title": "Dev", "dept": "Engenharia" })).unwrap();

        assert_eq!(nova.stage.as_str(), "screening");
        assert_eq!(nova.urgency, "Normal");
        assert_eq!(nova.urgency_color, "var(--blue)");
        assert!(nova.open);
        assert_eq!(nova.candidates, 0);
    }

    #[test]
    fn the_month_starts_at_the_first_day_in_utc() {
        assert_eq!(
            inicio_do_mes(datetime!(2026-12-29 12:00 UTC)),
            datetime!(2026-12-01 00:00 UTC)
        );
    }
}
