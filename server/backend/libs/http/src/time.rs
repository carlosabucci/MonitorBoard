//! The single instant format of the API: ISO-8601 in UTC with milliseconds,
//! which is what `new Date().toISOString()` produces in the `NestJS` API.

use time::OffsetDateTime;
use time::macros::format_description;

/// Formats an instant as `2026-12-28T16:52:00.123Z`.
#[must_use]
pub fn iso8601(instant: OffsetDateTime) -> String {
    const FORMAT: &[time::format_description::FormatItem<'static>] =
        format_description!("[year]-[month]-[day]T[hour]:[minute]:[second].[subsecond digits:3]Z");

    instant
        .to_offset(time::UtcOffset::UTC)
        .format(FORMAT)
        .unwrap_or_default()
}

/// Formats the current instant as `2026-12-28T16:52:00.123Z`.
#[must_use]
pub fn now_iso8601() -> String {
    iso8601(OffsetDateTime::now_utc())
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use time::macros::datetime;

    use super::iso8601;

    #[test]
    fn matches_the_nest_iso_format() {
        let instant = datetime!(2026-12-28 16:52:00.123 UTC);
        assert_eq!(iso8601(instant), "2026-12-28T16:52:00.123Z");
    }

    #[test]
    fn converts_to_utc_before_formatting() {
        let instant = datetime!(2026-12-28 13:52:00.4 -03:00);
        assert_eq!(iso8601(instant), "2026-12-28T16:52:00.400Z");
    }
}
