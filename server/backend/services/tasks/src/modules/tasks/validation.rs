//! Corpo do `POST`/`PATCH` de tarefa: chave desconhecida falha, tipo errado falha,
//! e o que passa sai sanitizado e com os defaults do contrato.
//!
//! O Nest valida com zod dentro do serviço, então erro de corpo vira `ZodError`; o filtro
//! dele traduz em `400` com a mesma lista de `campo: motivo`. Aqui o erro é tipado e o
//! fluxo responde o mesmo `400`, com a mensagem do zod (`docs/contract-divergences.md`).

use monitorboard_domain::{
    DEFAULT_TAG, DEFAULT_TAG_CLASS, TaskChanges, TaskDraft, TaskInputError, TaskPriority,
    TaskStatus, trim_js, uuid_like,
};
use serde_json::{Map, Value};
use time::OffsetDateTime;
use time::format_description::well_known::Rfc3339;

/// Campos que o `CreateTask` aceita.
const CREATE_KEYS: [&str; 8] = [
    "title",
    "description",
    "tag",
    "tagClass",
    "priority",
    "assigneeId",
    "projectId",
    "dueDate",
];

/// Campos que o `UpdateTask` aceita: os do create, mais estado e o atalho `done`.
const UPDATE_KEYS: [&str; 10] = [
    "title",
    "description",
    "tag",
    "tagClass",
    "priority",
    "assigneeId",
    "projectId",
    "dueDate",
    "status",
    "done",
];

/// Lê o corpo do `POST /tasks`.
///
/// # Errors
///
/// Returns [`TaskInputError`] for a body that is not an object, an unknown key, a
/// field of the wrong type, or a value outside the limits.
pub fn draft(body: &Value) -> Result<TaskDraft, TaskInputError> {
    let object = object(body)?;
    reject_unknown(object, &CREATE_KEYS)?;

    // O `trim()` do Nest (`z.string().trim().min(1)`) roda antes do limite de tamanho:
    // título só com espaço vira vazio e cai no 400, e "  abc  " é gravado "abc" (#1151).
    let title = string(object, "title")?
        .map(|titulo| trim_js(&titulo).to_owned())
        .unwrap_or_default();
    let description = string(object, "description")?;
    let tag = string(object, "tag")?.unwrap_or_else(|| DEFAULT_TAG.to_owned());
    let tag_class = string(object, "tagClass")?.unwrap_or_else(|| DEFAULT_TAG_CLASS.to_owned());

    let draft = TaskDraft {
        title,
        description,
        tag,
        tag_class,
        priority: priority(object)?.unwrap_or(TaskPriority::Medium),
        assignee_id: uuid(object, "assigneeId")?,
        project_id: uuid(object, "projectId")?,
        due_date: datetime(object, "dueDate")?,
    };
    draft.validate()?;

    Ok(draft)
}

/// Lê o corpo do `PATCH /tasks/:id`. Ausente continua ausente.
///
/// # Errors
///
/// Returns [`TaskInputError`] for a body that is not an object, an unknown key, a
/// field of the wrong type, or a value outside the limits.
pub fn changes(body: &Value) -> Result<TaskChanges, TaskInputError> {
    let object = object(body)?;
    reject_unknown(object, &UPDATE_KEYS)?;

    let changes = TaskChanges {
        title: string(object, "title")?.map(|titulo| trim_js(&titulo).to_owned()),
        description: string(object, "description")?,
        tag: string(object, "tag")?,
        tag_class: string(object, "tagClass")?,
        priority: priority(object)?,
        assignee_id: uuid(object, "assigneeId")?,
        project_id: uuid(object, "projectId")?,
        due_date: datetime(object, "dueDate")?,
        status: status(object)?,
        done: boolean(object, "done")?,
    };
    changes.validate()?;

    Ok(changes)
}

/// Corpo tem que ser objeto.
fn object(body: &Value) -> Result<&Map<String, Value>, TaskInputError> {
    body.as_object()
        .ok_or_else(|| TaskInputError::new("body", "Expected object, received other type"))
}

/// Chave fora do schema falha, como o `.strict()` do zod.
fn reject_unknown(object: &Map<String, Value>, allowed: &[&str]) -> Result<(), TaskInputError> {
    for key in object.keys() {
        if !allowed.contains(&key.as_str()) {
            return Err(TaskInputError::new(
                "body",
                &format!("Unrecognized key(s) in object: '{key}'"),
            ));
        }
    }

    Ok(())
}

/// Campo de texto, quando veio.
fn string(object: &Map<String, Value>, field: &str) -> Result<Option<String>, TaskInputError> {
    match object.get(field) {
        None => Ok(None),
        Some(Value::String(value)) => Ok(Some(value.clone())),
        Some(other) => Err(wrong_type(field, "string", other)),
    }
}

/// Campo booleano, quando veio.
fn boolean(object: &Map<String, Value>, field: &str) -> Result<Option<bool>, TaskInputError> {
    match object.get(field) {
        None => Ok(None),
        Some(Value::Bool(value)) => Ok(Some(*value)),
        Some(other) => Err(wrong_type(field, "boolean", other)),
    }
}

/// Prioridade, quando veio.
fn priority(object: &Map<String, Value>) -> Result<Option<TaskPriority>, TaskInputError> {
    let Some(raw) = string(object, "priority")? else {
        return Ok(None);
    };

    TaskPriority::from_db(&raw).map(Some).ok_or_else(|| {
        TaskInputError::new(
            "priority",
            "Invalid enum value. Expected 'low' | 'medium' | 'high' | 'urgent'",
        )
    })
}

/// Estado, quando veio.
fn status(object: &Map<String, Value>) -> Result<Option<TaskStatus>, TaskInputError> {
    let Some(raw) = string(object, "status")? else {
        return Ok(None);
    };

    TaskStatus::from_db(&raw).map(Some).ok_or_else(|| {
        TaskInputError::new(
            "status",
            "Invalid enum value. Expected 'todo' | 'in_progress' | 'review' | 'done' | 'cancelled'",
        )
    })
}

/// Identificador no formato UUID, quando veio.
fn uuid(object: &Map<String, Value>, field: &str) -> Result<Option<String>, TaskInputError> {
    let Some(raw) = string(object, field)? else {
        return Ok(None);
    };

    if uuid_like(&raw) {
        Ok(Some(raw))
    } else {
        Err(TaskInputError::new(field, "Invalid uuid"))
    }
}

/// Instante ISO-8601 em UTC, como o `z.string().datetime()` do zod.
fn datetime(
    object: &Map<String, Value>,
    field: &str,
) -> Result<Option<OffsetDateTime>, TaskInputError> {
    let Some(raw) = string(object, field)? else {
        return Ok(None);
    };

    if raw.ends_with('Z')
        && let Ok(instant) = OffsetDateTime::parse(&raw, &Rfc3339)
    {
        return Ok(Some(instant));
    }

    Err(TaskInputError::new(field, "Invalid datetime"))
}

/// Mensagem de tipo errado, no texto do zod.
fn wrong_type(field: &str, expected: &str, value: &Value) -> TaskInputError {
    let received = match value {
        Value::Null => "null",
        Value::Bool(_) => "boolean",
        Value::Number(_) => "number",
        Value::String(_) => "string",
        Value::Array(_) => "array",
        Value::Object(_) => "object",
    };

    TaskInputError::new(field, &format!("Expected {expected}, received {received}"))
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use monitorboard_domain::{TaskPriority, TaskStatus};
    use serde_json::json;

    use super::{changes, draft};

    #[test]
    fn fills_the_defaults_and_keeps_the_text_as_it_came() {
        let draft = draft(&json!({ "title": "a <b> & c" })).unwrap();

        assert_eq!(
            draft.title, "a <b> & c",
            "o texto vai como veio: quem escapa é a renderização"
        );
        assert_eq!(draft.tag, "Geral");
        assert_eq!(draft.tag_class, "tag-default");
        assert_eq!(draft.priority, TaskPriority::Medium);
        assert_eq!(draft.description, None);
        assert_eq!(draft.assignee_id, None);
        assert_eq!(draft.due_date, None);
    }

    #[test]
    fn reads_every_field_it_accepts() {
        let draft = draft(&json!({
            "title": "Tarefa",
            "description": "linha <1>",
            "tag": "Bug",
            "tagClass": "tag-red",
            "priority": "urgent",
            "assigneeId": "3f2504e0-4f89-11d3-9a0c-0305e82c3301",
            "projectId": "3f2504e0-4f89-11d3-9a0c-0305e82c3302",
            "dueDate": "2026-01-12T18:00:00.000Z"
        }))
        .unwrap();

        assert_eq!(draft.description.as_deref(), Some("linha <1>"));
        assert_eq!(draft.tag, "Bug");
        assert_eq!(draft.tag_class, "tag-red");
        assert_eq!(draft.priority, TaskPriority::Urgent);
        assert!(draft.assignee_id.is_some());
        assert!(draft.project_id.is_some());
        assert!(draft.due_date.is_some());
    }

    #[test]
    fn refuses_an_unknown_key_like_the_strict_schema() {
        let error = draft(&json!({ "title": "Tarefa", "assigneeIds": ["u-2"] })).unwrap_err();

        assert!(error.message.contains("assigneeIds"), "{}", error.message);
    }

    #[test]
    fn refuses_the_wrong_type_and_the_wrong_enum() {
        assert!(draft(&json!({ "title": 42 })).is_err());
        assert!(draft(&json!({ "title": "Tarefa", "priority": "altissima" })).is_err());
        assert!(draft(&json!({ "title": "Tarefa", "done": true })).is_err());
        assert!(draft(&json!({ "title": "Tarefa", "dueDate": "12/01/2026" })).is_err());
        assert!(draft(&json!(["Tarefa"])).is_err());
    }

    #[test]
    fn refuses_a_uuid_field_that_is_not_a_uuid() {
        let error = draft(&json!({ "title": "Tarefa", "assigneeId": "u-owner" })).unwrap_err();

        assert_eq!(error.field, "assigneeId");
    }

    #[test]
    fn update_reads_only_what_came() {
        let parsed = changes(&json!({ "done": true })).unwrap();

        assert_eq!(parsed.done, Some(true));
        assert_eq!(parsed.title, None);
        assert_eq!(parsed.status, None);
    }

    #[test]
    fn update_accepts_status_and_refuses_a_field_from_another_schema() {
        let parsed = changes(&json!({ "status": "review" })).unwrap();
        assert_eq!(parsed.status, Some(TaskStatus::Review));

        assert!(changes(&json!({ "assigneeIds": [] })).is_err());
        assert!(changes(&json!({ "title": "" })).is_err());
    }
}
