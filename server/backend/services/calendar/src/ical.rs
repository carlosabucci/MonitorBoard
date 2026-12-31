//! O feed iCalendar (RFC 5545) do calendário (#1066).
//!
//! Quem assina é o Google Calendar ou o Outlook, não o app: o formato é o que esses
//! clientes entendem, e as três regras que eles cobram estão aqui — `UID` estável por
//! evento (senão duplica em vez de atualizar), `TZID` declarado com o `VTIMEZONE`
//! correspondente, e linha quebrada em 75 octetos com escape do que é separador.
//!
//! Os eventos do app são data e hora locais, sem fuso próprio: o feed declara o fuso da
//! empresa uma vez e não inventa offset por evento.

use monitorboard_domain::CalendarEvent;
use time::{Date, OffsetDateTime, Time, macros::format_description};

/// O fuso que o feed declara.
///
/// Os eventos são hora local de quem usa o app, e a empresa é de São Paulo. O Brasil não
/// tem horário de verão desde 2019, então um `STANDARD` só basta; se um dia voltar, é
/// aqui que entra a segunda regra.
pub const FUSO: &str = "America/Sao_Paulo";

/// O nome do calendário no app de fora.
const NOME: &str = "MonitorBoard";

/// O feed inteiro, com os eventos de uma pessoa.
#[must_use]
pub fn calendario(eventos: &[CalendarEvent], agora: OffsetDateTime) -> String {
    let mut linhas = vec![
        "BEGIN:VCALENDAR".to_owned(),
        "VERSION:2.0".to_owned(),
        "PRODID:-//MonitorBoard//Calendario//PT-BR".to_owned(),
        "CALSCALE:GREGORIAN".to_owned(),
        "METHOD:PUBLISH".to_owned(),
        format!("X-WR-CALNAME:{}", escapar(NOME)),
        format!("X-WR-TIMEZONE:{FUSO}"),
        "BEGIN:VTIMEZONE".to_owned(),
        format!("TZID:{FUSO}"),
        "BEGIN:STANDARD".to_owned(),
        "DTSTART:19700101T000000".to_owned(),
        "TZOFFSETFROM:-0300".to_owned(),
        "TZOFFSETTO:-0300".to_owned(),
        "TZNAME:BRT".to_owned(),
        "END:STANDARD".to_owned(),
        "END:VTIMEZONE".to_owned(),
    ];

    for evento in eventos {
        linhas.extend(evento_ical(evento, agora));
    }

    linhas.push("END:VCALENDAR".to_owned());

    let mut saida = String::new();

    for linha in linhas {
        saida.push_str(&dobrar(&linha));
        saida.push_str("\r\n");
    }

    saida
}

/// Um `VEVENT`.
fn evento_ical(evento: &CalendarEvent, agora: OffsetDateTime) -> Vec<String> {
    let mut linhas = vec![
        "BEGIN:VEVENT".to_owned(),
        // O id do evento no UID é o que faz o cliente de fora atualizar em vez de
        // duplicar: ele já conhece este evento por este nome.
        format!("UID:{}@monitorboard", evento.id),
        format!("DTSTAMP:{}", instante_utc(agora)),
        format!(
            "LAST-MODIFIED:{}",
            instante_utc(evento.updated_at.unwrap_or(agora))
        ),
        format!("SUMMARY:{}", escapar(&evento.title)),
    ];

    match (dia(&evento.date), evento.time.as_deref().and_then(hora)) {
        // Com hora: o evento é um bloco no dia, no fuso declarado.
        (Some(data), Some(inicio)) => {
            linhas.push(format!(
                "DTSTART;TZID={FUSO}:{}T{}",
                data_compacta(data),
                hora_compacta(inicio)
            ));

            let fim = evento
                .end_time
                .as_deref()
                .and_then(hora)
                .unwrap_or_else(|| {
                    // Sem fim declarado o evento dura uma hora: é o padrão que o app
                    // mostra na grade, e um `DTEND` ausente faria o cliente inventar.
                    let depois = inicio + time::Duration::hours(1);
                    Time::from_hms(depois.hour(), depois.minute(), 0).unwrap_or(inicio)
                });

            linhas.push(format!(
                "DTEND;TZID={FUSO}:{}T{}",
                data_compacta(data),
                hora_compacta(fim)
            ));
        }
        // Sem hora: o dia inteiro. O `DTEND` é o dia seguinte, como a RFC pede.
        (Some(data), None) => {
            linhas.push(format!("DTSTART;VALUE=DATE:{}", data_compacta(data)));
            let seguinte = data.next_day().unwrap_or(data);
            linhas.push(format!("DTEND;VALUE=DATE:{}", data_compacta(seguinte)));
        }
        (None, _) => {}
    }

    if let Some(descricao) = evento
        .description
        .as_deref()
        .filter(|texto| !texto.is_empty())
    {
        linhas.push(format!("DESCRIPTION:{}", escapar(descricao)));
    }

    linhas.push("END:VEVENT".to_owned());

    linhas
}

/// O dia `AAAA-MM-DD` do evento.
fn dia(texto: &str) -> Option<Date> {
    Date::parse(texto, format_description!("[year]-[month]-[day]")).ok()
}

/// A hora `HH:MM` do evento.
fn hora(texto: &str) -> Option<Time> {
    Time::parse(texto, format_description!("[hour]:[minute]")).ok()
}

/// `AAAAMMDD`.
fn data_compacta(data: Date) -> String {
    format!(
        "{:04}{:02}{:02}",
        data.year(),
        u8::from(data.month()),
        data.day()
    )
}

/// `HHMMSS`.
fn hora_compacta(hora: Time) -> String {
    format!("{:02}{:02}{:02}", hora.hour(), hora.minute(), hora.second())
}

/// `AAAAMMDDTHHMMSSZ`, o formato UTC do `DTSTAMP`.
fn instante_utc(instante: OffsetDateTime) -> String {
    let utc = instante.to_offset(time::UtcOffset::UTC);

    format!(
        "{}{}Z",
        data_compacta(utc.date()),
        hora_compacta(utc.time())
    )
}

/// Escapa o que a RFC trata como separador.
///
/// Barra invertida primeiro: escapar depois de inserir as outras trocaria a barra que
/// acabou de entrar.
#[must_use]
pub fn escapar(texto: &str) -> String {
    texto
        .replace('\\', "\\\\")
        .replace(';', "\\;")
        .replace(',', "\\,")
        .replace("\r\n", "\\n")
        .replace('\n', "\\n")
}

/// Quebra a linha em 75 octetos, continuando com espaço, como a RFC 5545 manda.
///
/// A conta é em octetos, não em caracteres: um acento ocupa dois, e cortar no meio dele
/// produziria um arquivo que o cliente de fora recusa.
fn dobrar(linha: &str) -> String {
    const LIMITE: usize = 75;

    if linha.len() <= LIMITE {
        return linha.to_owned();
    }

    let mut saida = String::with_capacity(linha.len() + linha.len() / LIMITE * 3);
    let mut usados = 0;

    for caractere in linha.chars() {
        let tamanho = caractere.len_utf8();

        // A continuação começa com um espaço, que conta para o limite.
        if usados + tamanho > LIMITE {
            saida.push_str("\r\n ");
            usados = 1;
        }

        saida.push(caractere);
        usados += tamanho;
    }

    saida
}

#[cfg(test)]
mod tests {
    use super::{calendario, dobrar, escapar};

    #[test]
    fn o_escape_cobre_o_que_a_rfc_chama_de_separador() {
        assert_eq!(escapar("a,b;c\\d"), "a\\,b\\;c\\\\d");
        assert_eq!(escapar("linha\noutra"), "linha\\noutra");
        assert_eq!(escapar("linha\r\noutra"), "linha\\noutra");
    }

    #[test]
    fn a_linha_longa_e_quebrada_em_75_octetos_sem_partir_acento() {
        let linha = "X".repeat(200);
        let dobrada = dobrar(&linha);

        for pedaco in dobrada.split("\r\n") {
            assert!(pedaco.len() <= 75, "pedaço de {} octetos", pedaco.len());
        }

        // Continuação começa com espaço e nada se perde.
        assert!(dobrada.split("\r\n").skip(1).all(|p| p.starts_with(' ')));
        assert_eq!(dobrada.replace("\r\n ", "").len(), 200);

        let acentos = "á".repeat(60);
        let dobrada = dobrar(&acentos);
        assert_eq!(dobrada.replace("\r\n ", ""), acentos);
        for pedaco in dobrada.split("\r\n") {
            assert!(pedaco.len() <= 75);
        }
    }

    #[test]
    fn o_calendario_vazio_ainda_e_um_calendario() {
        let agora = time::macros::datetime!(2026-12-31 12:00:00 UTC);
        let feed = calendario(&[], agora);

        assert!(feed.starts_with("BEGIN:VCALENDAR\r\n"));
        assert!(feed.ends_with("END:VCALENDAR\r\n"));
        assert!(feed.contains("BEGIN:VTIMEZONE"));
        assert!(!feed.contains("BEGIN:VEVENT"));
    }
}
