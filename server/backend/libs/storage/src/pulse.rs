//! Ciclos de pulse no Postgres (#1073).

use std::collections::HashMap;
use std::future::Future;
use std::pin::Pin;

use monitorboard_domain::{
    NewPulseCycle, PulseCountsByCycle, PulseCycle, PulseCycleCounts, PulseCycleQuestion,
    PulseCycleRepository, PulseCycleScore, PulseCycleStatus, PulseCycleStoreError,
    PulseScoresByCycle,
};
use sqlx::FromRow;
use sqlx::postgres::PgPool;
use time::{OffsetDateTime, PrimitiveDateTime};

/// As colunas do ciclo.
///
/// Macro, e não constante, porque o `query_as` do sqlx só aceita SQL literal: a lista de
/// colunas aparece uma vez e vira literal em cada consulta via `concat!`.
macro_rules! ciclo {
    () => {
        r#"SELECT c."id" AS id, c."name" AS name, c."startsAt" AS starts_at,
        c."endsAt" AS ends_at, c."status"::text AS status,
        c."createdById" AS created_by_id, c."createdAt" AS created_at,
        c."closedAt" AS closed_at
    FROM "PulseCycle" c"#
    };
}

/// Linha crua do ciclo.
#[derive(Debug, FromRow)]
struct CycleRow {
    id: String,
    name: String,
    starts_at: PrimitiveDateTime,
    ends_at: Option<PrimitiveDateTime>,
    status: String,
    created_by_id: Option<String>,
    created_at: PrimitiveDateTime,
    closed_at: Option<PrimitiveDateTime>,
}

impl CycleRow {
    fn into_ciclo(self) -> Result<PulseCycle, PulseCycleStoreError> {
        let status = PulseCycleStatus::from_db(&self.status).ok_or_else(|| {
            PulseCycleStoreError::Unavailable(format!(
                "estado de ciclo desconhecido: {}",
                self.status
            ))
        })?;

        Ok(PulseCycle {
            id: self.id,
            name: self.name,
            starts_at: self.starts_at.assume_utc(),
            ends_at: self.ends_at.map(PrimitiveDateTime::assume_utc),
            status,
            created_by_id: self.created_by_id,
            created_at: self.created_at.assume_utc(),
            closed_at: self.closed_at.map(PrimitiveDateTime::assume_utc),
        })
    }
}

/// Linha crua da pergunta.
#[derive(Debug, FromRow)]
struct QuestionRow {
    id: String,
    cycle_id: String,
    position: i32,
    text: String,
    max_score: i32,
}

fn unavailable(erro: &sqlx::Error) -> PulseCycleStoreError {
    PulseCycleStoreError::Unavailable(erro.to_string())
}

/// Ciclos de pulse no Postgres.
#[derive(Clone)]
pub struct PulseCycleStore {
    pool: PgPool,
}

impl PulseCycleStore {
    /// Aponta o adapter para o pool do processo.
    #[must_use]
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    async fn carregar(&self, id: &str) -> Result<PulseCycle, PulseCycleStoreError> {
        let linha: Option<CycleRow> = sqlx::query_as(concat!(ciclo!(), r#" WHERE c."id" = $1"#))
            .bind(id)
            .fetch_optional(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

        match linha {
            Some(linha) => linha.into_ciclo(),
            None => Err(PulseCycleStoreError::NotFound),
        }
    }
}

impl PulseCycleRepository for PulseCycleStore {
    fn create(
        &self,
        novo: &NewPulseCycle,
    ) -> Pin<Box<dyn Future<Output = Result<PulseCycle, PulseCycleStoreError>> + Send + '_>> {
        let novo = novo.clone();

        Box::pin(async move {
            let mut tx = self.pool.begin().await.map_err(|erro| unavailable(&erro))?;

            // Abrir outro fecha o anterior: dois ciclos abertos deixariam a resposta sem
            // saber onde entrar. O fechado continua na lista, com o que já tinha.
            sqlx::query(
                r#"UPDATE "PulseCycle" SET "status" = 'fechado', "closedAt" = $1
                   WHERE "status" = 'aberto'"#,
            )
            .bind(novo.now)
            .execute(&mut *tx)
            .await
            .map_err(|erro| unavailable(&erro))?;

            let (id,): (String,) = sqlx::query_as(
                r#"INSERT INTO "PulseCycle" ("id", "name", "startsAt", "endsAt", "status",
                       "createdById", "createdAt")
                   VALUES (gen_random_uuid()::text, $1, $2, $3, 'aberto', $4, $5)
                   RETURNING "id""#,
            )
            .bind(&novo.name)
            .bind(novo.starts_at)
            .bind(novo.ends_at)
            .bind(&novo.created_by_id)
            .bind(novo.now)
            .fetch_one(&mut *tx)
            .await
            .map_err(|erro| unavailable(&erro))?;

            for pergunta in &novo.questions {
                sqlx::query(
                    r#"INSERT INTO "PulseCycleQuestion" ("id", "cycleId", "position", "text", "maxScore")
                       VALUES (gen_random_uuid()::text, $1, $2, $3, $4)"#,
                )
                .bind(&id)
                .bind(pergunta.position)
                .bind(&pergunta.text)
                .bind(pergunta.max_score)
                .execute(&mut *tx)
                .await
                .map_err(|erro| unavailable(&erro))?;
            }

            if !novo.guests.is_empty() {
                sqlx::query(
                    r#"INSERT INTO "PulseCycleGuest" ("cycleId", "userId")
                       SELECT $1, pessoa FROM unnest($2::text[]) AS pessoa
                       ON CONFLICT ("cycleId", "userId") DO NOTHING"#,
                )
                .bind(&id)
                .bind(&novo.guests)
                .execute(&mut *tx)
                .await
                .map_err(|erro| unavailable(&erro))?;
            }

            tx.commit().await.map_err(|erro| unavailable(&erro))?;

            self.carregar(&id).await
        })
    }

    fn find(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<PulseCycle>, PulseCycleStoreError>> + Send + '_>>
    {
        let id = id.to_owned();

        Box::pin(async move {
            let linha: Option<CycleRow> =
                sqlx::query_as(concat!(ciclo!(), r#" WHERE c."id" = $1"#))
                    .bind(&id)
                    .fetch_optional(&self.pool)
                    .await
                    .map_err(|erro| unavailable(&erro))?;

            linha.map(CycleRow::into_ciclo).transpose()
        })
    }

    fn open(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Option<PulseCycle>, PulseCycleStoreError>> + Send + '_>>
    {
        Box::pin(async move {
            let linha: Option<CycleRow> =
                sqlx::query_as(concat!(ciclo!(), r#" WHERE c."status" = 'aberto'"#))
                    .fetch_optional(&self.pool)
                    .await
                    .map_err(|erro| unavailable(&erro))?;

            linha.map(CycleRow::into_ciclo).transpose()
        })
    }

    fn list(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<PulseCycle>, PulseCycleStoreError>> + Send + '_>>
    {
        Box::pin(async move {
            let linhas: Vec<CycleRow> = sqlx::query_as(concat!(
                ciclo!(),
                r#" ORDER BY c."startsAt" DESC, c."createdAt" DESC"#
            ))
            .fetch_all(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

            linhas.into_iter().map(CycleRow::into_ciclo).collect()
        })
    }

    fn questions(
        &self,
        cycle_id: &str,
    ) -> Pin<
        Box<dyn Future<Output = Result<Vec<PulseCycleQuestion>, PulseCycleStoreError>> + Send + '_>,
    > {
        let cycle_id = cycle_id.to_owned();

        Box::pin(async move {
            let linhas: Vec<QuestionRow> = sqlx::query_as(
                r#"SELECT "id" AS id, "cycleId" AS cycle_id, "position" AS position,
                       "text" AS text, "maxScore" AS max_score
                   FROM "PulseCycleQuestion"
                   WHERE "cycleId" = $1
                   ORDER BY "position" ASC"#,
            )
            .bind(&cycle_id)
            .fetch_all(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

            Ok(linhas
                .into_iter()
                .map(|linha| PulseCycleQuestion {
                    id: linha.id,
                    cycle_id: linha.cycle_id,
                    position: linha.position,
                    text: linha.text,
                    max_score: linha.max_score,
                })
                .collect())
        })
    }

    fn counts(
        &self,
        cycle_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<PulseCycleCounts, PulseCycleStoreError>> + Send + '_>>
    {
        let cycle_id = cycle_id.to_owned();

        Box::pin(async move {
            let (guests, respondents): (i64, i64) = sqlx::query_as(
                r#"SELECT (SELECT count(*) FROM "PulseCycleGuest" WHERE "cycleId" = $1),
                          (SELECT count(DISTINCT "userId") FROM "PulseCycleAnswer" WHERE "cycleId" = $1)"#,
            )
            .bind(&cycle_id)
            .fetch_one(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

            Ok(PulseCycleCounts {
                guests,
                respondents,
            })
        })
    }

    fn scores(
        &self,
        cycle_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<PulseCycleScore>, PulseCycleStoreError>> + Send + '_>>
    {
        let cycle_id = cycle_id.to_owned();

        Box::pin(async move {
            // Só a nota e a posição saem daqui: quem respondeu fica no banco.
            let linhas: Vec<(i32, i32, i32)> = sqlx::query_as(
                r#"SELECT q."position", a."score", q."maxScore"
                   FROM "PulseCycleAnswer" a
                   JOIN "PulseCycleQuestion" q ON q."id" = a."questionId"
                   WHERE a."cycleId" = $1
                   ORDER BY q."position" ASC"#,
            )
            .bind(&cycle_id)
            .fetch_all(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

            Ok(linhas
                .into_iter()
                .map(|(position, score, max_score)| PulseCycleScore {
                    position,
                    score,
                    max_score,
                })
                .collect())
        })
    }

    fn counts_many(
        &self,
        cycle_ids: &[String],
    ) -> Pin<Box<dyn Future<Output = Result<PulseCountsByCycle, PulseCycleStoreError>> + Send + '_>>
    {
        let cycle_ids = cycle_ids.to_vec();

        Box::pin(async move {
            // Uma consulta para todos os ciclos: dois agregados por ciclo, sem laço.
            let linhas: Vec<(String, i64, i64)> = sqlx::query_as(
                r#"SELECT c."id" AS cycle_id,
                          COALESCE(g.guests, 0) AS guests,
                          COALESCE(a.respondents, 0) AS respondents
                   FROM "PulseCycle" c
                   LEFT JOIN (
                       SELECT "cycleId", count(*) AS guests
                       FROM "PulseCycleGuest"
                       WHERE "cycleId" = ANY($1)
                       GROUP BY "cycleId"
                   ) g ON g."cycleId" = c."id"
                   LEFT JOIN (
                       SELECT "cycleId", count(DISTINCT "userId") AS respondents
                       FROM "PulseCycleAnswer"
                       WHERE "cycleId" = ANY($1)
                       GROUP BY "cycleId"
                   ) a ON a."cycleId" = c."id"
                   WHERE c."id" = ANY($1)"#,
            )
            .bind(&cycle_ids)
            .fetch_all(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

            Ok(linhas
                .into_iter()
                .map(|(cycle_id, guests, respondents)| {
                    (
                        cycle_id,
                        PulseCycleCounts {
                            guests,
                            respondents,
                        },
                    )
                })
                .collect())
        })
    }

    fn scores_many(
        &self,
        cycle_ids: &[String],
    ) -> Pin<Box<dyn Future<Output = Result<PulseScoresByCycle, PulseCycleStoreError>> + Send + '_>>
    {
        let cycle_ids = cycle_ids.to_vec();

        Box::pin(async move {
            // Só a nota e a posição saem daqui: quem respondeu fica no banco.
            let linhas: Vec<(String, i32, i32, i32)> = sqlx::query_as(
                r#"SELECT a."cycleId" AS cycle_id, q."position", a."score", q."maxScore"
                   FROM "PulseCycleAnswer" a
                   JOIN "PulseCycleQuestion" q ON q."id" = a."questionId"
                   WHERE a."cycleId" = ANY($1)
                   ORDER BY a."cycleId" ASC, q."position" ASC"#,
            )
            .bind(&cycle_ids)
            .fetch_all(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

            let mut por_ciclo: HashMap<String, Vec<PulseCycleScore>> = HashMap::new();
            for (cycle_id, position, score, max_score) in linhas {
                por_ciclo
                    .entry(cycle_id)
                    .or_default()
                    .push(PulseCycleScore {
                        position,
                        score,
                        max_score,
                    });
            }

            Ok(por_ciclo)
        })
    }

    fn is_guest(
        &self,
        cycle_id: &str,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<bool, PulseCycleStoreError>> + Send + '_>> {
        let cycle_id = cycle_id.to_owned();
        let user_id = user_id.to_owned();

        Box::pin(async move {
            let (existe,): (bool,) = sqlx::query_as(
                r#"SELECT EXISTS (SELECT 1 FROM "PulseCycleGuest"
                                  WHERE "cycleId" = $1 AND "userId" = $2)"#,
            )
            .bind(&cycle_id)
            .bind(&user_id)
            .fetch_one(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

            Ok(existe)
        })
    }

    fn answer(
        &self,
        cycle_id: &str,
        question_id: &str,
        user_id: &str,
        score: i32,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), PulseCycleStoreError>> + Send + '_>> {
        let cycle_id = cycle_id.to_owned();
        let question_id = question_id.to_owned();
        let user_id = user_id.to_owned();

        Box::pin(async move {
            // Responder de novo corrige a nota: a pesquisa é anônima, e a pessoa que se
            // arrependeu do número não pode ficar presa a ele.
            sqlx::query(
                r#"INSERT INTO "PulseCycleAnswer" ("id", "cycleId", "questionId", "userId", "score", "createdAt")
                   VALUES (gen_random_uuid()::text, $1, $2, $3, $4, $5)
                   ON CONFLICT ("questionId", "userId")
                   DO UPDATE SET "score" = EXCLUDED."score", "createdAt" = EXCLUDED."createdAt""#,
            )
            .bind(&cycle_id)
            .bind(&question_id)
            .bind(&user_id)
            .bind(score)
            .bind(now)
            .execute(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

            Ok(())
        })
    }
}
