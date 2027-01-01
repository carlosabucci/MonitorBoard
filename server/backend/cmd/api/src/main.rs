//! The API process.
//!
//! It reads the environment, mounts the routers of the services and serves.
//! No business rule lives here: a route belongs to a service crate.

use std::sync::Arc;
use std::time::Duration;

use axum::Router;
use axum::extract::Request;
use axum::http::{HeaderName, HeaderValue, Method, header};
use axum::response::{IntoResponse, Response};
use monitorboard_activity::{ActivityService, ActivityState};
use monitorboard_announcements::{AnnouncementService, AnnouncementsState};
use monitorboard_approvals::{ApprovalService, ApprovalsState};
use monitorboard_attachments::{AttachmentsService, AttachmentsState, BaldeProbe};
use monitorboard_audit::{AuditService, AuditState};
use monitorboard_auth::{AccessTokens, RefreshTokens, TokenSettings};
use monitorboard_auth_service::AuthService;
use monitorboard_calendar::{CalendarService, CalendarState};
use monitorboard_config::{Config, Environment};
use monitorboard_domain::{BuildInfo, DatabaseProbe, NoDatabase};
use monitorboard_feedback::{FeedbackService, FeedbackState};
use monitorboard_finance::{FinanceService, FinanceState};
use monitorboard_hr::{
    AbsencesService, DocumentsService, HrService, HrState, PublicLinkService, PulseCyclesService,
};
use monitorboard_http::error::ApiError;
use monitorboard_http::{https, request_id, security};
use monitorboard_invites::InvitesService;
use monitorboard_messages::{MessageService, MessagesState};
use monitorboard_notifications::{NotificationService, NotificationsState};
use monitorboard_observability::{init as init_tracing, trace_layer};
use monitorboard_okr::{OkrService, OkrState};
use monitorboard_projects::{ProjectService, ProjectState};
use monitorboard_reports::{ReportService, ReportState};
use monitorboard_roles::RolesState;
use monitorboard_stats::{StatsService, StatsState};
use monitorboard_storage::{
    AbsenceStore, ActivityStore, AnnouncementStore, AnnouncementTemplateStore, ApprovalStore,
    AttachmentStore, AuditStore, CalendarStore, Database, DocumentStore, FeedbackStore,
    FinanceStore, HrStore, InviteStore, MessageStore, NotificationStore, OkrStore, PeopleStore,
    PoolSettings, ProjectStore, PulseCycleStore, ReportStore, StatsStore, TaskStore, TeamStore,
    UserStore,
};
use monitorboard_system::{Draining, ProcessInfo, SystemService};
use monitorboard_tasks::TasksService;
use monitorboard_team::{TeamService, TeamState};
use monitorboard_updates::{UpdatesService, http::UpdatesState};
use monitorboard_users::{PeopleService, PeopleState};
use tower_http::cors::{AllowOrigin, CorsLayer};
use tower_http::timeout::TimeoutLayer;

/// Longest a request may take before the API answers 408.
const REQUEST_TIMEOUT: Duration = Duration::from_secs(30);

/// How long a browser may cache the CORS preflight, the same 24 h the `NestJS` API uses.
const CORS_MAX_AGE: Duration = Duration::from_hours(24);

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    let config = Config::from_env()?;
    init_tracing(config.environment)?;

    if let Err(problema) = exigir_segredos(&|nome| std::env::var(nome).ok()) {
        tracing::error!("subida recusada: {problema}");

        return Err(problema.into());
    }

    let storage = storage(config.migrate).await;
    let draining = Draining::new();
    let state = SystemService::new(
        Arc::clone(&storage.probe),
        build_info(),
        ProcessInfo::new(config.app_name.clone(), config.environment.as_str()),
        draining.clone(),
    );
    let app = build_router(&config, state, storage);

    let listener = tokio::net::TcpListener::bind((config.host.as_str(), config.port)).await?;
    let address = listener.local_addr()?;
    tracing::info!(
        %address,
        environment = ?config.environment,
        app = %config.app_name,
        "api ouvindo"
    );

    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal(draining))
        .await?;

    tracing::info!("api encerrada");
    Ok(())
}

/// What the process uses of the database.
struct Storage {
    /// The probe `/health` reads.
    probe: Arc<dyn DatabaseProbe>,
    /// The task service, mounted only when there is a database to read.
    tasks: Option<TasksService>,
    /// The session service, mounted only when there is a database and both secrets.
    auth: Option<AuthService>,
    /// The invite module, mounted with the session service: ele exige sessão de admin.
    invites: Option<InvitesService>,
    /// The people module, mounted with the session service: ele exige sessão.
    people: Option<PeopleState>,
    /// The project module, mounted with the session service: ele exige sessão.
    projects: Option<ProjectState>,
    /// The calendar module, mounted with the session service: ele exige sessão.
    calendar: Option<CalendarState>,
    /// The finance module, mounted with the session service: ele exige sessão.
    finance: Option<FinanceState>,
    /// The report module, mounted with the session service: ele exige sessão.
    reports: Option<ReportState>,
    /// The HR module, mounted with the session service: ele exige sessão.
    hr: Option<HrState>,
    /// The OKR module, mounted with the session service: ele exige sessão.
    okr: Option<OkrState>,
    /// The feedback module, mounted with the session service: ele exige sessão.
    feedback: Option<FeedbackState>,
    /// The notifications module, mounted with the session service: ele exige sessão.
    notifications: Option<NotificationsState>,
    /// O módulo de comunicados, montado com o serviço de sessão: ele exige sessão.
    announcements: Option<AnnouncementsState>,
    /// O feed de atividade, montado com o serviço de sessão: ele exige sessão.
    activity: Option<ActivityState>,
    /// O anexo privado, montado só quando há balde configurado.
    attachments: Option<AttachmentsState>,
    /// A fila de aprovação, montada com o serviço de sessão: ela exige sessão.
    approvals: Option<ApprovalsState>,
    /// O módulo de estatísticas, montado com o serviço de sessão: ele exige sessão.
    stats: Option<StatsState>,
    /// O módulo de time, montado com o serviço de sessão: ele exige sessão.
    team: Option<TeamState>,
    /// O módulo de mensagens, montado com o serviço de sessão: ele exige sessão.
    messages: Option<MessagesState>,
    /// O módulo de auditoria, montado com o serviço de sessão: ele exige sessão.
    audit: Option<AuditState>,
}

/// Opens the database when the environment points at one, and applies the migrations.
///
/// Without `DATABASE_URL` the process runs with the explicit `not_configured` probe,
/// which is what a process without storage reports on `/health`, and the routes that
/// need data are not mounted: there is nothing for them to answer.
async fn storage(migrate: bool) -> Storage {
    let Ok(url) = std::env::var("DATABASE_URL") else {
        tracing::info!(
            "DATABASE_URL ausente: health responde not_configured e as rotas de dados nao sobem"
        );
        return Storage {
            probe: Arc::new(NoDatabase),
            tasks: None,
            auth: None,
            invites: None,
            people: None,
            projects: None,
            calendar: None,
            finance: None,
            reports: None,
            hr: None,
            okr: None,
            feedback: None,
            notifications: None,
            announcements: None,
            activity: None,
            attachments: None,
            approvals: None,
            stats: None,
            team: None,
            messages: None,
            audit: None,
        };
    };

    let settings = PoolSettings::do_ambiente(&|nome| std::env::var(nome).ok());

    match Database::connect_with(&url, settings).await {
        Ok(database) => match apply_migrations(&database, migrate).await {
            Ok(()) => montar_sobre_o_banco(database),
            Err(error) => {
                tracing::error!(%error, "migration falhou na subida");
                std::process::exit(1);
            }
        },
        Err(error) => {
            tracing::error!(%error, "banco inacessivel na subida");
            std::process::exit(1);
        }
    }
}

/// Monta o que lê o banco: as rotas de dados e o serviço de sessão que elas exigem.
///
/// Separado de [`storage`] porque a montagem é uma linha por módulo, e a leitura do
/// ambiente e das migrations não precisa caber no mesmo corpo.
// A raiz de composição é uma linha por módulo de propósito: o tamanho é a lista de
// módulos, não regra de negócio. Quebrar em funções esconderia essa lista.
#[allow(clippy::too_many_lines)]
fn montar_sobre_o_banco(database: Database) -> Storage {
    let tasks = TasksService::new(Arc::new(TaskStore::new(database.pool().clone())));
    let users = Arc::new(UserStore::new(database.pool().clone()));
    let auth = auth_service(&users);
    let invites = auth.as_ref().map(|servico| {
        InvitesService::new(Arc::new(InviteStore::new(database.pool().clone())))
            .with_authenticator(servico.authenticator.clone())
    });
    let people = auth.as_ref().map(|servico| {
        PeopleState::new(
            PeopleService::new(Arc::new(PeopleStore::new(database.pool().clone()))),
            servico.authenticator.clone(),
        )
    });
    let projects = auth.as_ref().map(|servico| {
        ProjectState::new(
            ProjectService::new(Arc::new(ProjectStore::new(database.pool().clone()))),
            servico.authenticator.clone(),
        )
    });

    let calendar = auth.as_ref().map(|servico| {
        CalendarState::new(
            CalendarService::new(Arc::new(CalendarStore::new(database.pool().clone()))),
            servico.authenticator.clone(),
        )
    });

    let finance = auth.as_ref().map(|servico| {
        FinanceState::new(
            FinanceService::new(Arc::new(FinanceStore::new(database.pool().clone()))),
            servico.authenticator.clone(),
        )
    });

    let reports = auth.as_ref().map(|servico| {
        ReportState::new(
            ReportService::new(Arc::new(ReportStore::new(database.pool().clone()))),
            servico.authenticator.clone(),
        )
    });

    // O balde é um só para o processo: o anexo da #956 e o documento da #962 leem e
    // escrevem no mesmo lugar. Sem `S3_BUCKET` as rotas que dependem dele não existem
    // e o resto da API fica de pé.
    let balde = match monitorboard_objects::ObjectStore::from_env(|nome| std::env::var(nome).ok()) {
        Ok(balde) => balde.map(Arc::new),
        Err(erro) => {
            tracing::error!(%erro, "configuracao do balde invalida");
            std::process::exit(1);
        }
    };

    let attachments = auth.as_ref().and_then(|servico| {
        Some(AttachmentsState::new(
            AttachmentsService::new(
                Arc::new(AttachmentStore::new(database.pool().clone())),
                balde.clone()?,
                Arc::new(BaldeProbe),
            ),
            servico.authenticator.clone(),
        ))
    });

    let hr = auth.as_ref().map(|servico| {
        HrState::new(
            HrService::new(Arc::new(HrStore::new(database.pool().clone()))),
            DocumentsService::new(
                Arc::new(DocumentStore::new(database.pool().clone())),
                Arc::new(AttachmentStore::new(database.pool().clone())),
                balde.clone(),
            ),
            PulseCyclesService::new(Arc::new(PulseCycleStore::new(database.pool().clone()))),
            PublicLinkService::new(Arc::new(HrStore::new(database.pool().clone()))),
            AbsencesService::new(Arc::new(AbsenceStore::new(database.pool().clone()))),
            servico.authenticator.clone(),
        )
    });

    let okr = auth.as_ref().map(|servico| {
        OkrState::new(
            OkrService::new(Arc::new(OkrStore::new(database.pool().clone()))),
            servico.authenticator.clone(),
        )
    });

    let feedback = auth.as_ref().map(|servico| {
        FeedbackState::new(
            FeedbackService::new(Arc::new(FeedbackStore::new(database.pool().clone()))),
            servico.authenticator.clone(),
        )
    });

    let audit = auth.as_ref().map(|servico| {
        AuditState::new(
            AuditService::new(Arc::new(AuditStore::new(database.pool().clone()))),
            servico.authenticator.clone(),
        )
    });

    let approvals = auth.as_ref().map(|servico| {
        ApprovalsState::new(
            ApprovalService::new(Arc::new(ApprovalStore::new(database.pool().clone()))),
            servico.authenticator.clone(),
        )
    });

    let stats = auth.as_ref().map(|servico| {
        StatsState::new(
            StatsService::new(Arc::new(StatsStore::new(database.pool().clone()))),
            servico.authenticator.clone(),
        )
    });

    let team = auth.as_ref().map(|servico| {
        TeamState::new(
            TeamService::new(Arc::new(TeamStore::new(database.pool().clone()))),
            servico.authenticator.clone(),
        )
    });

    let messages = auth.as_ref().map(|servico| {
        MessagesState::new(
            MessageService::new(Arc::new(MessageStore::new(database.pool().clone()))),
            servico.authenticator.clone(),
        )
    });

    let activity = auth.as_ref().map(|servico| {
        ActivityState::new(
            ActivityService::new(Arc::new(ActivityStore::new(database.pool().clone()))),
            servico.authenticator.clone(),
        )
    });

    let announcements = auth.as_ref().map(|servico| {
        AnnouncementsState::new(
            AnnouncementService::new(
                Arc::new(AnnouncementStore::new(database.pool().clone())),
                Arc::new(AnnouncementTemplateStore::new(database.pool().clone())),
            ),
            servico.authenticator.clone(),
        )
    });

    let notifications = auth.as_ref().map(|servico| {
        NotificationsState::new(
            NotificationService::new(Arc::new(NotificationStore::new(database.pool().clone()))),
            servico.authenticator.clone(),
        )
    });

    Storage {
        probe: Arc::new(database),
        tasks: Some(tasks),
        auth,
        invites,
        people,
        projects,
        calendar,
        finance,
        reports,
        hr,
        okr,
        feedback,
        notifications,
        announcements,
        activity,
        attachments,
        approvals,
        stats,
        team,
        messages,
        audit,
    }
}

/// As variáveis que a subida exige, com o mínimo que o `env.ts` do Nest também exige.
const OBRIGATORIAS: [(&str, usize); 4] = [
    ("JWT_SECRET", 32),
    ("JWT_REFRESH_SECRET", 32),
    ("COMPANY_INVITE_CODE", 12),
    ("TOTP_ENC_KEY", 32),
];

/// Diz o que falta ou está curto entre os segredos obrigatórios.
///
/// `ler` é o ambiente; receber a leitura de fora deixa o teste rodar sem tocar no
/// processo, onde variável é global e o teste paralelo atrapalha.
///
/// # Errors
///
/// Returns the list of problems, one per variable, joined for the log and the exit.
fn exigir_segredos(ler: &dyn Fn(&str) -> Option<String>) -> Result<(), String> {
    let mut problemas = Vec::new();

    for (nome, minimo) in OBRIGATORIAS {
        match ler(nome) {
            Some(valor) if valor.trim().chars().count() >= minimo => {}
            Some(valor) => problemas.push(format!(
                "{nome} tem {} caracteres, o mínimo é {minimo}",
                valor.trim().chars().count()
            )),
            None => problemas.push(format!("{nome} não está definida")),
        }
    }

    if problemas.is_empty() {
        Ok(())
    } else {
        Err(problemas.join("; "))
    }
}

/// Builds the session service when the environment has both secrets.
///
/// Without them the process still serves the data routes: there is no session to open,
/// and mounting the routes would only answer 500 on the first login.
fn auth_service(users: &Arc<UserStore>) -> Option<AuthService> {
    let (Ok(access_secret), Ok(refresh_secret)) = (
        std::env::var("JWT_SECRET"),
        std::env::var("JWT_REFRESH_SECRET"),
    ) else {
        tracing::warn!("JWT_SECRET ou JWT_REFRESH_SECRET ausente: as rotas de sessao nao sobem");

        return None;
    };

    let issuer = std::env::var("JWT_ISSUER")
        .or_else(|_error| std::env::var("APP_NAME"))
        .ok();

    let access = TokenSettings::new(access_secret, issuer.clone(), None)
        .map_err(|error| error.to_string())
        .and_then(|settings| AccessTokens::new(settings).map_err(|error| error.to_string()));
    let Ok(access) = access else {
        tracing::error!("JWT_SECRET invalido: as rotas de sessao nao sobem");
        return None;
    };

    let refresh = TokenSettings::new(refresh_secret, issuer, Some(time::Duration::days(7)))
        .map_err(|error| error.to_string())
        .and_then(|settings| RefreshTokens::new(settings).map_err(|error| error.to_string()));
    let Ok(refresh) = refresh else {
        tracing::error!("JWT_REFRESH_SECRET invalido: as rotas de sessao nao sobem");
        return None;
    };

    let reset: Arc<dyn monitorboard_domain::PasswordResetRepository> =
        Arc::clone(users) as Arc<dyn monitorboard_domain::PasswordResetRepository>;
    let dispositivos: Arc<dyn monitorboard_domain::SessionRepository> =
        Arc::clone(users) as Arc<dyn monitorboard_domain::SessionRepository>;

    let users: Arc<dyn monitorboard_domain::UserRepository> = Arc::clone(users) as _;

    let servico = AuthService::new(users, Arc::new(access), Arc::new(refresh));
    let servico = servico.with_password_reset(reset);
    let servico = servico.with_devices(dispositivos);

    // O e-mail sai pelo outbox enquanto nao ha credencial de provedor: a mensagem e
    // gravada, nao entregue. O adapter SMTP entra atras da mesma porta.
    let outbox = std::env::var("MAIL_OUTBOX_DIR").unwrap_or_else(|_error| "outbox".to_owned());
    let servico = servico.with_mail(Arc::new(monitorboard_mail::OutboxMailer::new(outbox)));
    let servico = match std::env::var("COMPANY_INVITE_CODE") {
        Ok(codigo) => servico.with_master_invite(codigo),
        Err(_error) => servico,
    };

    let servico = match std::env::var("FRONTEND_URL") {
        Ok(url) => servico.with_frontend_url(url),
        Err(_error) => servico,
    };

    let chave = std::env::var("TOTP_ENC_KEY").ok().and_then(|valor| {
        match monitorboard_auth::secrets::TotpKey::from_env_value(&valor) {
            Ok(chave) => Some(Arc::new(chave)),
            Err(erro) => {
                tracing::error!(%erro, "TOTP_ENC_KEY invalida: o segredo TOTP nao abre");

                None
            }
        }
    });

    let servico = match chave {
        Some(chave) => servico.with_totp_key(chave),
        None => servico,
    };

    let emissor = std::env::var("TOTP_ISSUER")
        .or_else(|_error| std::env::var("APP_NAME"))
        .unwrap_or_else(|_error| "Inserth".to_owned());

    Some(servico.with_totp_issuer(emissor))
}

/// Applies the migrations when this process owns the schema.
///
/// `MIGRATE=off` is for a database whose schema another owner already applied — the
/// contract test runs both APIs on the Prisma schema.
///
/// # Errors
///
/// Returns the migration error when a script fails.
async fn apply_migrations(
    database: &Database,
    migrate: bool,
) -> Result<(), monitorboard_storage::MigrateError> {
    if !migrate {
        tracing::info!("MIGRATE desligado: o esquema do banco e de outro dono");

        return Ok(());
    }

    database.migrate().await?;
    tracing::info!("banco conectado e migrations aplicadas");

    Ok(())
}

/// Mounts the services, the contract layers and the 404 of the contract.
// Mesma razão do `montar_sobre_o_banco`: o corpo é a lista de routers montados.
#[allow(clippy::too_many_lines)]
fn build_router(config: &Config, state: SystemService, storage: Storage) -> Router {
    let Storage {
        tasks,
        auth,
        invites,
        people,
        projects,
        calendar,
        finance,
        reports,
        hr,
        okr,
        feedback,
        notifications,
        announcements,
        activity,
        attachments,
        approvals,
        stats,
        team,
        messages,
        audit,
        ..
    } = storage;

    let production = config.environment == Environment::Production;

    // A lista de cargos precisa do autenticador para as outras duas rotas; sem ele só
    // a pública sobe, como o `@Public()` do Nest.
    let roles = auth
        .as_ref()
        .map(|servico| RolesState::new(servico.authenticator.clone()));

    let mut api = monitorboard_system::http::router(state);
    // O atualizador só sobe com o segredo que fecha o download: sem ele a rota não existe,
    // como o `getOrThrow` do Nest, que derruba a subida.
    if let Some(secret) = &config.updater_secret {
        api = api.merge(monitorboard_updates::http::router(UpdatesState::new(
            UpdatesService::new(&config.updates_dir),
            secret.clone(),
        )));
    }
    if let Some(tasks) = tasks {
        api = api.merge(monitorboard_tasks::http::router(tasks));
    }
    if let Some(auth) = auth {
        api = api.merge(monitorboard_auth_service::router(auth.state()));
    }
    if let Some(invites) = invites {
        api = api.merge(monitorboard_invites::router(invites));
    }
    if let Some(people) = people {
        api = api.merge(monitorboard_users::router(people));
    }
    if let Some(projects) = projects {
        api = api.merge(monitorboard_projects::router(projects));
    }
    if let Some(calendar) = calendar {
        api = api.merge(monitorboard_calendar::router(calendar));
    }
    if let Some(finance) = finance {
        api = api.merge(monitorboard_finance::router(finance));
    }
    if let Some(reports) = reports {
        api = api.merge(monitorboard_reports::router(reports));
    }
    if let Some(hr) = hr {
        api = api.merge(monitorboard_hr::router(hr));
    }
    if let Some(okr) = okr {
        api = api.merge(monitorboard_okr::router(okr));
    }
    if let Some(feedback) = feedback {
        api = api.merge(monitorboard_feedback::router(feedback));
    }
    if let Some(notifications) = notifications {
        api = api.merge(monitorboard_notifications::router(notifications));
    }
    if let Some(announcements) = announcements {
        api = api.merge(monitorboard_announcements::router(announcements));
    }
    if let Some(activity) = activity {
        api = api.merge(monitorboard_activity::router(activity));
    }
    if let Some(attachments) = attachments {
        api = api.merge(monitorboard_attachments::router(attachments));
    }
    if let Some(approvals) = approvals {
        api = api.merge(monitorboard_approvals::router(approvals));
    }
    if let Some(stats) = stats {
        api = api.merge(monitorboard_stats::router(stats));
    }
    if let Some(team) = team {
        api = api.merge(monitorboard_team::router(team));
    }
    if let Some(messages) = messages {
        api = api.merge(monitorboard_messages::router(messages));
    }
    if let Some(audit) = audit {
        api = api.merge(monitorboard_audit::router(audit));
    }
    // A lista de cargos é pública no Nest; sem autenticador só ela sobe.
    match roles {
        Some(roles) => api = api.merge(monitorboard_roles::router(roles)),
        None => api = api.merge(monitorboard_roles::router_publico()),
    }

    Router::new()
        .nest("/api/v1", api)
        .fallback(not_found)
        .layer(trace_layer())
        .layer(tower_http::catch_panic::CatchPanicLayer::new())
        .layer(TimeoutLayer::with_status_code(
            axum::http::StatusCode::REQUEST_TIMEOUT,
            REQUEST_TIMEOUT,
        ))
        .layer(cors(config))
        .layer(axum::middleware::from_fn_with_state(
            config.redirects_plaintext(),
            https::enforce,
        ))
        .layer(axum::middleware::from_fn_with_state(
            production,
            security::headers,
        ))
        .layer(axum::middleware::from_fn_with_state(
            monitorboard_http::body::limite_do_ambiente(&|nome| std::env::var(nome).ok()),
            monitorboard_http::body::limitar,
        ))
        .layer(axum::middleware::from_fn_with_state(
            familias_de_limite(),
            monitorboard_http::ratelimit::limitar_por_familia,
        ))
        .layer(axum::middleware::from_fn(request_id::layer))
}

/// O contador de requisições do processo e as famílias do #838.
///
/// Os números vêm do ambiente, com o spec como padrão; o CI e o bench sobem o teto por
/// `RATE_LIMIT_*` em vez de mandar cabeçalho de bypass, que viraria porta aberta.
fn familias_de_limite() -> monitorboard_http::ratelimit::FamiliasDeLimite {
    monitorboard_http::ratelimit::FamiliasDeLimite::new(
        Arc::new(monitorboard_http::ratelimit::RateLimiter::new()),
        monitorboard_http::ratelimit::Familias::do_ambiente(&|nome| std::env::var(nome).ok()),
    )
}

/// CORS with the same rules the `NestJS` API applies today.
fn cors(config: &Config) -> CorsLayer {
    let origins: Vec<HeaderValue> = config
        .allowed_origins()
        .iter()
        .filter_map(|origin| match HeaderValue::from_str(origin) {
            Ok(value) => Some(value),
            Err(error) => {
                tracing::warn!(%origin, %error, "origem CORS invalida, ignorada");
                None
            }
        })
        .collect();

    CorsLayer::new()
        .allow_origin(AllowOrigin::list(origins))
        .allow_credentials(true)
        .allow_methods([
            Method::GET,
            Method::POST,
            Method::PUT,
            Method::PATCH,
            Method::DELETE,
            Method::OPTIONS,
        ])
        .allow_headers([
            header::CONTENT_TYPE,
            header::AUTHORIZATION,
            HeaderName::from_static("x-request-id"),
            HeaderName::from_static("x-update-token"),
        ])
        .max_age(CORS_MAX_AGE)
}

/// Answers a route that does not exist in the error body the app already parses.
async fn not_found(request: Request) -> Response {
    let method = request.method().clone();
    let path = request.uri().path().to_owned();

    ApiError::route_not_found(method.as_str(), &path).into_response()
}

/// Version, commit and build time the process reports about itself.
fn build_info() -> BuildInfo {
    BuildInfo::new(
        env!("CARGO_PKG_VERSION"),
        option_env!("GIT_COMMIT").unwrap_or("unknown"),
        built_at(),
    )
}

/// Instant of the build, read from the stamp `build.rs` writes.
fn built_at() -> String {
    option_env!("BUILT_AT_UNIX")
        .and_then(|raw| raw.parse::<i64>().ok())
        .and_then(|seconds| time::OffsetDateTime::from_unix_timestamp(seconds).ok())
        .map_or_else(|| "unknown".to_owned(), monitorboard_http::time::iso8601)
}

/// Resolves on `Ctrl+C` or `SIGTERM`, so the process drains before it exits.
///
/// A bandeira sobe antes de o servidor parar de aceitar: é ela que faz o
/// `/health/ready` responder `503` a quem chega enquanto as conexões drenam, o mesmo
/// papel do `ShutdownService` do `NestJS` (#841).
async fn shutdown_signal(draining: Draining) {
    let interrupt = async {
        if let Err(error) = tokio::signal::ctrl_c().await {
            tracing::error!(%error, "falha ao escutar ctrl+c");
        }
    };

    #[cfg(unix)]
    let terminate = async {
        match tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate()) {
            Ok(mut signal) => {
                signal.recv().await;
            }
            Err(error) => {
                tracing::error!(%error, "falha ao escutar SIGTERM");
                std::future::pending::<()>().await;
            }
        }
    };

    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        () = interrupt => {}
        () = terminate => {}
    }

    draining.begin();
    tracing::info!("sinal de encerramento recebido");
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    /// O ambiente de teste: as três obrigatórias com tamanho suficiente.
    fn ambiente_completo(nome: &str) -> Option<String> {
        match nome {
            "JWT_SECRET" => Some("x".repeat(32)),
            "JWT_REFRESH_SECRET" => Some("y".repeat(32)),
            "COMPANY_INVITE_CODE" => Some("convite-2026".to_owned()),
            "TOTP_ENC_KEY" => Some("z".repeat(32)),
            _ => None,
        }
    }

    #[test]
    fn the_startup_refuses_without_each_required_secret() {
        assert_eq!(exigir_segredos(&ambiente_completo), Ok(()));

        for nome in [
            "JWT_SECRET",
            "JWT_REFRESH_SECRET",
            "COMPANY_INVITE_CODE",
            "TOTP_ENC_KEY",
        ] {
            let erro = exigir_segredos(&|procurado| {
                if procurado == nome {
                    None
                } else {
                    ambiente_completo(procurado)
                }
            })
            .unwrap_err();

            assert!(erro.contains(nome), "{erro}");
            assert!(erro.contains("não está definida"), "{erro}");
        }
    }

    #[test]
    fn the_startup_refuses_a_secret_shorter_than_the_nest_accepts() {
        let erro = exigir_segredos(&|nome| {
            if nome == "JWT_SECRET" {
                Some("curto".to_owned())
            } else {
                ambiente_completo(nome)
            }
        })
        .unwrap_err();

        assert!(erro.contains("JWT_SECRET"), "{erro}");
        assert!(erro.contains("o mínimo é 32"), "{erro}");

        // Espaço em volta não conta como caractere.
        assert!(
            exigir_segredos(&|nome| {
                if nome == "COMPANY_INVITE_CODE" {
                    Some("   convite-2026   ".to_owned())
                } else {
                    ambiente_completo(nome)
                }
            })
            .is_ok()
        );
    }

    use axum::body::Body;
    use axum::http::{Request, StatusCode, header};
    use http_body_util::BodyExt;
    use monitorboard_domain::NoDatabase;
    use monitorboard_system::{Draining, ProcessInfo, SystemService};
    use serde_json::Value;
    use std::sync::Arc;
    use tower::ServiceExt;

    use super::{Storage, build_info, build_router, exigir_segredos};
    use monitorboard_config::Config;

    /// O processo sem banco: health responde `not_configured` e as rotas de dados não sobem.
    fn sem_banco() -> Storage {
        Storage {
            probe: Arc::new(NoDatabase),
            tasks: None,
            auth: None,
            invites: None,
            people: None,
            projects: None,
            calendar: None,
            finance: None,
            reports: None,
            hr: None,
            okr: None,
            feedback: None,
            notifications: None,
            announcements: None,
            activity: None,
            attachments: None,
            approvals: None,
            team: None,
            messages: None,
            audit: None,
            stats: None,
        }
    }

    fn config() -> Config {
        Config::from_map(|key| match key {
            "ALLOW_SERVERS" => Some("localhost:1573".to_owned()),
            _ => None,
        })
        .unwrap()
    }

    fn proxy_config() -> Config {
        Config::from_map(|key| match key {
            "APP_ENV" => Some("production".to_owned()),
            "TLS" => Some("proxy".to_owned()),
            _ => None,
        })
        .unwrap()
    }

    fn app() -> axum::Router {
        build_router(
            &config(),
            SystemService::new(
                Arc::new(NoDatabase),
                build_info(),
                ProcessInfo::new("Inserth API", "test"),
                Draining::new(),
            ),
            sem_banco(),
        )
    }

    fn proxy_app() -> axum::Router {
        build_router(
            &proxy_config(),
            SystemService::new(
                Arc::new(NoDatabase),
                build_info(),
                ProcessInfo::new("Inserth API", "test"),
                Draining::new(),
            ),
            sem_banco(),
        )
    }

    #[tokio::test]
    async fn health_is_served_under_the_api_version_prefix() {
        let response = app()
            .oneshot(
                Request::builder()
                    .uri("/api/v1/health")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::OK);
        let bytes = response.into_body().collect().await.unwrap().to_bytes();
        let body: Value = serde_json::from_slice(&bytes).unwrap();

        assert_eq!(body["success"], Value::Bool(true));
        assert_eq!(body["data"]["db"], Value::from("not_configured"));
    }

    #[tokio::test]
    async fn an_unknown_route_answers_the_error_body_of_the_contract() {
        let response = app()
            .oneshot(
                Request::builder()
                    .uri("/api/v1/nao-existe")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::NOT_FOUND);
        let bytes = response.into_body().collect().await.unwrap().to_bytes();
        let body: Value = serde_json::from_slice(&bytes).unwrap();

        assert_eq!(
            body["message"],
            Value::from("Cannot GET /api/v1/nao-existe"),
            "a mensagem é a do Express, como no NestJS"
        );
        assert!(
            body["requestId"].as_str().is_some_and(|id| !id.is_empty()),
            "o corpo de erro leva o requestId, como no NestJS desde a #631"
        );
        assert_eq!(
            body.as_object().map(serde_json::Map::len),
            Some(2),
            "o corpo de erro tem só mensagem e requestId"
        );
    }

    #[tokio::test]
    async fn every_answer_carries_the_security_headers_and_a_request_id() {
        let response = app()
            .oneshot(
                Request::builder()
                    .uri("/api/v1/health")
                    .header("x-request-id", "teste-123")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();

        let headers = response.headers();
        assert_eq!(headers.get("x-request-id").unwrap(), "teste-123");
        assert_eq!(
            headers.get(header::X_CONTENT_TYPE_OPTIONS).unwrap(),
            "nosniff"
        );
        assert_eq!(headers.get(header::X_FRAME_OPTIONS).unwrap(), "DENY");
        assert_eq!(
            headers.get(header::REFERRER_POLICY).unwrap(),
            "strict-origin-when-cross-origin"
        );
    }

    #[tokio::test]
    async fn the_request_id_is_minted_when_the_client_does_not_send_one() {
        let response = app()
            .oneshot(
                Request::builder()
                    .uri("/api/v1/health")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();

        let id = response
            .headers()
            .get("x-request-id")
            .unwrap()
            .to_str()
            .unwrap();

        assert_eq!(id.len(), 36);
    }

    #[tokio::test]
    async fn a_body_over_the_limit_answers_413_in_the_error_body() {
        let grande = "x".repeat(monitorboard_http::body::LIMITE_PADRAO + 1);

        let response = app()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/announcements")
                    .header(header::CONTENT_TYPE, "application/json")
                    .body(Body::from(grande))
                    .unwrap(),
            )
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::PAYLOAD_TOO_LARGE);

        let bytes = response.into_body().collect().await.unwrap().to_bytes();
        let body: Value = serde_json::from_slice(&bytes).unwrap();

        assert_eq!(
            body["message"],
            Value::from("Corpo da requisição maior que o limite de 1,0 MB.")
        );
        assert!(
            body.get("statusCode").is_none(),
            "o corpo de erro é só a mensagem, como o resto da API (ADR 0006)"
        );
    }

    #[tokio::test]
    async fn a_body_under_the_limit_still_reaches_the_router() {
        let response = app()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/announcements")
                    .header(header::CONTENT_TYPE, "application/json")
                    .body(Body::from(r#"{"title":"x","body":"y"}"#))
                    .unwrap(),
            )
            .await
            .unwrap();

        assert_eq!(
            response.status(),
            StatusCode::NOT_FOUND,
            "sem banco a rota não é montada: o corpo pequeno passa pela camada"
        );
    }

    #[tokio::test]
    async fn behind_a_declared_proxy_a_plain_request_is_redirected_to_https() {
        let response = proxy_app()
            .oneshot(
                Request::builder()
                    .uri("/api/v1/health")
                    .header(header::HOST, "monitorboard.app")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::PERMANENT_REDIRECT);
        assert_eq!(
            response.headers().get(header::LOCATION).unwrap(),
            "https://monitorboard.app/api/v1/health"
        );
        assert_eq!(
            response.headers().get(header::X_FRAME_OPTIONS).unwrap(),
            "DENY"
        );
    }

    #[tokio::test]
    async fn behind_a_declared_proxy_a_https_request_is_served() {
        let response = proxy_app()
            .oneshot(
                Request::builder()
                    .uri("/api/v1/health")
                    .header(header::HOST, "monitorboard.app")
                    .header("x-forwarded-proto", "https")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::OK);
        assert_eq!(
            response
                .headers()
                .get(header::STRICT_TRANSPORT_SECURITY)
                .unwrap(),
            "max-age=31536000; includeSubDomains; preload"
        );
    }

    #[tokio::test]
    async fn a_plain_request_without_host_is_refused_behind_the_proxy() {
        let response = proxy_app()
            .oneshot(
                Request::builder()
                    .uri("/api/v1/health")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    }
}
