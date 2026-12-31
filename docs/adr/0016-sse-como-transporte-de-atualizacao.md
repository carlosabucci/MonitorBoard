# ADR 0016 — SSE como transporte de atualização do app

- **Status**: proposto
- **Data**: 31/12/2026
- **Issues**: #861 (o app consome `/events`), #1203 (frame de SSE fora do envelope)

## Contexto

O app se atualiza por polling: `useAutoSync.tsx` busca a cada `POLL_MS = 8_000` a lista inteira de cada grupo da página aberta. A auditoria mediu 14 requisições em 62 s na tela de Notificações (**13,5/min**) e 30/min na Visão geral — 1.800 por hora por cliente aberto — com `/tasks` sem paginação custando 737 kB a 2.000 tarefas e ~3,5 MB a 10 mil, **a cada ciclo**. O throttle da API é 100 req/60 s por IP (`app.module.ts`), então ~7 clientes atrás do mesmo NAT batem no teto e passam a receber 429 (auditoria P8).

Do lado do servidor o canal já existe e ninguém usa:

- `modules/events/events.controller.ts` tem a rota `@Sse()` em `GET /api/v1/events`, e `EventsBusService` (global, `Subject`) é injetável em qualquer serviço.
- `users.service.ts` já emite `user.updated`, `user.role_changed` e `user.suspended` — sem audiência: o evento sai igual para todo mundo.
- #1203 fez o `TransformInterceptor` parar de embrulhar cada frame em `{success, timestamp, data}`.

O que falta, e o que este ADR decide, é o desenho do canal: quem recebe cada evento, como a conexão se autentica, o que acontece quando ela cai, e como o app usa o evento para **invalidar** o que tem em vez de baixar tudo de novo.

Três defeitos do caminho atual entram no escopo porque atrapalham o canal:

- `LoggingInterceptor` loga uma linha por emissão do `Observable` (`tap` em `next`) — em SSE isso é uma linha por evento, para sempre.
- `app.use(compression())` bufferiza `text/event-stream`: o frame só sai quando o buffer enche.
- O `?token=` da rota atual poria um access token de 15 minutos na URL: log de proxy, histórico, e no nosso próprio log de requisição.

E um do lado do app, que o canal torna pior: `quickHash` só hasheia os primeiros 4.000 caracteres do JSON (auditoria A3), então o "mudou?" do poll já erra a cauda da lista hoje.

## Decisão

**Um stream SSE por app, autenticado por `Authorization: Bearer`, consumido por um cliente `fetch` + `ReadableStream` em `packages/api-client`, com o servidor filtrando por cargo e o app invalidando só os grupos afetados.**

### 1. Transporte e autenticação

`GET /api/v1/events`, com `Authorization: Bearer <access token>`, validado pelo mesmo `JwtStrategy` das outras rotas (não por `jwt.verify` manual dentro do controller). O `?token=` sai: ele existia só porque o `EventSource` do navegador não manda cabeçalho.

O cliente mora em `packages/api-client/src/sse.ts` (#861 já fixa esse lugar): `fetch` com cabeçalhos, `ReadableStream` e um parser de linha para `id:`, `event:` e `data:`; `AbortController` para fechar; `Last-Event-ID` na reconexão. O `apps/web/src/platform/` só injeta a base e o token, como faz com `request`.

`EventSource` fica de fora porque não manda cabeçalho, não deixa escolher backoff e esconde o status do erro — com `fetch` o 401 é distinguível de queda de rede.

### 2. Envelope e audiência

O evento que trafega é mínimo: `{ v: 1, type, at, ids }`. **A audiência não vai no fio** — ela é dado de roteamento do servidor, e mandá-la vazaria id de gente para quem não devia ver nem o id.

```ts
this.events.emit(
  'tasks.changed',
  { usuarios: [task.creatorId, task.assigneeId], cargos: ['owner', 'admin', 'manager'] },
  { ids: [task.id] },
);
```

A conexão guarda `userId`, `roleName` e as permissões do cargo (`hasPermission`), e só escreve o frame se casar com um dos critérios do escopo. **Sem escopo, o evento não é entregue a ninguém** (negar por padrão): quem emite declara quem vê, e um teste do módulo reprova `emit` sem escopo.

| tipo | escopo | por quê |
|---|---|---|
| `tasks.changed` | `usuarios: [creatorId, assigneeId]`, `cargos: ['owner','admin','manager']` | `tasks.service` deixa os três cargos verem todas; os demais veem o que criaram ou o que é deles |
| `messages.changed` | `usuarios: [recipientId]`; broadcast → `todos: true` | inbox é por usuário; broadcast é de todos |
| `notifications.changed` | `usuarios: [userId]` | notificação é de um usuário só |
| `calendar.changed` | `usuarios: [creatorId, ...attendeeIds]` | `findAll` filtra por criador ou participante |
| `finance.changed` | `permissoes: ['view:finance_reports']` | a mesma permissão que o controller exige |
| `user.changed` | `todos: true` | nome, avatar e cargo aparecem para todos |

Os nomes ficam em inglês pontuado (`tasks.changed`), como o `user.updated` que já existe no `users.service`; o rascunho da #861 escreveu `tarefa.atualizada` para a mesma ideia.

### 3. Reconexão, heartbeat e replay

- `retry: 3000` no primeiro frame; `event: ping` com `data: {}` a cada 25 s (proxy corta conexão ociosa entre 30 e 60 s).
- Cada frame leva `id:` sequencial. O barramento guarda os últimos 500 frames e, na reconexão com `Last-Event-ID: N`, reenvia de `N+1` em diante **filtrado pelo escopo daquela conexão**.
- O log de replay é do processo: com 2+ instâncias o cliente pode perder frame emitido na outra. É por isso que toda (re)conexão também ressincroniza os grupos da página aberta (item 5), e que existe uma rede de segurança: um poll a cada **5 min** mesmo com o stream de pé, que limita a idade máxima do dado em qualquer cenário. Redis pub/sub é o passo seguinte, fora deste ADR.

### 4. Backoff e fallback

Backoff 1, 2, 4, 8, 15, 30 s (teto). `401`/`403` **não** reconectam em laço: sessão inválida é problema de login, não de rede. Depois de 3 quedas em 1 min, o `useAutoSync` liga o polling de **60 s** — não os 8 s de hoje: o objetivo do ADR é sair do 8 s, e o fallback existe para não ficar sem dado, não para manter o custo antigo. Com o stream de pé, não há poll (fora a rede de segurança de 5 min).

### 5. Invalidação no app, não download de tudo

| evento | grupos |
|---|---|
| `tasks.changed` | `tasks`, `stats`, `activity` |
| `notifications.changed` | `notifications`, `stats` |
| `messages.changed` | `stats` |
| `calendar.changed` | `stats` |
| `finance.changed` | `stats` |
| `user.changed` | `user`, `team` |

Se o grupo está na página aberta, refetch imediato daquele grupo (uma requisição). Se não está, o grupo é marcado **sujo** e é buscado na próxima navegação para a página que precisa dele — o fetch de navegação já existe e não muda.

O `quickHash` sai do caminho quente: no evento, o estado vem do fetch do grupo; no poll de fallback, a comparação é uma string de revisão montada com `id` + `updatedAt` de cada item (auditoria A3), O(n) sobre dois campos em vez de `JSON.stringify` da lista inteira.

### 6. Interceptors e middleware

- `LoggingInterceptor`: em rota `@Sse`, uma linha na conexão e uma no encerramento — não uma por evento. A URL logada perde a query string.
- `TransformInterceptor` já pula `@Sse` (#1203); um teste segura isso.
- `compression()` ganha filtro que ignora `text/event-stream`; a rota manda `Cache-Control: no-cache, no-transform` e `X-Accel-Buffering: no`.

### 7. Medição

Antes: 7,5 ciclos/min × (usuário + grupos da página) = **13,5/min** na tela de Notificações, 30/min na Visão geral. Depois: 1 conexão + 0 requisição em regime, mais 1 fetch por grupo alterado, mais a rede de segurança de 5 min (~0,6/min). Com o stream caído, o fallback de 60 s dá ~3/min. O teste conta chamadas de `fetch` por minuto nos dois modos, com timer falso — o número passa a ser verificado no CI, não estimado.

## Alternativas consideradas

- **`EventSource` com `?token=`**: é o que existe hoje. Token de 15 minutos em URL, em log de proxy, em histórico e no nosso log. Descartado.
- **`EventSource` com ticket de curta duração**: resolveria o vazamento, ao custo de um endpoint, TTL e store de uso único — e o ticket continuaria viajando na URL. O cliente por `fetch` custa as mesmas ~80 linhas e resolve na raiz. Descartado.
- **WebSocket**: bidirecional, e a necessidade é só servidor → cliente; traz gateway, protocolo e dependência. Descartado.
- **Long polling ou 304**: menos código, mas mantém uma requisição por ciclo e não dá frescor de segundo. Descartado.
- **Broadcast para toda conexão**: é o mais simples e vaza título de tarefa e mensagem entre cargos. Descartado.
- **Mandar o registro alterado no frame**: o app confiaria no payload e precisaria de merge por recurso; refetch de um grupo é uma requisição e reaproveita o RBAC da rota. Descartado por ora.
- **Redis pub/sub agora**: só é necessário com 2+ instâncias, e traz infra e dependência. Fica nomeado como próximo passo.

## Consequências

- O app deixa de bater na API em regime: 13,5/min → ~0, e o throttle de 100/min por IP deixa de ser um penhasco em ~7 clientes por NAT.
- Frescor passa de "até 8 s" para "assim que o evento acontece" com o stream de pé; no fallback é de até 60 s — pior que os 8 s de hoje, aceito de propósito: o fallback é a saída de emergência, não o modo normal.
- Todo caminho de escrita passa a declarar audiência. Emissor que esquece o escopo não entrega para ninguém (falha silenciosa e segura), e o teste do módulo reprova o `emit` sem escopo.
- Barramento é do processo. Hoje a API roda em uma instância (Render); com 2+ o cliente pode ficar até 5 min defasado (rede de segurança), e a correção definitiva é Redis pub/sub.
- O replay por `Last-Event-ID` é melhor esforço: 500 frames, um processo. A garantia de dado correto vem do ressync na reconexão, não do log.
- O `packages/api-client` ganha um segundo jeito de falar com a API (stream além de requisição); os gates de cobertura do app (91 linhas / 85 ramos) passam a valer para ele.
- A API em Rust não tem a rota: paridade é escopo da #317.
