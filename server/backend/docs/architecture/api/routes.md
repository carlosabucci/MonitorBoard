# Contrato REST v1

Prefixo `/api/v1`. Envelope de sucesso e corpo de erro iguais aos do NestJS.

| Método | Rota | Resposta |
| --- | --- | --- |
| GET | `/api/v1/health` | `{success, timestamp, data: {status, db, version, commit}}`; `503` com `db: "down"` |
| GET | `/api/v1/version` | `{success, timestamp, data: {version, commit, builtAt}}` |
| GET | `/api/v1` | `{status, app, version, timestamp, environment}`, como a raiz do Nest |
| GET | `/api/v1/health/live` | `{status: "ok", timestamp}`; `200` enquanto o processo responde |
| GET | `/api/v1/health/ready` | `{status, timestamp, checks: {database: {status, latencyMs}}}`; `503` quando o banco não responde, quando não há banco (`detail: "banco não configurado"`) ou quando o processo está desligando (`detail: "desligando"`) |
| GET | `/api/v1/tasks?page&limit&filter` | `{success, timestamp, data: {data: Task[], meta: {total, page, limit, totalPages, hasNext, hasPrev}}}` |
| GET | `/api/v1/tasks/stats` | `{success, timestamp, data: {total, pending, done, urgent}}` |
| GET | `/api/v1/tasks/chart?days` | `{success, timestamp, data: [{day, date, created, completed}]}`; `days` de 1 a 30 (padrão 7, acima do teto corta em 30), série do `CURRENT_DATE` do banco, mesmo recorte por cargo da listagem |
| POST | `/api/v1/tasks` | `{success, timestamp, data: Task}`, `200` como o Nest |
| PATCH | `/api/v1/tasks/:id` | `{success, timestamp, data: Task}`; `403` sem permissão, `404` inexistente, `400` id que não é UUID |
| DELETE | `/api/v1/tasks/:id` | `{success, timestamp, data: {message: "Tarefa removida"}}` |

## Atualizador

| Método | Rota | Resposta |
| --- | --- | --- |
| GET | `/api/v1/updates/latest` | o `update-manifest.json` lido, **fora do envelope** (o Nest responde esta rota com `@Res`, então o interceptor não a embrulha); `404` de corpo vazio quando não há versão configurada |
| GET | `/api/v1/updates/download/:platform` | o bundle como anexo (`application/octet-stream`, `Content-Disposition: attachment`), `200`; `401 {"message":"Unauthorized"}` sem `X-Update-Token` igual ao `UPDATER_SECRET`; `404 "Arquivo de atualização não encontrado"` quando o arquivo não está no disco |

Os arquivos vêm de `UPDATES_DIR` (padrão `updates/`): `update-manifest.json` na raiz e os bundles
em `releases/`. `windows` baixa o `MonitorBoard_<versão>.nsis.zip`; as outras plataformas, o
`.tar.gz`. O Nest procura o arquivo por tentativa dentro da própria árvore; o Rust lê de um
diretório só, que é a variável (item 27 do doc de divergências).

## Saúde, prontidão e a raiz

A raiz e as rotas de saúde respondem no envelope `{success, timestamp, data}`, como todas as
outras: o `TransformInterceptor` do Nest embrulha todo corpo de sucesso, inclusive o destas rotas.
A sonda do cluster olha o código HTTP; o contrato compara o `data` campo a campo.

- `/api/v1` é a identidade do processo: nome (`APP_NAME`), versão do binário e ambiente
  (`APP_ENV`), no mesmo formato do `AppService` do Nest.
- `/health/live` responde `200` enquanto o processo puder responder. É a sonda de liveness: banco
  fora **não** reinicia o pod.
- `/health/ready` responde `503` quando o banco não responde, quando não há banco configurado ou
  quando o processo recebeu o sinal de encerramento — a sonda de readiness tira a instância do
  rodízio nesses três casos, que são os do `Deployment` em `server/k8s/`. O desligamento não
  pergunta ao banco: quem está saindo já não está pronto.
- A bandeira do desligamento (`Draining`) sobe no primeiro `SIGTERM`/`Ctrl+C`, antes de o servidor
  parar de aceitar conexão. O `NestJS` ainda tem uma janela de drenagem (`SHUTDOWN_TIMEOUT_MS`,
  10 s) entre a bandeira e o fechamento; o Rust fecha o listener na hora e deixa o `axum` terminar
  as requisições em voo. Igualar a janela é decisão própria, com issue.

Erro: `{ "message": ... }` e nada mais — é o que o `main.ts` do NestJS responde (o último dos dois
filtros `@Catch()` registrados ganha, e ele manda só a mensagem; ver ADR 0006). Rota inexistente
responde 404 com `Cannot <MÉTODO> <caminho>`.

`/api/v1/tasks` e `/api/v1/tasks/stats`:

- `page` (padrão 1) e `limit` (padrão 20, teto 100); `filter=pending` (`todo`, `in_progress`,
  `review`), `filter=done` ou vazio para tudo. `page`/`limit` que não são inteiros respondem `400`
  com a mensagem do parâmetro — o NestJS responde `500` hoje, e a divergência entra em
  `docs/contract-divergences.md` na fatia 5 da #19.
- recorte por cargo: `owner`, `admin` e `manager` veem tudo; os demais veem só onde são
  responsável ou criador. Ordem: `priority desc`, `dueDate asc`, `createdAt desc`.
- `401` sem identidade. Até a #20 a identidade só existe com a feature `contract-test`
  (cabeçalhos `x-user-id` e `x-role`), como decidido no [ADR 0005](../adr/0005-identidade-ate-a-20.md).

Escrita de tarefa:

- `POST` aceita `title` (1..500), `description` (até 4000), `tag`, `tagClass`, `priority`,
  `assigneeId`, `projectId` e `dueDate`; chave fora dessa lista falha, como o `.strict()` do zod.
  `title`, `description`, `tag` e `tagClass` são sanitizados (`& < >` escapados). Defaults:
  `tag` "Geral", `tagClass` "tag-default", `priority` medium.
- `PATCH` aceita os mesmos campos, todos opcionais, mais `status` e `done`. `done: true` conclui;
  `done: false` com `status: done` reabre para `todo`; `completedAt` acompanha.
- Permissão: editar exige cargo de administração, ser o criador ou ser o responsável; remover
  exige administração ou ser o criador. `403` com a mensagem do Nest.
- Corpo inválido responde `500`, como o Nest hoje: está em
  [`docs/contract-divergences.md`](../../contract-divergences.md), item 1.

## Anexo privado

| Método | Rota | Corpo |
|---|---|---|
| POST | `/api/v1/attachments/upload-url` | `{purpose, contentType, byteSize, filename}` → `201 {attachmentId, uploadUrl, expiresAt}`; a URL vale 10 min e o `PUT` vai direto no balde |
| POST | `/api/v1/attachments/:id/complete` | `{sha256}` → `200 {id, byteSize, contentType}`; confere tamanho e tipo real (primeiros bytes) no balde |
| GET | `/api/v1/attachments/:id/url?disposition=inline\|attachment` | `200 {url, expiresAt}`; a URL vale 60 s |
| DELETE | `/api/v1/attachments/:id` | `200 {message}`; marca lógica primeiro, objeto depois |

As rotas só existem com balde configurado (`S3_BUCKET`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`,
`AWS_SECRET_ACCESS_KEY`, e `AWS_ENDPOINT_URL` no local, como no ADR 0014). Propósitos: `recibo` e
`documento` aceitam imagem e PDF até 10 MB; `avatar` aceita imagem até 2 MB. O nome original nunca
vira caminho — a chave é `<purpose>/<aaaa>/<mm>/<uuid>`. Dono lê e apaga o próprio anexo;
`manage:users` lê e apaga de qualquer um, até a matriz por módulo da #314 entrar.

## Fila de aprovação

| Método | Rota | Corpo |
|---|---|---|
| GET | `/api/v1/approvals?kind=&status=&mine=true` | `{success, timestamp, data: {items: Pedido[]}}`, do mais recente para o mais antigo, teto de 100 |
| PATCH | `/api/v1/approvals/:id/decision` | `{success, timestamp, data: Pedido}`; `400` na recusa sem motivo, `403` no próprio pedido, `404` no pedido que não existe, `409` na decisão diferente de uma já tomada |

`Pedido` é `{id, kind, subjectId, decision, reason, decidedAt, createdAt, requester}`. `mine=true` é a lista
dos próprios pedidos e vale para qualquer sessão; a fila inteira (pedido de outras pessoas) exige
`manage:users` até a matriz por módulo da #314 entrar, e a mesma decisão repetida devolve `200` sem
duplicar efeito. Cada decisão grava `AuditLog` com a ação `approval_decision`, na mesma transação.

## Auditoria

| Método | Rota | Resposta |
| --- | --- | --- |
| GET | `/api/v1/audit?page&limit&userId&action` | `{success, timestamp, data: {data: Linha[], meta}}`, da mais recente para a mais antiga; `limit` padrão 50, teto 100 |
| GET | `/api/v1/audit/summary` | `{totalLastWeek, logins, roleChanges, sensitiveActions}` dos últimos sete dias |

As duas rotas exigem `view:audit_logs` (o `@Auth('view:audit_logs')` do controller). `Linha` é
`{id, userId, action, resource, resourceId, oldValue, newValue, ipAddress, userAgent, metadata,
createdAt, user}`, com `user` = `{id, name, email, roleName}` ou `null`. `page`/`limit` que não são
inteiros respondem `400`, como as outras listas. Ações sensíveis no resumo: `finance_view`,
`hr_view`, `user_delete` e `user_suspend`.

## Mensagens

| Método | Rota | Resposta |
| --- | --- | --- |
| GET | `/api/v1/messages/inbox?page&limit` | `{success, timestamp, data: Mensagem[]}` — diretas para quem chama e broadcasts dos outros, paginadas: `page` começa em 1, `limit` padrão 100 e teto 100; `page`/`limit` que não são inteiros respondem `400` |
| GET | `/api/v1/messages/sent` | as enviadas por quem chama, menos as que ele apagou da própria caixa |
| GET | `/api/v1/messages/unread-count` | `{count}` |
| GET | `/api/v1/messages/:id` | a mensagem crua com `sender` e `recipient`; `404 "Mensagem não encontrada"`, `403 "Acesso negado"` para quem não é remetente nem destinatário |
| POST | `/api/v1/messages` | `201` com a mensagem; `recipientId` e `body` obrigatórios; `404 "Destinatário não encontrado"` |
| POST | `/api/v1/messages/broadcast` | `201`; exige `manage:users`; grava também a notificação `📢 assunto` para cada conta ativa, menos o remetente |
| PATCH | `/api/v1/messages/:id/read` · `/star` · `/archive` | a mensagem sem os recortes de pessoa, como o `prisma.update` sem `include`; a estrela alterna |
| DELETE | `/api/v1/messages/:id` | `{message: "Mensagem removida"}`; do remetente marca `senderDeleted`, do destinatário marca `deletedAt` |

A caixa de entrada devolve `{id, subject, preview, isBroadcast, unread, starred, archived, deleted, time,
createdAt, folder: "inbox", sender}`, onde `preview` são as primeiras 120 letras do corpo em uma linha
(com `…` quando corta). O corpo inteiro **não** vai na lista: ele vem no `GET /messages/:id`, que o
painel busca quando a mensagem abre; as enviadas devolvem `folder: "sent"` e `recipient`. `time` é o
texto relativo do Nest ("Agora", "Há 5 min", "Há 3h", "Ontem", "Há 3 dias").

## Atividade

| Método | Rota | Resposta |
| --- | --- | --- |
| GET | `/api/v1/activity?limit` | `{success, timestamp, data: Atividade[]}`, da mais recente para a mais antiga; exige sessão |

`Atividade` é `{id, text, boldParts, dotColor, time, createdAt, user}`, com `user` = `{id, name,
initials, avatarGradient}` ou `null` quando a conta saiu. `time` é o texto relativo do Nest
("Há 5 min", "Há 3h", "Há 3 dias"), e `limit` (padrão 20) que não é inteiro responde `400
"limit precisa ser um número inteiro"` — o Nest respondia `500` até esta fatia (divergência 22).

## Cargos

| Método | Rota | Resposta |
| --- | --- | --- |
| GET | `/api/v1/roles` | `{success, timestamp, data: Cargo[]}` — os 21 cargos, sem exigir sessão (`@Public()` no Nest) |
| GET | `/api/v1/roles/:roleName/permissions` | `{success, timestamp, data: Cargo}`, e `data: {}` quando o cargo não existe; exige sessão |
| GET | `/api/v1/roles/:roleName/check/:permission` | `{success, timestamp, data: {roleName, permission, allowed}}`; exige sessão |

## Estatísticas

| Método | Rota | Corpo |
|---|---|---|
| GET | `/api/v1/stats` | `{success, timestamp, data: {inbox, inboxUnread, todo, todoPending, notifications, onlineNow, onlineTotal}}`; exige sessão |

Os sete contadores saem de um SELECT só (mensagens, tarefas, notificações e pessoas), e a rota entra
na família de leitura cara do limite de requisição (#838), junto de `/reports`.

## Time

| Método | Rota | Corpo |
|---|---|---|
| GET | `/api/v1/team` | `{success, timestamp, data: Membro[]}`, em ordem de nome; contas ativas e não apagadas |
| GET | `/api/v1/team/stats` | `{success, timestamp, data: {total, online, away, offline, pending}}` |
| GET | `/api/v1/team/:id/comments` | `{success, timestamp, data: Comentario[]}`, do mais recente para o mais antigo; `404` quando a pessoa não existe |
| POST | `/api/v1/team/:id/comments` | `{success, timestamp, data: Comentario}`, `201`; `400` com o motivo quando o texto é vazio ou passa de 2000 caracteres |
| PATCH | `/api/v1/team/status` | `{success, timestamp, data: {id, status}}`; `400` quando a presença está fora de `online`/`away`/`offline` |

`Membro` é `{id, name, initials, dept, avatarGradient, avatarUrl, status, roleName, lastLoginAt, email,
createdAt, role, roleBg, roleColor}`. `role`, `roleBg` e `roleColor` saem do `ROLE_META` — o rótulo e a cor
do cargo —, e cargo fora da lista cai no texto cru e na cor padrão. `Comentario` é
`{id, body, createdAt, author}` com `author` = `{id, name, initials, avatarGradient, avatarUrl}`.

`Cargo` é `{key, label, color, permissions}`; o `owner` responde `permissions: ["*"]`, como o
`ROLE_PERMISSIONS` do Nest. A matriz vem de `libs/domain/src/role.rs` — não há tabela nem
repositório no caminho, e cargo ou permissão fora da lista dá `allowed: false`.

## Comunicados

| Método | Rota | Resposta |
| --- | --- | --- |
| GET | `/api/v1/announcements` | `{success, timestamp, data: Comunicado[]}`, fixados primeiro e depois os mais recentes |
| GET | `/api/v1/announcements/:id` | `{success, timestamp, data: Comunicado}`, e `data: {}` quando o id não existe |
| POST | `/api/v1/announcements` | `201` com o comunicado criado; exige `create:announcement` |
| PATCH | `/api/v1/announcements/:id` | `200` com o comunicado; exige `create:announcement`; `404` quando o id não existe |
| DELETE | `/api/v1/announcements/:id` | `200 {message: "Comunicado removido"}`; exige `delete:any`; `404` quando o id não existe |

Corpo do `POST`: `title` (1..300), `body` (pelo menos 1 caractere), `tag` (padrão `Update`),
`tagBg` (padrão `var(--blue-tint)`), `tagColor` (padrão `var(--blue)`) e `pinned` (padrão `false`).
Chave fora dessa lista é ignorada, como no `z.object()` sem `.strict()` do Nest. `PATCH` aceita os
mesmos campos, todos opcionais. A publicação grava também a linha de `Activity`
(`publicou o comunicado {título}`), que é o que a tela de atividade lê.

As 118 rotas do NestJS entram por domínio, uma issue cada (#150 a #161), com o contrato
de cada uma em `packages/contracts` (#90).
