# monitorboard-auth-service

Rotas de conta e sessão do MonitorBoard em Rust/axum. É o par do `AuthController` do
NestJS: mesma resposta, mesmo status e mesma mensagem para a mesma entrada — o que
divergir fica registrado em [`docs/contract-divergences.md`](../../docs/contract-divergences.md)
e é medido pelo teste de contrato (`tests/contract/run.mjs`).

## Rotas

Todas sob `/api/v1`. As de sessão exigem `Authorization: Bearer <access token>`; as
marcadas como públicas dispensam.

A fonte é o roteador em `src/http.rs`: esta tabela é o mapa para quem lê. Rota nova
entra lá primeiro e depois aqui; se as duas divergirem, vale o `http.rs`.

| rota | método | pública | o que faz |
| --- | --- | --- | --- |
| `/auth/register` | POST | sim | cria a conta `pending` e manda o código de 6 dígitos |
| `/auth/register/verify` | POST | sim | confere o código e ativa a conta |
| `/auth/login` | POST | sim | senha (ou primeiro fator) e devolve `accessToken` + `refreshToken`, ou `tempToken` com 2FA |
| `/auth/2fa/verify` | POST | sim | segundo fator com o `tempToken`, devolve os tokens definitivos |
| `/auth/refresh` | POST | sim | renova o access token a partir do refresh da **sessão** |
| `/auth/logout` | POST | não | encerra a sessão do token |
| `/auth/me` | GET | não | perfil de quem chamou |
| `/auth/change-password` | PATCH | não | troca a senha e derruba todas as sessões |
| `/auth/forgot-password` | POST | sim | grava o token de redefinição e manda por e-mail |
| `/auth/reset-password` | POST | sim | troca a senha com o token |
| `/auth/2fa/setup` | POST | não | gera o segredo TOTP e o QR |
| `/auth/2fa/enable` | POST | não | liga o 2FA com o código do app |
| `/auth/2fa/disable` | POST | não | desliga o 2FA com o código |
| `/auth/sessions` | GET | não | as sessões abertas, um item por dispositivo, com `current` no que chamou |
| `/auth/sessions/all` | DELETE | não | encerra todas as sessões |
| `/auth/sessions/{id}` | DELETE | não | encerra um dispositivo; `400` na sessão atual, `404` no id que não é da conta |

## Sessão por dispositivo

Cada login grava uma linha em `Session` com o hash do refresh, IP e agente. O id da linha
vai no `jti` dos dois tokens, então o refresh confere o hash **da sessão** e a lista sabe
qual é a atual. Sessão encerrada não renova; sessão vencida não aparece na lista e é
varrida no login seguinte.

## Ambiente

Obrigatórias na subida (o processo não sobe sem elas, com mensagem dizendo qual falta):

| variável | mínimo | para quê |
| --- | --- | --- |
| `JWT_SECRET` | 32 | assinatura do access token |
| `JWT_REFRESH_SECRET` | 32 | assinatura do refresh |
| `COMPANY_INVITE_CODE` | 12 | convite de administrador do ambiente |
| `TOTP_ENC_KEY` | 32 | cifra o segredo TOTP no banco (`enc:v1:`) |

Opcionais: `DATABASE_URL` (sem ela o processo sobe e `/health` responde `not_configured`),
`MIGRATE=off` (banco cujo esquema é de outro dono), `PORT` (padrão 8080), `APP_ENV`,
`TLS` e `MAIL_OUTBOX_DIR` (padrão `outbox`, onde o e-mail é gravado em vez de enviado).

## O que fica de fora, de propósito

- **Entrega de e-mail real.** O transporte é uma porta (`MailTransport`); sem credencial
  de provedor, o adaptador grava a mensagem no outbox. O fluxo e as validações são os
  mesmos do Nest.
- **Captcha e passkey.** Não existem no Nest hoje; entram quando existirem lá.
- **Contador de rate limit compartilhado.** O limite é por processo (`governor`), então
  duas réplicas contam cada uma a sua parte. Precisa de contador em Redis.
- **Benchmark de `/login` e `/me` com p50/p95.** É o item que falta da #502.

## Testes

```sh
cargo test -p monitorboard-auth -p monitorboard-auth-service
```

O roteador tem teste de fumaça por rota, de limite por rota e de sessão por dispositivo;
a lib tem os testes de senha (Argon2id, rehash de bcrypt antigo), TOTP cifrado e refresh.
