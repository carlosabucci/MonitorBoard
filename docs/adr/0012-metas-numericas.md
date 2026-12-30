# ADR 0012 — Metas numéricas de desempenho, medidas no CI

- **Status**: proposto
- **Data**: 30/12/2026
- **Issues**: #831

## Contexto

O repositório mede muita coisa e não tem meta nenhuma. `docs/architecture.md`
descreve camadas e decisões sem um único número de desempenho; o `/metrics` da
API coleta histograma de latência com baldes de 10 ms a 10 s, mas não existe o
valor contra o qual comparar. No app, o tamanho do bundle só aparece no log do
`vite build` e ninguém olha.

Medido em 30/12/2026, `main` em `d1242c6`: bundle JS de 769.658 B (752 kB), CSS
de 191.137 B, maior chunk de 478.137 B (o `index`), build do app em 1m14s. Nada
disso é comparado com nada, então uma regressão de 20% no bundle entra sem
aparecer em revisão.

## Decisão

As metas vivem em `docs/requisitos.json`, explicadas em `docs/requisitos.md`, e
são medidas por `scripts/bench.mjs`. O JSON é a fonte da verdade; o documento é
a explicação, e um teste (`scripts/bench.test.mjs`) reprova quando os dois
divergem — número em dois lugares sem teste é número que vira ficção.

O que é medível sem serviço no ar (tamanho de bundle e CSS) é **gate**: o
workflow `requisitos.yml` roda `bench --check` e reprova o PR que estoura. O que
depende de infraestrutura (p95 da API, memória, abertura da janela, instalador)
fica como **relatório** até o k6 (#832), o banco de verdade (#842) e o build do
Tauri existirem — e aparece como "não medido", nunca como cumprido.

## Alternativas consideradas

- **Meta só no documento, sem JSON**: descartada porque o script teria que ler
  prosa ou repetir o número em código, e as duas versões divergem na primeira
  mudança.
- **Só no JSON, sem documento**: descartada porque meta sem o motivo e sem a
  forma de medir vira número arbitrário que ninguém sabe se pode mudar.
- **`size-limit` ou `bundlesize` como dependência**: descartada por enquanto; o
  que existe hoje precisa de 30 linhas e nenhuma dependência nova, e a medição
  fica no mesmo script que mede o resto. Se um dia precisar de orçamento por
  rota, aí a ferramenta se justifica.
- **Medir tudo em todo PR**: descartada. Build de app leva mais de um minuto;
  rodar isso em cada PR custa tempo de CI sem ganho — o gate roda quando o app
  ou o script mudam.

## Consequências

Fica mais fácil: dizer se uma mudança piorou o app, e discutir aumento de meta
com o número na mão. Fica mais difícil: subir a meta passa a exigir mudar JSON e
documento juntos (o teste cobra). Passa a ser obrigatório: relatório datado em
`docs/bench/` para toda medição que valha discussão.

Reversível: apagar o workflow e os dois arquivos de meta devolve o repositório ao
estado anterior sem tocar em código de produto.
