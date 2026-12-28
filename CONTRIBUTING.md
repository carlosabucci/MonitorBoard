# Como contribuir

## Fluxo

1. Abra uma issue com o template certo (bug, funcionalidade, refatoração, design, tradução).
2. Crie a branch a partir de `main`: `feat/<slug>`, `fix/<slug>`, `refactor/<slug>`, `design/<slug>`, `i18n/<slug>`.
3. Commits pequenos, no formato `emoji tipo(escopo): descrição` — em português, no imperativo.
   Exemplo: `💄 design(overview): cartões de KPI com sparkline e um destaque só`.
4. Abra o PR usando o template, com `Closes #<issue>` e print do antes e depois quando mexe na interface.
5. O PR só entra com os gates verdes e revisão. Merge por squash, com o título do PR no mesmo formato do commit.

Nada de co-autoria de ferramenta no commit: o autor é sempre `carlosabucci`.

## Gates

Rodam no CI (`.github/workflows/ci.yml`) e valem localmente:

```bash
# app — lint (eslint) e tipos + build (tsc + vite)
cd monitorboard-frontend && npm ci && npm run lint && npm run build

# api — build (nest) e testes (jest)
cd monitorboard-backend && npm ci && npx prisma generate && npm run build && npm test
```

Um PR não entra com gate vermelho. Não se apaga nem se enfraquece teste para passar.

## Regras de código

- **Nomenclatura em inglês** em pastas, arquivos, variáveis, tipos e funções. Texto de interface em pt-BR, en, es
  via pacote de i18n — nunca literal no JSX.
- **Design**: só tokens do ui-kit (ver `docs/design/design-system.md`). Claro e escuro conferidos, contraste mínimo 4.5:1.
- **Segredo não entra no repositório**: nem chave, nem senha padrão, nem `.env`. Use `.env.example` com a chave vazia.
- **Sem scaffold morto**: não crie tela, rota ou pacote para algo que ainda não existe.
- **Docs junto do código**: mudou arquitetura, atualize `docs/architecture.md` ou escreva um ADR em `docs/adr/`.

## Estrutura de um PR

Resumo, issue fechada, tipo, como testar, checklist e prints. PR grande é PR dividido.
