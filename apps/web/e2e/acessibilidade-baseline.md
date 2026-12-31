# Baseline de acessibilidade: quais elementos são

O `acessibilidade-baseline.json` guarda só a contagem por tela e regra. Número sozinho não diz o que corrigir: esta tabela nomeia o seletor de cada nó que entra na conta, como o axe o devolve.

A coluna **O que é, em palavras** existe para o dia em que o seletor apontar para outro nó: com o layout mudado, `div:nth-child(4) > div > span:nth-child(2)` não diz nada, mas "o percentual de cada projeto no painel Por projeto" diz. Quando um seletor mudar, descreva o elemento pelo que ele mostra na tela, não pela posição dele no DOM.

Caso vivo disso: o seletor do Calendário carrega a data (`div[data-dia="2026-12-30"]`), então ele muda todo dia. A descrição ("o número do dia de hoje na grade") não muda.

Gerado a partir do log do job "Fluxo principal (navegador)" (linhas `ALVOS`), execução de 30/12/2026 no `main`. O teste imprime a lista a cada rodada; quando um item sair do baseline, apague a linha aqui também.

| Tela \| regra | Contagem | O que é, em palavras | Elementos |
|---|---|---|---|
| Tarefas\|color-contrast | 8 | No painel **Por projeto** (lateral da tela de Tarefas), o percentual e a linha "N de M tarefas" de cada projeto — 4 projetos × 2 nós. É texto secundário sobre a superfície do cartão; o contraste fica abaixo do mínimo da regra. | `aside[aria-label="Por projeto"] > div > .mb-stagger > div:nth-child(1) > div:nth-child(1) > span:nth-child(2)`<br>`aside[aria-label="Por projeto"] > div > .mb-stagger > div:nth-child(1) > div:nth-child(3)`<br>`aside[aria-label="Por projeto"] > div > .mb-stagger > div:nth-child(2) > div:nth-child(1) > span:nth-child(2)`<br>`aside[aria-label="Por projeto"] > div > .mb-stagger > div:nth-child(2) > div:nth-child(3)`<br>`aside[aria-label="Por projeto"] > div > .mb-stagger > div:nth-child(3) > div:nth-child(1) > span:nth-child(2)`<br>`aside[aria-label="Por projeto"] > div > .mb-stagger > div:nth-child(3) > div:nth-child(3)`<br>`aside[aria-label="Por projeto"] > div > .mb-stagger > div:nth-child(4) > div:nth-child(1) > span:nth-child(2)`<br>`aside[aria-label="Por projeto"] > div > .mb-stagger > div:nth-child(4) > div:nth-child(3)` |
| Calendário\|color-contrast | 1 | O número do dia de **hoje** na grade do mês (o "30" dentro do círculo). O dia destacado usa a cor de acento como fundo e o número herda a tinta clara, que não passa no contraste. | `div[data-dia="2026-12-30"] > span:nth-child(1)` |
| Feedback\|color-contrast | 2 | Na lista de **Mais votados** do cartão "Resumo do feedback", o número de votos de cada relato. É número tabular em tinta secundária sobre a superfície do cartão. | `div:nth-child(2) > .mb-stagger > div:nth-child(1) > div:nth-child(1) > span:nth-child(2)`<br>`div:nth-child(2) > .mb-stagger > div:nth-child(2) > div:nth-child(1) > span:nth-child(2)` |
