# apps/desktop — o casco

O casco Tauri 2 do MonitorBoard: janela, bandeja, autostart, store, updater e os comandos que a
UI chama. Aqui não tem React nem Vite: a UI mora em `apps/web` (ADR 0011).

- `bundle/` — empacotamento: `Cargo.toml`, `build.rs`, `tauri.conf.json`, `capabilities/`, `icons/`
  e o `main.rs` que expande o contexto do Tauri e chama o casco.
- `crates/shell/` — o código do casco: `commands/` (entrada fina), `application/` (casos de uso e
  portas) e `adapters/` (diálogo, disco).
- `crates/domain/` — regra pura, sem I/O.
- `Cargo.toml` — o workspace dos três pacotes.
- `package.json` — só o CLI do Tauri.

```bash
npm ci
npm run tauri -- dev     # sobe a UI de apps/web e abre a janela
npm run tauri -- build   # gera o instalador
```
