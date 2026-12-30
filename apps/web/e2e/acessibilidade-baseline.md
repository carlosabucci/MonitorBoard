# Baseline de acessibilidade: quais elementos são

O `acessibilidade-baseline.json` guarda só a contagem por tela e regra. Número sozinho não diz o que corrigir: esta tabela nomeia o seletor de cada nó que entra na conta, como o axe o devolve.

Gerado a partir do log do job "Fluxo principal (navegador)" (linhas `ALVOS`), execução de 30/12/2026 no `main`. O teste imprime a lista a cada rodada; quando um item sair do baseline, apague a linha aqui também.

| Tela \| regra | Contagem | Elementos |
|---|---|---|
| Tarefas\|color-contrast | 8 | `aside[aria-label="Por projeto"] > div > .mb-stagger > div:nth-child(1) > div:nth-child(1) > span:nth-child(2)`<br>`aside[aria-label="Por projeto"] > div > .mb-stagger > div:nth-child(1) > div:nth-child(3)`<br>`aside[aria-label="Por projeto"] > div > .mb-stagger > div:nth-child(2) > div:nth-child(1) > span:nth-child(2)`<br>`aside[aria-label="Por projeto"] > div > .mb-stagger > div:nth-child(2) > div:nth-child(3)`<br>`aside[aria-label="Por projeto"] > div > .mb-stagger > div:nth-child(3) > div:nth-child(1) > span:nth-child(2)`<br>`aside[aria-label="Por projeto"] > div > .mb-stagger > div:nth-child(3) > div:nth-child(3)`<br>`aside[aria-label="Por projeto"] > div > .mb-stagger > div:nth-child(4) > div:nth-child(1) > span:nth-child(2)`<br>`aside[aria-label="Por projeto"] > div > .mb-stagger > div:nth-child(4) > div:nth-child(3)` |
| Calendário\|color-contrast | 1 | `div[data-dia="2026-12-30"] > span:nth-child(1)` |
| Calendário\|label-content-name-mismatch | 2 | `div[data-dia="2026-12-28"]`<br>`div[data-dia="2026-12-30"]` |
| Feedback\|color-contrast | 2 | `div:nth-child(2) > .mb-stagger > div:nth-child(1) > div:nth-child(1) > span:nth-child(2)`<br>`div:nth-child(2) > .mb-stagger > div:nth-child(2) > div:nth-child(1) > span:nth-child(2)` |
