<div align="center">

<img src="../../packages/ui-kit/src/assets/logo-preto.png" width="76" alt="MonitorBoard" />

# MonitorBoard

**Plataforma de gestão empresarial em um app desktop.**

Tarefas, projetos, calendário, equipe, financeiro, relatórios e comunicação interna no mesmo lugar —
um cliente desktop em **Tauri 2 + React 19** falando com uma **API NestJS** modular.

<img alt="Tauri" src="https://img.shields.io/badge/Tauri_2-24C8DB?logo=tauri&logoColor=white">
<img alt="React" src="https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB">
<img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white">
<img alt="Vite" src="https://img.shields.io/badge/Vite_7-646CFF?logo=vite&logoColor=white">
<img alt="Rust" src="https://img.shields.io/badge/Rust-000000?logo=rust&logoColor=white">
<img alt="NestJS" src="https://img.shields.io/badge/API_NestJS-E0234E?logo=nestjs&logoColor=white">
<img alt="Prisma" src="https://img.shields.io/badge/Prisma-2D3748?logo=prisma&logoColor=white">
<img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white">
<img alt="Redis" src="https://img.shields.io/badge/Redis-DC382D?logo=redis&logoColor=white">
<img alt="Docker" src="https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white">

<img src="docs/screenshots/overview.jpg" width="900" alt="Visão geral do MonitorBoard" />

</div>

> **As telas deste README são o design alvo, não o app de hoje.** Os prints mostram como o MonitorBoard vai ficar depois da reformulação visual (PR #33 e as issues do milestone): faixa escura de title bar, menu `⋯` para as ações secundárias, tipografia e cartões medidos no print de referência. O app que roda hoje é este Tauri + React, com a API NestJS, com as telas no visual anterior — o que já existe de verdade é a estrutura, a API, os testes e os dados de demonstração.

---

## Sobre

O MonitorBoard nasceu como um quadro de tarefas e cresceu para ser o sistema operacional de uma empresa pequena:
cada área tem seu módulo, todo mundo entra pelo mesmo app, e o que acontece no dia a dia (tarefa concluída, despesa
lançada, pessoa contratada, meta batida) vira dado no painel.

Duas decisões guiaram o projeto:

- **Desktop primeiro.** É um app que fica aberto o dia inteiro, com ícone na bandeja, início automático e atualização
  silenciosa. Tauri entrega isso com um binário leve, em vez de um Electron de 150 MB.
- **API separada do cliente.** O app desktop e a API evoluem em repositórios próprios
  ([`server/nest-api`](../../server/nest-api)), com contrato HTTP versionado em `/api/v1`.

## Funcionalidades

| Área | O que tem |
| --- | --- |
| **Trabalho** | Tarefas com prioridade, prazo, responsáveis e etiquetas · projetos com progresso e prazo · calendário mensal/semanal/agenda com convites e notificações · caixa de entrada interna com pastas, busca, estrela, arquivo e lixeira · comunicados |
| **Gestão** | OKRs por trimestre com progresso · relatórios com KPIs, tendência financeira, desempenho do time, NPS, operação e atividade · painel de gestão de usuários, convites e auditoria |
| **Pessoas** | Diretório da equipe com presença em tempo real · pulse surveys · kudos · vagas e etapas de recrutamento · notas de RH |
| **Financeiro** | Receitas, despesas e transferências · folha com custo por pessoa · margem, lucro e saúde financeira · simulador de preço |
| **Conta** | Login com JWT (access + refresh) · 2FA por TOTP com QR code · sessões ativas com revogação · troca de senha e exclusão de conta |
| **Aparência** | Tema claro e escuro · paleta customizável · fundo próprio · interface em português |

## Prints

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/reports.jpg" alt="Central de relatórios"></td>
    <td width="50%"><img src="docs/screenshots/calendar.jpg" alt="Calendário"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Relatórios</b> — KPIs, tendência financeira e desempenho do time</sub></td>
    <td align="center"><sub><b>Calendário</b> — mês, semana e agenda, com eventos e reuniões</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/projects.jpg" alt="Projetos"></td>
    <td width="50%"><img src="docs/screenshots/todo.jpg" alt="Tarefas"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Projetos</b> — progresso, prazo e time de cada projeto</sub></td>
    <td align="center"><sub><b>Tarefas</b> — prioridade, responsável e prazo</sub></td>
  </tr>
</table>

## Arquitetura

```mermaid
flowchart LR
  subgraph Desktop["MonitorBoard · Tauri 2"]
    direction TB
    UI["React 19 + TypeScript<br/>16 telas · tema claro/escuro"]
    Core["Core em Rust<br/>bandeja · autostart · store · updater"]
    Client["api.ts<br/>cliente HTTP + refresh de token"]
    UI --> Client
    UI <--> Core
  end

  subgraph Server["server/nest-api · NestJS"]
    direction TB
    Guard["Auth · 2FA TOTP · RBAC · rate limit"]
    Domain["21 módulos de domínio<br/>tarefas · projetos · financeiro · RH · OKR"]
    Guard --> Domain
  end

  Client -->|"HTTPS · /api/v1"| Guard
  Domain --> PG[("PostgreSQL<br/>Prisma")]
  Domain --> RD[("Redis<br/>cache")]
  Domain --> Mail["E-mail transacional"]
  Core -.->|"manifesto de atualização"| Guard
```

O app não guarda regra de negócio: ele renderiza estado, aplica permissões por cargo na interface e sincroniza
com a API. A API é quem valida, autoriza e persiste — inclusive o RBAC, que existe nos dois lados.

### Fluxo de sessão

```mermaid
sequenceDiagram
  participant U as Usuário
  participant App as MonitorBoard
  participant API as server/nest-api
  U->>App: e-mail + senha
  App->>API: POST /auth/login
  API-->>App: accessToken + refreshToken (+ requires2FA)
  App->>API: GET /auth/me e pré-carga do painel
  API-->>App: perfil, stats, tarefas, mensagens…
  Note over App,API: access token expira → POST /auth/refresh<br/>renova sozinho e repete a chamada
```

## Estrutura

```
MonitorBoard/
├── src/                    # interface React
│   ├── App.tsx             # shell, navegação, tema e estado global
│   ├── AuthScreen.tsx      # login, cadastro com convite, 2FA
│   ├── Page*.tsx           # uma tela por módulo
│   ├── api.ts              # cliente da API (tipos + refresh)
│   ├── permissions.ts      # cargos e o que cada um enxerga
│   ├── useAutoSync.tsx     # sincronização em segundo plano
│   └── hooks/              # presença e updater
├── src-tauri/              # core em Rust
│   ├── src/lib.rs          # plugins, bandeja, comandos
│   ├── capabilities/       # permissões do app
│   └── tauri.conf.json     # janela, bundle, updater
├── public/                 # logos e ícones
└── docs/screenshots/       # imagens deste README
```

## Stack

| Camada | Escolha | Por quê |
| --- | --- | --- |
| Shell desktop | Tauri 2 | binário pequeno, APIs nativas (bandeja, autostart, updater) e WebView do sistema |
| Interface | React 19 + TypeScript | estado previsível para telas densas e tipagem ponta a ponta |
| Build | Vite 7 | dev server rápido e build enxuto |
| Core | Rust | plugins, bandeja, comandos nativos e updater assinado |
| API | NestJS + Prisma | módulos independentes, DTOs validados e migrations versionadas |
| Dados | PostgreSQL + Redis | dados relacionais e cache/sessão |

## Rodando localmente

Pré-requisitos: **Node 20+**, **Rust** (para o app desktop) e a API rodando.

```bash
# 1. dependências
npm install

# 2. só a interface, no navegador (http://localhost:1573)
npm run dev

# 3. app desktop com hot reload
npm run tauri dev

# 4. instalador (NSIS/MSI no Windows)
npm run tauri build
```

Por padrão o app em desenvolvimento conversa com a API local em `http://localhost:3000/api/v1`.
Em produção ele usa a URL definida em `src/api.ts` e em `vite.config.ts` (proxy `/api`).

> Para rodar a API: instruções em [`server/nest-api`](../../server/nest-api/README.md) —
> `docker compose up -d` sobe PostgreSQL e Redis, depois `npm run prisma:migrate` e `npm run start:dev`.

## Segurança

- JWT de acesso curto + refresh token rotativo, com renovação transparente no cliente
- 2FA por TOTP com QR code e confirmação por código
- RBAC por cargo (21 perfis, do owner ao estagiário), aplicado na API e refletido na interface
- Rate limiting por IP, proteção contra força bruta e bloqueio progressivo
- Helmet, CORS por allowlist (incluindo as origens nativas do Tauri) e validação de todo payload
- Log de auditoria de ações sensíveis e sessões revogáveis uma a uma
- Nenhum segredo no repositório: o token do updater é injetado no build, não versionado

## Atualizações

O app usa o updater do Tauri com assinatura minisign. O endpoint publica um manifesto com versão, notas e
URL do pacote; o app baixa e instala em segundo plano, sem interromper o que a pessoa está fazendo.

## Autor

**Carlos Abucci** · [GitHub](https://github.com/carlosabucci) · [Portfólio](https://carlos-abucci.vercel.app)
