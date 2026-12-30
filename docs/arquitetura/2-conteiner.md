# Nível 2 — Contêiner

O que roda como processo separado e como cada um conversa com o outro.

```mermaid
C4Container
  title MonitorBoard — contêineres

  Person(time, "Pessoa do time", "Usa o app")

  Container_Boundary(desktop, "Máquina de quem usa") {
    Container(casco, "Casco Tauri", "Rust + WebView", "Janela nativa, bandeja, atalhos e atualização")
    Container(ui, "UI do app", "React + Vite + TypeScript", "Todas as telas; fala com a API por HTTP")
  }

  Container_Boundary(servidor, "Servidor") {
    Container(api, "API Nest", "Node + NestJS", "Regra de negócio, autenticação, autorização e auditoria; /api/v1")
    Container(core, "Core Rust", "Rust + axum", "Serviço de domínio que a API chama para as rotas migradas")
    ContainerDb(db, "Postgres", "PostgreSQL", "Dados de todas as telas, com auditoria")
    ContainerDb(cache, "Redis", "Redis", "Cache, limite de requisições e fila")
  }

  Rel(time, casco, "abre")
  Rel(casco, ui, "hospeda", "WebView")
  Rel(ui, api, "chama as rotas", "HTTPS/JSON, /api/v1")
  Rel(api, db, "lê e grava", "TCP/Prisma")
  Rel(api, cache, "cache e limite", "TCP")
  Rel(api, core, "rotas migradas", "HTTP interno")
  Rel(core, db, "lê e grava", "TCP/sqlx")

  UpdateLayoutConfig($c4ShapeInRow="2", $c4BoundaryInRow="1")
```

Notas que o desenho não mostra:

- A UI **não** fala com o Postgres nem com o Redis: toda leitura passa pela API.
- O casco Tauri não tem regra de negócio; ele abre a janela, guarda a sessão do
  sistema e entrega o bundle de atualização.
- A API e o core compartilham o mesmo Postgres: a migração de rotas é incremental
  e as duas metades enxergam a mesma tabela.
