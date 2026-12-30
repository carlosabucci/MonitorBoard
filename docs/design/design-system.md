# Design system do MonitorBoard

Uma cor de destaque, fundo neutro, cartão branco com borda de 1px. O app é uma ferramenta de trabalho:
a interface some e o dado aparece.

A referência visual é o painel de Analytics do Shopify (print em `screenshots/00-referencia-shopify.jpg`,
comparações em `screenshots/06-comparacao-tela.jpg` e `07-comparacao-sidebar.jpg`), e os mockups em `mockups/`
mostram como cada tela fica com estes tokens.

**Licença:** nenhum código, ícone, componente ou logo do Shopify Polaris entra neste repositório. A licença do
Polaris restringe o uso a aplicativos que se integram ao Shopify e exige que apps independentes sejam visualmente
distintos do admin deles. O que seguimos é a linguagem visual (medidas, raios, bordas, densidade), com ícones SVG
próprios e CSS nosso.

**Como usar:** qual primitivo pegar em cada caso, com exemplo de código e token, fica em
[`uso-dos-primitivos.md`](./uso-dos-primitivos.md). Este documento é a medida.

## Princípios

1. **Uma cor de destaque.** Verde profundo (`--accent`) em link, série do gráfico, barra de progresso, item ativo.
   Nada mais é colorido. Estado (atrasado, em risco) aparece como bolinha de 6px dentro de uma pílula neutra.
2. **Fundo neutro, conteúdo branco.** O canvas é cinza claro; o cartão é branco com borda de 1px e raio 12.
   Sem gradiente, sem vidro, sem sombra colorida.
3. **Hierarquia por tipografia, não por cor.** Rótulo de 12px cinza, valor de 24px semibold, meta de 11.5px.
4. **Sidebar escura sempre.** É o que dá o contraste do print, nos dois temas.
5. **Número é tabular.** Toda coluna numérica usa `font-variant-numeric: tabular-nums`.
6. **Densidade de desktop.** Linha de tabela com 40px, cartão com 14px de padding, gap de 12px entre cartões.

## Tokens

### Cor

| Token | Claro | Escuro | Uso |
| --- | --- | --- | --- |
| `--bg` | `#f4f4f5` | `#0b0b0c` | canvas |
| `--surface` | `#ffffff` | `#151517` | cartão, topbar |
| `--surface-2` | `#fafafa` | `#1a1a1d` | cabeçalho de tabela, linha alternada |
| `--sidebar` | `#111213` | `#080809` | sidebar |
| `--sidebar-active` | `#26282b` | `#242428` | item ativo |
| `--border` | `#e4e4e7` | `#26262a` | borda de 1px |
| `--text` | `#18181b` | `#f4f4f5` | texto principal |
| `--text-2` | `#52525b` | `#a1a1aa` | texto secundário |
| `--text-3` | `#8b8b93` | `#71717a` | meta, rótulo de eixo |
| `--accent` | `#0f7a5a` | `#3ecfa0` | destaque único |
| `--accent-ink` | `#0a5c44` | `#8fe8c6` | texto sobre tinta do destaque |
| `--accent-tint` | `#e7f3ee` | `rgba(62,207,160,.13)` | fundo de evento, pílula ativa |
| `--warn` | `#b45309` | `#f0b357` | bolinha "em risco" |
| `--danger` | `#b42318` | `#f08a80` | bolinha "atrasado" |

Ação primária é preto (claro) ou branco (escuro), como no print: `#18181b` / `#f4f4f5`.

**Tokens do ui-kit (`--mb-*`) que fogem do mockup por contraste.** O kit tem os
próprios tokens em `packages/ui-kit/src/base.css`; dois deles foram ajustados
para passar AA (#172) e não devem voltar ao valor do print:

| Token | Tema | Print | Valor atual | Razão | Por quê |
| --- | --- | --- | --- | --- | --- |
| `--mb-text-3` | claro | `#8a8a8a` | `#767676` | 3,45:1 → 4,54:1 | é meta de 11,5–12px; AA vale 4,5:1 sem exceção para texto pequeno |
| `--mb-danger` | escuro | `#e81123` | `#ff5c69` | 3,94:1 → 6,07:1 | vermelho de alerta sobre `#151517` (selos "Atrasado"/"Aberto") |

O cálculo é o do WCAG e vive em teste: `packages/ui-kit/src/contraste.test.ts`
reprova os dois pares se alguém voltar atrás.

### Tipografia

`Inter` (400, 500, 600, 700) — a mesma fonte do admin da Shopify, SIL OFL. Escala: 12 · 13 · 13,5 · 14 · 16 · 18 · 28.
Título de cartão 13/600. Rótulo 12/400 `--text-2`. Valor 24/600 com `letter-spacing: -.025em`.
Rótulo do menu 16/500; título de cartão 14/600; título de página 15/600; corpo e tabela 13,5; meta 12; nome de KPI 18/600 com pontilhado e valor 18/400 abaixo; número grande 28/600.

### Espaço e forma (medido no print de referência)

| Token | Valor |
| --- | --- |
| sidebar | 240px, padding 12px em cima e 15px nas laterais, fundo `#0a0a0a` |
| cabeçalho | 32px, só o símbolo da marca (22px, 6px de recuo), sem o texto "MonitorBoard"; botão de recolher de 34px com ícone de 22px, centralizado na mesma altura do print (centro em y=35,5) |
| altura do item de menu | 30px, igual à busca, com gap 3px (passo de 33px entre linhas) |
| raio | 11px no campo de busca e no item — mesma altura e mesmo raio nos dois |
| ícone do menu | 18px, SVG desenhado no projeto (traço 1.9, pontas e cantos redondos), cinza `#8a8a8a` (branco só no ativo); 9px de recuo e 8px até o rótulo |
| rótulo do menu | 16px/500 `#e3e3e3`, `letter-spacing: -.01em`; branco no ativo |
| respiro busca → itens | busca começa em y=67 (18px depois do cabeçalho), 13px entre a busca e a lista |
| campo de busca | 30px, raio 11px, mesma textura do item ativo (degradê `#2d2d2d → #252525` + filete de 1px no topo), texto 16px `#bdbdbd` |
| item ativo | degradê `#2d2d2d → #252525`, filete interno de 1px `rgba(255,255,255,.08)` no topo |
| moldura | 8px em cima, à direita e embaixo, `#0a0a0a` |
| painel de conteúdo | raio 20px, fundo `--bg` |
| topbar | linha do título de 56px + linha de filtros, dentro do painel, sem filete entre as duas |
| gap entre cartões | 12px |
| padding do cartão | 16px |
| raio do cartão | 12px, borda 1px `#e8e8e8`, sem sombra |
| botão e filtro | 32px, raio 999 (pílula) |
| altura da linha de tabela | 40px |

### Movimento

Os tokens de movimento vivem em `packages/ui-kit/src/base.css` (`--mb-t-instant`
120ms, `--mb-t-quick` 180ms, `--mb-t-base` 240ms, `--mb-t-slow` 320ms,
`--mb-t-stagger` 160ms) e as curvas em `--mb-ease-standard`
(`cubic-bezier(.4,0,.2,1)`) e `--mb-ease-spring` (`cubic-bezier(.34,1.56,.64,1)`).

Regras que valem para toda tela:

- animar só `transform` e `opacity` — as duas que a GPU compõe sem repintar.
  `width`, `height`, `top`, `left` e `box-shadow` ficam fora; foi o que tirou o
  botão do interruptor de Configurações do `left` (#149);
- toda entrada de tela termina em ≤ 700ms (`ORCAMENTO_DE_ENTRADA` em
  `apps/desktop/src/movimento-cascata.ts`), e os testes leem o número do CSS e a
  duração do token em vez de repetir constantes;
- cascata com passo e teto em `apps/desktop/src/movimento.ts`
  (`PASSO_DA_CASCATA`, `TETO_DA_CASCATA`, `atrasoDaCascata`).

**Movimento reduzido, uma convenção só.** A regra global do kit (`.mb-ui *` em
`base.css`) só alcança o que está dentro de `.mb-ui`, e as telas não estão — por
isso cada folha do app traz o próprio bloco:

```css
@media (prefers-reduced-motion: reduce) {
  .seletor {
    animation-duration: 0.01ms !important;
    animation-delay: 0s !important;
    transition-duration: 0.01ms !important;
  }
}
```

É o que `apps/desktop/src/movimento-app.test.ts` exige de toda folha do app que
anima. `animation: none` também desliga, mas não é a convenção: o teste procura a
duração zerada, para o bloco não virar "mais lento" por engano. As telas de
Comunicados, Feedback e Configurações (#147–#149) seguem esta forma.

## Componentes

- **Sidebar** — símbolo da marca (sem texto), botão de recolher (ícone que morfa entre painel aberto e coluna fechada,
  350ms `cubic-bezier(.4,0,.2,1)`), busca (⌘K), lista corrida com as 16 telas, rodapé com configurações
  e cartão da empresa (o seletor de idioma fica só em Configurações › Conta). Ícones Phosphor (MIT, traços redondos),
  inativos em cinza `#8a8a8a`, e o item ativo com o mesmo raio da busca, filete no topo e tom próprio.
  Medido contra o print: passo de 34px, busca de 31px, raio 11px, rótulo 16/500 — sobreposição
  a 50% em `screenshots/07-comparacao-sidebar.jpg`. Os ícones são SVGs próprios (traço 1.9, cantos
  redondos) — nada de Polaris nem de biblioteca paga. `mockups/overview-en.html` é a prévia do menu
  em inglês, só para conferência; a interface segue com i18n PT/EN/ES.
- **Topbar** — uma faixa branca só, sem filete separando as duas linhas, como na referência. Na primeira linha ficam o ícone da tela, o título (14/600) e a meta (11.5 cinza) à esquerda, e à direita, nesta ordem: o botão de mais opções (⋯, 32x32, círculo com borda `--border`) que abre o menu com as ações secundárias da tela (Exportar, Histórico, Atualizar automaticamente, Fuso, Preferências), a ação secundária quando existe (Atualizar, Marcar todas como lidas, Descartar) e a ação primária (Novo projeto, Nova vaga, Nova tarefa, Salvar alterações) em preto. Exportar não é botão solto em nenhuma tela: ele existe só dentro do ⋯, e onde não faz sentido (Notificações, Configurações) não existe. A segunda linha é só de filtro: pílulas e o segmentado de abas, encostados à esquerda, sem botão à direita. Acima da sidebar e do conteúdo, uma faixa escura de 34px (`--frame`) ocupa a largura toda: é a title bar do app, já que o MonitorBoard é app de PC sem barra nativa. No canto direito dela ficam os controles da janela — minimizar (traço), maximizar (quadrado de cantos redondos) e fechar (xis) — em botões de 32x32 em círculo, glifo de 12px em `#b5b5b5`, hover em `#26262a` e o fechar em `#e81123` com glifo branco. A faixa é a área de arrastar (`data-tauri-drag-region`), os botões são `no-drag` e o duplo clique nela maximiza. A sidebar e o painel começam 34px abaixo, e o painel mantém o filete de 8px da moldura escura no topo. Nenhuma tela usa os controles nativos do sistema.
- **Filtros** — pílulas com ícone e chevron, altura 32, fundo `#ebebeb` sem borda, na linha de baixo da topbar.
- **Cartão de KPI** — nome com pontilhado, valor abaixo em peso normal e sparkline no canto inferior direito (sem delta).
- **Cartão de gráfico** — título, valor grande, subtítulo, linha de 2px com grid pontilhado e eixo em 11px.
- **Cartão de resumo** — linhas alternadas de 12.5px com valor à direita, última linha em negrito.
- **Lista de progresso** — nome + percentual, barra de 6px, meta abaixo.
- **Tabela** — cabeçalho 12/500 em caixa normal, fundo `--surface-2`, linha de 40px, hover `--surface-2`.
- **Pílula de status** — fundo neutro, bolinha de 6px: destaque = concluída, âmbar = risco, vermelho = atrasada, cinza = aberta.
- **Calendário** — célula de 100px, evento de 16px de altura com borda esquerda de 2px, no máximo 2 por célula e `+N mais`.
- **Rosca** — 132px, uma fatia no destaque e o resto em cinzas, total no centro.

## O que este design corrige

| Antes | Agora |
| --- | --- |
| fundo com manchas de azul, roxo, verde e laranja | canvas neutro `#f4f4f5` |
| cada cartão de uma cor (12 em Relatórios) | um destaque só; o resto é cinza |
| texto cinza claro e miúdo | `--text-2` em 12.5px com contraste mínimo 4.5:1 |
| calendário cortando os eventos | célula de 100px, 2 eventos e `+N mais` |
| gráfico "Tarefas por Dia" vazio | todo gráfico tem série, eixo e legenda |
| vidro, blur e sombra em tudo | borda de 1px, raio 12, sombra nenhuma |

## Regras para PR

- Nenhum valor de cor, sombra ou espaçamento escrito à mão em componente: só token.
- Componente novo entra no ui-kit com story e print dos dois temas.
- Toda tela é conferida em claro e escuro, em 1280 e 1600 de largura.
- Texto de interface vem do pacote de i18n, nunca literal no JSX.

### Modal (padrão único para todo formulário)

| Token | Valor |
| --- | --- |
| fundo | véu preto a 50% sobre a tela |
| caixa | 622px, raio 22px, borda 1px `#e6e6e6`, sombra `0 24px 64px rgba(0,0,0,.26)`, padding 20 (16 embaixo). Altura final 643px, a mesma da referência |
| título | 16px/600 à esquerda; X circular de 30px no canto direito, fundo do cartão, borda 1px `#e6e6e6` e sombra `0 1px 3px rgba(0,0,0,.08)` (como no Shopify), ícone de 16px |
| subtítulo de seção | 13px/600 ("Detalhes"), 20px abaixo do título |
| rótulo | 13px/500, 8px acima do campo |
| campo | 32px de altura, raio 8px, borda 1px `#dbdbdb`, texto 13px, padding 12; select com chevron; área de texto com 103px |
| foco | borda `#1a73e8` e halo em camadas (5px a 12%, 13px a 7%, projeção de 16px a 22%), sem anel duro; interior com tinta azul de 1,5% a 3% |
| rodapé | pílulas de 28px de altura e raio total, 8px de respiro entre elas e 17px acima |
| "Cancelar" | fundo do cartão, borda 1px `#e6e6e6`, texto 13px/550, sombra `0 1px 2px rgba(0,0,0,.05)` |
| "Salvar" | gradiente `#3b3b3b → #242424 (42%) → #191919`, texto branco 13px/550, realce interno `inset 0 1px 0 rgba(255,255,255,.09)` e sombra `0 1px 2px rgba(0,0,0,.18)` |
| tema escuro | caixa `#191a1d`, campos `#212226` com borda `#35363c`, "Salvar" branco com gradiente `#fff → #e9e9e9` e texto `#111` |

Mockups: `mockups/modal.html` e `mockups/modal-dark.html` (formulário "Nova tarefa").

### Página de detalhe (pessoa ou projeto)

- Cabeçalho único, sem a topbar do app: botão redondo de voltar (34px), migalha com ícone, ações à direita ("Mais ações" + pager com chevrons em pílula).
- Título grande (26px/600) e, na coluna da esquerda, uma faixa de números (rótulo 12.5px cinza, valor 14.5px/600).
- Coluna principal: cartões de borda 1px e raio 14px, com ilustração própria no vazio.
- Linha do tempo: caixa de comentário com avatar e placeholder na mesma linha e barra de ferramentas em faixa `--surface-2` ("Comentar" desabilitado); aviso de privacidade abaixo; entradas com quadradinho de 9px (raio 3, anel branco de 3px) sobre a linha vertical que sai da caixa.
- Coluna direita (296px): blocos com título 13px/600, lápis de edição, texto 13px cinza, tags em pílula, tooltip escuro flutuando acima do lápis e "Notas".
- Sidebar: sub-itens indentados sob o item ativo e brilho verde suave acima do bloco da empresa.

Mockup: `mockups/detalhe.html` (detalhe de pessoa em Equipe).

## Cartão de KPI (todas as telas)

Medido no pixel contra o print do Shopify Admin.

| item | valor |
| --- | --- |
| altura do cartão | 86 px (proporção 3,65 contra 3,6 do print, que tem 374 x 104) |
| padding | 15 px em cima e embaixo, 22 px nas laterais |
| raio | 12 px |
| borda | 1 px `--border` |
| nome da métrica | 18 px / 1.3, peso 600, `--text` |
| pontilhado | 2 px de traço, 3,5 px de vão, `#c9c9c9`, 7 px abaixo do texto (gradiente repetido: `border: dotted` de 1 px sai como linha contínua no Chrome) |
| valor | 18 px / 1.2, peso 400, `--text`, 4 px abaixo do nome |
| variação | não existe: o print do Shopify não tem delta no cartão |
| sparkline | 36 x 13, absoluta, `right: 22px`, `bottom: 14px`, traço 3, cinza; verde só quando a série é real |

A hierarquia é a do Shopify: o **nome** da métrica é o que tem peso, o número vem abaixo em peso normal. Antes estava invertido (rótulo cinza pequeno, número grande em negrito).

## Menu de seleção (clique)

Botão `.iconbtn` (34 x 34, raio 8, borda 1 px) com o ícone `…`; o menu abre logo abaixo, alinhado à direita.

- Largura mínima 236 px (com rótulos em português fica em 265 px, proporcional à referência de 233 px), raio 12, borda 1 px `#e9e9e9`, sombra `0 12px 30px rgba(0,0,0,.12)`, padding 6 px em cima e embaixo, 8 px nas laterais.
- Itens de 46 px de altura, ícone de 18 px em `--text-2`, texto de 14 px, 12 px entre ícone e texto, 14 px de padding lateral no item.
- Ícones: loop de duas setas (atualização automática), setas diagonais (tela cheia) e lápis (personalizar) — SVG do projeto, sem Polaris.
- Item em hover ganha `--surface-2`; clique fora fecha.

## Linhas de formulário (Configurações)

- Grade de duas colunas fixas: rótulo em 220 px, controle na coluna seguinte. Todos os controles começam no mesmo x, qualquer que seja o texto do rótulo.
- Rótulo 13,5 px/500, descrição 12,5 px em `--text-3`, 2 px abaixo.
- Toda descrição tem **quatro palavras** e cabe em uma linha (`white-space: nowrap`). Sem isso a linha quebra, a altura das linhas fica irregular e o controle sai do eixo.
- Linha de 12 px de padding vertical, `align-items: center` (o controle centraliza em relação a rótulo + descrição), separador de 1 px em `--border` no topo.
- Controles: campo `.inp` de 280 px, `.seg` para duas ou três opções, `.btn` para ação isolada.

## Popover de detalhe (clique)

Usado em Configurações → Integrações; serve para qualquer lista em que o detalhe só importa depois do clique.

- Linha da lista (`.chan`): ponto de status, chip de ícone 28 px, nome, preço, sparkline. Clique abre o popover daquela linha e fecha o anterior.
- Popover: 448 px de largura, raio 16, `left: -14px`, `top: calc(100% + 6px)`, sombra `0 14px 34px rgba(0,0,0,.14)`.
- Cabeçalho: ícone 42 px em tile de raio 12, nome 15 px/600, estado 12,5 px.
- Descrição: 12,5 px em `--text-2`, até duas linhas.
- Métricas: duas colunas; rótulo 12 px `--text-3`, valor 13,5 px/600, sparkline 46 x 14, `--` quando ainda não há série.
- Divisor de 1 px e linha de toggle com rótulo de 13 px.
- Rodapé em `--surface-2`: ícone, duas linhas (nome e "Conectado como …") e botão `Gerenciar`.

## Tooltip de definição do KPI

Abre 7 px abaixo do cartão (não sobre o valor), alinhado a 16 px da borda esquerda, 272 px de largura, raio 12, borda 1 px `--border`, sombra `0 10px 26px rgba(0,0,0,.13)`. Título 13,5/600, corpo 12,5 em `--text-2`, rodapé 12 px `--text-3` com divisor. O sublinhado pontilhado do rótulo fica a 4 px da tinta do texto (`padding-bottom: 1px`).

## Rodapé da barra lateral

- Sem separador acima de Configurações: a linha de 1 px saiu e o bloco começa direto.
- Ícone de Configurações é uma engrenagem de dentes sólidos unidos ao corpo, com furo central de 3,1 px de raio (forma do "settings" do Lucide), traço 1,9 igual aos demais ícones; verificada em 14 px (chip) e 16 px (rodapé da barra lateral).
- Bloco do perfil (`.org`): 35 px de altura, padding 5/8, avatar de 22 px redondo (raio 50%, igual aos avatares do resto do app), nome 12,5 px e papel 11 px. Antes tinha 46 px com avatar de 26 e cantos de 6 px.
- Avatares (`.ava`): `flex:0 0 auto` e `border-radius:50%`, com largura e altura iguais definidas em cada contexto (22 px no rodapé, 26 px nas listas, 28 px nos comentários). O `flex-basis` fixo em 26 px era o que esticava o avatar do rodapé para 26 x 22, um oval.
- O seletor de idioma não fica mais no rodapé da barra lateral nem na barra de topo: PT/EN/ES existe só dentro de Configurações › Conta, no campo "Idioma".
