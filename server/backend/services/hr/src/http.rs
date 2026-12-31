//! Rotas de RH: notas, vagas, pulse e kudos.

use axum::Router;
use axum::extract::rejection::JsonRejection;
use axum::extract::{FromRef, Json, Path, Query, State};
use axum::routing::get;
use monitorboard_auth::{Authenticator, Requirement};
use monitorboard_domain::Permission;
use monitorboard_http::auth::{CurrentUser, require};
use monitorboard_http::envelope::{ApiResponse, Created};
use monitorboard_http::error::ApiError;
use serde_json::Value;
use std::collections::HashMap;
use time::OffsetDateTime;

use crate::absence::{AbsenceError, AbsencesService, Viewer as QuemVe};
use crate::documents::{DocumentsError, DocumentsService, Viewer};
use crate::dto::{
    AbsenceResponse, AbsenceRuleResponse, AwayResponse, BalanceResponse, ComparedCycleResponse,
    ComparisonResponse, CreatedAbsenceResponse, DocumentAckResponse, DocumentDetailResponse,
    DocumentDownloadResponse, DocumentResponse, HiringRoleResponse, HrNoteResponse,
    HrNoteViewResponse, KudosResponse, PublicLinkResponse, PublicRoleResponse, PulseCycleResponse,
    PulseResponse, SurveyResponse,
};
use crate::public_link::{PublicLinkError, PublicLinkService};
use crate::pulse::{PulseCyclesService, PulseError};
use crate::service::{HrError, HrService};

/// O estado das rotas: as regras e quem lê o token.
#[derive(Clone)]
pub struct HrState {
    service: HrService,
    documentos: DocumentsService,
    ciclos: PulseCyclesService,
    publico: PublicLinkService,
    ausencias: AbsencesService,
    authenticator: Authenticator,
}

impl HrState {
    /// Junta as regras, os documentos e o autenticador.
    #[must_use]
    pub fn new(
        service: HrService,
        documentos: DocumentsService,
        ciclos: PulseCyclesService,
        publico: PublicLinkService,
        ausencias: AbsencesService,
        authenticator: Authenticator,
    ) -> Self {
        Self {
            service,
            documentos,
            ciclos,
            publico,
            ausencias,
            authenticator,
        }
    }
}

impl FromRef<HrState> for Authenticator {
    fn from_ref(state: &HrState) -> Self {
        state.authenticator.clone()
    }
}

impl FromRef<HrState> for HrService {
    fn from_ref(state: &HrState) -> Self {
        state.service.clone()
    }
}

impl FromRef<HrState> for PulseCyclesService {
    fn from_ref(state: &HrState) -> Self {
        state.ciclos.clone()
    }
}

impl FromRef<HrState> for PublicLinkService {
    fn from_ref(state: &HrState) -> Self {
        state.publico.clone()
    }
}
impl FromRef<HrState> for AbsencesService {
    fn from_ref(state: &HrState) -> Self {
        state.ausencias.clone()
    }
}

impl FromRef<HrState> for DocumentsService {
    fn from_ref(state: &HrState) -> Self {
        state.documentos.clone()
    }
}

/// Routes of the service, ready to be nested under `/api/v1`.
pub fn router(state: HrState) -> Router {
    Router::new()
        .route("/hr/notes", get(notes).post(create_note))
        .route("/hr/notes/{id}", axum::routing::delete(delete_note))
        .route("/hr/hiring", get(hiring).post(create_hiring))
        .route("/hr/hiring/{id}", axum::routing::patch(update_hiring))
        .route(
            "/hr/hiring/{id}/public-link",
            axum::routing::post(create_public_link).delete(revoke_public_link),
        )
        // Rotas públicas: sem sessão, o token na URL é a credencial (#966).
        .route("/public/vagas/{token}", get(public_role))
        .route(
            "/public/vagas/{token}/candidaturas",
            axum::routing::post(public_apply),
        )
        .route("/hr/absences", get(absences).post(create_absence))
        .route("/hr/absences/balance", get(absence_balance))
        .route("/hr/absences/away", get(away_today))
        .route("/hr/absences/{id}", axum::routing::delete(cancel_absence))
        .route(
            "/hr/absences/{id}/decision",
            axum::routing::patch(decide_absence),
        )
        .route(
            "/hr/absence-rules",
            get(absence_rules).put(save_absence_rules),
        )
        .route("/hr/pulse", get(pulse))
        .route("/hr/pulse/cycles", get(cycles).post(create_cycle))
        .route("/hr/pulse/cycles/{id}/comparar", get(compare_cycles))
        .route(
            "/hr/pulse/cycles/{id}/answers",
            axum::routing::post(answer_cycle),
        )
        .route("/hr/kudos", axum::routing::post(kudos))
        .route("/documents", get(list_documents).post(create_document))
        .route("/documents/expiring", get(expiring_documents))
        .route("/documents/{id}", get(show_document).patch(update_document))
        .route("/documents/{id}/versions", axum::routing::post(new_version))
        .route(
            "/documents/{id}/request-ack",
            axum::routing::post(request_ack),
        )
        .route("/documents/{id}/ack", axum::routing::post(ack_document))
        .route("/documents/{id}/download", get(download_document))
        .with_state(state)
}

/// A permissão que o `@Auth('view:hr_notes')` do Nest exige em todas as rotas.
fn notas() -> Requirement {
    Requirement::permissions([Permission::ViewHrNotes])
}

async fn notes(
    State(service): State<HrService>,
    CurrentUser(user): CurrentUser,
    Query(filtro): Query<HashMap<String, String>>,
) -> Result<ApiResponse<Vec<HrNoteViewResponse>>, ApiError> {
    require(&user, &notas())?;

    let assunto = filtro
        .get("subjectId")
        .filter(|valor| !valor.is_empty())
        .map(String::as_str);

    let notas = service
        .notes(assunto)
        .await
        .map_err(|erro| hr_error(&erro))?;

    Ok(ApiResponse::new(
        notas.iter().map(HrNoteViewResponse::from).collect(),
    ))
}

async fn create_note(
    State(service): State<HrService>,
    CurrentUser(user): CurrentUser,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<Created<HrNoteResponse>, ApiError> {
    require(&user, &notas())?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let nota = service
        .create_note(&corpo, &user.id, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| hr_error(&erro))?;

    Ok(Created::new(HrNoteResponse::from(&nota)))
}

async fn delete_note(
    State(service): State<HrService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
) -> Result<ApiResponse<Value>, ApiError> {
    require(&user, &notas())?;

    let mensagem = service
        .delete_note(&id, &user.id)
        .await
        .map_err(|erro| hr_error(&erro))?;

    Ok(ApiResponse::new(serde_json::json!({ "message": mensagem })))
}

async fn hiring(
    State(service): State<HrService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<Vec<HiringRoleResponse>>, ApiError> {
    require(&user, &notas())?;

    let vagas = service.hiring().await.map_err(|erro| hr_error(&erro))?;

    Ok(ApiResponse::new(
        vagas.iter().map(HiringRoleResponse::from).collect(),
    ))
}

async fn create_hiring(
    State(service): State<HrService>,
    CurrentUser(user): CurrentUser,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<Created<HiringRoleResponse>, ApiError> {
    require(&user, &notas())?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let vaga = service
        .create_hiring(&corpo, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| hr_error(&erro))?;

    Ok(Created::new(HiringRoleResponse::from(&vaga)))
}

async fn update_hiring(
    State(service): State<HrService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<ApiResponse<HiringRoleResponse>, ApiError> {
    require(&user, &notas())?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let vaga = service
        .update_hiring(&id, &corpo, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| hr_error(&erro))?;

    Ok(ApiResponse::new(HiringRoleResponse::from(&vaga)))
}

async fn pulse(
    State(service): State<HrService>,
    State(ciclos): State<PulseCyclesService>,
    CurrentUser(user): CurrentUser,
    Query(parametros): Query<HashMap<String, String>>,
) -> Result<ApiResponse<PulseResponse>, ApiError> {
    require(&user, &notas())?;

    let mut resposta = service.pulse().await.map_err(|erro| hr_error(&erro))?;

    // Sem `cycle`, a tela mostra a pesquisa semanal de sempre. Com ele, os números são os
    // daquele ciclo — e não os do atual, que é o ponto da rota.
    if let Some(id) = parametros.get("cycle").filter(|valor| !valor.is_empty()) {
        let resumo = ciclos.show(id).await.map_err(|erro| pulse_error(&erro))?;
        let lado = ciclos
            .questions_with_scores(id)
            .await
            .map_err(|erro| pulse_error(&erro))?;

        resposta.survey = Some(SurveyResponse::do_ciclo(&resumo, &lado));
    }

    Ok(ApiResponse::new(resposta))
}

async fn kudos(
    State(service): State<HrService>,
    CurrentUser(user): CurrentUser,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<Created<KudosResponse>, ApiError> {
    require(&user, &notas())?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let kudos = service
        .kudos(&user.id, &corpo, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| hr_error(&erro))?;

    Ok(Created::new(KudosResponse::from(&kudos)))
}

/// Falha do módulo virando resposta: 404, 403 para quem não é autor, 400 para corpo,
/// 503 para banco.
fn hr_error(error: &HrError) -> ApiError {
    match error {
        HrError::Store(_) => ApiError::unavailable("Banco de dados indisponível"),
        HrError::NotFound(_) => ApiError::new(axum::http::StatusCode::NOT_FOUND, error.to_string()),
        HrError::Forbidden(_) => ApiError::forbidden(error.to_string()),
        HrError::Invalid(_) => {
            ApiError::new(axum::http::StatusCode::BAD_REQUEST, error.to_string())
        }
    }
}

/// Corpo que não é JSON.
fn invalid_body() -> ApiError {
    ApiError::new(axum::http::StatusCode::BAD_REQUEST, "Corpo invalido")
}

/// Quem publica, versiona e vê os documentos de todo mundo: o RH e o dono.
///
/// A permissão de gestão de usuários é a do módulo de Gestão no Nest; notas de RH e
/// "apagar qualquer coisa" entram porque quem já pode ler o contrato de alguém também
/// publica o dele. Um cargo sem nenhuma das três vê só os próprios documentos.
fn e_gestor(user: &monitorboard_domain::User) -> bool {
    [
        Permission::ManageUsers,
        Permission::ViewHrNotes,
        Permission::DeleteAny,
    ]
    .into_iter()
    .any(|permissao| monitorboard_auth::check(user, &Requirement::permissions([permissao])).is_ok())
}

/// Recusa quem não publica documento, com a mensagem do guard.
fn exigir_gestao(user: &monitorboard_domain::User) -> Result<(), ApiError> {
    if e_gestor(user) {
        return Ok(());
    }

    Err(ApiError::forbidden("Cargo sem permissão para este recurso"))
}

/// O ponto de vista de quem chamou.
fn viewer(user: &monitorboard_domain::User) -> Viewer {
    Viewer::new(&user.id, e_gestor(user))
}

/// O filtro da listagem, como a query string o traz.
fn filtro_documentos(
    parametros: &HashMap<String, String>,
) -> Result<(monitorboard_domain::DocumentFilter, bool), ApiError> {
    let texto = |nome: &str| {
        parametros
            .get(nome)
            .filter(|valor| !valor.is_empty())
            .map(String::as_str)
    };

    let scope = texto("scope")
        .map(|valor| {
            monitorboard_domain::DocumentScope::from_db(valor).ok_or_else(|| {
                ApiError::new(axum::http::StatusCode::BAD_REQUEST, "Escopo invalido")
            })
        })
        .transpose()?;

    let kind = texto("kind")
        .map(|valor| {
            monitorboard_domain::DocumentKind::from_db(valor)
                .ok_or_else(|| ApiError::new(axum::http::StatusCode::BAD_REQUEST, "Tipo invalido"))
        })
        .transpose()?;

    let expires_before = texto("expiresBefore")
        .map(|valor| {
            crate::documents::data_da_query(valor)
                .ok_or_else(|| ApiError::new(axum::http::StatusCode::BAD_REQUEST, "Data invalida"))
        })
        .transpose()?;

    let pendentes = matches!(texto("pending"), Some("true" | "1"));

    Ok((
        monitorboard_domain::DocumentFilter {
            scope,
            kind,
            expires_before,
            subject_id: texto("subjectId").map(str::to_owned),
        },
        pendentes,
    ))
}

async fn list_documents(
    State(documentos): State<DocumentsService>,
    CurrentUser(user): CurrentUser,
    Query(parametros): Query<HashMap<String, String>>,
) -> Result<ApiResponse<Vec<DocumentResponse>>, ApiError> {
    let (filtro, pendentes) = filtro_documentos(&parametros)?;

    let documentos = documentos
        .list(&filtro, &viewer(&user), pendentes)
        .await
        .map_err(|erro| documents_error(&erro))?;

    Ok(ApiResponse::new(
        documentos.iter().map(DocumentResponse::from).collect(),
    ))
}

async fn create_document(
    State(documentos): State<DocumentsService>,
    CurrentUser(user): CurrentUser,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<Created<DocumentResponse>, ApiError> {
    exigir_gestao(&user)?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let documento = documentos
        .create(&corpo, &user.id, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| documents_error(&erro))?;

    Ok(Created::new(DocumentResponse::from(&documento)))
}

async fn show_document(
    State(documentos): State<DocumentsService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
) -> Result<ApiResponse<DocumentDetailResponse>, ApiError> {
    let quem = viewer(&user);
    let documento = documentos
        .get(&id, &quem)
        .await
        .map_err(|erro| documents_error(&erro))?;

    // Quem lê um documento vê o próprio aceite; a lista de todo mundo é do RH.
    let acks = documentos
        .acks(&id, &quem)
        .await
        .map_err(|erro| documents_error(&erro))?;

    Ok(ApiResponse::new(DocumentDetailResponse {
        documento: DocumentResponse::from(&documento),
        acks: acks.iter().map(DocumentAckResponse::from).collect(),
    }))
}

async fn update_document(
    State(documentos): State<DocumentsService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<ApiResponse<DocumentResponse>, ApiError> {
    exigir_gestao(&user)?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let documento = documentos
        .update(&id, &corpo, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| documents_error(&erro))?;

    Ok(ApiResponse::new(DocumentResponse::from(&documento)))
}

async fn new_version(
    State(documentos): State<DocumentsService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<ApiResponse<DocumentResponse>, ApiError> {
    exigir_gestao(&user)?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let documento = documentos
        .new_version(&id, &corpo, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| documents_error(&erro))?;

    Ok(ApiResponse::new(DocumentResponse::from(&documento)))
}

async fn request_ack(
    State(documentos): State<DocumentsService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<ApiResponse<Value>, ApiError> {
    exigir_gestao(&user)?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let pessoas = documentos
        .request_ack(&id, &corpo, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| documents_error(&erro))?;

    Ok(ApiResponse::new(serde_json::json!({ "userIds": pessoas })))
}

async fn ack_document(
    State(documentos): State<DocumentsService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
) -> Result<ApiResponse<DocumentResponse>, ApiError> {
    let documento = documentos
        .ack(&id, &viewer(&user), OffsetDateTime::now_utc())
        .await
        .map_err(|erro| documents_error(&erro))?;

    Ok(ApiResponse::new(DocumentResponse::from(&documento)))
}

async fn expiring_documents(
    State(documentos): State<DocumentsService>,
    CurrentUser(user): CurrentUser,
    Query(parametros): Query<HashMap<String, String>>,
) -> Result<ApiResponse<Vec<DocumentResponse>>, ApiError> {
    exigir_gestao(&user)?;

    let dias = parametros
        .get("days")
        .filter(|valor| !valor.is_empty())
        .map(|valor| {
            valor.parse::<i64>().map_err(|_erro| {
                ApiError::new(
                    axum::http::StatusCode::BAD_REQUEST,
                    "Janela de vencimento invalida",
                )
            })
        })
        .transpose()?;

    let documentos = documentos
        .expiring(dias, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| documents_error(&erro))?;

    Ok(ApiResponse::new(
        documentos.iter().map(DocumentResponse::from).collect(),
    ))
}

async fn download_document(
    State(documentos): State<DocumentsService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
) -> Result<ApiResponse<DocumentDownloadResponse>, ApiError> {
    let (url, expires_at) = documentos
        .download(&id, &viewer(&user), OffsetDateTime::now_utc())
        .await
        .map_err(|erro| documents_error(&erro))?;

    Ok(ApiResponse::new(DocumentDownloadResponse {
        url,
        expires_at: monitorboard_http::time::iso8601(expires_at),
    }))
}

/// Falha do módulo de documentos virando resposta.
fn documents_error(error: &DocumentsError) -> ApiError {
    match error {
        DocumentsError::Invalid(_) => {
            ApiError::new(axum::http::StatusCode::BAD_REQUEST, error.to_string())
        }
        DocumentsError::Forbidden(_) => ApiError::forbidden(error.to_string()),
        DocumentsError::NotFound(_) => {
            ApiError::new(axum::http::StatusCode::NOT_FOUND, error.to_string())
        }
        DocumentsError::NoBucket(_) | DocumentsError::Unavailable(_) => {
            ApiError::unavailable(error.to_string())
        }
    }
}

async fn cycles(
    State(ciclos): State<PulseCyclesService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<Vec<PulseCycleResponse>>, ApiError> {
    require(&user, &notas())?;

    let resumos = ciclos.list().await.map_err(|erro| pulse_error(&erro))?;

    Ok(ApiResponse::new(
        resumos.iter().map(PulseCycleResponse::from).collect(),
    ))
}

async fn create_cycle(
    State(ciclos): State<PulseCyclesService>,
    CurrentUser(user): CurrentUser,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<Created<PulseCycleResponse>, ApiError> {
    require(&user, &notas())?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let ciclo = ciclos
        .create(&corpo, &user.id, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| pulse_error(&erro))?;

    let resumo = ciclos
        .show(&ciclo.id)
        .await
        .map_err(|erro| pulse_error(&erro))?;

    Ok(Created::new(PulseCycleResponse::from(&resumo)))
}

async fn compare_cycles(
    State(ciclos): State<PulseCyclesService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
    Query(parametros): Query<HashMap<String, String>>,
) -> Result<ApiResponse<ComparisonResponse>, ApiError> {
    require(&user, &notas())?;

    let com = parametros
        .get("com")
        .filter(|valor| !valor.is_empty())
        .ok_or_else(|| {
            ApiError::new(
                axum::http::StatusCode::BAD_REQUEST,
                "Ciclo de comparacao obrigatorio",
            )
        })?;

    let comparacao = ciclos
        .compare(&id, com)
        .await
        .map_err(|erro| pulse_error(&erro))?;

    Ok(ApiResponse::new(ComparisonResponse {
        cycle: ComparedCycleResponse::from(&comparacao.cycle),
        against: ComparedCycleResponse::from(&comparacao.against),
    }))
}

async fn answer_cycle(
    State(ciclos): State<PulseCyclesService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<ApiResponse<Value>, ApiError> {
    // A sessão basta: quem responde é quem foi convidado, não quem tem permissão de RH.
    require(&user, &Requirement::none())?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    ciclos
        .answer(&id, &corpo, &user.id, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| pulse_error(&erro))?;

    Ok(ApiResponse::new(
        serde_json::json!({ "message": "Resposta registrada" }),
    ))
}

/// Falha dos ciclos virando resposta.
fn pulse_error(error: &PulseError) -> ApiError {
    match error {
        PulseError::Invalid(_) => {
            ApiError::new(axum::http::StatusCode::BAD_REQUEST, error.to_string())
        }
        PulseError::Forbidden(_) => ApiError::forbidden(error.to_string()),
        PulseError::NotFound(_) => {
            ApiError::new(axum::http::StatusCode::NOT_FOUND, error.to_string())
        }
        // Ciclo fechado não é erro de quem chamou: é conflito com o estado atual.
        PulseError::Closed(_) => ApiError::new(axum::http::StatusCode::CONFLICT, error.to_string()),
        PulseError::Unavailable(_) => ApiError::unavailable(error.to_string()),
    }
}

/// Quem mexe no link público: quem publica vaga.
fn recrutamento() -> Requirement {
    Requirement::permissions([Permission::ManageHiring])
}

/// O endereço público desta requisição, para montar a URL do link.
fn base_publica(cabecalhos: &axum::http::HeaderMap) -> String {
    let host = cabecalhos
        .get(axum::http::header::HOST)
        .and_then(|valor| valor.to_str().ok())
        .unwrap_or("localhost");

    let esquema = cabecalhos
        .get("x-forwarded-proto")
        .and_then(|valor| valor.to_str().ok())
        .unwrap_or("https");

    format!("{esquema}://{host}")
}

/// O IP de quem chamou, para o limite da porta pública.
///
/// Atrás de proxy o endereço vem no `X-Forwarded-For`, e o primeiro da lista é o cliente.
fn ip_de_quem_chamou(cabecalhos: &axum::http::HeaderMap) -> String {
    cabecalhos
        .get("x-forwarded-for")
        .and_then(|valor| valor.to_str().ok())
        .and_then(|lista| lista.split(',').next())
        .map(str::trim)
        .filter(|ip| !ip.is_empty())
        .unwrap_or("desconhecido")
        .to_owned()
}

async fn create_public_link(
    State(publico): State<PublicLinkService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
    cabecalhos: axum::http::HeaderMap,
) -> Result<Created<PublicLinkResponse>, ApiError> {
    require(&user, &recrutamento())?;

    let (link, caminho) = publico
        .create(&id, None, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| public_link_error(&erro))?;

    Ok(Created::new(PublicLinkResponse {
        url: format!("{}{caminho}", base_publica(&cabecalhos)),
        token: link.token,
        expires_at: link.expires_at.map(monitorboard_http::time::iso8601),
    }))
}

async fn revoke_public_link(
    State(publico): State<PublicLinkService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
) -> Result<ApiResponse<Value>, ApiError> {
    require(&user, &recrutamento())?;

    publico
        .revoke(&id, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| public_link_error(&erro))?;

    Ok(ApiResponse::new(
        serde_json::json!({ "message": "Link desligado" }),
    ))
}

/// A vaga como a página pública a vê. Sem sessão: o token é a credencial.
async fn public_role(
    State(publico): State<PublicLinkService>,
    Path(token): Path<String>,
) -> Result<ApiResponse<PublicRoleResponse>, ApiError> {
    let abertura = publico
        .opening(&token, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| public_link_error(&erro))?;

    Ok(ApiResponse::new(PublicRoleResponse::from(&abertura)))
}

/// A candidatura que chega pelo link público.
async fn public_apply(
    State(publico): State<PublicLinkService>,
    Path(token): Path<String>,
    cabecalhos: axum::http::HeaderMap,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<Created<Value>, ApiError> {
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    publico
        .apply(
            &token,
            &corpo,
            &ip_de_quem_chamou(&cabecalhos),
            OffsetDateTime::now_utc(),
        )
        .await
        .map_err(|erro| public_link_error(&erro))?;

    Ok(Created::new(serde_json::json!({
        "message": "Candidatura recebida"
    })))
}

/// Falha do link público virando resposta.
fn public_link_error(error: &PublicLinkError) -> ApiError {
    match error {
        PublicLinkError::Invalid(_) => {
            ApiError::new(axum::http::StatusCode::BAD_REQUEST, error.to_string())
        }
        // Token inválido, revogado, vencido e vaga fechada respondem igual: quem tem o
        // link não descobre, pela resposta, se ele existiu.
        PublicLinkError::NotFound | PublicLinkError::Closed => {
            ApiError::new(axum::http::StatusCode::NOT_FOUND, error.to_string())
        }
        PublicLinkError::TooMany => {
            ApiError::new(axum::http::StatusCode::TOO_MANY_REQUESTS, error.to_string())
        }
        PublicLinkError::Store(_) => ApiError::unavailable("Banco de dados indisponível"),
    }
}
/// Quem chamou, no ponto de vista das ausências.
fn quem_ve(user: &monitorboard_domain::User) -> QuemVe {
    QuemVe::new(&user.id, e_gestor(user))
}

/// O filtro da listagem, como a query string o traz.
fn filtro_ausencias(
    parametros: &HashMap<String, String>,
) -> Result<monitorboard_domain::AbsenceFilter, ApiError> {
    let texto = |nome: &str| {
        parametros
            .get(nome)
            .filter(|valor| !valor.is_empty())
            .map(String::as_str)
    };

    let status = texto("status")
        .map(|valor| {
            monitorboard_domain::AbsenceStatus::from_db(valor).ok_or_else(|| {
                ApiError::new(axum::http::StatusCode::BAD_REQUEST, "Estado invalido")
            })
        })
        .transpose()?;

    let data = |valor: Option<&str>| -> Result<Option<time::Date>, ApiError> {
        valor
            .map(|texto| {
                time::Date::parse(
                    texto,
                    time::macros::format_description!("[year]-[month]-[day]"),
                )
                .map_err(|_erro| {
                    ApiError::new(axum::http::StatusCode::BAD_REQUEST, "Data invalida")
                })
            })
            .transpose()
    };

    Ok(monitorboard_domain::AbsenceFilter {
        status,
        from: data(texto("from"))?,
        to: data(texto("to"))?,
        user_id: texto("userId").map(str::to_owned),
    })
}

async fn absences(
    State(ausencias): State<AbsencesService>,
    CurrentUser(user): CurrentUser,
    Query(parametros): Query<HashMap<String, String>>,
) -> Result<ApiResponse<Vec<AbsenceResponse>>, ApiError> {
    require(&user, &Requirement::none())?;

    let quem = quem_ve(&user);
    let filtro = filtro_ausencias(&parametros)?;

    let lista = ausencias
        .list(&filtro, &quem)
        .await
        .map_err(|erro| absence_error(&erro))?;

    Ok(ApiResponse::new(
        lista
            .iter()
            .map(|ausencia| AbsenceResponse::com_visibilidade(ausencia, &quem))
            .collect(),
    ))
}

async fn create_absence(
    State(ausencias): State<AbsencesService>,
    CurrentUser(user): CurrentUser,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<Created<CreatedAbsenceResponse>, ApiError> {
    require(&user, &Requirement::none())?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let quem = quem_ve(&user);

    let criada = ausencias
        .create(&corpo, &quem, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| absence_error(&erro))?;

    Ok(Created::new(CreatedAbsenceResponse {
        absence: AbsenceResponse::com_visibilidade(&criada.absence, &quem),
        overlaps: criada
            .overlaps
            .iter()
            .map(|ausencia| AbsenceResponse::com_visibilidade(ausencia, &quem))
            .collect(),
    }))
}

async fn decide_absence(
    State(ausencias): State<AbsencesService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<ApiResponse<AbsenceResponse>, ApiError> {
    require(&user, &Requirement::none())?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let quem = quem_ve(&user);

    let ausencia = ausencias
        .decide(&id, &corpo, &quem, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| absence_error(&erro))?;

    Ok(ApiResponse::new(AbsenceResponse::com_visibilidade(
        &ausencia, &quem,
    )))
}

async fn cancel_absence(
    State(ausencias): State<AbsencesService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
) -> Result<ApiResponse<Value>, ApiError> {
    require(&user, &Requirement::none())?;

    ausencias
        .cancel(&id, &quem_ve(&user), OffsetDateTime::now_utc())
        .await
        .map_err(|erro| absence_error(&erro))?;

    Ok(ApiResponse::new(
        serde_json::json!({ "message": "Pedido cancelado" }),
    ))
}

async fn absence_balance(
    State(ausencias): State<AbsencesService>,
    CurrentUser(user): CurrentUser,
    Query(parametros): Query<HashMap<String, String>>,
) -> Result<ApiResponse<BalanceResponse>, ApiError> {
    require(&user, &Requirement::none())?;

    let de = parametros
        .get("userId")
        .filter(|valor| !valor.is_empty())
        .map_or_else(|| user.id.clone(), Clone::clone);

    let saldo = ausencias
        .balance(&de, &quem_ve(&user))
        .await
        .map_err(|erro| absence_error(&erro))?;

    Ok(ApiResponse::new(BalanceResponse {
        accrued_days: saldo.accrued_days,
        taken_days: saldo.taken_days,
        pending_days: saldo.pending_days,
        available_days: saldo.available_days,
    }))
}

async fn away_today(
    State(ausencias): State<AbsencesService>,
    CurrentUser(user): CurrentUser,
    Query(parametros): Query<HashMap<String, String>>,
) -> Result<ApiResponse<Vec<AwayResponse>>, ApiError> {
    require(&user, &Requirement::none())?;

    let dia = match parametros.get("date").filter(|valor| !valor.is_empty()) {
        Some(texto) => time::Date::parse(
            texto,
            time::macros::format_description!("[year]-[month]-[day]"),
        )
        .map_err(|_erro| ApiError::new(axum::http::StatusCode::BAD_REQUEST, "Data invalida"))?,
        None => OffsetDateTime::now_utc().date(),
    };

    let fora = ausencias
        .away(dia, &quem_ve(&user))
        .await
        .map_err(|erro| absence_error(&erro))?;

    Ok(ApiResponse::new(
        fora.iter()
            .map(|pessoa| AwayResponse {
                user_id: pessoa.user_id.clone(),
                name: pessoa.name.clone(),
                back_on: pessoa.back_on.to_string(),
                kind: pessoa.kind.map(monitorboard_domain::AbsenceKind::as_str),
            })
            .collect(),
    ))
}

async fn absence_rules(
    State(ausencias): State<AbsencesService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<Vec<AbsenceRuleResponse>>, ApiError> {
    require(&user, &Requirement::none())?;

    let regras = ausencias
        .rules()
        .await
        .map_err(|erro| absence_error(&erro))?;

    Ok(ApiResponse::new(
        regras.iter().map(AbsenceRuleResponse::from).collect(),
    ))
}

async fn save_absence_rules(
    State(ausencias): State<AbsencesService>,
    CurrentUser(user): CurrentUser,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<ApiResponse<Vec<AbsenceRuleResponse>>, ApiError> {
    // Editar a regra da empresa é ato de RH: quem pede férias não decide quantos dias tem.
    exigir_gestao(&user)?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let regras = ausencias
        .save_rule(&corpo, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| absence_error(&erro))?;

    Ok(ApiResponse::new(
        regras.iter().map(AbsenceRuleResponse::from).collect(),
    ))
}

/// Falha das ausências virando resposta.
fn absence_error(error: &AbsenceError) -> ApiError {
    match error {
        AbsenceError::Invalid(_) => {
            ApiError::new(axum::http::StatusCode::BAD_REQUEST, error.to_string())
        }
        AbsenceError::Forbidden(_) => ApiError::forbidden(error.to_string()),
        AbsenceError::NotFound(_) => {
            ApiError::new(axum::http::StatusCode::NOT_FOUND, error.to_string())
        }
        AbsenceError::Unavailable(_) => ApiError::unavailable(error.to_string()),
    }
}
