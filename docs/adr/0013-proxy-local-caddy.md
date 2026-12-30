# ADR 0013 — proxy local com Caddy e domínio único

- **Status**: proposto
- **Data**: 30/12/2026
- **Issues**: #835

## Contexto

Em desenvolvimento o app roda em `http://localhost:1573` e a API em `http://localhost:3000`.
São origens diferentes, então: o CORS precisa de uma lista (`ALLOW_SERVERS`) que cresce a cada porta
nova; o cookie de sessão não pode ser `Secure`, porque `Secure` exige HTTPS; HSTS não existe em dev; e
o app no Tauri tem origens próprias (`tauri://localhost`). O caminho real de autenticação — cookie
`Secure`, mesma origem, HTTPS — só podia ser testado em produção.

O Compose do ambiente já existe (`server/compose.yml`, #833), com `api` e `web` no perfil `dev`.

## Decisão

Um `Caddyfile` em `server/Caddyfile`, serviço `caddy` no perfil `dev`, serve o ambiente em
`https://monitorboard.localhost`: `/api/*` vai para `api:3000` e o resto para `web:1573`. O
certificado é gerado pelo próprio Caddy com a CA interna dele (`local_certs`) — sem domínio público,
sem conta e sem instalar nada além do que o Docker já traz.

A origem `https://monitorboard.localhost` entra em `ALLOW_SERVERS`, e o Vite aceita esse host
(`server.allowedHosts`).

## Alternativas consideradas

- **`server.proxy` do Vite**: resolve o `/api` na mesma origem, mas só no processo do Vite — não tem
  TLS e não serve para testar cookie `Secure`. O objetivo aqui é HTTPS de verdade em dev, não só
  esconder a porta da API.
- **`mkcert` + proxy próprio**: exige instalar um binário e uma CA na máquina de cada pessoa, e mais
  um script para manter. O Caddy gera a CA sozinho, dentro do container.
- **Seguir sem HTTPS em dev**: é o estado atual, e é o que impede testar o fluxo de autenticação real.
- **nginx**: funciona, mas o certificado local vira configuração manual (openssl + `ssl_certificate`)
  e mais um arquivo para manter.

## Consequências

- O ambiente de desenvolvimento passa a ter **uma origem só**: `https://monitorboard.localhost`.
  `ALLOW_SERVERS` pode encolher para essa entrada quando todo mundo usar o proxy.
- Cookie de sessão pode ser `Secure` em dev, igual a produção.
- Custa um container e a porta 443 no host: onde 443 já está ocupada, o Caddy não sobe — o runbook
  diz o que fazer.
- A CA do Caddy precisa ser confiada no navegador uma vez; sem isso o navegador mostra aviso.
- Reversível: parar o serviço `caddy` volta ao estado anterior, e nada do app depende dele.
