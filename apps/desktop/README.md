# apps/desktop — o casco

O casco Tauri 2 do MonitorBoard: janela, bandeja, autostart, store, updater e os comandos que a
UI chama. Aqui não tem React nem Vite: a UI mora em `apps/web` (ADR 0011).

- `src-tauri/` — o crate Rust do casco. O ADR 0010 move este crate para `bundle/` + `crates/{shell,domain}`.
- `package.json` — só o CLI do Tauri.

```bash
npm ci
npm run tauri -- dev     # sobe a UI de apps/web e abre a janela
npm run tauri -- build   # gera o instalador
```
