# Arquitetura em C4

Quatro vistas, na ordem em que se lê um sistema: quem usa e o que é de fora
(contexto), o que roda (contêiner), o que tem dentro de cada peça (componente) e
onde cada coisa roda (implantação).

O fonte é mermaid versionado junto do código: o GitHub renderiza, qualquer pessoa
edita, e o diagrama envelhece no mesmo commit que a mudança. Não há imagem
binária aqui.

| Nível | Arquivo | Responde |
| --- | --- | --- |
| 1 | [Contexto](1-contexto.md) | Quem usa o MonitorBoard e do que ele depende fora de casa |
| 2 | [Contêiner](2-conteiner.md) | Quais processos existem e como conversam |
| 3 | [Componente](3-componente.md) | Como a API e o app são divididos por dentro |
| — | [Implantação](4-implantacao.md) | O que roda na máquina de quem usa, no container local e no Render |

A prosa continua em [`../architecture.md`](../architecture.md); as decisões que
levaram a este desenho estão nas ADRs 0002 (monorepo), 0009 (api-client), 0010
(Tauri) e 0011 (Rust no core).

**Como manter:** diagrama que não confere com o código é pior que diagrama
nenhum. Ao mexer em `server/nest-api/src/main.ts`, no `server/compose.yml` ou no
`apps/desktop/src-tauri/tauri.conf.json`, revise a vista correspondente.
