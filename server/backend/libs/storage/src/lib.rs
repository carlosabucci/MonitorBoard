//! Postgres adapter: the only place that knows `sqlx`.
//!
//! The domain states the ports; this crate provides the adapter, the pool and the
//! migration runner the process calls once on boot.

pub mod absence;
pub mod activity;
pub mod announcements;
pub mod approvals;
pub mod attachments;
pub mod audit;
pub mod calendar;
pub mod documents;
pub mod feedback;
pub mod finance;
pub mod hr;
pub mod invites;
pub mod messages;
pub mod notifications;
pub mod okr;
pub mod people;
pub mod postgres;
pub mod projects;
pub mod pulse;
pub mod reports;
pub mod stats;
pub mod tasks;
pub mod team;
pub mod users;

pub use absence::AbsenceStore;
pub use activity::ActivityStore;
pub use announcements::{AnnouncementStore, AnnouncementTemplateStore};
pub use approvals::ApprovalStore;
pub use attachments::AttachmentStore;
pub use audit::AuditStore;
pub use calendar::CalendarStore;
pub use documents::DocumentStore;
pub use feedback::FeedbackStore;
pub use finance::FinanceStore;
pub use hr::HrStore;
pub use invites::InviteStore;
pub use messages::MessageStore;
pub use notifications::NotificationStore;
pub use okr::OkrStore;
pub use people::PeopleStore;
pub use postgres::{Database, MigrateError, PoolSettings};
pub use projects::ProjectStore;
pub use pulse::PulseCycleStore;
pub use reports::ReportStore;
pub use stats::StatsStore;
pub use tasks::TaskStore;
pub use team::TeamStore;
pub use users::UserStore;
