# Nível 3 — Componente

## 3.1 API Nest

```mermaid
C4Component
  title API Nest — componentes

  Container(ui, "UI do app", "React", "Quem chama")
  ContainerDb(db, "Postgres", "PostgreSQL", "Dados")
  ContainerDb(cache, "Redis", "Redis", "Cache e limite")

  Container_Boundary(api, "API Nest") {
    Component(guarda, "Guarda de sessão e cargo", "JWT + permissões", "Valida o token, resolve o cargo e barra rota sem permissão")
    Component(limite, "Limite de requisição", "Throttler", "Teto por rota e bloqueio por tentativas de login")
    Component(rotas, "Módulos de rota", "Controllers", "Uma pasta por assunto: tarefas, projetos, pessoas, financeiro, RH")
    Component(regra, "Serviços de domínio", "Services", "Regra de negócio, transação e auditoria")
    Component(contrato, "Contrato de resposta", "DTO + Swagger", "O formato que cada rota devolve, conferido pelo teste do documento")
    Component(obs, "Observabilidade", "Métricas + logs", "/api/metrics em texto do Prometheus, atrás de token")
  }

  Rel(ui, guarda, "requisição", "HTTPS/JSON")
  Rel(guarda, limite, "passa adiante", "em processo")
  Rel(limite, rotas, "entrega", "em processo")
  Rel(rotas, regra, "chama", "em processo")
  Rel(regra, db, "lê e grava", "TCP/Prisma")
  Rel(regra, cache, "cache e contadores", "TCP")
  Rel(rotas, contrato, "declara o formato", "em processo")
  Rel(obs, cache, "lê contadores", "TCP")
```

## 3.2 UI do app

```mermaid
C4Component
  title UI — componentes

  Person(time, "Pessoa do time", "Usa")

  Container_Boundary(app, "UI do app") {
    Component(casca, "Casca", "App.tsx + casca/", "Menu, navegação entre as 16 telas, tema e sessão")
    Component(telas, "Telas por assunto", "features/", "Uma pasta por tela: projetos, tarefas, equipe, financeiro, RH")
    Component(kit, "ui-kit", "packages/ui-kit", "Primitivos: botão, campo, tabela, menu, abas, tooltip")
    Component(cliente, "Cliente de API", "packages/api-client", "HTTP, envelope, erro e validação do contrato em execução")
    Component(estado, "Estado e dados", "hooks + api.ts", "Busca, cache local, atualização otimista")
  }

  Rel(time, casca, "usa")
  Rel(casca, telas, "monta")
  Rel(telas, kit, "desenha com")
  Rel(telas, estado, "pede dado")
  Rel(estado, cliente, "chama a rota")
  Rel(cliente, telas, "devolve o dado conferido")
```

O `api-client` é a única porta para fora: nenhuma tela faz `fetch` direto, e é
ali que a resposta é conferida contra o schema antes de virar dado na tela
(ADR 0009).
