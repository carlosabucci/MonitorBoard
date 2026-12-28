# ADRs

Uma decisão de arquitetura que muda como o projeto é feito vira um arquivo aqui, numerado e imutável: ADR aceito não é editado, é substituído por outro que o referencia.

Formato: `NNNN-titulo-em-kebab-case.md`, com **Contexto**, **Decisão**, **Consequências** e **Alternativas consideradas**. Título curto na primeira linha (`# ADR 0002 — ...`).

Formato pronto para copiar: [TEMPLATE.md](TEMPLATE.md).

- [0001 — anatomia da API em Rust](0001-api-rust-anatomia.md): services, lambdas e libs.
- [0002 — um repositório só](0002-monorepo-um-repo.md): apps, packages e server no mesmo repo.
- [0003 — app e API com gates separados](0003-app-e-api-gates-separados.md): um job de CI por projeto, sem submódulos.
- [0004 — ui-kit consumido da fonte](0004-ui-kit-consumido-da-fonte.md): alias do Vite, sem build intermediário.
- [0005 — contracts como fonte dos tipos](0005-contracts-fonte-de-tipos.md): nenhum tipo de API redefinido no app.
- [0006 — migração incremental para Rust](0006-migracao-incremental-para-rust.md): convivência, critério de troca e de abandono.
- [0007 — política de dependências](0007-politica-de-dependencias.md): aviso alto é gate.

Escreva um ADR quando: muda contrato entre app e API, escolhe biblioteca estrutural, define padrão que todas as telas vão seguir, ou decide não fazer algo que já foi pedido.
