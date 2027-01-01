//! Pulse e documentos contra o Postgres de verdade: as consultas em lote que tiraram os
//! N+1 da listagem (#1263).
//!
//! Roda quando `DATABASE_URL` está definido (é o que o CI faz, com o serviço de Postgres do
//! job); sem ele, o teste se declara pulado em vez de fingir que passou. Cada teste usa a
//! sua própria marca de ids, porque o cargo roda os testes em paralelo no mesmo banco.
//!
//! O que se prova aqui é o SQL: `counts_many` e `scores_many` (o `= ANY($1)` que substituiu
//! o laço de `counts()`/`scores()` por ciclo) e `pending_ids`/`has_request` (o join de
//! versão que substituiu carregar todos os aceites do documento).

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::collections::BTreeSet;

use monitorboard_domain::{DocumentRepository, PulseCycleRepository};
use monitorboard_storage::{Database, DocumentStore, PulseCycleStore};
use sqlx::PgPool;

/// Dados de um teste: ids com a marca dele, sem brigar com outro teste nem com o seed.
struct Fixture {
    pool: PgPool,
    mark: &'static str,
}

impl Fixture {
    /// Conecta, migra, limpa a marca e cria as linhas do teste.
    async fn new(mark: &'static str) -> Option<Self> {
        let url = std::env::var("DATABASE_URL").ok()?;
        let database = Database::connect(&url)
            .await
            .expect("DATABASE_URL definido mas o banco nao respondeu");
        database.migrate().await.expect("migration falhou");

        let fixture = Self {
            pool: database.pool().clone(),
            mark,
        };
        fixture.cleanup().await;
        fixture.seed().await;

        Some(fixture)
    }

    /// Id com a marca do teste.
    fn id(&self, slug: &str) -> String {
        format!("{}-{slug}", self.mark)
    }

    async fn cleanup(&self) {
        let prefix = format!("{}%", self.mark);
        // O aceite e a pergunta caem por cascata; a ordem aqui é a que respeita o
        // `ON DELETE RESTRICT` do anexo, que só pode sair depois do documento.
        for statement in [
            r#"DELETE FROM "DocumentAck" WHERE "documentId" LIKE $1"#,
            r#"DELETE FROM "Document" WHERE "id" LIKE $1"#,
            r#"DELETE FROM "Attachment" WHERE "id" LIKE $1"#,
            r#"DELETE FROM "PulseCycle" WHERE "id" LIKE $1"#,
            r#"DELETE FROM "User" WHERE "id" LIKE $1"#,
        ] {
            sqlx::query(statement)
                .bind(&prefix)
                .execute(&self.pool)
                .await
                .unwrap();
        }
    }

    async fn seed(&self) {
        self.seed_users().await;
        self.seed_pulse().await;
        self.seed_documents().await;
    }

    /// Três pessoas: a que responde e lê, o que responde e a que não aparece.
    async fn seed_users(&self) {
        sqlx::query(
            r#"INSERT INTO "User" ("id", "name", "initials", "email", "passwordHash")
               VALUES ($1, 'Ana Teste', 'AT', $1 || '@teste.local', 'hash-de-teste'),
                      ($2, 'Bruno Teste', 'BT', $2 || '@teste.local', 'hash-de-teste'),
                      ($3, 'Carla Teste', 'CT', $3 || '@teste.local', 'hash-de-teste')"#,
        )
        .bind(self.id("ana"))
        .bind(self.id("bruno"))
        .bind(self.id("carla"))
        .execute(&self.pool)
        .await
        .unwrap();
    }

    /// Dois ciclos fechados, porque o banco só deixa um aberto por vez:
    ///
    /// - `anterior`: dois convidados, três respostas de duas pessoas.
    /// - `atual`: um convidado, nenhuma resposta.
    async fn seed_pulse(&self) {
        for ciclo in ["anterior", "atual"] {
            sqlx::query(
                r#"INSERT INTO "PulseCycle" ("id", "name", "startsAt", "status")
                   VALUES ($1, $2, CURRENT_TIMESTAMP - INTERVAL '7 days',
                           'fechado'::"PulseCycleStatus")"#,
            )
            .bind(self.id(ciclo))
            .bind(format!("Ciclo {ciclo}"))
            .execute(&self.pool)
            .await
            .unwrap();
        }

        for (ciclo, posicao, teto) in [("anterior", 1, 5), ("anterior", 2, 10), ("atual", 1, 5)] {
            sqlx::query(
                r#"INSERT INTO "PulseCycleQuestion" ("id", "cycleId", "position", "text", "maxScore")
                   VALUES ($1, $2, $3, $4, $5)"#,
            )
            .bind(self.id(&format!("{ciclo}-q{posicao}")))
            .bind(self.id(ciclo))
            .bind(posicao)
            .bind(format!("Pergunta {posicao} do ciclo {ciclo}"))
            .bind(teto)
            .execute(&self.pool)
            .await
            .unwrap();
        }

        for pessoa in ["ana", "bruno", "carla"] {
            sqlx::query(r#"INSERT INTO "PulseCycleGuest" ("cycleId", "userId") VALUES ($1, $2)"#)
                .bind(self.id("anterior"))
                .bind(self.id(pessoa))
                .execute(&self.pool)
                .await
                .unwrap();
        }
        sqlx::query(r#"INSERT INTO "PulseCycleGuest" ("cycleId", "userId") VALUES ($1, $2)"#)
            .bind(self.id("atual"))
            .bind(self.id("ana"))
            .execute(&self.pool)
            .await
            .unwrap();

        // A Ana responde as duas perguntas, o Bruno só a primeira: dois respondentes.
        for (sufixo, pergunta, pessoa, nota) in [
            ("ana-q1", "anterior-q1", "ana", 5),
            ("ana-q2", "anterior-q2", "ana", 4),
            ("bruno-q1", "anterior-q1", "bruno", 3),
        ] {
            sqlx::query(
                r#"INSERT INTO "PulseCycleAnswer" ("id", "cycleId", "questionId", "userId", "score")
                   VALUES ($1, $2, $3, $4, $5)"#,
            )
            .bind(self.id(&format!("anterior-{sufixo}")))
            .bind(self.id("anterior"))
            .bind(self.id(pergunta))
            .bind(self.id(pessoa))
            .bind(nota)
            .execute(&self.pool)
            .await
            .unwrap();
        }
    }

    /// Três documentos e os aceites que separam pendente de lido:
    ///
    /// - `recente`: v1, pedido da Ana em aberto e pedido do Bruno em aberto.
    /// - `atualizado`: v2, pedido da Ana em aberto na v2 e um pedido velho esquecido na v1.
    /// - `lido`: v1, pedido da Ana já aceito.
    async fn seed_documents(&self) {
        sqlx::query(
            r#"INSERT INTO "Attachment"
                ("id", "ownerId", "purpose", "key", "filename", "contentType", "byteSize")
               VALUES ($1, $2, 'documento'::"AttachmentPurpose", $1,
                       'contrato.pdf', 'application/pdf', 1024)"#,
        )
        .bind(self.id("anexo"))
        .bind(self.id("ana"))
        .execute(&self.pool)
        .await
        .unwrap();

        for (slug, versao) in [("recente", 1), ("atualizado", 2), ("lido", 1)] {
            sqlx::query(
                r#"INSERT INTO "Document"
                    ("id", "title", "kind", "scope", "attachmentId", "version",
                     "requiresAck", "createdById")
                   VALUES ($1, $2, 'contrato'::"DocumentKind", 'empresa'::"DocumentScope",
                           $3, $4, true, $5)"#,
            )
            .bind(self.id(slug))
            .bind(format!("Documento {slug}"))
            .bind(self.id("anexo"))
            .bind(versao)
            .bind(self.id("ana"))
            .execute(&self.pool)
            .await
            .unwrap();
        }

        // (documento, pessoa, versão, já leu?)
        let aceites = [
            ("recente", "ana", 1, false),
            ("recente", "bruno", 1, false),
            ("atualizado", "ana", 2, false),
            ("atualizado", "ana", 1, false),
            ("lido", "ana", 1, true),
        ];
        for (slug, pessoa, versao, leu) in aceites {
            sqlx::query(
                r#"INSERT INTO "DocumentAck" ("documentId", "userId", "version", "ackedAt")
                   VALUES ($1, $2, $3, CASE WHEN $4 THEN CURRENT_TIMESTAMP ELSE NULL END)"#,
            )
            .bind(self.id(slug))
            .bind(self.id(pessoa))
            .bind(versao)
            .bind(leu)
            .execute(&self.pool)
            .await
            .unwrap();
        }
    }

    fn pulse(&self) -> PulseCycleStore {
        PulseCycleStore::new(self.pool.clone())
    }

    fn documents(&self) -> DocumentStore {
        DocumentStore::new(self.pool.clone())
    }

    fn ciclos(&self) -> Vec<String> {
        vec![self.id("anterior"), self.id("atual")]
    }
}

#[tokio::test]
async fn counts_many_brings_guests_and_respondents_of_every_cycle() {
    let Some(fixture) = Fixture::new("it-counts").await else {
        println!("DATABASE_URL ausente: counts_many pulado");
        return;
    };

    let numeros = fixture
        .pulse()
        .counts_many(&fixture.ciclos())
        .await
        .unwrap();

    let anterior = numeros.get(&fixture.id("anterior")).unwrap();
    assert_eq!(anterior.guests, 3, "três convidados no ciclo anterior");
    assert_eq!(
        anterior.respondents, 2,
        "Ana e Bruno responderam; a Carla foi convidada e não respondeu"
    );

    let atual = numeros.get(&fixture.id("atual")).unwrap();
    assert_eq!(atual.guests, 1);
    assert_eq!(atual.respondents, 0, "ninguém respondeu o ciclo atual");
}

#[tokio::test]
async fn scores_many_groups_the_notes_by_cycle_in_question_order() {
    let Some(fixture) = Fixture::new("it-scores").await else {
        println!("DATABASE_URL ausente: scores_many pulado");
        return;
    };

    let notas = fixture
        .pulse()
        .scores_many(&fixture.ciclos())
        .await
        .unwrap();

    let do_anterior = notas.get(&fixture.id("anterior")).unwrap();
    let posicoes: Vec<i32> = do_anterior.iter().map(|ponto| ponto.position).collect();
    assert!(
        posicoes.windows(2).all(|janela| janela[0] <= janela[1]),
        "a ordem é a da pergunta, como no scores() de um ciclo: {posicoes:?}"
    );

    let mut pares: Vec<(i32, i32, i32)> = do_anterior
        .iter()
        .map(|ponto| (ponto.position, ponto.score, ponto.max_score))
        .collect();
    pares.sort_unstable();
    assert_eq!(
        pares,
        vec![(1, 3, 5), (1, 5, 5), (2, 4, 10)],
        "as três respostas do ciclo anterior, com o teto de cada pergunta"
    );

    // Ciclo sem resposta não vira linha: o mapa só tem chave para quem tem nota, e
    // quem chama já usa `unwrap_or_default()`. Aqui se prova que não aparece nada.
    assert!(
        notas.get(&fixture.id("atual")).is_none_or(Vec::is_empty),
        "ciclo sem resposta não inventa nota"
    );
}

#[tokio::test]
async fn counts_many_and_scores_many_answer_nothing_for_no_ids() {
    let Some(fixture) = Fixture::new("it-vazio").await else {
        println!("DATABASE_URL ausente: lote vazio pulado");
        return;
    };

    let pulse = fixture.pulse();
    assert!(pulse.counts_many(&[]).await.unwrap().is_empty());
    assert!(pulse.scores_many(&[]).await.unwrap().is_empty());
}

#[tokio::test]
async fn pending_ids_brings_only_the_current_version_without_ack() {
    let Some(fixture) = Fixture::new("it-pending").await else {
        println!("DATABASE_URL ausente: pending_ids pulado");
        return;
    };

    let documentos = fixture.documents();
    let todos = vec![
        fixture.id("recente"),
        fixture.id("atualizado"),
        fixture.id("lido"),
    ];

    let da_ana: BTreeSet<String> = documentos
        .pending_ids(&fixture.id("ana"), &todos)
        .await
        .unwrap()
        .into_iter()
        .collect();
    assert_eq!(
        da_ana,
        BTreeSet::from([fixture.id("recente"), fixture.id("atualizado")]),
        "o pedido velho da v1 do `atualizado` não conta: a versão corrente é a v2"
    );

    let do_bruno: BTreeSet<String> = documentos
        .pending_ids(&fixture.id("bruno"), &todos)
        .await
        .unwrap()
        .into_iter()
        .collect();
    assert_eq!(
        do_bruno,
        BTreeSet::from([fixture.id("recente")]),
        "o aceite é de cada pessoa"
    );

    let da_carla = documentos
        .pending_ids(&fixture.id("carla"), &todos)
        .await
        .unwrap();
    assert!(da_carla.is_empty(), "quem não tem pedido não aparece");

    let so_o_lido = documentos
        .pending_ids(&fixture.id("ana"), &[fixture.id("lido")])
        .await
        .unwrap();
    assert!(
        so_o_lido.is_empty(),
        "o `lido` já foi aceito: não é pendente"
    );
}

#[tokio::test]
async fn has_request_sees_any_version_even_after_the_ack() {
    let Some(fixture) = Fixture::new("it-request").await else {
        println!("DATABASE_URL ausente: has_request pulado");
        return;
    };

    let documentos = fixture.documents();
    let ana = fixture.id("ana");

    assert!(
        documentos
            .has_request(&fixture.id("atualizado"), &ana)
            .await
            .unwrap(),
        "há pedido na v2, mesmo em aberto"
    );
    assert!(
        documentos
            .has_request(&fixture.id("lido"), &ana)
            .await
            .unwrap(),
        "aceito continua sendo pedido: é isso que faz o documento aparecer"
    );
    assert!(
        !documentos
            .has_request(&fixture.id("recente"), &fixture.id("carla"))
            .await
            .unwrap(),
        "sem pedido para a Carla"
    );
    assert!(
        !documentos
            .has_request(&fixture.id("atualizado"), &fixture.id("bruno"))
            .await
            .unwrap(),
        "o pedido da v2 é da Ana, não do Bruno"
    );
}
