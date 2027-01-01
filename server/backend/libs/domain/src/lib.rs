//! Domain types and ports shared by the API and the workers.
//!
//! Nothing here does I/O and nothing here knows axum, sqlx or SMTP: the domain
//! states the rules and the ports, the edge provides the adapters.

pub mod absence;
pub mod activity;
pub mod actor;
pub mod announcement;
pub mod approval;
pub mod attachment;
pub mod audit;
pub mod build;
pub mod calendar;
pub mod document;
pub mod feedback;
pub mod finance;
pub mod health;
pub mod hr;
pub mod invite;
pub mod message;
pub mod notifications;
pub mod okr;
pub mod password_reset;
pub mod people;
pub mod ports;
pub mod project;
pub mod pulse;
pub mod report;
pub mod role;
pub mod session;
pub mod stats;
pub mod task;
pub mod task_input;
pub mod team;
pub mod user;

pub use absence::{
    Absence, AbsenceFilter, AbsenceKind, AbsenceRepository, AbsenceRule, AbsenceStatus,
    AbsenceStoreError, AwayToday, NewAbsence,
};
pub use activity::{Activity, ActivityRepository, ActivityStoreError, ActivityUser};
pub use actor::{Actor, TaskScope};
pub use announcement::{
    Ajuste, Announcement, AnnouncementChange, AnnouncementRepository, AnnouncementStoreError,
    AnnouncementTemplate, AnnouncementTemplateRepository, NewAnnouncement, NewAnnouncementTemplate,
    TemplateChange,
};
pub use approval::{
    Approval, ApprovalKind, ApprovalQuery, ApprovalRepository, ApprovalStoreError, Decision,
    NewApproval, Requester,
};
pub use attachment::{
    Attachment, AttachmentRepository, AttachmentStoreError, NewAttachment, Purpose,
};
pub use audit::{
    AuditPage, AuditQuery, AuditRecord, AuditRepository, AuditStoreError, AuditSummary, AuditUser,
};
pub use build::BuildInfo;
pub use calendar::{
    CalendarActivity, CalendarEvent, CalendarEventChange, CalendarEventType, CalendarFeed,
    CalendarNotification, CalendarParticipant, CalendarPerson, CalendarRepository,
    CalendarStoreError, NewCalendarEvent,
};
pub use document::{
    Document, DocumentAck, DocumentFilter, DocumentKind, DocumentRepository, DocumentScope,
    DocumentStoreError, NewDocument,
};
pub use feedback::{
    AccessEntry, AccessUser, EligibleUser, Feedback, FeedbackAuthor, FeedbackRepository,
    FeedbackStoreError, FeedbackView, GrantedEntry, GrantedUser, NewFeedback, PRIORITIES, STATUS,
    TYPES,
};
pub use finance::{
    FinanceRepository, FinanceStoreError, FinanceTransaction, NewTransaction, PaymentStatus,
    PayrollUser, TransactionChange, TransactionPage, TransactionQuery, TransactionType,
};
pub use health::{DatabaseProbe, Health, HealthStatus, NoDatabase, ProbeState};
pub use hr::{
    CategoriaDeKudo, CategoriaDoMes, HiringPublicLink, HiringRole, HiringRoleChange, HiringStage,
    HrAudit, HrNote, HrNoteView, HrPerson, HrRepository, HrStoreError, KudoDoMes, Kudos, KudosView,
    MIN_RESPONDENTES_PULSE, NewCandidate, NewHiringRole, NewHrNote, PublicOpening, PublicRole,
    PulseSurvey,
};
pub use invite::{
    InviteRecord, InviteRepository, InviteStats, InviteStatus, InviteStoreError, InviteUser,
};
pub use message::{
    Message, MessageRecipient, MessageRepository, MessageSender, MessageStoreError, MessageView,
    NewMessage,
};
pub use notifications::{Notification, NotificationRepository, NotificationStoreError};
pub use okr::{NewOkr, Okr, OkrChange, OkrRepository, OkrStoreError};
pub use password_reset::PasswordResetRepository;
pub use people::{
    PeopleAudit, PeoplePage, PeopleQuery, PeopleRepository, PeopleStoreError, Person, PersonChange,
};
pub use ports::{MailError, MailTransport, TaskRepository, TaskStoreError};
pub use project::{
    NewProject, Project, ProjectChange, ProjectMember, ProjectRepository, ProjectStatus,
    ProjectStoreError, ProjectUser,
};
pub use pulse::{
    NewPulseCycle, NewPulseQuestion, PulseCountsByCycle, PulseCycle, PulseCycleCounts,
    PulseCycleQuestion, PulseCycleRepository, PulseCycleScore, PulseCycleStatus,
    PulseCycleStoreError, PulseScoresByCycle,
};
pub use report::{
    ReportMessage, ReportRepository, ReportStoreError, ReportSurvey, ReportTask, ReportTransaction,
    ReportUser,
};
pub use role::{AccountStatus, Permission, RoleName};
pub use session::{DeviceSession, SessionRepository, browser_of, os_of};
pub use stats::{Dashboard, StatsRepository, StatsStoreError};
pub use task::{
    Task, TaskActivity, TaskChartDay, TaskFilter, TaskPage, TaskPriority, TaskProject, TaskQuery,
    TaskStats, TaskStatus, TaskUser,
};
pub use task_input::{
    CompletedAtChange, DEFAULT_TAG, DEFAULT_TAG_CLASS, TaskChanges, TaskDraft, TaskInputError,
    TaskUpdate, trim_js, uuid_like,
};
pub use team::{
    CommentAuthor, NewPersonComment, PersonComment, Presence, TeamMember, TeamRepository,
    TeamStats, TeamStoreError,
};
pub use user::{
    Account, AuditEntry, CurrentSession, Invite, LoginHistoryEntry, NewUser, Sessions,
    SessionsFuture, User, UserProfile, UserRepository, UserStoreError,
};
