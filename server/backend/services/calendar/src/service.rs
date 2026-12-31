//! Calendário: a lista do usuário, a criação, a edição e a remoção.

use std::sync::Arc;

use monitorboard_domain::{
    CalendarActivity, CalendarEvent, CalendarEventChange, CalendarEventType, CalendarFeed,
    CalendarNotification, CalendarRepository, CalendarStoreError, NewCalendarEvent, RoleName, User,
};
use serde_json::{Map, Value};
use time::OffsetDateTime;
use uuid::Uuid;

/// Maior título aceito.
pub const MAX_TITLE: usize = 300;

/// Maior descrição aceita.
pub const MAX_DESCRIPTION: usize = 2000;

/// O caminho do feed, usado para montar a URL devolvida ao cliente.
const FEED: &str = "api/v1/calendar/feed";

/// Cor padrão do evento.
pub const DEFAULT_COLOR: &str = "var(--blue)";

/// Falha no módulo, com a mensagem que o Nest responde no mesmo caso.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum CalendarError {
    /// Evento que não existe ou já foi removido.
    #[error("Evento não encontrado")]
    NotFound,
    /// Quem chamou não criou o evento e não é admin.
    #[error("Sem permissão para editar este evento")]
    ForbiddenEdit,
    /// Quem chamou não criou o evento e não é admin.
    #[error("Sem permissão para remover este evento")]
    ForbiddenRemove,
    /// Campo fora da regra do schema.
    #[error("{0}")]
    Invalid(&'static str),
    /// O banco não respondeu.
    #[error("banco indisponivel: {0}")]
    Store(String),
    /// O feed não existe ou foi revogado.
    #[error("Feed não encontrado")]
    FeedNotFound,
}

impl From<CalendarStoreError> for CalendarError {
    fn from(error: CalendarStoreError) -> Self {
        match error {
            CalendarStoreError::NotFound => Self::NotFound,
            CalendarStoreError::Unavailable(motivo) => Self::Store(motivo),
        }
    }
}

/// As regras do módulo.
#[derive(Clone)]
pub struct CalendarService {
    events: Arc<dyn CalendarRepository>,
}

impl CalendarService {
    /// Junta o repositório de eventos.
    #[must_use]
    pub fn new(events: Arc<dyn CalendarRepository>) -> Self {
        Self { events }
    }

    /// Os eventos do usuário: os que ele criou e os que ele participa.
    ///
    /// # Errors
    ///
    /// Returns [`CalendarError::Store`] when the database does not answer.
    /// Cria (ou rotaciona) o token do feed e devolve a URL completa.
    ///
    /// A URL é devolvida **uma vez**, na criação: o banco guarda só o token, então quem
    /// perder o endereço pede de novo, e o anterior para de valer no mesmo instante.
    ///
    /// # Errors
    ///
    /// [`CalendarError::Store`] quando o banco não responde.
    pub async fn feed_url(
        &self,
        user_id: &str,
        base: &str,
        now: OffsetDateTime,
    ) -> Result<(CalendarFeed, String), CalendarError> {
        let token = Uuid::new_v4().simple().to_string();
        let feed = self.events.create_feed(user_id, &token, now).await?;
        let url = format!("{}/{}/{}.ics", base.trim_end_matches('/'), FEED, feed.token);

        Ok((feed, url))
    }

    /// Revoga o feed da pessoa. `false` quando ela não tinha um.
    ///
    /// # Errors
    ///
    /// [`CalendarError::Store`] quando o banco não responde.
    pub async fn revoke_feed(
        &self,
        user_id: &str,
        now: OffsetDateTime,
    ) -> Result<bool, CalendarError> {
        Ok(self.events.revoke_feed(user_id, now).await?)
    }

    /// O feed iCalendar do token, com os eventos que a pessoa vê na tela.
    ///
    /// # Errors
    ///
    /// [`CalendarError::FeedNotFound`] quando o token não existe ou foi revogado, e
    /// [`CalendarError::Store`] quando o banco não responde.
    pub async fn feed(&self, token: &str, now: OffsetDateTime) -> Result<String, CalendarError> {
        let feed = self
            .events
            .find_feed(token)
            .await?
            .filter(CalendarFeed::vivo)
            .ok_or(CalendarError::FeedNotFound)?;

        let eventos = self.events.list_for_user(&feed.user_id).await?;

        Ok(crate::ical::calendario(&eventos, now))
    }

    /// Os eventos de quem chamou, na ordem em que o feed os escreve.
    ///
    /// # Errors
    ///
    /// [`CalendarError::Store`] quando o banco não responde.
    pub async fn list(&self, user_id: &str) -> Result<Vec<CalendarEvent>, CalendarError> {
        Ok(self.events.list_for_user(user_id).await?)
    }

    /// Cria o evento e notifica os participantes.
    ///
    /// Sem `attendeeIds`, o evento é de todos os usuários ativos, como no Nest.
    ///
    /// # Errors
    ///
    /// Returns [`CalendarError::Invalid`] for a field out of the schema and
    /// [`CalendarError::Store`] for the database.
    pub async fn create(
        &self,
        corpo: &Value,
        autor: &User,
        now: time::OffsetDateTime,
    ) -> Result<CalendarEvent, CalendarError> {
        let mut novo = new_event(corpo, &autor.id)?;
        novo.attendee_ids = self
            .resolve_attendees(&novo.attendee_ids, &autor.id)
            .await?;

        let evento = self.events.create(novo, now).await?;

        let destinatarios: Vec<String> = evento
            .attendees
            .iter()
            .map(|participante| participante.id.clone())
            .filter(|id| *id != autor.id)
            .collect();

        self.events
            .notify(
                CalendarNotification {
                    user_ids: destinatarios,
                    title: format!("📅 Novo evento: {}", evento.title),
                    body: format!(
                        "{} criou o evento \"{}\" para {}{}.",
                        autor.name,
                        evento.title,
                        evento.date,
                        evento
                            .time
                            .as_ref()
                            .map(|hora| format!(" às {hora}"))
                            .unwrap_or_default()
                    ),
                    icon: "📅".to_owned(),
                    icon_bg: "rgba(0,113,227,0.12)".to_owned(),
                    icon_color: "var(--blue)".to_owned(),
                    event_id: evento.id.clone(),
                },
                now,
            )
            .await?;

        // A atividade é enfeite do mural: o Nest engole o erro dela, e o evento já existe.
        let _ = self
            .events
            .record_activity(
                CalendarActivity {
                    user_id: autor.id.clone(),
                    text: format!("{{{}}} criou o evento {{{}}}", autor.name, evento.title),
                    bold_parts: vec![autor.name.clone(), evento.title.clone()],
                    dot_color: "var(--blue)".to_owned(),
                    event_id: evento.id.clone(),
                },
                now,
            )
            .await;

        Ok(evento)
    }

    /// Aplica a edição e avisa quem participa.
    ///
    /// # Errors
    ///
    /// Returns [`CalendarError::NotFound`] for a gone event,
    /// [`CalendarError::ForbiddenEdit`] when the caller is neither the creator nor an
    /// admin, and [`CalendarError::Invalid`] for a field out of the schema.
    pub async fn update(
        &self,
        id: &str,
        corpo: &Value,
        autor: &User,
        now: time::OffsetDateTime,
    ) -> Result<CalendarEvent, CalendarError> {
        let atual = self.events.find(id).await?.ok_or(CalendarError::NotFound)?;

        if !can_manage(autor, &atual) {
            return Err(CalendarError::ForbiddenEdit);
        }

        let change = event_change(corpo)?;
        let evento = self.events.update(id, change, now).await?;

        let destinatarios: Vec<String> = evento
            .attendees
            .iter()
            .map(|participante| participante.id.clone())
            .filter(|destino| *destino != autor.id)
            .collect();

        self.events
            .notify(
                CalendarNotification {
                    user_ids: destinatarios,
                    title: format!("✏️ Evento atualizado: {}", evento.title),
                    body: format!("O evento \"{}\" foi modificado.", evento.title),
                    icon: "✏️".to_owned(),
                    icon_bg: "rgba(255,149,0,0.12)".to_owned(),
                    icon_color: "var(--orange)".to_owned(),
                    event_id: evento.id.clone(),
                },
                now,
            )
            .await?;

        Ok(evento)
    }

    /// Remove o evento e limpa as notificações dele.
    ///
    /// # Errors
    ///
    /// Returns [`CalendarError::NotFound`] for a gone event and
    /// [`CalendarError::ForbiddenRemove`] when the caller is neither the creator nor an
    /// admin.
    pub async fn remove(
        &self,
        id: &str,
        autor: &User,
        now: time::OffsetDateTime,
    ) -> Result<String, CalendarError> {
        let atual = self.events.find(id).await?.ok_or(CalendarError::NotFound)?;

        if !can_manage(autor, &atual) {
            return Err(CalendarError::ForbiddenRemove);
        }

        let destinatarios: Vec<String> = atual
            .attendees
            .iter()
            .map(|participante| participante.id.clone())
            .filter(|destino| *destino != autor.id)
            .collect();

        // Uma transação só: apaga as notificações antigas, cria a de cancelamento e faz o
        // soft delete. Na ordem inversa (ou fora de transação) o aviso nascia e era
        // apagado na linha seguinte, e ninguém ficava sabendo do cancelamento (#466).
        self.events
            .cancel_event(
                id,
                CalendarNotification {
                    user_ids: destinatarios,
                    title: format!("🚫 Evento cancelado: {}", atual.title),
                    body: format!("O evento \"{}\" foi cancelado.", atual.title),
                    icon: "🚫".to_owned(),
                    icon_bg: "rgba(255,59,48,0.10)".to_owned(),
                    icon_color: "var(--red)".to_owned(),
                    event_id: atual.id.clone(),
                },
                now,
            )
            .await?;

        Ok("Evento removido e notificações limpas".to_owned())
    }

    /// Quem recebe o evento: os escolhidos mais o criador, ou todos os ativos.
    async fn resolve_attendees(
        &self,
        escolhidos: &[String],
        creator_id: &str,
    ) -> Result<Vec<String>, CalendarError> {
        if escolhidos.is_empty() {
            return Ok(self.events.active_user_ids().await?);
        }

        let mut destinos = vec![creator_id.to_owned()];

        for id in escolhidos {
            if !destinos.iter().any(|destino| destino == id) {
                destinos.push(id.clone());
            }
        }

        Ok(destinos)
    }
}

/// O criador sempre pode; os cargos de administração podem em nome dele.
#[must_use]
pub fn can_manage(autor: &User, evento: &CalendarEvent) -> bool {
    let eh_criador = evento
        .creator
        .as_ref()
        .is_some_and(|criador| criador.id == autor.id);

    eh_criador
        || matches!(
            autor.role,
            RoleName::Owner | RoleName::Admin | RoleName::Manager
        )
}

/// Traduz o corpo da criação no comando do domínio, com a regra do
/// `CreateEventSchema`.
///
/// # Errors
///
/// Returns [`CalendarError::Invalid`] with the message of the rule that failed.
pub fn new_event(corpo: &Value, creator_id: &str) -> Result<NewCalendarEvent, CalendarError> {
    let objeto = objeto(corpo, CAMPOS_DA_CRIACAO)?;

    let title = texto(objeto, "title").ok_or(CalendarError::Invalid("Titulo obrigatorio"))?;
    if title.is_empty() || title.chars().count() > MAX_TITLE {
        return Err(CalendarError::Invalid(
            "Titulo deve ter de 1 a 300 caracteres",
        ));
    }

    let description = descricao(objeto)?;
    let date = texto(objeto, "date").ok_or(CalendarError::Invalid("Data obrigatoria"))?;
    if !dia_valido(&date) {
        return Err(CalendarError::Invalid("Data invalida (AAAA-MM-DD)"));
    }

    let time = hora(objeto, "time")?;
    let end_time = hora(objeto, "endTime")?;

    let color = match objeto.get("color").filter(|valor| !valor.is_null()) {
        Some(valor) => valor
            .as_str()
            .ok_or(CalendarError::Invalid("Cor invalida"))?
            .to_owned(),
        None => DEFAULT_COLOR.to_owned(),
    };

    let event_type = tipo(objeto)?;
    let attendee_ids = participantes(objeto)?;

    Ok(NewCalendarEvent {
        title,
        description,
        date,
        time,
        end_time,
        color,
        event_type,
        creator_id: creator_id.to_owned(),
        attendee_ids,
    })
}

/// Traduz o corpo da edição no comando do domínio, com a regra do
/// `UpdateEventSchema` (o `CreateEventSchema` parcial).
///
/// # Errors
///
/// Returns [`CalendarError::Invalid`] with the message of the rule that failed.
pub fn event_change(corpo: &Value) -> Result<CalendarEventChange, CalendarError> {
    let objeto = objeto(corpo, CAMPOS_DA_EDICAO)?;

    let mut change = CalendarEventChange::default();

    if let Some(title) = texto(objeto, "title") {
        if title.is_empty() || title.chars().count() > MAX_TITLE {
            return Err(CalendarError::Invalid(
                "Titulo deve ter de 1 a 300 caracteres",
            ));
        }

        change.title = Some(title);
    }

    if objeto
        .get("description")
        .is_some_and(|valor| !valor.is_null())
    {
        change.description = descricao(objeto)?;
    }

    if let Some(date) = texto(objeto, "date") {
        if !dia_valido(&date) {
            return Err(CalendarError::Invalid("Data invalida (AAAA-MM-DD)"));
        }

        change.date = Some(date);
    }

    change.time = hora(objeto, "time")?;
    change.end_time = hora(objeto, "endTime")?;

    if let Some(color) = texto(objeto, "color") {
        change.color = Some(color);
    }

    if objeto.get("type").is_some_and(|valor| !valor.is_null()) {
        change.event_type = Some(tipo(objeto)?);
    }

    Ok(change)
}

/// Os campos que o `CreateEventSchema` aceita.
const CAMPOS_DA_CRIACAO: [&str; 8] = [
    "title",
    "description",
    "date",
    "time",
    "endTime",
    "color",
    "type",
    "attendeeIds",
];

/// A edição aceita os mesmos campos: o `UpdateEventSchema` é o da criação parcial.
const CAMPOS_DA_EDICAO: [&str; 8] = CAMPOS_DA_CRIACAO;

/// O corpo como objeto, recusando campo que o schema não conhece.
fn objeto<'a>(
    corpo: &'a Value,
    permitidos: [&str; 8],
) -> Result<&'a Map<String, Value>, CalendarError> {
    let objeto = corpo
        .as_object()
        .ok_or(CalendarError::Invalid("Corpo invalido"))?;

    // O `.strict()` do zod recusa campo extra; o Nest responde 500 nesse caso e o
    // Rust responde 400, como as demais rotas de escrita (divergência registrada).
    for chave in objeto.keys() {
        if !permitidos.contains(&chave.as_str()) {
            return Err(CalendarError::Invalid("Campo desconhecido no corpo"));
        }
    }

    Ok(objeto)
}

/// Um campo de texto opcional.
fn texto(objeto: &Map<String, Value>, chave: &str) -> Option<String> {
    objeto.get(chave).and_then(Value::as_str).map(str::to_owned)
}

/// A descrição, com o limite do schema.
fn descricao(objeto: &Map<String, Value>) -> Result<Option<String>, CalendarError> {
    match objeto.get("description").filter(|valor| !valor.is_null()) {
        Some(valor) => {
            let texto = valor
                .as_str()
                .ok_or(CalendarError::Invalid("Descricao invalida"))?;

            if texto.chars().count() > MAX_DESCRIPTION {
                return Err(CalendarError::Invalid(
                    "Descricao deve ter ate 2000 caracteres",
                ));
            }

            Ok(Some(texto.to_owned()))
        }
        None => Ok(None),
    }
}

/// A hora `HH:MM`, quando veio.
fn hora(objeto: &Map<String, Value>, chave: &str) -> Result<Option<String>, CalendarError> {
    match objeto.get(chave).filter(|valor| !valor.is_null()) {
        Some(valor) => {
            let texto = valor
                .as_str()
                .ok_or(CalendarError::Invalid("Horario invalido (HH:MM)"))?;

            if !hora_valida(texto) {
                return Err(CalendarError::Invalid("Horario invalido (HH:MM)"));
            }

            Ok(Some(texto.to_owned()))
        }
        None => Ok(None),
    }
}

/// O tipo do evento, com o padrão do schema.
fn tipo(objeto: &Map<String, Value>) -> Result<CalendarEventType, CalendarError> {
    match objeto.get("type").filter(|valor| !valor.is_null()) {
        Some(valor) => CalendarEventType::from_db(
            valor
                .as_str()
                .ok_or(CalendarError::Invalid("Tipo invalido"))?,
        )
        .ok_or(CalendarError::Invalid("Tipo invalido")),
        None => Ok(CalendarEventType::Event),
    }
}

/// Os participantes escolhidos, todos uuid.
fn participantes(objeto: &Map<String, Value>) -> Result<Vec<String>, CalendarError> {
    match objeto.get("attendeeIds").filter(|valor| !valor.is_null()) {
        Some(valor) => {
            let lista = valor
                .as_array()
                .ok_or(CalendarError::Invalid("Participantes invalidos"))?;

            lista
                .iter()
                .map(|item| {
                    let id = item
                        .as_str()
                        .ok_or(CalendarError::Invalid("Participante invalido"))?;

                    if monitorboard_domain::uuid_like(id) {
                        Ok(id.to_owned())
                    } else {
                        Err(CalendarError::Invalid("Participante invalido"))
                    }
                })
                .collect()
        }
        None => Ok(Vec::new()),
    }
}

/// `AAAA-MM-DD`, como o `z.string().regex()` do Nest.
#[must_use]
pub fn dia_valido(valor: &str) -> bool {
    let bytes = valor.as_bytes();

    bytes.len() == 10
        && bytes.iter().enumerate().all(|(indice, byte)| match indice {
            4 | 7 => *byte == b'-',
            _ => byte.is_ascii_digit(),
        })
}

/// `HH:MM`, como o `z.string().regex()` do Nest.
#[must_use]
pub fn hora_valida(valor: &str) -> bool {
    let bytes = valor.as_bytes();

    bytes.len() == 5
        && bytes.iter().enumerate().all(|(indice, byte)| match indice {
            2 => *byte == b':',
            _ => byte.is_ascii_digit(),
        })
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use serde_json::json;

    use super::{CalendarError, dia_valido, event_change, hora_valida, new_event};

    #[test]
    fn a_new_event_defaults_the_colour_and_the_type() {
        let novo = new_event(&json!({ "title": "Reunião", "date": "2026-12-29" }), "u1").unwrap();

        assert_eq!(novo.color, "var(--blue)");
        assert_eq!(novo.event_type.as_str(), "event");
        assert_eq!(novo.creator_id, "u1");
        assert_eq!(novo.attendee_ids.len(), 0);
        assert!(novo.time.is_none());
    }

    #[test]
    fn a_bad_date_is_refused() {
        assert_eq!(
            new_event(&json!({ "title": "x", "date": "29/12/2026" }), "u1"),
            Err(CalendarError::Invalid("Data invalida (AAAA-MM-DD)"))
        );
        assert!(dia_valido("2026-12-29"));
        assert!(!dia_valido("2026-13-9"));
    }

    #[test]
    fn a_bad_time_is_refused() {
        assert_eq!(
            event_change(&json!({ "time": "9h" })),
            Err(CalendarError::Invalid("Horario invalido (HH:MM)"))
        );
        assert!(hora_valida("09:00"));
    }

    #[test]
    fn an_unknown_field_is_refused() {
        assert_eq!(
            new_event(
                &json!({ "title": "x", "date": "2026-12-29", "sala": 1 }),
                "u1"
            ),
            Err(CalendarError::Invalid("Campo desconhecido no corpo"))
        );
    }

    #[test]
    fn the_edit_keeps_what_the_body_omits() {
        let change = event_change(&json!({ "title": "Outro" })).unwrap();

        assert_eq!(change.title.as_deref(), Some("Outro"));
        assert!(change.date.is_none());
        assert!(change.time.is_none());
        assert!(change.event_type.is_none());
    }
}
