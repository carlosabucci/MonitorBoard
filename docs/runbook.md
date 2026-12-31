# Runbook de deploy

**Revisado em:** 28/12/2026 · **Revisar até:** 28/03/2027
Runbook não revisado em três meses é runbook velho: se você está lendo isto depois da data, confira os
comandos antes de confiar neles.

**O que está versionado e o que não está** — leia antes de tudo:

| Peça | Onde vive | Versionado? |
| --- | --- | --- |
| Imagem da API | `server/nest-api/Dockerfile` | sim |
| Checks de CI | `.github/workflows/` | sim (mas nenhum publica) |
| Config do provedor (Render) | painel do Render | **não** — risco conhecido, ver §6 |
| Chave de assinatura do updater | cofre, injetada no build | não, de propósito |
| Manifesto do updater | `server/nest-api/src/modules/updates/update-manifest.json` | sim |

Não existe workflow de deploy no repositório: o CI valida, não publica. Deploy é passo manual, e é por
isso que este documento existe.

---

## 0. Ambiente local do zero

```bash
git clone <repo> && cd MonitorBoard
npm ci
npm run ambiente
```

O `npm run ambiente` (`scripts/dev.mjs`) cria `server/nest-api/.env` a partir do
`.env.example` quando não existe, sobe `server/compose.yml` com o perfil `dev` e
espera os `healthcheck` ficarem saudáveis antes de imprimir as URLs.

| O que | Onde |
| --- | --- |
| UI (Vite, hot reload) | http://localhost:1573 |
| API | http://localhost:3000/api/v1/health |
| Swagger | http://localhost:3000/api/docs |
| Postgres | localhost:5432 (`inserth` / `inserth_db`) |
| Redis | localhost:6379 |

- Só banco e cache: `npm run ambiente -- --infra`.
- Log da API: `docker compose -f server/compose.yml logs -f api`.
- Derrubar tudo: `npm run ambiente -- --derrubar` (os volumes ficam; use
  `docker compose -f server/compose.yml down -v` para apagar os dados).
- Os segredos do `.env.example` são de desenvolvimento. Não use em produção.

### `npm ci` que trava (#1030)

`npm ci` parado por minutos, sem mensagem de erro, é rede: o npm fica em `fetch` sem
prazo até o registry responder, e a auditoria automática é uma segunda ida à rede no
mesmo passo. Quando acontecer, repita com prazo e sem auditoria:

```bash
npm ci --no-audit --no-fund --fetch-retries 5 --fetch-retry-maxtimeout 60000
```

Os mesmos ajustes estão nos workflows (`.github/workflows/*.yml`), junto de
`timeout-minutes` em cada job: sem isso, um passo travado podia segurar o runner pelo
teto padrão do GitHub, de seis horas. Instalação saudável leva 10 a 15 s com cache; se
passar de um minuto, é rede — vale conferir o status do registry antes de suspeitar do
`package-lock.json`.

---

### HTTPS local com domínio único (#835)

Com o perfil `dev` no ar, o Caddy serve o ambiente em `https://monitorboard.localhost`: `/api/*` vai
para a API e o resto para a UI. O certificado é gerado pelo próprio Caddy.

```bash
docker compose -f server/compose.yml --profile dev up -d
curl -k https://monitorboard.localhost/api/v1/health   # 200 antes de confiar na CA
```

- **Confiar na CA uma vez**: `docker compose -f server/compose.yml cp caddy:/data/caddy/pki/authorities/local/root.crt ./root.crt`
  e importe no navegador (Chrome/Edge: Configurações → Privacidade → Certificados → Autoridades; no
  Firefox é o gerenciador de certificados dele).
- **Domínio novo em Rust (#956)**: o app fala uma origem só (`/api/v1/...`). O `server/Caddyfile` manda
  cada prefixo para quem atende: `/api/v1/attachments/*` e `/api/v1/approvals/*` vão para o serviço
  `backend-rust` do Compose (respondem 502 até os serviços existirem), e todo o resto de `/api/*` vai
  para o Nest. `npm run estrutura` confere que todo prefixo do Caddy aponta para um serviço que existe
  no Compose, na mesma porta.
- **Porta 443 ocupada**: troque a porta do serviço `caddy` no Compose (`'8443:443'`) e acesse
  `https://monitorboard.localhost:8443`; a origem em `ALLOW_SERVERS` passa a incluir a porta.
- **Limpar**: `docker compose -f server/compose.yml down` derruba os containers e mantém o volume;
  `down -v` apaga também o certificado e a CA, e a próxima subida gera outra.
### S3, SQS e Lambda locais (#834)

O MiniStack sobe no perfil `dev` e responde os três serviços na 4566. O backend aponta para ele com
`AWS_ENDPOINT_URL` (veja `server/backend/.env.example`); em produção a variável não existe.

```bash
docker compose -f server/compose.yml --profile dev up -d ministack
npm run aws:local          # cria o bucket e a fila (rodar de novo não duplica)
npm run aws:local -- --verificar
```

- **Ver a fila**: `curl -s "http://localhost:4566/000000000000/monitorboard-mail?Action=GetQueueAttributes&AttributeName.1=ApproximateNumberOfMessages"`.
- **Publicar uma mensagem de teste**: `curl -s -X POST http://localhost:4566/ -d "Action=SendMessage&QueueUrl=http://localhost:4566/000000000000/monitorboard-mail&MessageBody=oi"`.
- **Saúde do emulador**: `curl -s http://localhost:4566/_ministack/health`.
- **Limpar**: `npm run aws:local -- --limpar` apaga bucket e fila; `docker compose -f server/compose.yml down -v` apaga também o volume de estado.
- **Lambda**: ainda não há função para subir. O `mailer` é um binário local (`cargo run -p monitorboard-mailer -- lambdas/mailer/events/verify-email.json`); o handler e o produtor da fila entram com o auth (#20).
### Kubernetes local como vitrine (#843)

Não é o alvo de deploy (ADR 0015): é um cluster kind na máquina, para ver a aplicação rodando com
sonda, réplica e orçamento de interrupção.

```bash
# ferramentas: docker, kind e kubectl no PATH
npm run k8s:local              # constrói a imagem, carrega no cluster e aplica o overlay local
kubectl get pods -n monitorboard
kubectl logs -n monitorboard deploy/monitorboard-api --tail=50
kubectl port-forward -n monitorboard svc/monitorboard-api 8080:80   # API em localhost:8080
npm run k8s:local -- --limpar  # derruba o cluster
```

- **Secret**: copie `server/k8s/base/secret.example.yaml` para `secret.yaml` (que não é versionado),
  preencha e `kubectl apply -f`. Sem ele o pod sobe, mas a API responde `not_configured` no health.
- **HPA**: `kubectl get hpa -n monitorboard` só mostra métrica com `metrics-server` no cluster. No
  kind ele precisa do `--kubelet-insecure-tls`; sem isso a coluna fica `<unknown>`, e o manifesto
  não tem culpa.
- **Derrubar um pod de propósito**: `kubectl delete pod -n monitorboard -l app.kubernetes.io/name=monitorboard-api --wait=false`
  e o `kubectl get pods -w` mostra o outro atendendo (é o que o PDB protege).

## 1. Deploy da API (Nest hoje, Rust depois)

A API em produção é a Nest. Ela sai quando o Rust tiver paridade (#317, ADR 0006). Enquanto isso, o
deploy da API é o da Nest.

### 1.1 Pré-requisitos

- Acesso ao painel do Render (serviço `monitorboard-api`).
- Acesso ao banco de produção (para as migrations).
- `main` verde: os sete checks do PR já rodaram; nada entra quebrado.

### 1.2 Antes de subir: migrations

Migration roda **antes** do código novo, e cada uma precisa ser compatível com a versão anterior: o
rollback é re-deploy do código antigo, e o banco não volta sozinho. Mudança destrutiva entra em duas
etapas, com o plano de rollback escrito no PR (§3.3).

```bash
cd server/nest-api
npm ci --legacy-peer-deps
npx prisma migrate deploy      # aplica, em ordem, o que está em prisma/migrations
npx prisma migrate status      # tem que dizer "Database schema is up to date!"
```

- `migrate deploy` não gera nem altera migration: aplica o que está versionado. Quem escreve migration é
  `migrate dev`, e **nunca** em produção.
- **Primeira vez num banco que já existia** — o do Render nasceu de `db push`, então tem as tabelas e não
  tem `_prisma_migrations`: rode `npx prisma migrate resolve --applied 0_init` antes, senão o `deploy`
  tenta criar tudo de novo e falha. O passo está no §3.0, com o backup do §3.1 feito antes.
- Se `migrate status` reclamar de migration pendente ou de drift, **pare**. Drift se resolve com alguém
  olhando o banco, nunca com `migrate reset` (isso apaga o banco).

Verificação: `migrate status` limpo, e o `_prisma_migrations` do banco com a última migration aplicada.
Se não aparecer, **pare** antes do deploy.

### 1.3 Build da imagem (conferência local)

```bash
docker build -t monitorboard-api:local server/nest-api
docker run --rm -p 3000:3000 --env-file server/nest-api/.env.local monitorboard-api:local
```

A imagem é multi-stage (`node:20-alpine`), roda como usuário `nestjs` (uid 1001), expõe 3000 e sobe com
`node dist/src/main.js`.

### 1.4 Deploy

O deploy em produção é feito pelo painel do Render a partir da `main`. Passos no painel:

1. Serviço `monitorboard-api` → **Manual Deploy** → *Deploy latest commit*.
2. Acompanhe o log até `Nest application successfully started`.
3. Se o build falhar, **não** faça deploy de outro commit por cima: corrija na `main` e volte ao passo 1.

Variáveis de ambiente que o serviço precisa ter (o código falha cedo se faltar):

- `DATABASE_URL` — Postgres de produção.
- `JWT_SECRET` e `JWT_REFRESH_SECRET` — sem default, de propósito (#318).
- `CORS_ORIGINS` — origens permitidas; o log lista quais entraram.
- `PORT` — 3000 no Render.
- `COMPANY_INVITE_CODE` — sem default.
- `TOTP_ENC_KEY` — chave que cifra o segredo de 2FA no banco (mínimo 32 caracteres; gere com
  `openssl rand -base64 48`). **Obrigatória nas duas APIs**: a em Rust sai na subida sem ela, e
  a em Nest falha a validação de ambiente. Trocá-la depois exige a migração abaixo, senão todo
  segredo já cifrado fica ilegível.
- A API em Rust usa as mesmas (`JWT_SECRET`, `JWT_REFRESH_SECRET`, `COMPANY_INVITE_CODE`, `TOTP_ENC_KEY`) e
  **não sobe** sem elas: o processo sai com o nome da que faltou. Antes ele subia sem as rotas de
  sessão, o que escondia o erro até o primeiro login.
- SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`) — o envio de e-mail falha silencioso sem
  eles; o log de boot tem o health check de SMTP.

### 1.4.1 Migração do segredo de 2FA (uma vez, à mão)

O segredo TOTP passou a ser gravado cifrado (`enc:v1:`) nas duas APIs. **O que foi gravado antes
da `TOTP_ENC_KEY` existir está em texto claro no banco** — qualquer leitura do banco entrega o
segundo fator inteiro — e **não abre mais**: as duas APIs recusam valor sem o prefixo (falha
fechada), e quem tem linha antiga vê "2FA indisponível" no login até a linha ser cifrada ou o
segundo fator ser recadastrado. São duas saídas:

1. rodar a migração abaixo, que re-cifra as linhas sem o prefixo; ou
2. não rodar nada e pedir para essas pessoas **recadastrarem o segundo fator** no app
   (desligar e ligar de novo o 2FA), o que grava um segredo novo já cifrado.

Responde **503 "2FA indisponível"** (falha fechada, não 400) em três casos: a chave ausente na
instância, a chave trocada sem migração e a linha antiga em texto claro. Nos três o segredo não
abre e o 2FA não opera, em vez de cair para um caminho inseguro.

A migração é um passo manual e **não** roda na subida nem no deploy:

```bash
cd server/backend
DATABASE_URL=... TOTP_ENC_KEY=... cargo run -p monitorboard-api --bin encrypt-totp
```

O comando imprime quantos segredos estavam em texto claro e quantos cifrou, e é idempotente:
só toca em linha sem o prefixo. Rode com o banco de produção só depois de o serviço com
`TOTP_ENC_KEY` estar no ar.

### 1.5 Verificação pós-deploy

Uma coisa de cada vez, na ordem:

```bash
# 1. a API está de pé e é a versão nova?
curl -s https://monitorboard-api.onrender.com/api/v1 | jq '{status, version, environment}'
# esperado: {"status":"ok","version":"1.0.0","environment":"production"}

# 2. rota autenticada responde (401 sem token é resposta certa, 500 não)
curl -s -o /dev/null -w '%{http_code}\n' https://monitorboard-api.onrender.com/api/v1/auth/me
# esperado: 401

# 3. login funciona de verdade (troque pelos dados de teste, nunca os de uma pessoa)
curl -s -X POST https://monitorboard-api.onrender.com/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"teste@inserth.com","password":"..."}' | jq 'has("accessToken") or has("requires2FA")'
# esperado: true
```

**Se o passo 1 não responder `status: ok`, pare o resto e vá para o rollback.** Os três passos juntos
levam menos de um minuto e pegam o caso mais comum: deploy que sobe mas não conecta no banco.

### 1.6 Rollback

```bash
# no painel do Render: Deploys → escolha o deploy anterior → "Redeploy"
```

- O código volta; **o banco não**. Por isso a regra da migration compatível em §1.2.
- Se a migration nova já rodou e o código antigo não a entende, o rollback é *roll-forward*: corrigir
  e subir de novo. Escreva na thread do incidente qual dos dois caminhos foi usado.

---

## 2. Deploy do app desktop

O app é Windows (NSIS/MSI), distribuído fora da loja, com updater assinado (#187, #188).

- A **chave privada do updater** não está no repositório: entra no build por segredo do repositório
  (`TAURI_SIGNING_PRIVATE_KEY` e `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`). Sem ela, o build sai, mas o
  updater do app instalado recusa a atualização — assinatura que não confere é atualização recusada, e
  é assim que deve ser.
- O app instalado consulta `https://monitorboard-api.onrender.com/api/v1/updates/latest`, que serve
  `update-manifest.json`; o download sai de `/api/v1/updates/download/<plataforma>`.

### 2.1 Publicar uma versão

O build assinado é do workflow **`Release`** (`.github/workflows/release.yml`): tag `v*` dispara o
build no `windows-latest`, assina com a chave do repositório e publica o instalador, o `.sig` e o
`latest.json` na release. O workflow **falha antes do build** se os dois segredos não existirem, e
também falha se a tag não for igual ao `version` do `tauri.conf.json`.

1. Suba `version` em `apps/desktop/bundle/tauri.conf.json` e entre com o PR na `main`.
2. Crie a tag: `git tag v1.0.2 && git push origin v1.0.2`. É ela que dispara o build.
3. Acompanhe o job `Build assinado (Windows)`. No resumo do run ficam o tamanho de cada artefato e a
   entrada pronta do `update-manifest.json` (job `Entrada do manifesto do updater`).
4. Commite essa entrada sobre `server/nest-api/src/modules/updates/update-manifest.json`.
5. Copie o bundle do updater do release para
   `server/nest-api/src/modules/updates/releases/MonitorBoard_<versão>.nsis.zip` — é o nome exato que a
   rota de download procura.
6. Confira o manifesto publicado: `curl -s .../api/v1/updates/latest | jq .version` — tem que ser a
   versão que você acabou de publicar.

Sem tag, para testar o build sem publicar nada: rode o mesmo workflow em `workflow_dispatch` — ele
builda e guarda os artefatos no run, sem criar release. Build local, quando precisar:

```bash
cd apps/desktop
npm ci
npm run tauri build          # gera o instalador e a assinatura (a chave vem do ambiente)
```

**O manifesto é a chave do canal.** Se ele aponta para uma versão que o app instalado já tem, o updater
não oferece nada — é assim que se segura uma versão.

### 2.2 Puxar uma versão do ar

1. Edite `update-manifest.json` e volte `version` para a versão anterior (ou para uma versão que os
   apps instalados já tenham).
2. Publique e confirme com o `curl` acima.

Quem já instalou a versão ruim continua com ela até atualizar: o updater não faz downgrade. Nesse caso
o caminho é publicar uma versão **maior** com a correção — não tente enganar o updater com número
menor.

---

## 3. Banco

- Migrations versionadas: `server/nest-api/prisma/migrations` (#197).
- `prisma migrate dev` **nunca** em produção; em produção é `migrate deploy` (§1.2).
- Regra prática: antes de qualquer migration que apague coluna ou tabela, tire um backup (§3.1) e
  diga **onde ele está** na thread do deploy.

### 3.0 Adotar as migrations num banco que já existe

O banco de produção foi criado com `prisma db push`: ele já tem as tabelas e **não** tem a tabela
`_prisma_migrations`. Rodar `migrate deploy` nesse estado tentaria criar tudo de novo e falharia.
O caminho, uma vez por banco, **nesta ordem**:

```bash
cd server/nest-api

# 1. O que produção tem de diferente do schema? Se imprimir SQL, é isso que falta lá.
npx prisma migrate diff \
  --from-url "$DATABASE_URL" \
  --to-schema-datamodel prisma/schema.prisma \
  --script

# 2. Se o passo 1 imprimiu alguma coisa, essa diferença vira migration de verdade
#    (prisma/migrations/1_.../migration.sql), revisada e aplicada — não é "resolve".

# 3. Só então marque a linha de base como já aplicada.
npx prisma migrate resolve --applied 0_init
npx prisma migrate status                     # "Database schema is up to date!"
```

`resolve --applied` diz "o banco já está neste estado" — ele **não** confere nada. Rodar sem o passo 1
num banco que diverge marca como aplicado um estado que não existe, e o `migrate deploy` seguinte passa
por cima da diferença. Por isso o diff vem antes: ele é a única coisa que responde "o banco está igual
ao `0_init`?".

O `0_init` em `prisma/migrations` é a **linha de base**: o schema como ele já estava. Só depois disso
`migrate deploy` passa a aplicar apenas o que for novo. Faça isso com o backup do §3.1 feito e o
caminho dele na thread do deploy.

### 3.1 Backup

```bash
DATABASE_URL=postgres://... node scripts/db-backup.mjs                 # grava em ./backups
DATABASE_URL=postgres://... node scripts/db-backup.mjs --saida /var/backups
node scripts/db-backup.mjs --dry-run                                   # só mostra o comando
```

Sai um `.dump` em formato custom do `pg_dump`, com carimbo em UTC (`monitorboard-20261229-211000.dump`).
O script imprime caminho, tamanho e **sha256** — copie os três para a thread do deploy. Sem `pg_dump`
instalado na máquina (cliente do Postgres), o script falha antes de escrever qualquer coisa.

A senha sai da URL e vai por `PGPASSWORD` no ambiente do processo: argumento de linha de comando
aparece em `ps` para qualquer usuário da máquina. O hash é calculado em fluxo, então dump grande não
precisa caber na memória.

O backup mora fora do banco: guarde em disco ou bucket que não seja o mesmo do banco. Backup no mesmo
servidor do banco não conta como backup.

### 3.2 Restauração

```bash
node scripts/db-restore.mjs backups/monitorboard-20261229-211000.dump                    # só mostra o que faria
DATABASE_URL=postgres://... node scripts/db-restore.mjs backups/....dump --confirmar     # restaura
DATABASE_URL=postgres://... node scripts/db-restore.mjs backups/....dump --confirmar --limpar
```

Sem `--confirmar` o script **não restaura nada**: ele mostra o arquivo, o sha256 e o banco (senha
mascarada), que é o momento de conferir se a URL é a de produção mesmo.

Passe `--sha256 <hash>` com o valor registrado na thread do deploy: o script calcula o hash do arquivo
e **recusa restaurar** se não bater. Restaurar o arquivo errado é pior que não restaurar. `--limpar` recria os objetos (`--clean
--if-exists`) em vez de sobrepor; sem ele, `pg_restore` reclama de objeto existente.

Depois de restaurar: rode as migrations pendentes (`npx prisma migrate deploy`), confira o login com o
`curl` do §1.5 e só então libere o tráfego.

### 3.3 Escrever uma migration que não derruba o deploy

Migration roda **antes** do codigo novo (§1.2) e o rollback é re-deploy do código antigo: o banco não
volta sozinho. Por isso, mudança destrutiva em duas etapas:

1. **Expandir**: coluna nova nasce opcional (ou com default), tabela nova nasce vazia; nada que o
   código em produção ainda usa sai.
2. **Usar** o formato novo no codigo, com o dado migrado.
3. **Contrair**, num deploy seguinte, quando ninguém mais lê o que vai sair: remover coluna, apertar
   `NOT NULL`, renomear.

Renomear coluna é remover + criar: dizer isso no PR evita a surpresa de um `ALTER TABLE` que trava a
tabela em produção. Migration destrutiva entra com o plano de rollback escrito no PR (o que fazer com
o dado para voltar) e com backup feito antes.


---

## 4. Diagnóstico: os cinco sintomas que aparecem

| Sintoma | O que olhar primeiro | Causa provável |
| --- | --- | --- |
| **API 503 / "Application failed to respond"** | log do Render: o processo subiu? | falta variável de ambiente obrigatória, ou crash no boot por `DATABASE_URL` inacessível |
| **Login falha para todo mundo** | `curl` do §1.5 passo 3; log de auth | `JWT_SECRET` trocado no deploy (invalida sessões e quebra refresh), ou banco restaurado de um dump antigo |
| **Tela vazia, sem erro** | console do WebView (F12 no app) e Network | a chamada voltou erro e a tela não tinha estado de erro — é o que #169 está fechando; a mensagem vem do `kind` do erro (`offline`, `timeout`, `http`, `parse`) |
| **SSE sem evento (presença, notificações)** | Network: a conexão fica pendurada? | proxy do provedor fechando conexão longa, ou CORS bloqueando o stream; o log de boot lista as origens permitidas |
| **Updater não oferece atualização** | `curl .../api/v1/updates/latest \| jq .version` vs. versão instalada | manifesto com versão igual ou menor que a instalada, ou assinatura gerada com outra chave |

Regra geral: sintoma na tela quase sempre é uma das três coisas — API fora, sessão inválida, ou chamada
falhando sem estado de erro na tela. Olhe o Network antes de suspeitar do componente.

---

## 5. Quando algo quebra, quem avisa

1. **Primeiro**: registre na issue do incidente (ou abra uma) com hora, sintoma, o que foi verificado e
   o que mudou no último deploy. Sem isso, a próxima pessoa recomeça do zero.
2. **Depois**: avise no canal do projeto, com uma frase de estado e uma de impacto — "API fora desde
   14:10, login indisponível, rollback em andamento", não "deu problema".
3. **Ao fechar**: escreva o que causou e o que ficou diferente no processo. Se o runbook estava errado,
   corrija o runbook no mesmo PR.

---

## 6. O que este runbook ainda não tem

Escrito com honestidade, porque runbook que finge cobertura é pior que runbook curto:

- **Nenhum deploy foi executado por quem escreveu este documento.** Os comandos vêm do `Dockerfile`,
  do `package.json`, do `main.ts` e do `tauri.conf.json` do repositório; os passos de painel (Render,
  upload do artefato) não foram exercitados. O critério "testados uma vez" da #186 continua aberto até
  alguém rodar de ponta a ponta e marcar aqui a data.
- **A config do Render não está versionada.** Enquanto estiver só no painel, ninguém consegue recriar o
  ambiente a partir do repositório. Um `render.yaml` (ou equivalente) resolveria.
- **O build assinado está no workflow `Release` (§2.1), mas nunca rodou.** Não existe tag no
  repositório: o primeiro `v*` é a primeira execução de verdade, e ela depende dos dois segredos de
  assinatura estarem configurados. A instalação limpa em máquina virgem (#190) e os dois canais
  (`stable`/`beta`, #188) continuam por fazer.
- **As migrations são novas e nenhuma rodou em produção.** O `0_init` é linha de base (#197), e o banco
do Render ainda precisa do `migrate resolve --applied 0_init` do §3.0 antes do primeiro `migrate deploy`.
O container sobe a aplicação, não migration: o passo é sempre manual (§1.2).
- **Nenhum deploy automatizado da API.** O Render ainda é painel; #187/#188 não tocam nisso.
- **A versão do manifesto está atrás da versão do app** (`update-manifest.json` em 1.0.0,
  `tauri.conf.json` em 1.0.1): hoje o updater não ofereceria atualização para quem está em 1.0.1.
  Anotado na #188.

---

## 7. Observabilidade: o que olhar e onde

Três superfícies, cada uma respondendo uma pergunta diferente. Todas em `/api/v1`.

### 7.1 Saúde

| Rota | Responde | Precisa de token |
| --- | --- | --- |
| `GET /health/live` | o processo está de pé | não |
| `GET /health/ready` | o banco responde (503 quando não) | não |
| `GET /health` | `status` + `uptimeSeconds`; com token, também `checks` (banco com latência e memória), versão e ambiente | detalhe sim |

`200` em `/health` significa `ok` **ou** `degraded` (heap acima de `HEALTH_HEAP_LIMIT_MB`, padrão 512 MB).
`503` significa `down`: alguma dependência fora. O código é o mesmo com ou sem token, então um monitor
de fora sabe que a API caiu sem precisar de credencial.

### 7.2 Métricas

`GET /metrics` responde texto do Prometheus com `http_requests_total` (método, rota, status) e
`http_request_duration_seconds` (histograma por rota). **Sem `OBSERVABILITY_TOKEN` configurada a rota
responde 404**; com ela, exige `X-Metrics-Token: <token>` ou `Authorization: Bearer <token>`.

```bash
curl -s -H "X-Metrics-Token: $OBSERVABILITY_TOKEN" https://monitorboard-api.onrender.com/api/v1/metrics | head
```

O rótulo `route` é o template (`/tasks/:id`), não o caminho com id: é isso que mantém o número de séries
finito. As métricas vivem na memória do processo e zeram a cada restart; quem guarda histórico é o
coletor.

### 7.3 Alertas

Duas regras rodam a cada minuto sobre a janela do minuto anterior:

| Regra | Dispara quando | Variável |
| --- | --- | --- |
| taxa de erro | a fatia de 5xx na janela passa do limite | `ALERT_ERROR_PCT` (padrão 5; `0` avisa em qualquer erro) |
| latência | o p95 **de uma rota** passa do limite | `ALERT_P95_SECONDS` (padrão 2) |

A entrega é um `POST` JSON (`{ text, regra, valores, em }`) para `ALERT_WEBHOOK_URL`, com teto de 5 s.
**Sem essa variável o alerta vai para o log em nível de aviso** — não inventa canal e não some calado.
Cada regra tem cooldown de 15 minutos, e o cooldown só é marcado **depois** de a entrega dar certo:
webhook fora não vira quinze minutos de silêncio.

### 7.4 Caçar um erro que o usuário viu

1. O corpo do erro traz `requestId`. Peça esse id (ou leia no console do app).
2. No log do Render, procure `[rid:<os 8 primeiros caracteres>]`: a linha tem método, rota, status,
   duração e IP.
3. Se o app mandou `X-Request-ID`, ele é reaproveitado (com alfabeto e tamanho validados); senão a API
   gera. O id volta no cabeçalho da resposta.

### 7.5 Variáveis de ambiente desta área

| Variável | Padrão | Para que serve |
| --- | --- | --- |
| `OBSERVABILITY_TOKEN` | vazio (rotas fechadas) | token de `/metrics` e do detalhe de `/health`; mínimo 16 caracteres |
| `HEALTH_HEAP_LIMIT_MB` | 512 | teto de heap antes de `/health` responder `degraded` |
| `ALERT_ERROR_PCT` | 5 | limite de 5xx na janela do alerta |
| `ALERT_P95_SECONDS` | 2 | limite de p95 por rota |
| `ALERT_WEBHOOK_URL` | vazio (alerta só no log) | para onde o alerta é entregue |
