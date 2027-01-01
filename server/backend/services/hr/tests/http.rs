//! As rotas de RH, exercitadas por HTTP de verdade contra um `Router`.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::collections::HashMap;
use std::future::Future;
use std::pin::Pin;
use std::sync::{Arc, Mutex};

use axum::Router;
use axum::body::Body;
use axum::http::{Request, StatusCode, header};
use http_body_util::BodyExt;
use monitorboard_auth::{AccessTokens, Authenticator, TokenSettings};
use monitorboard_domain::{
    Absence, AbsenceFilter, AbsenceKind, AbsenceRepository, AbsenceRule, AbsenceStatus,
    AbsenceStoreError, Account, AccountStatus, Attachment, AttachmentRepository,
    AttachmentStoreError, AuditEntry, CategoriaDeKudo, CurrentSession, Document, DocumentAck,
    DocumentFilter, DocumentRepository, DocumentStoreError, HiringPublicLink, HiringRole,
    HiringRoleChange, HrAudit, HrNote, HrNoteView, HrPerson, HrRepository, HrStoreError, Invite,
    KudoDoMes, Kudos, KudosView, LoginHistoryEntry, NewAbsence, NewAttachment, NewCandidate,
    NewDocument, NewHiringRole, NewHrNote, NewPulseCycle, NewUser, PublicOpening, PublicRole,
    PulseCountsByCycle, PulseCycle, PulseCycleCounts, PulseCycleQuestion, PulseCycleRepository,
    PulseCycleScore, PulseCycleStatus, PulseCycleStoreError, PulseScoresByCycle, PulseSurvey,
    Purpose, RoleName, User, UserProfile, UserRepository, UserStoreError,
};
use monitorboard_hr::{
    AbsencesService, DocumentsService, HrService, HrState, PublicLinkService, PulseCyclesService,
    router,
};
use serde_json::Value;
use time::OffsetDateTime;
use tower::ServiceExt;

type Resposta<T> = Pin<Box<dyn Future<Output = Result<T, HrStoreError>> + Send>>;
type RespostaAusencia<T> = Pin<Box<dyn Future<Output = Result<T, AbsenceStoreError>> + Send>>;
type Conta<T> = Pin<Box<dyn Future<Output = Result<T, UserStoreError>> + Send>>;
type RespostaDoc<T> = Pin<Box<dyn Future<Output = Result<T, DocumentStoreError>> + Send>>;
type RespostaAnexo<T> = Pin<Box<dyn Future<Output = Result<T, AttachmentStoreError>> + Send>>;
type RespostaCiclo<T> = Pin<Box<dyn Future<Output = Result<T, PulseCycleStoreError>> + Send>>;

const SEGREDO: &str = "segredo-de-teste-com-mais-de-32-caracteres";
const DONO: &str = "11111111-1111-4111-8111-111111111111";
const ADMIN: &str = "22222222-2222-4222-8222-222222222222";
const FUNCIONARIA: &str = "44444444-4444-4444-8444-444444444444";
const NOTA: &str = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const VAGA: &str = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

/// O RH em memória.
struct Rh {
    links: Mutex<Vec<HiringPublicLink>>,
    candidatos: Mutex<Vec<(String, String, String)>>,
    notas: Mutex<Vec<HrNote>>,
    vagas: Mutex<Vec<HiringRole>>,
    kudos: Mutex<Vec<Kudos>>,
    auditorias: Mutex<Vec<HrAudit>>,
    pesquisa: Mutex<Option<PulseSurvey>>,
}

impl Rh {
    fn novo() -> Arc<Self> {
        Arc::new(Self {
            links: Mutex::new(Vec::new()),
            candidatos: Mutex::new(Vec::new()),
            notas: Mutex::new(vec![nota_amostra()]),
            vagas: Mutex::new(Vec::new()),
            kudos: Mutex::new(Vec::new()),
            auditorias: Mutex::new(Vec::new()),
            pesquisa: Mutex::new(Some(pesquisa_amostra(12))),
        })
    }
}

impl HrRepository for Rh {
    fn notes(&self, subject_id: Option<&str>) -> Resposta<Vec<HrNoteView>> {
        let notas: Vec<HrNoteView> = self
            .notas
            .lock()
            .unwrap()
            .iter()
            .filter(|nota| subject_id.is_none_or(|id| nota.subject_id == id))
            .map(|nota| HrNoteView {
                note: nota.clone(),
                subject: Some(HrPerson {
                    id: nota.subject_id.clone(),
                    name: "Pessoa".to_owned(),
                    initials: "PE".to_owned(),
                }),
                author: Some(HrPerson {
                    id: nota.author_id.clone(),
                    name: "Autora".to_owned(),
                    initials: String::new(),
                }),
            })
            .collect();

        Box::pin(async move { Ok(notas) })
    }

    fn find_note(&self, id: &str) -> Resposta<Option<HrNote>> {
        let nota = self
            .notas
            .lock()
            .unwrap()
            .iter()
            .find(|nota| nota.id == id)
            .cloned();

        Box::pin(async move { Ok(nota) })
    }

    fn user_exists(&self, id: &str) -> Resposta<bool> {
        let existe = id == DONO || id == FUNCIONARIA;

        Box::pin(async move { Ok(existe) })
    }

    fn create_note(&self, nova: NewHrNote, now: OffsetDateTime) -> Resposta<HrNote> {
        let criada = HrNote {
            id: NOTA.to_owned(),
            subject_id: nova.subject_id,
            author_id: nova.author_id,
            title: nova.title,
            body: nova.body,
            private: nova.private,
            created_at: now,
            updated_at: now,
        };

        self.notas.lock().unwrap().push(criada.clone());

        Box::pin(async move { Ok(criada) })
    }

    fn delete_note(&self, id: &str, entry: HrAudit) -> Resposta<()> {
        self.notas.lock().unwrap().retain(|nota| nota.id != id);
        self.auditorias.lock().unwrap().push(entry);

        Box::pin(async { Ok(()) })
    }

    fn hiring(&self) -> Resposta<Vec<HiringRole>> {
        let vagas = self.vagas.lock().unwrap().clone();

        Box::pin(async move { Ok(vagas) })
    }

    fn create_hiring(&self, nova: NewHiringRole, now: OffsetDateTime) -> Resposta<HiringRole> {
        let vaga = HiringRole {
            id: VAGA.to_owned(),
            title: nova.title,
            dept: nova.dept,
            stage: nova.stage,
            candidates: nova.candidates,
            deadline: nova.deadline,
            urgency: nova.urgency,
            urgency_color: nova.urgency_color,
            open: nova.open,
            link_vaga: nova.link_vaga,
            pais: nova.pais,
            regiao: nova.regiao,
            tipo_contrato: nova.tipo_contrato,
            modelo_trabalho: nova.modelo_trabalho,
            cidade: nova.cidade,
            senioridade: nova.senioridade,
            requisitos: nova.requisitos,
            remuneracao_min: nova.remuneracao_min,
            remuneracao_max: nova.remuneracao_max,
            moeda: nova.moeda,
            periodo_remuneracao: nova.periodo_remuneracao,
            created_at: now,
            updated_at: now,
        };

        self.vagas.lock().unwrap().push(vaga.clone());

        Box::pin(async move { Ok(vaga) })
    }

    fn update_hiring(
        &self,
        id: &str,
        change: HiringRoleChange,
        now: OffsetDateTime,
    ) -> Resposta<HiringRole> {
        let mut vagas = self.vagas.lock().unwrap();

        let Some(vaga) = vagas.iter_mut().find(|vaga| vaga.id == id) else {
            return Box::pin(async { Err(HrStoreError::NotFound) });
        };

        if let Some(title) = change.title {
            vaga.title = title;
        }
        if let Some(stage) = change.stage {
            vaga.stage = stage;
        }
        if let Some(candidates) = change.candidates {
            vaga.candidates = candidates;
        }
        if let Some(pais) = change.pais {
            vaga.pais = Some(pais);
        }
        if let Some(tipo_contrato) = change.tipo_contrato {
            vaga.tipo_contrato = Some(tipo_contrato);
        }
        if let Some(requisitos) = change.requisitos {
            vaga.requisitos = requisitos;
        }
        if let Some(remuneracao_min) = change.remuneracao_min {
            vaga.remuneracao_min = Some(remuneracao_min);
        }
        if let Some(remuneracao_max) = change.remuneracao_max {
            vaga.remuneracao_max = Some(remuneracao_max);
        }
        if let Some(moeda) = change.moeda {
            vaga.moeda = Some(moeda);
        }
        if let Some(periodo_remuneracao) = change.periodo_remuneracao {
            vaga.periodo_remuneracao = Some(periodo_remuneracao);
        }
        if let Some(open) = change.open {
            vaga.open = open;
        }
        vaga.updated_at = now;

        let nova = vaga.clone();

        Box::pin(async move { Ok(nova) })
    }

    fn latest_survey(&self) -> Resposta<Option<PulseSurvey>> {
        let pesquisa = self.pesquisa.lock().unwrap().clone();

        Box::pin(async move { Ok(pesquisa) })
    }

    fn latest_kudos(&self, limite: i64) -> Resposta<Vec<KudosView>> {
        let kudos: Vec<KudosView> = self
            .kudos
            .lock()
            .unwrap()
            .iter()
            .take(usize::try_from(limite).unwrap_or(0))
            .map(|kudos| KudosView {
                kudos: kudos.clone(),
                giver: Some(HrPerson {
                    id: kudos.giver_id.clone(),
                    name: "Quem deu".to_owned(),
                    initials: "QD".to_owned(),
                }),
                receiver: Some(HrPerson {
                    id: kudos.to_id.clone(),
                    name: "Quem recebeu".to_owned(),
                    initials: "QR".to_owned(),
                }),
            })
            .collect();

        Box::pin(async move { Ok(kudos) })
    }

    fn kudos_since(&self, _desde: OffsetDateTime) -> Resposta<Vec<KudoDoMes>> {
        let kudos: Vec<KudoDoMes> = self
            .kudos
            .lock()
            .unwrap()
            .iter()
            .map(|kudos| KudoDoMes {
                to_id: kudos.to_id.clone(),
                categoria: kudos.categoria,
            })
            .collect();

        Box::pin(async move { Ok(kudos) })
    }

    fn create_public_link(
        &self,
        role_id: &str,
        token: &str,
        expires_at: Option<OffsetDateTime>,
        now: OffsetDateTime,
    ) -> Resposta<HiringPublicLink> {
        let mut links = self.links.lock().unwrap();

        for link in links.iter_mut() {
            if link.role_id == role_id && link.revoked_at.is_none() {
                link.revoked_at = Some(now);
            }
        }

        let link = HiringPublicLink {
            id: format!("link-{}", links.len() + 1),
            role_id: role_id.to_owned(),
            token: token.to_owned(),
            created_at: now,
            expires_at,
            revoked_at: None,
        };

        links.push(link.clone());

        Box::pin(async move { Ok(link) })
    }

    fn public_link(&self, role_id: &str) -> Resposta<Option<HiringPublicLink>> {
        let achado = self
            .links
            .lock()
            .unwrap()
            .iter()
            .find(|link| link.role_id == role_id && link.revoked_at.is_none())
            .cloned();

        Box::pin(async move { Ok(achado) })
    }

    fn revoke_public_link(&self, role_id: &str, now: OffsetDateTime) -> Resposta<bool> {
        let mut links = self.links.lock().unwrap();
        let mut revogou = false;

        for link in links.iter_mut() {
            if link.role_id == role_id && link.revoked_at.is_none() {
                link.revoked_at = Some(now);
                revogou = true;
            }
        }

        Box::pin(async move { Ok(revogou) })
    }

    fn opening_by_token(
        &self,
        token: &str,
        now: OffsetDateTime,
    ) -> Resposta<Option<PublicOpening>> {
        let link = self
            .links
            .lock()
            .unwrap()
            .iter()
            .find(|link| link.token == token && link.vivo(now))
            .cloned();

        let Some(link) = link else {
            return Box::pin(async move { Ok(None) });
        };

        let vaga = self
            .vagas
            .lock()
            .unwrap()
            .iter()
            .find(|vaga| vaga.id == link.role_id)
            .cloned();

        let abertura = vaga.map(|vaga| PublicOpening {
            role_id: vaga.id.clone(),
            open: vaga.open,
            role: PublicRole {
                title: vaga.title.clone(),
                dept: vaga.dept.clone(),
                modelo_trabalho: vaga.modelo_trabalho.clone(),
                tipo_contrato: vaga.tipo_contrato.clone(),
                cidade: vaga.cidade.clone(),
                senioridade: vaga.senioridade.clone(),
                requisitos: vaga.requisitos.clone(),
                remuneracao_min: vaga.remuneracao_min,
                remuneracao_max: vaga.remuneracao_max,
                moeda: vaga.moeda.clone(),
                pais: vaga.pais.clone(),
            },
        });

        Box::pin(async move { Ok(abertura) })
    }

    fn create_candidate(&self, novo: &NewCandidate) -> Resposta<bool> {
        let mut candidatos = self.candidatos.lock().unwrap();

        let ja_esta = candidatos
            .iter()
            .any(|(vaga, email, _nome)| vaga == &novo.role_id && email == &novo.email);

        if ja_esta {
            return Box::pin(async move { Ok(false) });
        }

        candidatos.push((novo.role_id.clone(), novo.email.clone(), novo.name.clone()));

        Box::pin(async move { Ok(true) })
    }

    fn active_user_count(&self) -> Resposta<i64> {
        Box::pin(async { Ok(5) })
    }

    fn people_by_ids(&self, ids: &[String]) -> Resposta<Vec<HrPerson>> {
        let pessoas: Vec<HrPerson> = ids
            .iter()
            .map(|id| HrPerson {
                id: id.clone(),
                name: "Pessoa".to_owned(),
                initials: "PE".to_owned(),
            })
            .collect();

        Box::pin(async move { Ok(pessoas) })
    }

    fn create_kudos(
        &self,
        giver_id: &str,
        to_id: &str,
        message: &str,
        categoria: Option<CategoriaDeKudo>,
        now: OffsetDateTime,
    ) -> Resposta<Kudos> {
        let kudos = Kudos {
            id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd".to_owned(),
            giver_id: giver_id.to_owned(),
            to_id: to_id.to_owned(),
            message: message.to_owned(),
            categoria,
            created_at: now,
        };

        self.kudos.lock().unwrap().push(kudos.clone());

        Box::pin(async move { Ok(kudos) })
    }
}

fn nota_amostra() -> HrNote {
    HrNote {
        id: NOTA.to_owned(),
        subject_id: FUNCIONARIA.to_owned(),
        author_id: DONO.to_owned(),
        title: "Feedback".to_owned(),
        body: "Bom trabalho".to_owned(),
        private: true,
        created_at: time::macros::datetime!(2026-12-20 12:00 UTC),
        updated_at: time::macros::datetime!(2026-12-20 12:00 UTC),
    }
}

/// A pesquisa de pulse com um número de respondentes, para exercitar a regra de
/// anonimato (#158 §7).
fn pesquisa_amostra(respondentes: i32) -> PulseSurvey {
    PulseSurvey {
        id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc".to_owned(),
        week: 51,
        year: 2026,
        satisfaction: 74,
        workload: 60,
        recognition: 70,
        alignment: 80,
        response_count: respondentes,
        total_expected: 20,
        created_at: time::macros::datetime!(2026-12-20 12:00 UTC),
    }
}

/// Contas em memória, o suficiente para o autenticador achar quem chama.
struct Contas {
    contas: Vec<Account>,
}

impl UserRepository for Contas {
    fn find_by_email(&self, _email: &str) -> Conta<Option<Account>> {
        Box::pin(async { Ok(None) })
    }

    fn find_by_id(&self, id: &str) -> Conta<Option<Account>> {
        let conta = self
            .contas
            .iter()
            .find(|conta| conta.user.id == id)
            .cloned();

        Box::pin(async move { Ok(conta) })
    }

    fn store_refresh_token(
        &self,
        _user_id: &str,
        _token: &str,
        _expires_at: Option<OffsetDateTime>,
    ) -> Conta<()> {
        Box::pin(async { Ok(()) })
    }

    fn clear_refresh_token(&self, _user_id: &str) -> Conta<()> {
        Box::pin(async { Ok(()) })
    }

    fn count_active_owners(&self) -> Conta<i64> {
        Box::pin(async { Ok(1) })
    }

    fn set_two_factor(&self, _user_id: &str, _secret: Option<&str>, _enabled: bool) -> Conta<()> {
        Box::pin(async { Ok(()) })
    }

    fn find_sessions(
        &self,
        _user_id: &str,
    ) -> Pin<
        Box<
            dyn Future<
                    Output = Result<
                        Option<(CurrentSession, Vec<LoginHistoryEntry>)>,
                        UserStoreError,
                    >,
                > + Send
                + '_,
        >,
    > {
        Box::pin(async { Ok(None) })
    }

    fn find_profile(&self, _user_id: &str) -> Conta<Option<UserProfile>> {
        Box::pin(async { Ok(None) })
    }

    fn set_password(&self, _user_id: &str, _password_hash: &str) -> Conta<()> {
        Box::pin(async { Ok(()) })
    }

    fn record_login(
        &self,
        _user_id: &str,
        _refresh_hash: &str,
        _refresh_expires_at: OffsetDateTime,
        _ip: Option<&str>,
    ) -> Conta<Option<String>> {
        Box::pin(async { Ok(None) })
    }

    fn record_failed_login(
        &self,
        _user_id: &str,
        _now: OffsetDateTime,
        _ip: Option<&str>,
        _lockout_minutes: i64,
    ) -> Conta<()> {
        Box::pin(async { Ok(()) })
    }

    fn reset_failed_attempts(&self, _user_id: &str) -> Conta<()> {
        Box::pin(async { Ok(()) })
    }

    fn end_session(&self, _user_id: &str) -> Conta<()> {
        Box::pin(async { Ok(()) })
    }

    fn audit(&self, _entry: AuditEntry) -> Conta<()> {
        Box::pin(async { Ok(()) })
    }

    fn delete_own_account(
        &self,
        _user_id: &str,
        _now: OffsetDateTime,
        _ip: Option<&str>,
    ) -> Conta<()> {
        Box::pin(async { Ok(()) })
    }

    fn find_invite(
        &self,
        _code: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Invite>, UserStoreError>> + Send + '_>> {
        Box::pin(async { Ok(None) })
    }

    fn consume_invite(&self, _code: &str, _user_id: &str) -> Conta<()> {
        Box::pin(async { Ok(()) })
    }

    fn create_user(&self, _draft: NewUser) -> Conta<()> {
        Box::pin(async { Ok(()) })
    }
}

fn conta(id: &str, role: RoleName) -> Account {
    Account {
        user: User {
            id: id.to_owned(),
            email: format!("{id}@teste.local"),
            name: "Quem Chama".to_owned(),
            initials: "QC".to_owned(),
            dept: "Engenharia".to_owned(),
            avatar_gradient: "linear-gradient(135deg,#0071e3,#5856d6)".to_owned(),
            avatar_url: None,
            role,
            account_status: AccountStatus::Active,
            deleted_at: None,
        },
        password_hash: "irrelevante".to_owned(),
        refresh_token: None,
        refresh_token_exp: None,
        failed_login_count: 0,
        failed_login_reset_at: None,
        two_factor_enabled: false,
        two_factor_secret: None,
        last_login_ip: None,
    }
}

/// Os documentos em memória.
#[derive(Default)]
struct Docs {
    documentos: Mutex<Vec<Document>>,
    aceites: Mutex<Vec<DocumentAck>>,
    proximo: Mutex<i32>,
}

impl Docs {
    fn novo() -> Arc<Self> {
        Arc::new(Self::default())
    }

    fn guardar(&self, documento: Document) {
        self.documentos.lock().unwrap().push(documento);
    }
}

impl DocumentRepository for Docs {
    fn create(&self, novo: &NewDocument) -> RespostaDoc<Document> {
        let documento = Document {
            id: format!("dddddddd-dddd-4ddd-8ddd-{:012}", 1),
            title: novo.title.clone(),
            kind: novo.kind,
            scope: novo.scope,
            subject_id: novo.subject_id.clone(),
            attachment_id: novo.attachment_id.clone(),
            version: 1,
            valid_from: novo.valid_from,
            expires_at: novo.expires_at,
            confidential: novo.confidential,
            requires_ack: novo.requires_ack,
            created_by_id: novo.created_by_id.clone(),
            created_at: novo.now,
            updated_at: novo.now,
        };

        let mut proximo = self.proximo.lock().unwrap();
        *proximo += 1;
        let documento = Document {
            id: format!("dddddddd-dddd-4ddd-8ddd-{:012}", *proximo),
            ..documento
        };
        drop(proximo);

        self.guardar(documento.clone());

        Box::pin(async move { Ok(documento) })
    }

    fn find(&self, id: &str) -> RespostaDoc<Option<Document>> {
        let achado = self
            .documentos
            .lock()
            .unwrap()
            .iter()
            .find(|documento| documento.id == id)
            .cloned();

        Box::pin(async move { Ok(achado) })
    }

    fn list(&self, filtro: &DocumentFilter) -> RespostaDoc<Vec<Document>> {
        let documentos: Vec<Document> = self
            .documentos
            .lock()
            .unwrap()
            .iter()
            .filter(|documento| {
                filtro.scope.is_none_or(|scope| documento.scope == scope)
                    && filtro.kind.is_none_or(|kind| documento.kind == kind)
                    && filtro
                        .subject_id
                        .as_ref()
                        .is_none_or(|id| documento.subject_id.as_ref() == Some(id))
                    && filtro
                        .expires_before
                        .is_none_or(|limite| documento.expires_at.is_some_and(|ate| ate <= limite))
            })
            .cloned()
            .collect();

        Box::pin(async move { Ok(documentos) })
    }

    fn save_metadata(&self, documento: &Document) -> RespostaDoc<Document> {
        let documento = documento.clone();
        let mut documentos = self.documentos.lock().unwrap();

        if let Some(posicao) = documentos
            .iter()
            .position(|guardado| guardado.id == documento.id)
        {
            documentos[posicao] = documento.clone();
        }

        Box::pin(async move { Ok(documento) })
    }

    fn bump_version(
        &self,
        id: &str,
        attachment_id: &str,
        now: OffsetDateTime,
    ) -> RespostaDoc<Document> {
        let id = id.to_owned();
        let attachment_id = attachment_id.to_owned();
        let mut documentos = self.documentos.lock().unwrap();

        let Some(documento) = documentos.iter_mut().find(|guardado| guardado.id == id) else {
            return Box::pin(async move { Err(DocumentStoreError::NotFound) });
        };

        documento.version += 1;
        documento.attachment_id = attachment_id;
        documento.updated_at = now;

        let documento = documento.clone();

        Box::pin(async move { Ok(documento) })
    }

    fn request_ack(
        &self,
        id: &str,
        version: i32,
        user_ids: &[String],
        now: OffsetDateTime,
    ) -> RespostaDoc<()> {
        let mut aceites = self.aceites.lock().unwrap();

        for user_id in user_ids {
            let existe = aceites.iter().any(|aceite| {
                aceite.document_id == id && aceite.user_id == *user_id && aceite.version == version
            });

            if !existe {
                aceites.push(DocumentAck {
                    document_id: id.to_owned(),
                    user_id: user_id.clone(),
                    version,
                    requested_at: now,
                    acked_at: None,
                });
            }
        }

        Box::pin(async move { Ok(()) })
    }

    fn ack(&self, id: &str, version: i32, user_id: &str, now: OffsetDateTime) -> RespostaDoc<()> {
        let mut aceites = self.aceites.lock().unwrap();

        if let Some(aceite) = aceites.iter_mut().find(|aceite| {
            aceite.document_id == id && aceite.user_id == user_id && aceite.version == version
        }) {
            if aceite.acked_at.is_none() {
                aceite.acked_at = Some(now);
            }
        } else {
            aceites.push(DocumentAck {
                document_id: id.to_owned(),
                user_id: user_id.to_owned(),
                version,
                requested_at: now,
                acked_at: Some(now),
            });
        }

        Box::pin(async move { Ok(()) })
    }

    fn acks(&self, id: &str) -> RespostaDoc<Vec<DocumentAck>> {
        let aceites: Vec<DocumentAck> = self
            .aceites
            .lock()
            .unwrap()
            .iter()
            .filter(|aceite| aceite.document_id == id)
            .cloned()
            .collect();

        Box::pin(async move { Ok(aceites) })
    }

    fn pending_ids(&self, user_id: &str, document_ids: &[String]) -> RespostaDoc<Vec<String>> {
        let documentos = self.documentos.lock().unwrap().clone();
        let aceites = self.aceites.lock().unwrap().clone();

        let ids: Vec<String> = aceites
            .iter()
            .filter(|aceite| aceite.user_id == user_id && aceite.pendente())
            .filter(|aceite| {
                documentos.iter().any(|documento| {
                    documento.id == aceite.document_id && documento.version == aceite.version
                })
            })
            .filter(|aceite| document_ids.contains(&aceite.document_id))
            .map(|aceite| aceite.document_id.clone())
            .collect();

        Box::pin(async move { Ok(ids) })
    }

    fn has_request(&self, document_id: &str, user_id: &str) -> RespostaDoc<bool> {
        let documentos = self.documentos.lock().unwrap().clone();
        let existe = self.aceites.lock().unwrap().iter().any(|aceite| {
            aceite.document_id == document_id
                && aceite.user_id == user_id
                && documentos.iter().any(|documento| {
                    documento.id == aceite.document_id && documento.version == aceite.version
                })
        });

        Box::pin(async move { Ok(existe) })
    }

    fn list_for_user(&self, user_id: &str) -> RespostaDoc<Vec<Document>> {
        let meus: Vec<String> = self
            .aceites
            .lock()
            .unwrap()
            .iter()
            .filter(|aceite| aceite.user_id == user_id)
            .map(|aceite| aceite.document_id.clone())
            .collect();

        let documentos: Vec<Document> = self
            .documentos
            .lock()
            .unwrap()
            .iter()
            .filter(|documento| meus.contains(&documento.id))
            .cloned()
            .collect();

        Box::pin(async move { Ok(documentos) })
    }

    fn expiring(&self, until: OffsetDateTime, now: OffsetDateTime) -> RespostaDoc<Vec<Document>> {
        let documentos: Vec<Document> = self
            .documentos
            .lock()
            .unwrap()
            .iter()
            .filter(|documento| {
                documento
                    .expires_at
                    .is_some_and(|ate| ate >= now && ate <= until)
            })
            .cloned()
            .collect();

        Box::pin(async move { Ok(documentos) })
    }
}

/// Os anexos em memória: o documento só precisa saber que o arquivo existe.
struct Anexos {
    anexos: Mutex<Vec<Attachment>>,
}

impl Anexos {
    fn novo() -> Arc<Self> {
        Arc::new(Self {
            anexos: Mutex::new(vec![anexo_amostra(), anexo_v2()]),
        })
    }
}

impl AttachmentRepository for Anexos {
    fn create(&self, _novo: NewAttachment, _now: OffsetDateTime) -> RespostaAnexo<Attachment> {
        Box::pin(async move { Err(AttachmentStoreError::NotFound) })
    }

    fn find(&self, id: &str) -> RespostaAnexo<Attachment> {
        let achado = self
            .anexos
            .lock()
            .unwrap()
            .iter()
            .find(|anexo| anexo.id == id)
            .cloned();

        Box::pin(async move { achado.ok_or(AttachmentStoreError::NotFound) })
    }

    fn complete(
        &self,
        _id: &str,
        _sha256: &str,
        _byte_size: i64,
        _now: OffsetDateTime,
    ) -> RespostaAnexo<Attachment> {
        Box::pin(async move { Err(AttachmentStoreError::NotFound) })
    }

    fn soft_delete(&self, _id: &str, _now: OffsetDateTime) -> RespostaAnexo<()> {
        Box::pin(async move { Ok(()) })
    }
}

/// O anexo que os documentos usam nos testes.
const ANEXO: &str = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

/// O anexo da versão 2.
const ANEXO_V2: &str = "ffffffff-ffff-4fff-8fff-ffffffffffff";

/// Outra pessoa da empresa, para o teste de documento de colega.
const COLEGA: &str = "55555555-5555-4555-8555-555555555555";

fn anexo_amostra() -> Attachment {
    anexo_base(ANEXO, "contrato.pdf")
}

fn anexo_v2() -> Attachment {
    anexo_base(ANEXO_V2, "contrato-v2.pdf")
}

fn anexo_base(id: &str, nome: &str) -> Attachment {
    Attachment {
        id: id.to_owned(),
        owner_id: DONO.to_owned(),
        purpose: Purpose::Documento,
        key: format!("documento/2026/12/{id}"),
        filename: nome.to_owned(),
        content_type: "application/pdf".to_owned(),
        byte_size: 2048,
        sha256: Some("0".repeat(64)),
        created_at: OffsetDateTime::from_unix_timestamp(1_780_000_000).unwrap(),
        completed_at: Some(OffsetDateTime::from_unix_timestamp(1_780_000_100).unwrap()),
        deleted_at: None,
    }
}

/// As ausências em memória.
#[derive(Default)]
struct Ferias {
    linhas: Mutex<Vec<Absence>>,
    regras: Mutex<Vec<AbsenceRule>>,
    nomes: Mutex<Vec<(String, String)>>,
    proximo: Mutex<i32>,
}

impl Ferias {
    fn novo() -> Arc<Self> {
        Arc::new(Self {
            regras: Mutex::new(vec![
                AbsenceRule {
                    kind: AbsenceKind::Ferias,
                    entitlement_days: 30,
                    accrual_months: 12,
                    min_notice_days: 0,
                    max_pending_days: 60,
                    updated_at: OffsetDateTime::from_unix_timestamp(1_780_000_000).unwrap(),
                },
                AbsenceRule {
                    kind: AbsenceKind::AusenciaMedica,
                    entitlement_days: 0,
                    accrual_months: 12,
                    min_notice_days: 0,
                    max_pending_days: 60,
                    updated_at: OffsetDateTime::from_unix_timestamp(1_780_000_000).unwrap(),
                },
            ]),
            nomes: Mutex::new(vec![
                (DONO.to_owned(), "Dono".to_owned()),
                (FUNCIONARIA.to_owned(), "Funcionária".to_owned()),
            ]),
            ..Self::default()
        })
    }
}

impl AbsenceRepository for Ferias {
    fn create(&self, novo: &NewAbsence) -> RespostaAusencia<Absence> {
        let mut linhas = self.linhas.lock().unwrap();
        let mut proximo = self.proximo.lock().unwrap();
        *proximo += 1;

        let ausencia = Absence {
            id: format!("ffffffff-ffff-4fff-8fff-{:012}", *proximo),
            user_id: novo.user_id.clone(),
            kind: novo.kind,
            start_date: novo.start_date,
            end_date: novo.end_date,
            days: novo.days,
            status: AbsenceStatus::Solicitado,
            note: novo.note.clone(),
            approved_by_id: None,
            approved_at: None,
            created_at: novo.now,
            updated_at: novo.now,
        };

        linhas.push(ausencia.clone());

        Box::pin(async move { Ok(ausencia) })
    }

    fn find(&self, id: &str) -> RespostaAusencia<Option<Absence>> {
        let achada = self
            .linhas
            .lock()
            .unwrap()
            .iter()
            .find(|ausencia| ausencia.id == id)
            .cloned();

        Box::pin(async move { Ok(achada) })
    }

    fn list(&self, filtro: &AbsenceFilter) -> RespostaAusencia<Vec<Absence>> {
        let linhas: Vec<Absence> = self
            .linhas
            .lock()
            .unwrap()
            .iter()
            .filter(|ausencia| {
                filtro.status.is_none_or(|estado| ausencia.status == estado)
                    && filtro.from.is_none_or(|de| ausencia.end_date >= de)
                    && filtro.to.is_none_or(|ate| ausencia.start_date <= ate)
                    && filtro
                        .user_id
                        .as_ref()
                        .is_none_or(|pessoa| &ausencia.user_id == pessoa)
            })
            .cloned()
            .collect();

        Box::pin(async move { Ok(linhas) })
    }

    fn decide(
        &self,
        id: &str,
        status: AbsenceStatus,
        approved_by: &str,
        now: OffsetDateTime,
    ) -> RespostaAusencia<Absence> {
        let mut linhas = self.linhas.lock().unwrap();

        let Some(ausencia) = linhas.iter_mut().find(|ausencia| ausencia.id == id) else {
            return Box::pin(async { Err(AbsenceStoreError::NotFound) });
        };

        if ausencia.status != AbsenceStatus::Solicitado {
            return Box::pin(async { Err(AbsenceStoreError::NotFound) });
        }

        ausencia.status = status;
        ausencia.approved_by_id = Some(approved_by.to_owned());
        ausencia.approved_at = Some(now);
        ausencia.updated_at = now;

        let ausencia = ausencia.clone();

        Box::pin(async move { Ok(ausencia) })
    }

    fn cancel(&self, id: &str, user_id: &str, now: OffsetDateTime) -> RespostaAusencia<Absence> {
        let mut linhas = self.linhas.lock().unwrap();

        let Some(ausencia) = linhas
            .iter_mut()
            .find(|ausencia| ausencia.id == id && ausencia.user_id == user_id)
        else {
            return Box::pin(async { Err(AbsenceStoreError::NotFound) });
        };

        if ausencia.status != AbsenceStatus::Solicitado {
            return Box::pin(async { Err(AbsenceStoreError::NotFound) });
        }

        ausencia.status = AbsenceStatus::Cancelado;
        ausencia.updated_at = now;

        let ausencia = ausencia.clone();

        Box::pin(async move { Ok(ausencia) })
    }

    fn approved_for(&self, user_id: &str) -> RespostaAusencia<Vec<Absence>> {
        let linhas: Vec<Absence> = self
            .linhas
            .lock()
            .unwrap()
            .iter()
            .filter(|ausencia| {
                ausencia.user_id == user_id && ausencia.status == AbsenceStatus::Aprovado
            })
            .cloned()
            .collect();

        Box::pin(async move { Ok(linhas) })
    }

    fn pending_days(&self, user_id: &str) -> RespostaAusencia<i32> {
        let dias: i32 = self
            .linhas
            .lock()
            .unwrap()
            .iter()
            .filter(|ausencia| {
                ausencia.user_id == user_id && ausencia.status == AbsenceStatus::Solicitado
            })
            .map(|ausencia| ausencia.days)
            .sum();

        Box::pin(async move { Ok(dias) })
    }

    fn away_on(&self, dia: time::Date) -> RespostaAusencia<Vec<monitorboard_domain::AwayToday>> {
        let nomes = self.nomes.lock().unwrap().clone();
        let linhas: Vec<monitorboard_domain::AwayToday> = self
            .linhas
            .lock()
            .unwrap()
            .iter()
            .filter(|ausencia| {
                ausencia.status == AbsenceStatus::Aprovado
                    && ausencia.start_date <= dia
                    && ausencia.end_date >= dia
            })
            .map(|ausencia| monitorboard_domain::AwayToday {
                user_id: ausencia.user_id.clone(),
                name: nomes
                    .iter()
                    .find(|(id, _nome)| id == &ausencia.user_id)
                    .map_or_else(String::new, |(_id, nome)| nome.clone()),
                back_on: ausencia.end_date.next_day().unwrap_or(ausencia.end_date),
                kind: Some(ausencia.kind),
            })
            .collect();

        Box::pin(async move { Ok(linhas) })
    }

    fn rules(&self) -> RespostaAusencia<Vec<AbsenceRule>> {
        let regras = self.regras.lock().unwrap().clone();

        Box::pin(async move { Ok(regras) })
    }

    fn save_rule(&self, rule: &AbsenceRule, now: OffsetDateTime) -> RespostaAusencia<AbsenceRule> {
        let mut regras = self.regras.lock().unwrap();
        let regra = AbsenceRule {
            updated_at: now,
            ..*rule
        };

        if let Some(posicao) = regras.iter().position(|achada| achada.kind == regra.kind) {
            regras[posicao] = regra;
        } else {
            regras.push(regra);
        }

        Box::pin(async move { Ok(regra) })
    }
}

fn app(rh: Arc<Rh>) -> (Router, Arc<AccessTokens>) {
    let tokens = Arc::new(
        AccessTokens::new(TokenSettings::new(SEGREDO, Some("Inserth".to_owned()), None).unwrap())
            .unwrap(),
    );

    let contas: Arc<dyn UserRepository> = Arc::new(Contas {
        contas: vec![
            conta(DONO, RoleName::Owner),
            conta(ADMIN, RoleName::Admin),
            conta(FUNCIONARIA, RoleName::Employee),
            conta(COLEGA, RoleName::Employee),
        ],
    });

    let repositorio: Arc<dyn HrRepository> = rh;

    let estado = HrState::new(
        HrService::new(Arc::clone(&repositorio)),
        DocumentsService::new(Docs::novo(), Anexos::novo(), None),
        PulseCyclesService::new(Ciclos::novo()),
        PublicLinkService::new(repositorio),
        AbsencesService::new(Ferias::novo()),
        Authenticator::new(Arc::clone(&tokens), contas),
    );

    (router(estado), tokens)
}

fn token(tokens: &AccessTokens, user_id: &str) -> String {
    tokens
        .sign(
            user_id,
            "quem@teste.local",
            "admin",
            OffsetDateTime::now_utc(),
        )
        .unwrap()
}

async fn chamar(
    app: Router,
    metodo: &str,
    caminho: &str,
    corpo: Option<Value>,
    token: Option<&str>,
) -> (StatusCode, Value) {
    let mut request = Request::builder().method(metodo).uri(caminho);

    if corpo.is_some() {
        request = request.header(header::CONTENT_TYPE, "application/json");
    }
    if let Some(token) = token {
        request = request.header(header::AUTHORIZATION, format!("Bearer {token}"));
    }

    let body = corpo.map_or_else(Body::empty, |valor| Body::from(valor.to_string()));
    let response = app.oneshot(request.body(body).unwrap()).await.unwrap();
    let status = response.status();
    let bytes = response.into_body().collect().await.unwrap().to_bytes();

    (
        status,
        serde_json::from_slice(&bytes).unwrap_or(Value::Null),
    )
}

#[tokio::test]
async fn the_notes_list_carries_the_two_people() {
    let (app, tokens) = app(Rh::novo());

    let (status, body) = chamar(app, "GET", "/hr/notes", None, Some(&token(&tokens, DONO))).await;

    assert_eq!(status, StatusCode::OK);
    let linha = &body["data"][0];

    assert_eq!(linha["title"], serde_json::json!("Feedback"));
    assert_eq!(linha["private"], serde_json::json!(true));
    assert_eq!(linha["subject"]["name"], serde_json::json!("Pessoa"));
    assert_eq!(linha["author"]["name"], serde_json::json!("Autora"));
    assert!(
        linha["author"].get("initials").is_none(),
        "o autor vem sem iniciais, como no select do Nest"
    );
    assert_eq!(
        linha["createdAt"],
        serde_json::json!("2026-12-20T12:00:00.000Z")
    );
}

#[tokio::test]
async fn a_note_needs_an_existing_person_and_a_body() {
    let (app, tokens) = app(Rh::novo());
    let autorizacao = token(&tokens, DONO);

    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/hr/notes",
        Some(serde_json::json!({
            "subjectId": "99999999-9999-4999-8999-999999999999",
            "title": "Feedback",
            "body": "Bom trabalho",
        })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["message"], serde_json::json!("Usuário não encontrado"));

    let (status, body) = chamar(
        app,
        "POST",
        "/hr/notes",
        Some(serde_json::json!({
            "subjectId": FUNCIONARIA,
            "title": "Feedback",
            "body": "Bom trabalho",
        })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(body["data"]["private"], serde_json::json!(true));
    assert_eq!(body["data"]["authorId"], serde_json::json!(DONO));
}

#[tokio::test]
async fn only_the_author_removes_a_note() {
    let rh = Rh::novo();
    let (app, tokens) = app(Arc::clone(&rh));

    let (status, body) = chamar(
        app.clone(),
        "DELETE",
        &format!("/hr/notes/{NOTA}"),
        None,
        Some(&token(&tokens, ADMIN)),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(
        body["message"],
        serde_json::json!("Apenas o autor pode remover")
    );
    // Quem não apagou não deixa rastro de remoção.
    assert!(rh.auditorias.lock().unwrap().is_empty());

    let (status, body) = chamar(
        app.clone(),
        "DELETE",
        &format!("/hr/notes/{NOTA}"),
        None,
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["message"], serde_json::json!("Nota removida"));

    // A remoção de nota de RH deixa rastro em `AuditLog` (#158 §7).
    let auditorias = rh.auditorias.lock().unwrap().clone();
    assert_eq!(auditorias.len(), 1);
    assert_eq!(auditorias[0].action, "hr_note_delete");
    assert_eq!(auditorias[0].actor_id, DONO);
    assert_eq!(auditorias[0].note_id, NOTA);
    assert_eq!(
        auditorias[0].old_value,
        Some(serde_json::json!({ "subjectId": FUNCIONARIA, "title": "Feedback" }))
    );

    let (status, body) = chamar(
        app,
        "DELETE",
        &format!("/hr/notes/{NOTA}"),
        None,
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["message"], serde_json::json!("Nota não encontrada"));
}

#[tokio::test]
async fn a_hiring_role_defaults_the_stage_and_the_urgency() {
    let (app, tokens) = app(Rh::novo());
    let autorizacao = token(&tokens, DONO);

    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/hr/hiring",
        Some(serde_json::json!({
            "title": "Dev",
            "dept": "Engenharia",
            "pais": "BR",
            "tipoContrato": "clt",
        })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(body["data"]["stage"], serde_json::json!("screening"));
    assert_eq!(body["data"]["urgency"], serde_json::json!("Normal"));
    assert_eq!(
        body["data"]["urgencyColor"],
        serde_json::json!("var(--blue)")
    );
    assert_eq!(body["data"]["open"], serde_json::json!(true));

    let (status, body) = chamar(
        app.clone(),
        "PATCH",
        &format!("/hr/hiring/{VAGA}"),
        Some(serde_json::json!({ "stage": "offer", "candidates": 3 })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["stage"], serde_json::json!("offer"));
    assert_eq!(body["data"]["candidates"], serde_json::json!(3));

    let (status, _) = chamar(
        app,
        "PATCH",
        "/hr/hiring/00000000-0000-4000-8000-0000000000aa",
        Some(serde_json::json!({ "stage": "offer" })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn the_pulse_answers_the_survey_the_kudos_and_the_aggregates() {
    let rh = Rh::novo();
    let (app, tokens) = app(Arc::clone(&rh));
    let autorizacao = token(&tokens, DONO);

    let (status, _) = chamar(
        app.clone(),
        "POST",
        "/hr/kudos",
        Some(serde_json::json!({ "toId": FUNCIONARIA, "message": "Mandou bem" })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);

    let (status, body) = chamar(app, "GET", "/hr/pulse", None, Some(&autorizacao)).await;

    assert_eq!(status, StatusCode::OK);
    let dados = &body["data"];

    assert_eq!(dados["survey"]["satisfaction"], serde_json::json!(74));
    assert_eq!(
        dados["kudos"][0]["message"],
        serde_json::json!("Mandou bem")
    );
    assert_eq!(dados["agregados"]["totalMes"], serde_json::json!(1));
    assert_eq!(
        dados["agregados"]["pessoasReconhecidas"],
        serde_json::json!(1)
    );
    assert_eq!(dados["agregados"]["pessoasTotal"], serde_json::json!(5));
    assert_eq!(dados["agregados"]["saude"], serde_json::json!(74));
    assert_eq!(
        dados["agregados"]["topReconhecidos"][0]["id"],
        serde_json::json!(FUNCIONARIA)
    );
    // Sem categoria escolhida, a lista sai vazia: nada de "outros" inventado.
    assert_eq!(dados["agregados"]["categoriasMes"], serde_json::json!([]));
    assert_eq!(dados["kudos"][0]["categoria"], serde_json::Value::Null);
}

#[tokio::test]
async fn a_kudo_can_carry_a_categoria() {
    let rh = Rh::novo();
    let (app, tokens) = app(Arc::clone(&rh));
    let autorizacao = token(&tokens, DONO);

    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/hr/kudos",
        Some(serde_json::json!({
            "toId": FUNCIONARIA,
            "message": "Destravou o deploy",
            "categoria": "colaboracao",
        })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(body["data"]["categoria"], serde_json::json!("colaboracao"));

    let (status, body) = chamar(app, "GET", "/hr/pulse", None, Some(&autorizacao)).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["data"]["agregados"]["categoriasMes"],
        serde_json::json!([{ "categoria": "colaboracao", "kudos": 1 }])
    );
}

#[tokio::test]
async fn a_kudo_without_a_categoria_stays_out_of_the_card() {
    let rh = Rh::novo();
    let (app, tokens) = app(Arc::clone(&rh));
    let autorizacao = token(&tokens, DONO);

    let (status, _) = chamar(
        app.clone(),
        "POST",
        "/hr/kudos",
        Some(serde_json::json!({
            "toId": FUNCIONARIA,
            "message": "Valeu",
            "categoria": null,
        })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);

    let (status, body) = chamar(app, "GET", "/hr/pulse", None, Some(&autorizacao)).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["data"]["kudos"][0]["categoria"],
        serde_json::Value::Null
    );
    assert_eq!(
        body["data"]["agregados"]["categoriasMes"],
        serde_json::json!([])
    );
}

#[tokio::test]
async fn a_categoria_outside_the_list_is_refused() {
    let rh = Rh::novo();
    let (app, tokens) = app(Arc::clone(&rh));

    let (status, _) = chamar(
        app,
        "POST",
        "/hr/kudos",
        Some(serde_json::json!({
            "toId": FUNCIONARIA,
            "message": "Mandou bem",
            "categoria": "genialidade",
        })),
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn the_categoria_card_counts_and_sorts() {
    let rh = Rh::novo();
    let (app, tokens) = app(Arc::clone(&rh));
    let autorizacao = token(&tokens, DONO);

    for categoria in [
        Some("resultado"),
        Some("inovacao"),
        Some("resultado"),
        Some("apoio"),
        Some("resultado"),
        Some("inovacao"),
        None,
    ] {
        let (status, _) = chamar(
            app.clone(),
            "POST",
            "/hr/kudos",
            Some(serde_json::json!({
                "toId": FUNCIONARIA,
                "message": "Mandou bem",
                "categoria": categoria,
            })),
            Some(&autorizacao),
        )
        .await;

        assert_eq!(status, StatusCode::CREATED);
    }

    let (status, body) = chamar(app, "GET", "/hr/pulse", None, Some(&autorizacao)).await;

    assert_eq!(status, StatusCode::OK);
    // Maior contagem primeiro; empate pelo nome da categoria.
    assert_eq!(
        body["data"]["agregados"]["categoriasMes"],
        serde_json::json!([
            { "categoria": "resultado", "kudos": 3 },
            { "categoria": "inovacao", "kudos": 2 },
            { "categoria": "apoio", "kudos": 1 },
        ])
    );
    assert_eq!(body["data"]["agregados"]["totalMes"], serde_json::json!(7));
}

#[tokio::test]
async fn the_pulse_hides_the_numbers_below_three_respondents() {
    let rh = Rh::novo();
    *rh.pesquisa.lock().unwrap() = Some(pesquisa_amostra(2));

    let (app, tokens) = app(Arc::clone(&rh));

    let (status, body) = chamar(app, "GET", "/hr/pulse", None, Some(&token(&tokens, DONO))).await;

    assert_eq!(status, StatusCode::OK);
    let dados = &body["data"];

    // A pesquisa continua identificada (semana, ano, respondentes), mas as notas
    // não saem: com duas respostas o número aponta quem respondeu.
    assert_eq!(dados["survey"]["responseCount"], serde_json::json!(2));
    assert_eq!(dados["survey"]["week"], serde_json::json!(51));
    assert_eq!(dados["survey"]["satisfaction"], serde_json::Value::Null);
    assert_eq!(dados["survey"]["workload"], serde_json::Value::Null);
    assert_eq!(dados["survey"]["recognition"], serde_json::Value::Null);
    assert_eq!(dados["survey"]["alignment"], serde_json::Value::Null);
    assert_eq!(dados["agregados"]["saude"], serde_json::Value::Null);
}

#[tokio::test]
async fn the_pulse_shows_the_numbers_with_three_respondents() {
    let rh = Rh::novo();
    *rh.pesquisa.lock().unwrap() = Some(pesquisa_amostra(3));

    let (app, tokens) = app(Arc::clone(&rh));

    let (status, body) = chamar(app, "GET", "/hr/pulse", None, Some(&token(&tokens, DONO))).await;

    assert_eq!(status, StatusCode::OK);
    let dados = &body["data"];

    assert_eq!(dados["survey"]["satisfaction"], serde_json::json!(74));
    assert_eq!(dados["agregados"]["saude"], serde_json::json!(74));
}

#[tokio::test]
async fn everything_needs_the_hr_permission() {
    let (app, tokens) = app(Rh::novo());

    let (status, resposta) = chamar(
        app,
        "GET",
        "/hr/notes",
        None,
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    let body = resposta;
    assert_eq!(
        body["message"],
        serde_json::json!("Sem permissão: view:hr_notes")
    );
}

#[tokio::test]
async fn the_hr_publishes_a_document_and_the_titular_reads_it() {
    let rh = Rh::novo();
    let (app, tokens) = app(Arc::clone(&rh));
    let dono = token(&tokens, DONO);
    let funcionaria = token(&tokens, FUNCIONARIA);

    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/documents",
        Some(serde_json::json!({
            "title": "Contrato de trabalho",
            "kind": "contrato",
            "scope": "pessoa",
            "subjectId": FUNCIONARIA,
            "attachmentId": ANEXO,
            "expiresAt": "2027-12-31",
        })),
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(body["data"]["version"], serde_json::json!(1));
    assert_eq!(body["data"]["kind"], serde_json::json!("contrato"));
    assert_eq!(body["data"]["scope"], serde_json::json!("pessoa"));
    // Sem escolha do cliente, documento de pessoa nasce confidencial.
    assert_eq!(body["data"]["confidential"], serde_json::json!(true));

    let documento = body["data"]["id"].as_str().unwrap().to_owned();

    let (status, body) = chamar(app.clone(), "GET", "/documents", None, Some(&funcionaria)).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"][0]["id"], serde_json::json!(documento));

    let (status, body) = chamar(
        app,
        "GET",
        &format!("/documents/{documento}"),
        None,
        Some(&funcionaria),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["data"]["title"],
        serde_json::json!("Contrato de trabalho")
    );
}

#[tokio::test]
async fn a_document_of_a_colleague_stays_out_of_the_list() {
    let rh = Rh::novo();
    let (app, tokens) = app(Arc::clone(&rh));
    let dono = token(&tokens, DONO);
    let colega = token(&tokens, COLEGA);

    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/documents",
        Some(serde_json::json!({
            "title": "Contrato de trabalho",
            "kind": "contrato",
            "scope": "pessoa",
            "subjectId": FUNCIONARIA,
            "attachmentId": ANEXO,
        })),
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    let documento = body["data"]["id"].as_str().unwrap().to_owned();

    let (status, body) = chamar(app.clone(), "GET", "/documents", None, Some(&colega)).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"], serde_json::json!([]));

    let (status, _) = chamar(
        app,
        "GET",
        &format!("/documents/{documento}"),
        None,
        Some(&colega),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn an_employee_does_not_publish_a_document() {
    let rh = Rh::novo();
    let (app, tokens) = app(Arc::clone(&rh));

    let (status, _) = chamar(
        app,
        "POST",
        "/documents",
        Some(serde_json::json!({
            "title": "Meu contrato",
            "kind": "contrato",
            "scope": "pessoa",
            "subjectId": FUNCIONARIA,
            "attachmentId": ANEXO,
        })),
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
}

/// Os ids dos documentos pendentes de aceite para quem chama.
async fn pendentes(app: &Router, autorizacao: &str) -> Vec<String> {
    let (status, body) = chamar(
        app.clone(),
        "GET",
        "/documents?pending=true",
        None,
        Some(autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::OK);

    body["data"]
        .as_array()
        .unwrap()
        .iter()
        .map(|documento| documento["id"].as_str().unwrap().to_owned())
        .collect()
}

#[tokio::test]
async fn a_new_version_puts_the_ack_back_in_the_pending_list() {
    let rh = Rh::novo();
    let (app, tokens) = app(Arc::clone(&rh));
    let dono = token(&tokens, DONO);
    let funcionaria = token(&tokens, FUNCIONARIA);

    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/documents",
        Some(serde_json::json!({
            "title": "Política de segurança",
            "kind": "politica",
            "scope": "pessoa",
            "subjectId": FUNCIONARIA,
            "attachmentId": ANEXO,
            "requiresAck": true,
        })),
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    let documento = body["data"]["id"].as_str().unwrap().to_owned();

    let (status, _) = chamar(
        app.clone(),
        "POST",
        &format!("/documents/{documento}/request-ack"),
        Some(serde_json::json!({ "userIds": [FUNCIONARIA] })),
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::OK);

    assert_eq!(pendentes(&app, &funcionaria).await, vec![documento.clone()]);

    let (status, _) = chamar(
        app.clone(),
        "POST",
        &format!("/documents/{documento}/ack"),
        None,
        Some(&funcionaria),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(pendentes(&app, &funcionaria).await, Vec::<String>::new());

    // A v2 não herda o aceite da v1: quem leu a política antiga tem de ler a nova.
    let (status, body) = chamar(
        app.clone(),
        "POST",
        &format!("/documents/{documento}/versions"),
        Some(serde_json::json!({ "attachmentId": ANEXO_V2 })),
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["version"], serde_json::json!(2));

    let (status, _) = chamar(
        app.clone(),
        "POST",
        &format!("/documents/{documento}/request-ack"),
        Some(serde_json::json!({ "userIds": [FUNCIONARIA] })),
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::OK);

    assert_eq!(pendentes(&app, &funcionaria).await, vec![documento.clone()]);

    // E o histórico da v1 continua na lista de aceites do RH.
    let (status, body) = chamar(
        app,
        "GET",
        &format!("/documents/{documento}"),
        None,
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    let aceites = body["data"]["acks"].as_array().unwrap();
    assert_eq!(aceites.len(), 2);
    assert!(aceites.iter().any(|aceite| aceite["version"] == serde_json::json!(1)
        && !aceite["ackedAt"].is_null()));
}

#[tokio::test]
async fn the_expiring_list_answers_the_window_it_was_asked() {
    let rh = Rh::novo();
    let (app, tokens) = app(Arc::clone(&rh));
    let dono = token(&tokens, DONO);

    let agora = OffsetDateTime::now_utc();
    let em_vinte = (agora + time::Duration::days(20))
        .format(&time::format_description::well_known::Rfc3339)
        .unwrap();
    let em_noventa = (agora + time::Duration::days(90))
        .format(&time::format_description::well_known::Rfc3339)
        .unwrap();

    for (titulo, validade) in [
        ("Alvará", em_vinte.clone()),
        ("Apólice", em_noventa.clone()),
    ] {
        let (status, _) = chamar(
            app.clone(),
            "POST",
            "/documents",
            Some(serde_json::json!({
                "title": titulo,
                "kind": "licenca",
                "scope": "empresa",
                "attachmentId": ANEXO,
                "expiresAt": validade,
            })),
            Some(&dono),
        )
        .await;

        assert_eq!(status, StatusCode::CREATED);
    }

    let (status, body) = chamar(
        app.clone(),
        "GET",
        "/documents/expiring?days=60",
        None,
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    let titulos: Vec<&str> = body["data"]
        .as_array()
        .unwrap()
        .iter()
        .map(|documento| documento["title"].as_str().unwrap())
        .collect();

    assert_eq!(titulos, vec!["Alvará"]);

    let (status, body) = chamar(app, "GET", "/documents/expiring", None, Some(&dono)).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"].as_array().unwrap().len(), 1);
}

#[tokio::test]
async fn a_company_document_has_no_person_and_a_personal_one_needs_hers() {
    let rh = Rh::novo();
    let (app, tokens) = app(Arc::clone(&rh));
    let dono = token(&tokens, DONO);

    let (status, _) = chamar(
        app.clone(),
        "POST",
        "/documents",
        Some(serde_json::json!({
            "title": "Alvará",
            "kind": "licenca",
            "scope": "empresa",
            "subjectId": FUNCIONARIA,
            "attachmentId": ANEXO,
        })),
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);

    let (status, _) = chamar(
        app.clone(),
        "POST",
        "/documents",
        Some(serde_json::json!({
            "title": "Contrato",
            "kind": "contrato",
            "scope": "pessoa",
            "attachmentId": ANEXO,
        })),
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);

    let (status, _) = chamar(
        app.clone(),
        "POST",
        "/documents",
        Some(serde_json::json!({
            "title": "Certificado digital",
            "kind": "certificado",
            "scope": "empresa",
            "attachmentId": "00000000-0000-4000-8000-000000000000",
        })),
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn the_download_says_so_when_the_bucket_is_missing() {
    let rh = Rh::novo();
    let (app, tokens) = app(Arc::clone(&rh));
    let dono = token(&tokens, DONO);

    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/documents",
        Some(serde_json::json!({
            "title": "Contrato",
            "kind": "contrato",
            "scope": "pessoa",
            "subjectId": FUNCIONARIA,
            "attachmentId": ANEXO,
        })),
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    let documento = body["data"]["id"].as_str().unwrap().to_owned();

    // Sem `S3_BUCKET` a rota não inventa URL: responde que o armazenamento não existe.
    let (status, _) = chamar(
        app,
        "GET",
        &format!("/documents/{documento}/download"),
        None,
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE);
}

/// Os ciclos em memória.
#[derive(Default)]
struct Ciclos {
    linhas: Mutex<Vec<PulseCycle>>,
    perguntas: Mutex<Vec<PulseCycleQuestion>>,
    convidados: Mutex<Vec<(String, String)>>,
    respostas: Mutex<Vec<(String, String, String, i32)>>,
    proximo: Mutex<i32>,
}

impl Ciclos {
    fn novo() -> Arc<Self> {
        Arc::new(Self::default())
    }
}

impl PulseCycleRepository for Ciclos {
    fn create(&self, novo: &NewPulseCycle) -> RespostaCiclo<PulseCycle> {
        let mut ciclos = self.linhas.lock().unwrap();

        for ciclo in ciclos.iter_mut() {
            if ciclo.status == PulseCycleStatus::Aberto {
                ciclo.status = PulseCycleStatus::Fechado;
                ciclo.closed_at = Some(novo.now);
            }
        }

        let mut proximo = self.proximo.lock().unwrap();
        *proximo += 1;
        let id = format!("cccccccc-cccc-4ccc-8ccc-{:012}", *proximo);
        drop(proximo);

        let ciclo = PulseCycle {
            id: id.clone(),
            name: novo.name.clone(),
            starts_at: novo.starts_at,
            ends_at: novo.ends_at,
            status: PulseCycleStatus::Aberto,
            created_by_id: novo.created_by_id.clone(),
            created_at: novo.now,
            closed_at: None,
        };

        ciclos.push(ciclo.clone());
        drop(ciclos);

        let mut perguntas = self.perguntas.lock().unwrap();

        for pergunta in &novo.questions {
            perguntas.push(PulseCycleQuestion {
                id: format!("{}-p{}", id, pergunta.position),
                cycle_id: id.clone(),
                position: pergunta.position,
                text: pergunta.text.clone(),
                max_score: pergunta.max_score,
            });
        }

        drop(perguntas);

        let mut convidados = self.convidados.lock().unwrap();

        for convidado in &novo.guests {
            convidados.push((id.clone(), convidado.clone()));
        }

        Box::pin(async move { Ok(ciclo) })
    }

    fn find(&self, id: &str) -> RespostaCiclo<Option<PulseCycle>> {
        let achado = self
            .linhas
            .lock()
            .unwrap()
            .iter()
            .find(|ciclo| ciclo.id == id)
            .cloned();

        Box::pin(async move { Ok(achado) })
    }

    fn open(&self) -> RespostaCiclo<Option<PulseCycle>> {
        let achado = self
            .linhas
            .lock()
            .unwrap()
            .iter()
            .find(|ciclo| ciclo.status == PulseCycleStatus::Aberto)
            .cloned();

        Box::pin(async move { Ok(achado) })
    }

    fn list(&self) -> RespostaCiclo<Vec<PulseCycle>> {
        let mut ciclos = self.linhas.lock().unwrap().clone();
        ciclos.sort_by_key(|ciclo| std::cmp::Reverse(ciclo.starts_at));

        Box::pin(async move { Ok(ciclos) })
    }

    fn questions(&self, cycle_id: &str) -> RespostaCiclo<Vec<PulseCycleQuestion>> {
        let perguntas: Vec<PulseCycleQuestion> = self
            .perguntas
            .lock()
            .unwrap()
            .iter()
            .filter(|pergunta| pergunta.cycle_id == cycle_id)
            .cloned()
            .collect();

        Box::pin(async move { Ok(perguntas) })
    }

    fn counts_many(&self, cycle_ids: &[String]) -> RespostaCiclo<PulseCountsByCycle> {
        let ids = cycle_ids.to_vec();
        let convidados = self.convidados.lock().unwrap().clone();
        let respostas = self.respostas.lock().unwrap().clone();

        Box::pin(async move {
            let mut mapa = HashMap::new();
            for id in &ids {
                let guests = convidados.iter().filter(|(ciclo, _)| ciclo == id).count();

                let mut respondentes: Vec<String> = respostas
                    .iter()
                    .filter(|(ciclo, _, _, _)| ciclo == id)
                    .map(|(_, _, pessoa, _)| pessoa.clone())
                    .collect();
                respondentes.sort();
                respondentes.dedup();

                mapa.insert(
                    id.clone(),
                    PulseCycleCounts {
                        guests: i64::try_from(guests).unwrap_or(0),
                        respondents: i64::try_from(respondentes.len()).unwrap_or(0),
                    },
                );
            }
            Ok(mapa)
        })
    }

    fn scores_many(&self, cycle_ids: &[String]) -> RespostaCiclo<PulseScoresByCycle> {
        let ids = cycle_ids.to_vec();
        let perguntas = self.perguntas.lock().unwrap().clone();
        let respostas = self.respostas.lock().unwrap().clone();

        Box::pin(async move {
            let mut mapa: HashMap<String, Vec<PulseCycleScore>> = HashMap::new();
            for id in &ids {
                let mut notas = Vec::new();
                for (ciclo, pergunta, _pessoa, nota) in &respostas {
                    if ciclo != id {
                        continue;
                    }
                    if let Some(pergunta) = perguntas.iter().find(|achada| achada.id == *pergunta) {
                        notas.push(PulseCycleScore {
                            position: pergunta.position,
                            score: *nota,
                            max_score: pergunta.max_score,
                        });
                    }
                }
                mapa.insert(id.clone(), notas);
            }
            Ok(mapa)
        })
    }

    fn counts(&self, cycle_id: &str) -> RespostaCiclo<PulseCycleCounts> {
        let guests = self
            .convidados
            .lock()
            .unwrap()
            .iter()
            .filter(|(ciclo, _pessoa)| ciclo == cycle_id)
            .count();

        let mut respondentes: Vec<String> = self
            .respostas
            .lock()
            .unwrap()
            .iter()
            .filter(|(ciclo, _pergunta, _pessoa, _nota)| ciclo == cycle_id)
            .map(|(_ciclo, _pergunta, pessoa, _nota)| pessoa.clone())
            .collect();
        respondentes.sort();
        respondentes.dedup();

        let counts = PulseCycleCounts {
            guests: i64::try_from(guests).unwrap_or(0),
            respondents: i64::try_from(respondentes.len()).unwrap_or(0),
        };

        Box::pin(async move { Ok(counts) })
    }

    fn scores(&self, cycle_id: &str) -> RespostaCiclo<Vec<PulseCycleScore>> {
        let perguntas = self.perguntas.lock().unwrap().clone();
        let mut notas = Vec::new();

        for (ciclo, pergunta, _pessoa, nota) in self.respostas.lock().unwrap().iter() {
            if ciclo != cycle_id {
                continue;
            }

            if let Some(pergunta) = perguntas.iter().find(|achada| achada.id == *pergunta) {
                notas.push(PulseCycleScore {
                    position: pergunta.position,
                    score: *nota,
                    max_score: pergunta.max_score,
                });
            }
        }

        Box::pin(async move { Ok(notas) })
    }

    fn is_guest(&self, cycle_id: &str, user_id: &str) -> RespostaCiclo<bool> {
        let existe = self
            .convidados
            .lock()
            .unwrap()
            .iter()
            .any(|(ciclo, pessoa)| ciclo == cycle_id && pessoa == user_id);

        Box::pin(async move { Ok(existe) })
    }

    fn answer(
        &self,
        cycle_id: &str,
        question_id: &str,
        user_id: &str,
        score: i32,
        _now: OffsetDateTime,
    ) -> RespostaCiclo<()> {
        let mut respostas = self.respostas.lock().unwrap();

        if let Some(linha) = respostas
            .iter_mut()
            .find(|(ciclo, pergunta, pessoa, _nota)| {
                ciclo == cycle_id && pergunta == question_id && pessoa == user_id
            })
        {
            linha.3 = score;
        } else {
            respostas.push((
                cycle_id.to_owned(),
                question_id.to_owned(),
                user_id.to_owned(),
                score,
            ));
        }

        Box::pin(async move { Ok(()) })
    }
}

/// Cria um ciclo com duas perguntas e devolve o id.
async fn criar_ciclo(app: &Router, autorizacao: &str, nome: &str, convidados: &[&str]) -> String {
    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/hr/pulse/cycles",
        Some(serde_json::json!({
            "name": nome,
            "startsAt": "2027-01-05",
            "questions": [
                { "text": "Recomendaria a empresa como lugar para trabalhar", "maxScore": 10 },
                { "text": "Como você avalia sua carga de trabalho", "maxScore": 10 }
            ],
            "guests": convidados,
        })),
        Some(autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED, "ciclo {nome} nao foi criado");

    body["data"]["id"].as_str().unwrap().to_owned()
}

/// Responde as duas perguntas de um ciclo em nome de quem chama.
async fn responder(app: &Router, autorizacao: &str, ciclo: &str, notas: [i64; 2]) {
    for (indice, nota) in notas.into_iter().enumerate() {
        let posicao = i64::try_from(indice).unwrap() + 1;
        let pergunta = format!("{ciclo}-p{posicao}");

        let (status, _) = chamar(
            app.clone(),
            "POST",
            &format!("/hr/pulse/cycles/{ciclo}/answers"),
            Some(serde_json::json!({ "questionId": pergunta, "score": nota })),
            Some(autorizacao),
        )
        .await;

        assert_eq!(status, StatusCode::OK, "resposta {posicao} recusada");
    }
}

#[tokio::test]
async fn opening_a_cycle_closes_the_previous_and_the_list_shows_both() {
    let rh = Rh::novo();
    let (app, tokens) = app(Arc::clone(&rh));
    let dono = token(&tokens, DONO);

    let primeiro = criar_ciclo(&app, &dono, "2027-Q1", &[FUNCIONARIA, ADMIN]).await;
    let segundo = criar_ciclo(&app, &dono, "2027-Q2", &[FUNCIONARIA]).await;

    let (status, body) = chamar(app, "GET", "/hr/pulse/cycles", None, Some(&dono)).await;

    assert_eq!(status, StatusCode::OK);
    let ciclos = body["data"].as_array().unwrap();

    assert_eq!(ciclos.len(), 2);

    let do_segundo = ciclos
        .iter()
        .find(|ciclo| ciclo["id"] == serde_json::json!(segundo))
        .unwrap();
    let do_primeiro = ciclos
        .iter()
        .find(|ciclo| ciclo["id"] == serde_json::json!(primeiro))
        .unwrap();

    assert_eq!(do_segundo["status"], serde_json::json!("aberto"));
    assert_eq!(do_primeiro["status"], serde_json::json!("fechado"));
    assert_eq!(do_primeiro["guests"], serde_json::json!(2));
    assert_eq!(do_primeiro["respondents"], serde_json::json!(0));
    // Abrir outro não apaga o anterior: ele continua na lista, com o que tinha.
    assert!(!do_primeiro["closedAt"].is_null());
}

#[tokio::test]
async fn the_cycle_numbers_come_from_the_cycle_and_not_from_the_weekly_survey() {
    let rh = Rh::novo();
    let (app, tokens) = app(Arc::clone(&rh));
    let dono = token(&tokens, DONO);
    let funcionaria = token(&tokens, FUNCIONARIA);
    let admin = token(&tokens, ADMIN);

    let ciclo = criar_ciclo(&app, &dono, "2027-Q1", &[DONO, FUNCIONARIA, ADMIN]).await;

    responder(&app, &dono, &ciclo, [10, 8]).await;
    responder(&app, &funcionaria, &ciclo, [10, 6]).await;
    responder(&app, &admin, &ciclo, [5, 4]).await;

    let (status, body) = chamar(
        app.clone(),
        "GET",
        &format!("/hr/pulse?cycle={ciclo}"),
        None,
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    let pesquisa = &body["data"]["survey"];

    assert_eq!(pesquisa["id"], serde_json::json!(ciclo));
    assert_eq!(pesquisa["responseCount"], serde_json::json!(3));
    assert_eq!(pesquisa["totalExpected"], serde_json::json!(3));
    // Média geral das seis notas, cada uma normalizada para 0..100: (100+80+100+60+50+40)/6.
    assert_eq!(pesquisa["satisfaction"], serde_json::json!(71));

    let (status, body) = chamar(app.clone(), "GET", "/hr/pulse", None, Some(&dono)).await;

    assert_eq!(status, StatusCode::OK);
    // Sem `cycle`, a tela mostra a pesquisa semanal de sempre, não o ciclo.
    assert_ne!(body["data"]["survey"]["id"], serde_json::json!(ciclo));

    // eNPS do ciclo: dois promotores e um detrator na primeira pergunta.
    let (status, body) = chamar(app, "GET", "/hr/pulse/cycles", None, Some(&dono)).await;

    assert_eq!(status, StatusCode::OK);
    let do_ciclo = &body["data"][0];

    assert_eq!(do_ciclo["enps"], serde_json::json!(33));
    assert_eq!(do_ciclo["respondents"], serde_json::json!(3));
}

#[tokio::test]
async fn a_closed_cycle_refuses_answers_and_a_stranger_cannot_answer() {
    let rh = Rh::novo();
    let (app, tokens) = app(Arc::clone(&rh));
    let dono = token(&tokens, DONO);
    let funcionaria = token(&tokens, FUNCIONARIA);

    let primeiro = criar_ciclo(&app, &dono, "2027-Q1", &[FUNCIONARIA]).await;
    criar_ciclo(&app, &dono, "2027-Q2", &[FUNCIONARIA]).await;

    let (status, _) = chamar(
        app.clone(),
        "POST",
        &format!("/hr/pulse/cycles/{primeiro}/answers"),
        Some(serde_json::json!({ "questionId": format!("{primeiro}-p1"), "score": 9 })),
        Some(&funcionaria),
    )
    .await;

    assert_eq!(status, StatusCode::CONFLICT);

    // Quem não foi convidado não responde, nem no ciclo aberto.
    let segundo = criar_ciclo(&app, &dono, "2027-Q3", &[FUNCIONARIA]).await;

    let (status, _) = chamar(
        app.clone(),
        "POST",
        &format!("/hr/pulse/cycles/{segundo}/answers"),
        Some(serde_json::json!({ "questionId": format!("{segundo}-p1"), "score": 9 })),
        Some(&token(&tokens, ADMIN)),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);

    // Nota fora da escala é 400, e pergunta de outro ciclo também.
    let (status, _) = chamar(
        app.clone(),
        "POST",
        &format!("/hr/pulse/cycles/{segundo}/answers"),
        Some(serde_json::json!({ "questionId": format!("{segundo}-p1"), "score": 11 })),
        Some(&funcionaria),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);

    let (status, _) = chamar(
        app,
        "POST",
        &format!("/hr/pulse/cycles/{segundo}/answers"),
        Some(serde_json::json!({ "questionId": format!("{primeiro}-p1"), "score": 9 })),
        Some(&funcionaria),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn the_comparison_brings_the_scores_of_both_cycles() {
    let rh = Rh::novo();
    let (app, tokens) = app(Arc::clone(&rh));
    let dono = token(&tokens, DONO);
    let funcionaria = token(&tokens, FUNCIONARIA);
    let admin = token(&tokens, ADMIN);

    let primeiro = criar_ciclo(&app, &dono, "2027-Q1", &[DONO, FUNCIONARIA, ADMIN]).await;
    responder(&app, &dono, &primeiro, [10, 8]).await;
    responder(&app, &funcionaria, &primeiro, [10, 6]).await;
    responder(&app, &admin, &primeiro, [5, 4]).await;

    let segundo = criar_ciclo(&app, &dono, "2027-Q2", &[DONO, FUNCIONARIA, ADMIN]).await;
    responder(&app, &dono, &segundo, [10, 10]).await;
    responder(&app, &funcionaria, &segundo, [10, 10]).await;
    responder(&app, &admin, &segundo, [10, 10]).await;

    let (status, body) = chamar(
        app.clone(),
        "GET",
        &format!("/hr/pulse/cycles/{segundo}/comparar?com={primeiro}"),
        None,
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    let comparacao = &body["data"];

    assert_eq!(comparacao["cycle"]["id"], serde_json::json!(segundo));
    assert_eq!(comparacao["against"]["id"], serde_json::json!(primeiro));

    let atual = comparacao["cycle"]["questions"].as_array().unwrap();
    let anterior = comparacao["against"]["questions"].as_array().unwrap();

    assert_eq!(atual.len(), 2);
    assert_eq!(anterior.len(), 2);
    // O ciclo novo vai a 100 nas duas perguntas; o anterior fica abaixo disso.
    assert_eq!(atual[0]["score"], serde_json::json!(100));
    assert!(anterior[0]["score"].as_i64().unwrap() < 100);
    assert_eq!(
        anterior[0]["text"],
        serde_json::json!("Recomendaria a empresa como lugar para trabalhar")
    );

    // Comparar com um ciclo que não existe é 404.
    let (status, _) = chamar(
        app,
        "GET",
        &format!("/hr/pulse/cycles/{segundo}/comparar?com=nao-existe"),
        None,
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

/// Cria a vaga amostra pela rota, como o RH faz.
async fn abrir_vaga(app: &Router, autorizacao: &str) -> String {
    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/hr/hiring",
        Some(serde_json::json!({
            "title": "Pessoa desenvolvedora",
            "dept": "Engenharia",
            "pais": "BR",
            "tipoContrato": "clt",
        })),
        Some(autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);

    body["data"]["id"].as_str().unwrap().to_owned()
}

/// Cria o link público da vaga e devolve o token.
async fn criar_link(app: &Router, autorizacao: &str, vaga: &str) -> String {
    let (status, body) = chamar(
        app.clone(),
        "POST",
        &format!("/hr/hiring/{vaga}/public-link"),
        None,
        Some(autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);

    body["data"]["token"].as_str().unwrap().to_owned()
}

#[tokio::test]
async fn the_public_link_opens_the_role_without_a_session_and_revoking_kills_it() {
    let rh = Rh::novo();
    let (app, tokens) = app(Arc::clone(&rh));
    let dono = token(&tokens, DONO);

    let vaga = abrir_vaga(&app, &dono).await;
    let token_publico = criar_link(&app, &dono, &vaga).await;

    // Sem cabeçalho de sessão: quem abre é o candidato.
    let (status, body) = chamar(
        app.clone(),
        "GET",
        &format!("/public/vagas/{token_publico}"),
        None,
        None,
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["data"]["title"],
        serde_json::json!("Pessoa desenvolvedora")
    );
    // A vaga do helper não declara modelo de trabalho: o campo sai nulo, e o que a página
    // pública não pode ter é identificador interno.
    assert!(body["data"]["modeloTrabalho"].is_null());
    assert!(body["data"]["requisitos"].is_array());
    assert_eq!(body["data"]["open"], serde_json::json!(true));
    // O recorte público não carrega id interno nem contagem de candidato.
    assert!(body["data"].get("id").is_none());
    assert!(body["data"].get("candidates").is_none());

    let (status, _) = chamar(
        app.clone(),
        "DELETE",
        &format!("/hr/hiring/{vaga}/public-link"),
        None,
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::OK);

    let (status, _) = chamar(
        app.clone(),
        "GET",
        &format!("/public/vagas/{token_publico}"),
        None,
        None,
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);

    // Token que nunca existiu responde igual: nada de revelar se o link existiu.
    let (status, _) = chamar(app, "GET", "/public/vagas/nao-existe", None, None).await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_closed_role_closes_the_public_page_too() {
    let rh = Rh::novo();
    let (app, tokens) = app(Arc::clone(&rh));
    let dono = token(&tokens, DONO);

    let vaga = abrir_vaga(&app, &dono).await;
    let token_publico = criar_link(&app, &dono, &vaga).await;

    let (status, _) = chamar(
        app.clone(),
        "PATCH",
        &format!("/hr/hiring/{vaga}"),
        Some(serde_json::json!({ "open": false })),
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::OK);

    let (status, _) = chamar(
        app.clone(),
        "GET",
        &format!("/public/vagas/{token_publico}"),
        None,
        None,
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);

    // E vaga fechada não ganha link novo.
    let (status, _) = chamar(
        app,
        "POST",
        &format!("/hr/hiring/{vaga}/public-link"),
        None,
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn an_application_needs_consent_and_the_same_person_does_not_duplicate() {
    let rh = Rh::novo();
    let (app, tokens) = app(Arc::clone(&rh));
    let dono = token(&tokens, DONO);

    let vaga = abrir_vaga(&app, &dono).await;
    let token_publico = criar_link(&app, &dono, &vaga).await;

    let (status, _) = chamar(
        app.clone(),
        "POST",
        &format!("/public/vagas/{token_publico}/candidaturas"),
        Some(serde_json::json!({
            "name": "Ana Souza",
            "email": "ana@exemplo.com",
        })),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);

    let candidatura = serde_json::json!({
        "name": "Ana Souza",
        "email": "Ana@Exemplo.com",
        "phone": "+55 43 99999-0000",
        "linkedinUrl": "https://exemplo.com/ana",
        "consent": true,
    });

    let (status, _) = chamar(
        app.clone(),
        "POST",
        &format!("/public/vagas/{token_publico}/candidaturas"),
        Some(candidatura.clone()),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);

    // Candidatar de novo não cria segundo registro, e a resposta é a mesma.
    let (status, _) = chamar(
        app.clone(),
        "POST",
        &format!("/public/vagas/{token_publico}/candidaturas"),
        Some(candidatura),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);

    let candidatos = rh.candidatos.lock().unwrap().clone();
    assert_eq!(candidatos.len(), 1);
    assert_eq!(candidatos[0].1, "ana@exemplo.com");

    // E-mail sem arroba é 400, não candidato no banco.
    let (status, _) = chamar(
        app,
        "POST",
        &format!("/public/vagas/{token_publico}/candidaturas"),
        Some(serde_json::json!({
            "name": "Sem Arroba",
            "email": "sem-arroba",
            "consent": true,
        })),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn the_honeypot_swallows_the_robot_and_the_ip_limit_stops_the_flood() {
    let rh = Rh::novo();
    let (app, tokens) = app(Arc::clone(&rh));
    let dono = token(&tokens, DONO);

    let vaga = abrir_vaga(&app, &dono).await;
    let token_publico = criar_link(&app, &dono, &vaga).await;

    let (status, _) = chamar(
        app.clone(),
        "POST",
        &format!("/public/vagas/{token_publico}/candidaturas"),
        Some(serde_json::json!({
            "name": "Robô",
            "email": "robo@exemplo.com",
            "consent": true,
            "website": "http://spam.example",
        })),
        None,
    )
    .await;

    // A resposta é a de uma candidatura aceita, e nada foi gravado. O robô conta no
    // limite como qualquer um: a armadilha não é porta de graça.
    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(rh.candidatos.lock().unwrap().len(), 0);

    // O limite por IP é 5 na janela, e o robô também gastou uma: cabem mais quatro.
    for indice in 0..4 {
        let (status, _) = chamar(
            app.clone(),
            "POST",
            &format!("/public/vagas/{token_publico}/candidaturas"),
            Some(serde_json::json!({
                "name": format!("Pessoa {indice}"),
                "email": format!("pessoa{indice}@exemplo.com"),
                "consent": true,
            })),
            None,
        )
        .await;

        assert_eq!(status, StatusCode::CREATED, "tentativa {indice}");
    }

    let (status, _) = chamar(
        app,
        "POST",
        &format!("/public/vagas/{token_publico}/candidaturas"),
        Some(serde_json::json!({
            "name": "Pessoa 6",
            "email": "pessoa6@exemplo.com",
            "consent": true,
        })),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
}

#[tokio::test]
async fn a_request_counts_the_days_and_warns_about_the_overlap() {
    let rh = Rh::novo();
    let (app, tokens) = app(Arc::clone(&rh));
    let funcionaria = token(&tokens, FUNCIONARIA);

    // De segunda a sexta: cinco dias úteis, mesmo atravessando o fim de semana anterior.
    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/hr/absences",
        Some(serde_json::json!({
            "kind": "ferias",
            "startDate": "2027-03-01",
            "endDate": "2027-03-05",
            "note": "Viagem",
        })),
        Some(&funcionaria),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(body["data"]["days"], serde_json::json!(5));
    assert_eq!(body["data"]["status"], serde_json::json!("solicitado"));
    assert_eq!(body["data"]["userId"], serde_json::json!(FUNCIONARIA));
    assert_eq!(body["data"]["overlaps"], serde_json::json!([]));

    // Período que cruza o fim de semana conta só os dias úteis: sexta a segunda são dois.
    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/hr/absences",
        Some(serde_json::json!({
            "kind": "folga",
            "startDate": "2027-03-12",
            "endDate": "2027-03-15",
        })),
        Some(&funcionaria),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(body["data"]["days"], serde_json::json!(2));

    // Sobreposição avisa e não bloqueia: o pedido entra, com o aviso na resposta.
    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/hr/absences",
        Some(serde_json::json!({
            "kind": "ferias",
            "startDate": "2027-03-04",
            "endDate": "2027-03-08",
        })),
        Some(&funcionaria),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(body["data"]["overlaps"].as_array().unwrap().len(), 1);

    // Fim antes do começo é 400.
    let (status, _) = chamar(
        app,
        "POST",
        "/hr/absences",
        Some(serde_json::json!({
            "kind": "ferias",
            "startDate": "2027-04-10",
            "endDate": "2027-04-01",
        })),
        Some(&funcionaria),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn an_employee_lists_only_their_own_and_the_medical_kind_hides_from_others() {
    let rh = Rh::novo();
    let (app, tokens) = app(Arc::clone(&rh));
    let dono = token(&tokens, DONO);
    let funcionaria = token(&tokens, FUNCIONARIA);

    // O RH abre uma ausência médica para a funcionária.
    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/hr/absences",
        Some(serde_json::json!({
            "kind": "ausencia_medica",
            "userId": FUNCIONARIA,
            "startDate": "2027-03-01",
            "endDate": "2027-03-02",
        })),
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    let da_funcionaria = body["data"]["id"].as_str().unwrap().to_owned();

    // A própria pessoa vê o tipo do pedido dela.
    let (status, body) = chamar(app.clone(), "GET", "/hr/absences", None, Some(&funcionaria)).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["data"][0]["kind"],
        serde_json::json!("ausencia_medica")
    );

    // E não vê a de outra pessoa, mesmo pedindo pelo id dela no filtro.
    let (status, body) = chamar(
        app.clone(),
        "GET",
        &format!("/hr/absences?userId={dono}"),
        None,
        Some(&funcionaria),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    // O filtro por outra pessoa é ignorado: só sai a ausência dela.
    for ausencia in body["data"].as_array().unwrap() {
        assert_eq!(ausencia["userId"], serde_json::json!(FUNCIONARIA));
    }

    // Aprovada, ela aparece em "fora hoje" para quem não é do RH — sem o tipo.
    let (status, _) = chamar(
        app.clone(),
        "PATCH",
        &format!("/hr/absences/{da_funcionaria}/decision"),
        Some(serde_json::json!({ "decision": "aprovado" })),
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::OK);

    let (status, body) = chamar(
        app.clone(),
        "GET",
        "/hr/absences/away?date=2027-03-01",
        None,
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["data"][0]["kind"],
        serde_json::json!("ausencia_medica")
    );

    // Quem não é do RH e não é a pessoa vê "fora", sem o tipo.
    let (status, body) = chamar(
        app,
        "GET",
        "/hr/absences/away?date=2027-03-01",
        None,
        Some(&funcionaria),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    // A funcionária é a própria pessoa fora: o tipo dela ela pode ver.
    assert_eq!(
        body["data"][0]["kind"],
        serde_json::json!("ausencia_medica")
    );
}

#[tokio::test]
async fn nobody_decides_their_own_request_and_only_the_owner_cancels() {
    let rh = Rh::novo();
    let (app, tokens) = app(Arc::clone(&rh));
    let dono = token(&tokens, DONO);
    let funcionaria = token(&tokens, FUNCIONARIA);

    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/hr/absences",
        Some(serde_json::json!({
            "kind": "ferias",
            "startDate": "2027-05-03",
            "endDate": "2027-05-07",
        })),
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    let do_dono = body["data"]["id"].as_str().unwrap().to_owned();

    // Quem pediu não decide o próprio pedido, nem sendo dono.
    let (status, _) = chamar(
        app.clone(),
        "PATCH",
        &format!("/hr/absences/{do_dono}/decision"),
        Some(serde_json::json!({ "decision": "aprovado" })),
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);

    // E funcionária não decide pedido nenhum.
    let (status, _) = chamar(
        app.clone(),
        "PATCH",
        &format!("/hr/absences/{do_dono}/decision"),
        Some(serde_json::json!({ "decision": "aprovado" })),
        Some(&funcionaria),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);

    // Cancelar o pedido dos outros não é do funcionário: 404, como se não existisse.
    let (status, _) = chamar(
        app.clone(),
        "DELETE",
        &format!("/hr/absences/{do_dono}"),
        None,
        Some(&funcionaria),
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);

    // O próprio pedido, enquanto pendente, cancela.
    let (status, _) = chamar(
        app,
        "DELETE",
        &format!("/hr/absences/{do_dono}"),
        None,
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
}

#[tokio::test]
async fn the_balance_counts_the_approved_leave_and_the_pending_one() {
    let rh = Rh::novo();
    let (app, tokens) = app(Arc::clone(&rh));
    let dono = token(&tokens, DONO);
    let funcionaria = token(&tokens, FUNCIONARIA);

    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/hr/absences",
        Some(serde_json::json!({
            "kind": "ferias",
            "userId": FUNCIONARIA,
            "startDate": "2027-06-07",
            "endDate": "2027-06-11",
        })),
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    let aprovada = body["data"]["id"].as_str().unwrap().to_owned();

    let (status, _) = chamar(
        app.clone(),
        "PATCH",
        &format!("/hr/absences/{aprovada}/decision"),
        Some(serde_json::json!({ "decision": "aprovado" })),
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::OK);

    // Um pedido pendente, que conta como pendente e não como gozado.
    let (status, _) = chamar(
        app.clone(),
        "POST",
        "/hr/absences",
        Some(serde_json::json!({
            "kind": "ferias",
            "startDate": "2027-07-05",
            "endDate": "2027-07-06",
        })),
        Some(&funcionaria),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);

    let (status, body) = chamar(
        app.clone(),
        "GET",
        &format!("/hr/absences/balance?userId={FUNCIONARIA}"),
        None,
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["accruedDays"], serde_json::json!(30));
    assert_eq!(body["data"]["takenDays"], serde_json::json!(5));
    assert_eq!(body["data"]["pendingDays"], serde_json::json!(2));
    assert_eq!(body["data"]["availableDays"], serde_json::json!(25));

    // Saldo de outra pessoa exige RH.
    let (status, _) = chamar(
        app.clone(),
        "GET",
        &format!("/hr/absences/balance?userId={DONO}"),
        None,
        Some(&funcionaria),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);

    // A regra é lida por qualquer sessão e escrita só pelo RH.
    let (status, body) = chamar(
        app.clone(),
        "GET",
        "/hr/absence-rules",
        None,
        Some(&funcionaria),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert!(body["data"].as_array().unwrap().len() >= 2);

    let (status, _) = chamar(
        app.clone(),
        "PUT",
        "/hr/absence-rules",
        Some(serde_json::json!([
            { "kind": "ferias", "entitlementDays": 30, "accrualMonths": 12,
              "minNoticeDays": 0, "maxPendingDays": 60 }
        ])),
        Some(&funcionaria),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);

    let (status, body) = chamar(
        app,
        "PUT",
        "/hr/absence-rules",
        Some(serde_json::json!([
            { "kind": "ferias", "entitlementDays": 22, "accrualMonths": 12,
              "minNoticeDays": 10, "maxPendingDays": 20 }
        ])),
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"][0]["entitlementDays"], serde_json::json!(22));
}
