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
- [0008 — estrutura por feature](0008-estrutura-por-feature.md): uma pasta por rota, arquivos em inglês kebab-case.
- [0009 — camadas do frontend](0009-camadas-do-frontend.md): platform, lib, features, components e pages, com as nove regras.
- [0010 — casco do desktop em bundle/ e crates/](0010-casco-do-desktop-bundle-e-crates.md): sem `src-tauri`, com portas e adapters.
- [0011 — a UI em apps/web, o casco em apps/desktop](0011-app-web-separado-do-casco.md): uma fronteira, um repositório.
- [0012 — metas numéricas medidas no CI](0012-metas-numericas.md): o número vive no JSON, a explicação no documento, e um teste impede que os dois divirjam.
- [0013 — proxy local com Caddy e domínio único](0013-proxy-local-caddy.md): HTTPS em dev, app e API na mesma origem.
- [0014 — S3, SQS e Lambda locais com MiniStack](0014-s3-sqs-lambda-locais.md): endpoint falso só em desenvolvimento.
- [0015 — Kubernetes como vitrine, não alvo de deploy](0015-kubernetes-como-vitrine.md): kustomize local e modelo de produção, sem cluster.
- [0016 — SSE como transporte de atualização do app](0016-sse-como-transporte-de-atualizacao.md): stream por app, escopo por cargo, fallback de 60 s.
Escreva um ADR quando: muda contrato entre app e API, escolhe biblioteca estrutural, define padrão que todas as telas vão seguir, ou decide não fazer algo que já foi pedido.
