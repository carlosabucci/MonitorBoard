# ADR 0010 — Casco do desktop em `bundle/` e `crates/`, sem `src-tauri/`

- **Status**: aceito
- **Data**: 30/12/2026
- **Issues**: #767 (épica), #768

## Contexto

Hoje o casco Tauri do MonitorBoard é `apps/desktop/src-tauri/`: `main.rs` e `lib.rs` com
bandeja, autostart, store, updater e comandos; `capabilities/default.json`, `icons/`,
`tauri.conf.json` e `build.rs` no mesmo nível. É o layout que o `create-tauri-app` gera, e
ele tem dois problemas concretos:

- **`src/` do Rust é um só**, então comando (entrada), regra (o que o app faz) e I/O (store,
  keyring, arquivo) moram juntos. Nada impede um comando de 300 linhas com regra de negócio
  dentro, e nada consegue testar a regra sem abrir a janela.
- **Empacotamento e código no mesmo lugar**: ícone, capability e `tauri.conf.json` ficam ao
  lado dos `.rs`, então qualquer mudança de distribuição mexe na pasta do código.

No Cadence o casco é outro (`cadence-desktop`): `bundle/` guarda manifesto, `build.rs`,
`tauri.conf.json`, ícones, capabilities e um `main.rs` que só expande o contexto;
`crates/shell` guarda o código do casco, com `commands/` (entrada fina, validando todo
argumento), `application/` (casos de uso e portas), `adapters/` (store, keyring, http,
notificação) e `lib.rs`; `crates/domain` é Rust puro, sem I/O. O dono já rejeitou o
`src-tauri` no Cadence pelo mesmo motivo ("isso não faz sentido") e pediu o desenho
hexagonal dentro do casco.

## Decisão

O casco do MonitorBoard passa a ter a anatomia do `cadence-desktop`:

```
apps/desktop/
  bundle/                  manifesto, build.rs, tauri.conf.json, ícones, capabilities e
                           o main.rs que expande o contexto — só empacotamento
  crates/shell/
    src/commands/          entrada: valida todo argumento (a webview não é confiável) e delega
    src/application/       casos de uso e portas (traits); sem tauri, sem rusqlite, sem reqwest
    src/adapters/          quem implementa as portas: store, keyring, http, notificação
    src/lib.rs             o builder que o main.rs chama
  crates/domain/           entidades e regras puras, zero I/O
```

Regras (as mesmas do Cadence, conferidas por `scripts/check-structure.mjs`):

1. `crates/domain` não importa tauri, rusqlite, keyring, reqwest nem sqlx.
2. `application` declara portas e fala só com elas e com o domain; nunca com `adapters`.
3. Só `adapters` implementam porta contra o mundo de fora.
4. `commands` validam todo argumento e delegam — sem regra dentro.
5. `bundle/` não tem lógica: manifesto, configuração e o shim de entrada.

A migração é uma fatia só (fatia 5 da épica), com o comportamento idêntico: bandeja,
autostart, store, updater e comandos com os mesmos nomes e o mesmo contrato com a UI.

## Alternativas consideradas

- **Manter `src-tauri/`.** É o que existe: regra e I/O no mesmo arquivo, sem teste de regra
  sem janela, e o dono já disse que não quer esse layout nos projetos dele.
- **Mover tudo para `crates/shell` sem `bundle/`.** O `tauri.conf.json` e as capabilities
  precisam morar junto do `Cargo.toml` que o Tauri lê; misturar isso com o código é
  exatamente o problema que a decisão resolve.
- **Um crate por capacidade (tray, updater, store).** Seriam cinco crates para ~2.000 linhas
  de casco, com `Cargo.toml` e versão para manter em cada um. O corte por camada
  (`commands`/`application`/`adapters`) já dá o teste que interessa.
- **Deixar para depois e só documentar.** Aí a UI nova (fatia 5) nasce sabendo onde o casco
  mora e o casco continua no layout antigo — a assimetria é o que se quer evitar.

## Consequências

- Fica mais fácil: testar regra do casco sem abrir janela, trocar store ou keyring sem tocar
  em comando, e separar "o app faz X" de "o Tauri empacota X".
- Fica mais difícil: o caminho muda para todo mundo — `tauri.yml` e `release.yml` precisam
  apontar para `apps/desktop/bundle`, e quem tem script local com `src-tauri` precisa
  atualizar.
- Passa a ser obrigatório: comando valida argumento; regra não entra em `commands/`.
- Custo aceito: `Cargo.toml` de workspace com dois membros a mais, e um `main.rs` de três
  linhas em `bundle/`.
- Desfaz: mover as pastas de volta para `src-tauri/` é um `git mv` e um ajuste de workflow.
