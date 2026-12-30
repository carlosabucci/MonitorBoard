# Design

Duas coisas diferentes moram aqui, e confundi-las custa caro:

| pasta | o que é | manda em quê |
|---|---|---|
| `mockups/` | os HTMLs do design **alvo** | é a referência. Se o app diverge, o mockup está certo até alguém decidir mudar o desenho |
| `screenshots/app/` | prints do app **rodando** | é o retrato do estado, não a referência |
| `screenshots/*.jpg` | prints de referência do começo do projeto (comparações, telas do Shopify) | histórico, não estado |

Os prints de `screenshots/app/` foram gerados em **30/12/2026**, com o app em modo de demonstração (`VITE_MOCKS=1`), a 1280 de largura, nos temas claro e escuro. O conteúdo é o mesmo a cada geração porque o modo de demonstração serve dados fixos.

Para regerar:

```sh
cd apps/desktop && VITE_MOCKS=1 npx vite --port 1420
APP_URL=http://localhost:1420 node docs/design/screenshots/app/gerar.mjs
```

O script é o `screenshots/app/gerar.mjs`: percorre as 16 telas pela navegação, tira o foco do clique antes do print (anel de foco é ruído, não estado) e grava `app/<tema>/<nn>-<tela>.png`.

## Diferenças conhecidas entre o alvo e o estado

Estas são as que sobraram depois da passagem de fidelidade nas 16 telas, e nenhuma é esquecimento: cada uma espera decisão.

- **Faíscas nos quatro cartões de Tarefas.** O mockup tem gráfico dentro de cada cartão; o app não. Há um comentário no código que registra a decisão anterior de "cartão sem gráfico nas telas novas", e Contratação já usa `FaiscaForma`. Falta o sim para usar nas outras.
- **"Linha do tempo" em Projetos.** O mockup tem o bloco; o app não tem de onde tirar o dado.
- **"@" no compositor da Caixa de entrada.** O mockup mostra menção; a API não tem menção como campo.
- **Barra neutra em "Carga de trabalho" (Pulse).** O mockup tem `.bar i.mute`; não há regra de quando a barra é neutra.
- **Cargo quebrando linha em Gestão.** O mockup deixa o cargo ocupar duas linhas; no app ele corta, porque mudar isso muda a altura da linha em toda tela que usa `Table`.
- **Contraste no tema escuro.** `--mb-text-3` (#71717a sobre #151517) dá 3,77:1 e o selo de hoje do Calendário (branco sobre #3ba471) dá 3,11:1; o mínimo é 4,5:1. O mockup usa exatamente esses valores, então o app está fiel a ele — a decisão é mudar o mockup junto ou aceitar o contraste.
- **Item "Exportar XLSX" do Financeiro** e **botão solto de Exportar nas telas antigas**: os dois esperam decisão (ver #271).
- **Itens de menu ⋯ sem dado por trás** (Histórico, Atualizar automaticamente, Fuso, Atividade, Preferências): ver #272.

- **Kudos voltam para a tela de Pulse?** O componente de reconhecimentos tem dado real de `/hr/pulse` e hoje só aparece no catálogo de componentes; o mockup aprovado de Pulse é a tela de eNPS, então trazer os kudos é desenho novo. O rótulo de demonstração do eNPS já foi corrigido (sai sempre na tela e no nome do arquivo). O inventário completo está em `dados-por-tela.md`.
- **Integrações de Configurações mostram `CANAIS_DEMO` sem aviso.** É demonstração por falta de backend (#404), e ainda não diz isso na tela.

`design-system.md` traz as regras dos primitivos, `uso-dos-primitivos.md` mostra cada um em uso e `dados-por-tela.md` diz de onde vem o dado de cada bloco.
