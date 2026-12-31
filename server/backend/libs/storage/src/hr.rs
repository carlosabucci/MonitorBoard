//! RH sobre o Postgres: notas com as duas pessoas, vagas, kudos e a última pesquisa.
//!
//! Cada leitura é uma consulta só. As notas e os kudos trazem as pessoas por `JOIN`,
//! não por consulta depois.

use std::future::Future;
use std::pin::Pin;

use monitorboard_domain::{
    CategoriaDeKudo, HiringPublicLink, HiringRole, HiringRoleChange, HiringStage, HrAudit, HrNote,
    HrNoteView, HrPerson, HrRepository, HrStoreError, KudoDoMes, Kudos, KudosView, NewCandidate,
    NewHiringRole, NewHrNote, PublicOpening, PublicRole, PulseSurvey,
};
use sqlx::{FromRow, PgPool};
use time::{OffsetDateTime, PrimitiveDateTime};

/// As notas, com quem é e quem escreveu.
const NOTAS: &str = r#"SELECT n."id" AS id, n."subjectId" AS subject_id, n."authorId" AS author_id,
        n."title" AS title, n."body" AS body, n."private" AS private,
        n."createdAt" AS created_at, n."updatedAt" AS updated_at,
        s."id" AS subject_name_id, s."name" AS subject_name, s."initials" AS subject_initials,
        a."id" AS author_name_id, a."name" AS author_name
    FROM "HrNote" n
    JOIN "User" s ON s."id" = n."subjectId"
    JOIN "User" a ON a."id" = n."authorId"
    WHERE ($1::text IS NULL OR n."subjectId" = $1)
    ORDER BY n."createdAt" DESC"#;

/// Uma nota pelo id.
const NOTA: &str = r#"SELECT "id" AS id, "subjectId" AS subject_id, "authorId" AS author_id,
        "title" AS title, "body" AS body, "private" AS private,
        "createdAt" AS created_at, "updatedAt" AS updated_at
    FROM "HrNote"
    WHERE "id" = $1"#;

/// As vagas, da mais recente para a mais antiga.
const VAGAS: &str = r#"SELECT "id" AS id, "title" AS title, "dept" AS dept, "stage"::text AS stage,
        (SELECT COUNT(*)::int FROM "Candidate" c WHERE c."hiringRoleId" = "HiringRole"."id") AS candidates, "deadline" AS deadline, "urgency" AS urgency,
        "urgencyColor" AS urgency_color, "open" AS open,
        "linkVaga" AS link_vaga, "pais" AS pais, "regiao" AS regiao,
        "tipoContrato" AS tipo_contrato, "modeloTrabalho" AS modelo_trabalho,
        "cidade" AS cidade, "senioridade" AS senioridade, "requisitos" AS requisitos,
        "remuneracaoMin" AS remuneracao_min, "remuneracaoMax" AS remuneracao_max,
        "moeda" AS moeda, "periodoRemuneracao" AS periodo_remuneracao,
        "createdAt" AS created_at, "updatedAt" AS updated_at
    FROM "HiringRole"
    ORDER BY "createdAt" DESC"#;

/// Uma vaga pelo id.
const VAGA: &str = r#"SELECT "id" AS id, "title" AS title, "dept" AS dept, "stage"::text AS stage,
        (SELECT COUNT(*)::int FROM "Candidate" c WHERE c."hiringRoleId" = "HiringRole"."id") AS candidates, "deadline" AS deadline, "urgency" AS urgency,
        "urgencyColor" AS urgency_color, "open" AS open,
        "linkVaga" AS link_vaga, "pais" AS pais, "regiao" AS regiao,
        "tipoContrato" AS tipo_contrato, "modeloTrabalho" AS modelo_trabalho,
        "cidade" AS cidade, "senioridade" AS senioridade, "requisitos" AS requisitos,
        "remuneracaoMin" AS remuneracao_min, "remuneracaoMax" AS remuneracao_max,
        "moeda" AS moeda, "periodoRemuneracao" AS periodo_remuneracao,
        "createdAt" AS created_at, "updatedAt" AS updated_at
    FROM "HiringRole"
    WHERE "id" = $1"#;

/// Os últimos kudos, com quem deu e quem recebeu.
const KUDOS: &str = r#"SELECT k."id" AS id, k."giverId" AS giver_id, k."toId" AS to_id,
        k."message" AS message, k."categoria"::text AS categoria, k."createdAt" AS created_at,
        g."id" AS giver_name_id, g."name" AS giver_name, g."initials" AS giver_initials,
        r."id" AS receiver_name_id, r."name" AS receiver_name, r."initials" AS receiver_initials
    FROM "Kudos" k
    JOIN "User" g ON g."id" = k."giverId"
    JOIN "User" r ON r."id" = k."toId"
    ORDER BY k."createdAt" DESC
    LIMIT $1"#;

/// Linha crua da nota, com as duas pessoas achatadas.
#[derive(Debug, FromRow)]
struct NoteRow {
    id: String,
    subject_id: String,
    author_id: String,
    title: String,
    body: String,
    private: bool,
    created_at: PrimitiveDateTime,
    updated_at: PrimitiveDateTime,
    subject_name_id: String,
    subject_name: String,
    subject_initials: String,
    author_name_id: String,
    author_name: String,
}

/// Linha crua da nota sem as pessoas.
#[derive(Debug, FromRow)]
struct NoteOnlyRow {
    id: String,
    subject_id: String,
    author_id: String,
    title: String,
    body: String,
    private: bool,
    created_at: PrimitiveDateTime,
    updated_at: PrimitiveDateTime,
}

impl NoteOnlyRow {
    fn into_note(self) -> HrNote {
        HrNote {
            id: self.id,
            subject_id: self.subject_id,
            author_id: self.author_id,
            title: self.title,
            body: self.body,
            private: self.private,
            created_at: self.created_at.assume_utc(),
            updated_at: self.updated_at.assume_utc(),
        }
    }
}

/// Linha crua do vínculo público: a vaga no recorte que pode ser público.
type OpeningRow = (
    String,
    bool,
    String,
    String,
    Option<String>,
    Option<String>,
    Option<String>,
    Option<String>,
    Vec<String>,
    Option<i32>,
    Option<i32>,
    Option<String>,
    Option<String>,
);

/// Linha crua da vaga.
#[derive(Debug, FromRow)]
struct HiringRow {
    id: String,
    title: String,
    dept: String,
    stage: String,
    candidates: i32,
    deadline: Option<PrimitiveDateTime>,
    urgency: String,
    urgency_color: String,
    open: bool,
    link_vaga: Option<String>,
    pais: Option<String>,
    regiao: Option<String>,
    tipo_contrato: Option<String>,
    modelo_trabalho: Option<String>,
    cidade: Option<String>,
    senioridade: Option<String>,
    requisitos: Vec<String>,
    remuneracao_min: Option<i32>,
    remuneracao_max: Option<i32>,
    moeda: Option<String>,
    periodo_remuneracao: Option<String>,
    created_at: PrimitiveDateTime,
    updated_at: PrimitiveDateTime,
}

impl HiringRow {
    fn into_role(self) -> Result<HiringRole, HrStoreError> {
        let stage = HiringStage::from_db(&self.stage).ok_or_else(|| {
            HrStoreError::Unavailable(format!("etapa desconhecida: {}", self.stage))
        })?;

        Ok(HiringRole {
            id: self.id,
            title: self.title,
            dept: self.dept,
            stage,
            candidates: self.candidates,
            deadline: self.deadline.map(PrimitiveDateTime::assume_utc),
            urgency: self.urgency,
            urgency_color: self.urgency_color,
            open: self.open,
            link_vaga: self.link_vaga,
            pais: self.pais,
            regiao: self.regiao,
            tipo_contrato: self.tipo_contrato,
            modelo_trabalho: self.modelo_trabalho,
            cidade: self.cidade,
            senioridade: self.senioridade,
            requisitos: self.requisitos,
            remuneracao_min: self.remuneracao_min,
            remuneracao_max: self.remuneracao_max,
            moeda: self.moeda,
            periodo_remuneracao: self.periodo_remuneracao,
            created_at: self.created_at.assume_utc(),
            updated_at: self.updated_at.assume_utc(),
        })
    }
}

/// Linha crua do kudo, com as duas pessoas achatadas.
#[derive(Debug, FromRow)]
struct KudosRow {
    id: String,
    giver_id: String,
    to_id: String,
    message: String,
    categoria: Option<String>,
    created_at: PrimitiveDateTime,
    giver_name_id: String,
    giver_name: String,
    giver_initials: String,
    receiver_name_id: String,
    receiver_name: String,
    receiver_initials: String,
}

/// Linha crua da pesquisa.
#[derive(Debug, FromRow)]
struct SurveyRow {
    id: String,
    week: i32,
    year: i32,
    satisfaction: i32,
    workload: i32,
    recognition: i32,
    alignment: i32,
    response_count: i32,
    total_expected: i32,
    created_at: PrimitiveDateTime,
}

/// Linha crua da pessoa.
#[derive(Debug, FromRow)]
struct PersonRow {
    id: String,
    name: String,
    initials: String,
}

/// RH no Postgres.
#[derive(Clone)]
pub struct HrStore {
    pool: PgPool,
}

impl HrStore {
    /// Aponta o adapter para o pool do processo.
    #[must_use]
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// Uma vaga pelo id.
    async fn carregar_vaga(&self, id: &str) -> Result<HiringRole, HrStoreError> {
        let linha: Option<HiringRow> = sqlx::query_as(VAGA)
            .bind(id)
            .fetch_optional(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

        match linha {
            Some(linha) => linha.into_role(),
            None => Err(HrStoreError::NotFound),
        }
    }
}

impl HrRepository for HrStore {
    fn notes(
        &self,
        subject_id: Option<&str>,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<HrNoteView>, HrStoreError>> + Send + '_>> {
        let subject_id = subject_id.map(str::to_owned);

        Box::pin(async move {
            let linhas: Vec<NoteRow> = sqlx::query_as(NOTAS)
                .bind(subject_id.as_deref())
                .fetch_all(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(linhas
                .into_iter()
                .map(|linha| HrNoteView {
                    note: HrNote {
                        id: linha.id,
                        subject_id: linha.subject_id,
                        author_id: linha.author_id,
                        title: linha.title,
                        body: linha.body,
                        private: linha.private,
                        created_at: linha.created_at.assume_utc(),
                        updated_at: linha.updated_at.assume_utc(),
                    },
                    subject: Some(HrPerson {
                        id: linha.subject_name_id,
                        name: linha.subject_name,
                        initials: linha.subject_initials,
                    }),
                    author: Some(HrPerson {
                        id: linha.author_name_id,
                        name: linha.author_name,
                        initials: String::new(),
                    }),
                })
                .collect())
        })
    }

    fn find_note(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<HrNote>, HrStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            let linha: Option<NoteOnlyRow> = sqlx::query_as(NOTA)
                .bind(&id)
                .fetch_optional(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(linha.map(NoteOnlyRow::into_note))
        })
    }

    fn user_exists(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<bool, HrStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            let linha: Option<(String,)> =
                sqlx::query_as(r#"SELECT "id" FROM "User" WHERE "id" = $1"#)
                    .bind(&id)
                    .fetch_optional(&self.pool)
                    .await
                    .map_err(|error| unavailable(&error))?;

            Ok(linha.is_some())
        })
    }

    fn create_note(
        &self,
        nova: NewHrNote,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<HrNote, HrStoreError>> + Send + '_>> {
        Box::pin(async move {
            let (id,): (String,) = sqlx::query_as(
                r#"INSERT INTO "HrNote"
                       ("id", "subjectId", "authorId", "title", "body", "private", "createdAt", "updatedAt")
                   VALUES (gen_random_uuid()::text, $1, $2, $3, $4, $5, $6, $6)
                   RETURNING "id""#,
            )
            .bind(&nova.subject_id)
            .bind(&nova.author_id)
            .bind(&nova.title)
            .bind(&nova.body)
            .bind(nova.private)
            .bind(now)
            .fetch_one(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            let linha: NoteOnlyRow = sqlx::query_as(NOTA)
                .bind(&id)
                .fetch_one(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(linha.into_note())
        })
    }

    fn delete_note(
        &self,
        id: &str,
        entry: HrAudit,
    ) -> Pin<Box<dyn Future<Output = Result<(), HrStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            // Uma transação para as duas escritas: se o `AuditLog` falhar, a nota
            // continua onde estava (e vice-versa).
            let mut tx = self
                .pool
                .begin()
                .await
                .map_err(|error| unavailable(&error))?;

            let resultado = sqlx::query(r#"DELETE FROM "HrNote" WHERE "id" = $1"#)
                .bind(&id)
                .execute(&mut *tx)
                .await
                .map_err(|error| unavailable(&error))?;

            if resultado.rows_affected() == 0 {
                return Err(HrStoreError::NotFound);
            }

            sqlx::query(
                r#"INSERT INTO "AuditLog" ("id", "userId", "action", "resource", "resourceId", "oldValue")
                   VALUES (gen_random_uuid()::text, $1, $2::"AuditAction", $3, $4, $5)"#,
            )
            .bind(entry.actor_id)
            .bind(entry.action)
            .bind("HrNote")
            .bind(entry.note_id)
            .bind(entry.old_value)
            .execute(&mut *tx)
            .await
            .map_err(|error| unavailable(&error))?;

            tx.commit().await.map_err(|error| unavailable(&error))?;

            Ok(())
        })
    }

    fn hiring(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<HiringRole>, HrStoreError>> + Send + '_>> {
        Box::pin(async move {
            let linhas: Vec<HiringRow> = sqlx::query_as(VAGAS)
                .fetch_all(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            linhas.into_iter().map(HiringRow::into_role).collect()
        })
    }

    fn create_hiring(
        &self,
        nova: NewHiringRole,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<HiringRole, HrStoreError>> + Send + '_>> {
        Box::pin(async move {
            let (id,): (String,) = sqlx::query_as(
                r#"INSERT INTO "HiringRole"
                       ("id", "title", "dept", "stage", "candidateCount", "deadline", "urgency",
                        "urgencyColor", "open", "linkVaga", "pais", "regiao", "tipoContrato",
                        "modeloTrabalho", "cidade", "senioridade", "requisitos",
                        "remuneracaoMin", "remuneracaoMax", "moeda", "periodoRemuneracao",
                        "createdAt", "updatedAt")
                   VALUES (gen_random_uuid()::text, $1, $2, $3::"HiringStage", $4, $5, $6, $7, $8,
                           $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $21)
                   RETURNING "id""#,
            )
            .bind(&nova.title)
            .bind(&nova.dept)
            .bind(nova.stage.as_str())
            .bind(nova.candidates)
            .bind(nova.deadline)
            .bind(&nova.urgency)
            .bind(&nova.urgency_color)
            .bind(nova.open)
            .bind(&nova.link_vaga)
            .bind(&nova.pais)
            .bind(&nova.regiao)
            .bind(&nova.tipo_contrato)
            .bind(&nova.modelo_trabalho)
            .bind(&nova.cidade)
            .bind(&nova.senioridade)
            .bind(&nova.requisitos)
            .bind(nova.remuneracao_min)
            .bind(nova.remuneracao_max)
            .bind(&nova.moeda)
            .bind(&nova.periodo_remuneracao)
            .bind(now)
            .fetch_one(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            self.carregar_vaga(&id).await
        })
    }

    fn update_hiring(
        &self,
        id: &str,
        change: HiringRoleChange,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<HiringRole, HrStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            let resultado = sqlx::query(
                r#"UPDATE "HiringRole"
                   SET "title"        = COALESCE($2, "title"),
                       "dept"         = COALESCE($3, "dept"),
                       "stage"        = COALESCE($4::"HiringStage", "stage"),
                       "candidateCount" = COALESCE($5, "candidateCount"),
                       "deadline"     = COALESCE($6, "deadline"),
                       "urgency"      = COALESCE($7, "urgency"),
                       "urgencyColor" = COALESCE($8, "urgencyColor"),
                       "open"         = COALESCE($9, "open"),
                       "linkVaga"           = COALESCE($10, "linkVaga"),
                       "pais"               = COALESCE($11, "pais"),
                       "regiao"             = COALESCE($12, "regiao"),
                       "tipoContrato"       = COALESCE($13, "tipoContrato"),
                       "modeloTrabalho"     = COALESCE($14, "modeloTrabalho"),
                       "cidade"             = COALESCE($15, "cidade"),
                       "senioridade"        = COALESCE($16, "senioridade"),
                       "requisitos"         = COALESCE($17, "requisitos"),
                       "remuneracaoMin"     = COALESCE($18, "remuneracaoMin"),
                       "remuneracaoMax"     = COALESCE($19, "remuneracaoMax"),
                       "moeda"              = COALESCE($20, "moeda"),
                       "periodoRemuneracao" = COALESCE($21, "periodoRemuneracao"),
                       "updatedAt"    = $22
                   WHERE "id" = $1"#,
            )
            .bind(&id)
            .bind(change.title)
            .bind(change.dept)
            .bind(change.stage.map(HiringStage::as_str))
            .bind(change.candidates)
            .bind(change.deadline)
            .bind(change.urgency)
            .bind(change.urgency_color)
            .bind(change.open)
            .bind(change.link_vaga)
            .bind(change.pais)
            .bind(change.regiao)
            .bind(change.tipo_contrato)
            .bind(change.modelo_trabalho)
            .bind(change.cidade)
            .bind(change.senioridade)
            .bind(change.requisitos)
            .bind(change.remuneracao_min)
            .bind(change.remuneracao_max)
            .bind(change.moeda)
            .bind(change.periodo_remuneracao)
            .bind(now)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            if resultado.rows_affected() == 0 {
                return Err(HrStoreError::NotFound);
            }

            self.carregar_vaga(&id).await
        })
    }

    fn latest_survey(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Option<PulseSurvey>, HrStoreError>> + Send + '_>> {
        Box::pin(async move {
            let linha: Option<SurveyRow> = sqlx::query_as(
                r#"SELECT "id", "week", "year", "satisfaction", "workload", "recognition",
                          "alignment", "responseCount" AS response_count,
                          "totalExpected" AS total_expected, "createdAt" AS created_at
                   FROM "PulseSurvey"
                   ORDER BY "createdAt" DESC
                   LIMIT 1"#,
            )
            .fetch_optional(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(linha.map(|linha| PulseSurvey {
                id: linha.id,
                week: linha.week,
                year: linha.year,
                satisfaction: linha.satisfaction,
                workload: linha.workload,
                recognition: linha.recognition,
                alignment: linha.alignment,
                response_count: linha.response_count,
                total_expected: linha.total_expected,
                created_at: linha.created_at.assume_utc(),
            }))
        })
    }

    fn latest_kudos(
        &self,
        limite: i64,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<KudosView>, HrStoreError>> + Send + '_>> {
        Box::pin(async move {
            let linhas: Vec<KudosRow> = sqlx::query_as(KUDOS)
                .bind(limite)
                .fetch_all(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(linhas
                .into_iter()
                .map(|linha| KudosView {
                    kudos: Kudos {
                        id: linha.id,
                        giver_id: linha.giver_id,
                        to_id: linha.to_id,
                        message: linha.message,
                        categoria: linha
                            .categoria
                            .as_deref()
                            .and_then(CategoriaDeKudo::from_db),
                        created_at: linha.created_at.assume_utc(),
                    },
                    giver: Some(HrPerson {
                        id: linha.giver_name_id,
                        name: linha.giver_name,
                        initials: linha.giver_initials,
                    }),
                    receiver: Some(HrPerson {
                        id: linha.receiver_name_id,
                        name: linha.receiver_name,
                        initials: linha.receiver_initials,
                    }),
                })
                .collect())
        })
    }

    fn kudos_since(
        &self,
        desde: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<KudoDoMes>, HrStoreError>> + Send + '_>> {
        Box::pin(async move {
            let linhas: Vec<(String, Option<String>)> = sqlx::query_as(
                r#"SELECT "toId", "categoria"::text FROM "Kudos"
                   WHERE "createdAt" >= $1 ORDER BY "createdAt" ASC"#,
            )
            .bind(desde)
            .fetch_all(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(linhas
                .into_iter()
                .map(|(to_id, categoria)| KudoDoMes {
                    to_id,
                    categoria: categoria.as_deref().and_then(CategoriaDeKudo::from_db),
                })
                .collect())
        })
    }

    fn create_public_link(
        &self,
        role_id: &str,
        token: &str,
        expires_at: Option<OffsetDateTime>,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<HiringPublicLink, HrStoreError>> + Send + '_>> {
        let role_id = role_id.to_owned();
        let token = token.to_owned();

        Box::pin(async move {
            let mut tx = self.pool.begin().await.map_err(|erro| unavailable(&erro))?;

            // Gerar de novo rotaciona: o endereço antigo para de valer no mesmo instante.
            sqlx::query(
                r#"UPDATE "HiringPublicLink" SET "revokedAt" = $2
                   WHERE "roleId" = $1 AND "revokedAt" IS NULL"#,
            )
            .bind(&role_id)
            .bind(now)
            .execute(&mut *tx)
            .await
            .map_err(|erro| unavailable(&erro))?;

            let (id, created_at): (String, PrimitiveDateTime) = sqlx::query_as(
                r#"INSERT INTO "HiringPublicLink" ("id", "roleId", "token", "createdAt", "expiresAt")
                   VALUES (gen_random_uuid()::text, $1, $2, $3, $4)
                   RETURNING "id", "createdAt""#,
            )
            .bind(&role_id)
            .bind(&token)
            .bind(now)
            .bind(expires_at)
            .fetch_one(&mut *tx)
            .await
            .map_err(|erro| unavailable(&erro))?;

            tx.commit().await.map_err(|erro| unavailable(&erro))?;

            Ok(HiringPublicLink {
                id,
                role_id,
                token,
                created_at: created_at.assume_utc(),
                expires_at,
                revoked_at: None,
            })
        })
    }

    fn public_link(
        &self,
        role_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<HiringPublicLink>, HrStoreError>> + Send + '_>>
    {
        let role_id = role_id.to_owned();

        Box::pin(async move {
            let linha: Option<(
                String,
                String,
                String,
                PrimitiveDateTime,
                Option<PrimitiveDateTime>,
            )> = sqlx::query_as(
                r#"SELECT "id", "roleId", "token", "createdAt", "expiresAt"
                       FROM "HiringPublicLink"
                       WHERE "roleId" = $1 AND "revokedAt" IS NULL"#,
            )
            .bind(&role_id)
            .fetch_optional(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

            Ok(linha.map(|linha| HiringPublicLink {
                id: linha.0,
                role_id: linha.1,
                token: linha.2,
                created_at: linha.3.assume_utc(),
                expires_at: linha.4.map(PrimitiveDateTime::assume_utc),
                revoked_at: None,
            }))
        })
    }

    fn revoke_public_link(
        &self,
        role_id: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<bool, HrStoreError>> + Send + '_>> {
        let role_id = role_id.to_owned();

        Box::pin(async move {
            let alteradas = sqlx::query(
                r#"UPDATE "HiringPublicLink" SET "revokedAt" = $2
                   WHERE "roleId" = $1 AND "revokedAt" IS NULL"#,
            )
            .bind(&role_id)
            .bind(now)
            .execute(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?
            .rows_affected();

            Ok(alteradas > 0)
        })
    }

    fn opening_by_token(
        &self,
        token: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Option<PublicOpening>, HrStoreError>> + Send + '_>>
    {
        let token = token.to_owned();

        Box::pin(async move {
            let linha: Option<OpeningRow> = sqlx::query_as(
                r#"SELECT r."id", r."open", r."title", r."dept", r."modeloTrabalho",
                       r."tipoContrato", r."cidade", r."senioridade", r."requisitos",
                       r."remuneracaoMin", r."remuneracaoMax", r."moeda", r."pais"
                   FROM "HiringPublicLink" l
                   JOIN "HiringRole" r ON r."id" = l."roleId"
                   WHERE l."token" = $1
                     AND l."revokedAt" IS NULL
                     AND (l."expiresAt" IS NULL OR l."expiresAt" > $2)"#,
            )
            .bind(&token)
            .bind(now)
            .fetch_optional(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

            Ok(linha.map(|linha| PublicOpening {
                role_id: linha.0,
                open: linha.1,
                role: PublicRole {
                    title: linha.2,
                    dept: linha.3,
                    modelo_trabalho: linha.4,
                    tipo_contrato: linha.5,
                    cidade: linha.6,
                    senioridade: linha.7,
                    requisitos: linha.8,
                    remuneracao_min: linha.9,
                    remuneracao_max: linha.10,
                    moeda: linha.11,
                    pais: linha.12,
                },
            }))
        })
    }

    fn create_candidate(
        &self,
        novo: &NewCandidate,
    ) -> Pin<Box<dyn Future<Output = Result<bool, HrStoreError>> + Send + '_>> {
        let novo = novo.clone();

        Box::pin(async move {
            // A mesma pessoa não entra duas vezes na mesma vaga: o `ON CONFLICT` devolve
            // zero linha em vez de estourar, e a rota pública responde igual nos dois casos
            // — quem se candidatou de novo não descobre se já havia candidatura.
            let inseridas = sqlx::query(
                r#"INSERT INTO "Candidate" ("id", "hiringRoleId", "name", "email", "phone",
                       "source", "linkedinUrl", "resumeAttachmentId", "stage", "stageChangedAt",
                       "consentAt", "retentionUntil", "createdAt", "updatedAt")
                   VALUES (gen_random_uuid()::text, $1, $2, $3, $4, $5, $6, $7,
                       'screening', $8, $8, $9, $8, $8)
                   ON CONFLICT ("hiringRoleId", "email") DO NOTHING"#,
            )
            .bind(&novo.role_id)
            .bind(&novo.name)
            .bind(&novo.email)
            .bind(&novo.phone)
            .bind(&novo.source)
            .bind(&novo.linkedin_url)
            .bind(&novo.resume_attachment_id)
            .bind(novo.now)
            .bind(novo.retention_until)
            .execute(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?
            .rows_affected();

            Ok(inseridas > 0)
        })
    }

    fn active_user_count(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<i64, HrStoreError>> + Send + '_>> {
        Box::pin(async move {
            let (total,): (i64,) =
                sqlx::query_as(r#"SELECT count(*) FROM "User" WHERE "accountStatus" = 'active'"#)
                    .fetch_one(&self.pool)
                    .await
                    .map_err(|error| unavailable(&error))?;

            Ok(total)
        })
    }

    fn people_by_ids(
        &self,
        ids: &[String],
    ) -> Pin<Box<dyn Future<Output = Result<Vec<HrPerson>, HrStoreError>> + Send + '_>> {
        let ids = ids.to_vec();

        Box::pin(async move {
            if ids.is_empty() {
                return Ok(Vec::new());
            }

            let linhas: Vec<PersonRow> = sqlx::query_as(
                r#"SELECT "id", "name", "initials" FROM "User" WHERE "id" = ANY($1)"#,
            )
            .bind(&ids)
            .fetch_all(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(linhas
                .into_iter()
                .map(|linha| HrPerson {
                    id: linha.id,
                    name: linha.name,
                    initials: linha.initials,
                })
                .collect())
        })
    }

    fn create_kudos(
        &self,
        giver_id: &str,
        to_id: &str,
        message: &str,
        categoria: Option<CategoriaDeKudo>,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Kudos, HrStoreError>> + Send + '_>> {
        let giver_id = giver_id.to_owned();
        let to_id = to_id.to_owned();
        let message = message.to_owned();

        Box::pin(async move {
            let (id,): (String,) = sqlx::query_as(
                r#"INSERT INTO "Kudos" ("id", "giverId", "toId", "message", "categoria", "createdAt")
                   VALUES (gen_random_uuid()::text, $1, $2, $3, $4::"CategoriaDeKudo", $5)
                   RETURNING "id""#,
            )
            .bind(&giver_id)
            .bind(&to_id)
            .bind(&message)
            .bind(categoria.map(CategoriaDeKudo::as_str))
            .bind(now)
            .fetch_one(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(Kudos {
                id,
                giver_id,
                to_id,
                message,
                categoria,
                created_at: now,
            })
        })
    }
}

/// Falha do banco virando erro do domínio.
fn unavailable(error: &sqlx::Error) -> HrStoreError {
    HrStoreError::Unavailable(error.to_string())
}
