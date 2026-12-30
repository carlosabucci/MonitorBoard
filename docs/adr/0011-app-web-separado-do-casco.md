# ADR 0011 — A UI em `apps/web`, o casco em `apps/desktop`

- **Status**: aceito
- **Data**: 30/12/2026
- **Issues**: #767 (épica), #768

## Contexto

Hoje o React e o casco Tauri são o mesmo projeto: `apps/desktop` tem o `package.json` do
app, o `vite.config.ts`, o `index.html`, o `e2e/` e o `src-tauri/` do Rust. Consequências
que já aparecem:

- **o `vite.config.ts` conhece o Rust**: `server.watch.ignored` tem `**/src-tauri/**` para o
  dev server não reiniciar a cada build do Rust;
- **a UI não roda sozinha**: para ver uma tela é preciso o projeto inteiro, com as
  dependências do Tauri instaladas;
- **a fronteira entre UI e nativo não tem onde ser provada**: a regra 1 do ADR 0009 é a única
  coisa que impede a tela de chamar o Tauri, e ela é um lint;
- **o `npm ci` do app instala o casco**: quem só mexe em CSS instala `@tauri-apps/cli`.

No Cadence a separação é de repositório: `cadence-web` é a UI (roda no navegador e é
reaproveitada como webview do desktop) e `cadence-desktop` é o casco, que embute o web num
commit fixo. O dono pediu essa arquitetura aqui. O MonitorBoard é um repositório só
(ADR 0002), então a separação é de **pasta**, não de repositório.

## Decisão

Duas pastas, uma fronteira:

```
apps/web/          a UI: React 19 + Vite, `src/{platform,lib,features,components,pages}`,
                   `index.html`, `e2e/`, `vitest`, os aliases dos pacotes
apps/desktop/      o casco: `bundle/` + `crates/{shell,domain}` (ADR 0010) e nada de React
```

- `apps/web` é o **único** dono do React e do Vite. Consome `packages/*` da fonte pelos
  aliases `@monitorboard/*`, como hoje (ADR 0004).
- `apps/desktop` não tem React, nem Vite, nem `src`: tem o casco Rust e o `package.json` do
  Tauri (`@tauri-apps/cli`) com o script que builda a UI.
- O `tauri.conf.json` aponta para a UI: `frontendDist` → `../web/dist`,
  `beforeBuildCommand` → `npm --prefix ../web run build`, `beforeDevCommand` → o dev server
  do `apps/web`.
- O `vite.config.ts` deixa de conhecer `src-tauri` — ele não existe mais no projeto da UI.

## Alternativas consideradas

- **Manter a UI dentro de `apps/desktop`.** É o estado atual: a fronteira não existe, o dev
  server conhece o Rust e a regra 1 fica sem prova. Foi o que o dono pediu para mudar.
- **Dois repositórios, como no Cadence.** É o desenho de lá, mas aqui o ADR 0002 decidiu um
  repositório só e descartou submódulos; separar em dois repos traz de volta o problema de
  pin entre repositórios que o ADR 0006 já reconhece como caro.
- **npm workspaces na raiz.** Descartado no ADR 0002: `npm --prefix` por projeto e pacotes
  consumidos da fonte. Continua valendo — `apps/web` tem o próprio `package-lock.json`.
- **Um pacote `packages/web` em vez de `apps/web`.** Seria "pacote" sem ser consumido por
  outro projeto; `apps/` é onde mora o que tem entrada própria (`main.tsx`, `index.html`).

## Consequências

- Fica mais fácil: rodar só a UI (`npm --prefix apps/web run dev`) sem toolchain do Rust;
  provar a fronteira (import de Tauri em `apps/web` fora de `platform/` é erro de lint com
  gate, e a UI pode ser buildada sem o casco); um build de navegador no futuro, sem mexer
  na UI.
- Fica mais difícil: o caminho muda em seis workflows (`ci`, `e2e`, `tauri`, `release`,
  `codeql`, `sonar`) e em todo comando documentado — tudo no mesmo PR, senão o CI vermelho
  é a primeira coisa que a mudança entrega.
- Passa a ser obrigatório: mudança de UI entra em `apps/web`; mudança de janela, bandeja,
  autostart, updater ou store entra em `apps/desktop`.
- Custo aceito: dois `npm ci` em vez de um, e um `package-lock.json` a mais.
- Desfaz: mover `apps/web` de volta para `apps/desktop` é um `git mv` e a reversão dos
  caminhos nos workflows — o mesmo PR, ao contrário.
