# ADR 0008 — A sessão é o token do Nest, conferido no domínio

- **Status**: aceito
- **Data**: 28/12/2026
- **Issues**: #20 (fatia 2)

## Contexto

Durante a migração, o app fala com as duas APIs e o banco é o mesmo. Um token emitido
pelo Nest precisa valer no Rust e vice-versa; senão o cliente teria duas sessões, e
trocar de API no meio de um voo derrubaria o usuário.

O Nest assina HS256 com `sub`, `email` e `roleName`, `iss` igual ao `APP_NAME`
(default `Inserth`), `aud` fixo em `inserth-client`, `jti` novo por token e validade
de `JWT_EXPIRES_IN` (default `15m`). A cada requisição, o `JwtStrategy` relê o
usuário no banco e recusa conta `suspended` ou `deleted`. O `RolesGuard` decide a
permissão depois disso, com quatro mensagens próprias.

## Decisão

1. `libs/auth` guarda o token: `AccessTokens::sign`/`verify` (HS256, `jsonwebtoken`),
   com as claims e os nomes exatos do Nest. `jti` é um `uuid` v7.
2. `Authenticator` junta token e conta: confere o token, relê o usuário pelo `sub` e
   recusa suspensa/removida. É o `JwtStrategy` do Nest, com as mesmas mensagens
   (`Unauthorized`, `Usuário não encontrado`, `Conta suspensa`, `Conta removida`).
3. A decisão de permissão é uma função pura, `check(&User, &Requirement)`, no mesmo
   crate. A borda declara o que a rota exige e traduz a recusa em 403.
4. `libs/http` traz o extractor `CurrentUser` (axum, `Authorization: Bearer`) e o
   `require`, que viram as respostas do Nest: 401 com `{ "message": ... }` e 403 com
   as mensagens do guard.
5. `libs/config` lê `JWT_SECRET` (mínimo 32), `JWT_ISSUER` (senão `APP_NAME`, senão
   `Inserth`) e `JWT_EXPIRES_IN` (`15m`, `900s`, `2h` ou segundos).

## O que fica igual de propósito

- **Conta `pending` entra.** O `JwtStrategy` só recusa `suspended` e `deleted`; quem
  barra o cargo `pending` é o `RolesGuard`. Manter isso é paridade, não escolha nova:
  mudar seria decidir autorização no Rust antes do Nest.
- **A mensagem de 401 sem token é `Unauthorized`**, em inglês, porque é o que o
  `passport-jwt` responde hoje. Traduzir seria divergir do contrato.
- **`pending` é recusado antes de tudo** na decisão, como no guard, e o `owner` passa
  por curinga.

## Consequências

- O token de uma API vale na outra, e o teste de contrato pode autenticar nas duas com
  o mesmo segredo.
- A fatia 3 (login/refresh/logout) só precisa das rotas: assinatura, validação e
  decisão já estão prontas e testadas sem banco.
- O extractor não está ligado a nenhuma rota ainda; quem liga é a fatia 3, junto com o
  recorte de identidade das tarefas (ADR 0005).
