# ADR 0009 — Login, refresh e logout com as decisões do Nest

- **Status**: aceito
- **Data**: 28/12/2026
- **Issues**: #20 (fatia 3), #390

## Contexto

O token já valia nas duas APIs (ADR 0008). Falta a porta de entrada: abrir sessão,
renovar e encerrar. É a primeira fatia que muda comportamento visível, então cada
decisão precisa ser a mesma que a produção toma hoje, na mesma ordem, com a mesma
mensagem — inclusive quando a resposta é "não".

## Decisão

1. **Senha é bcrypt com custo 10**, o mesmo do `hashPassword` do Nest, conferido
   fora do runtime do tokio (`spawn_blocking`): bcrypt é caro de propósito e não pode
   travar a fila de requisições.
2. **A ordem das checagens é a do `AuthService`**: e-mail existe, senha confere,
   conta `deleted` responde igual a senha errada, conta `suspensa` recebe 403, o
   bloqueio por tentativas é olhado depois da senha. Conta `pending` entra: quem barra
   é a permissão.
3. **Tentativa errada conta e audita** (`failedLoginCount`, `failedLoginResetAt` de 15
   minutos, `AuditLog` com `metadata.failed`). Dez tentativas dentro da janela
   bloqueiam a conta por 15 minutos, com a mensagem do Nest.
4. **Refresh é JWT com segredo próprio** (`JWT_REFRESH_SECRET`) e é gravado no banco
   **só como hash bcrypt**, na coluna `User.refreshToken`. Token que não bate com o
   hash derruba a sessão: é a defesa contra refresh roubado, e o cliente precisa
   entrar de novo.
5. **2FA devolve token temporário** (`step: "2fa"`, 5 minutos) em vez de sessão. O
   extractor já recusa esse token como acesso geral desde a fatia 2.
6. **E-mail inexistente gasta o tempo de uma conferência real** (`verify_dummy`), para
   o tempo de resposta não denunciar quais e-mails têm conta.
7. As rotas ficam em `services/auth` e só sobem quando há banco **e** os dois segredos:
   sem eles não há sessão para abrir, e montar as rotas só daria 500 no primeiro login.

## Divergências conhecidas, para a fatia 6

- **Alerta de login por e-mail** (`sendLoginAlertIfNeeded`) não existe no Rust ainda:
  depende do transporte de e-mail, que ainda não foi migrado.
- **Rate limit por rota** (`@Throttle`) não existe: o Nest limita por IP e rota no
  processo; no Rust isso pede uma camada compartilhada, planejada na fatia 8.
- `AuditLog` de falha com e-mail inexistente grava `userId` nulo, como o Nest.

## Consequências

- O app passa a poder autenticar no Rust com a mesma senha e o mesmo token que usa no
  Nest, sem migração de senha.
- Sessão aberta em uma API é reconhecida na outra: o refresh gravado é o mesmo campo.
- O teste de contrato pode, na próxima fatia, autenticar nas duas e comparar rota a
  rota o RBAC — é o que fecha a #20.
