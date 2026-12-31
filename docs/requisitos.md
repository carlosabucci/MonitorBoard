# Requisitos com metas

Sem número não existe regressão: o que não é medido pode piorar sem ninguém ver.
Este documento diz **qual é a meta**, **o que está medido hoje** e **como se
mede** — e `docs/requisitos.json` guarda os mesmos números em formato que o
script lê. Os dois são conferidos por `npm run test:scripts` (o teste reprova se
divergirem), então não existe versão "de leitura" desatualizada.

Medição sem data e sem comando não vale. `null` em "medido" quer dizer **não
medido**, nunca "dentro da meta".

## App — tamanho

| Métrica | Meta | Medido | Como se mede |
| --- | --- | --- | --- |
| Bundle JS (soma de todos os chunks) | 935 kB (935000 B) | 910 kB (932400 B) | `npx vite build` em `apps/web`, soma de `dist/assets/*.js` |
| CSS (soma de todos os arquivos) | 240 kB (240000 B) | 190 kB (194000 B) | idem, `dist/assets/*.css` |
| Maior chunk JS | 520 kB (520000 B) | 504 kB (515800 B) | idem, o maior arquivo de `dist/assets/*.js` |

Por que esses números: o bundle medido hoje é o piso do que existe (o app é
consumido como está). A meta estava em 900 kB (17% acima dos 866 kB medidos em
30/12), subiu para 920 kB em 31/12, para 930 kB, 932 kB e 935 kB no mesmo dia, com o
dono aprovando cada passo. O último degrau tem motivo medido: o **acúmulo do
dia** chegou a 932,4 kB — +52,4 kB sobre os 879,8 kB de 30/12, dentro do limite
de variação de 52,8 kB —, e a fila de correções da auditoria parou de mergear
por 0,1 kB, não por gordura. Entram nesse acúmulo o cliente SSE do app
(+2,6 kB), os ícones que voltaram a funcionar e as telas que ganharam o próprio
estado de erro. **A meta de 935 kB é reavaliada com o dono amanhã**, junto com
o resto dos números do dia: o caminho normal continua sendo dividir chunk, não
subir meta. O crescimento do dia
foi todo de feature real — a tela da vaga virou chunk próprio (10,2 kB), os
dicionários en e es passaram a ser chunks separados (24,2 e 27,6 kB), a paleta
de comandos entrou (4,6 kB), e o `index` caiu 67,6 kB no mesmo movimento. Não
havia gordura para cortar; o próximo crescimento volta a apertar. O teto do maior chunk existe porque o
`index` já passa de 460 kB e um arquivo só desse tamanho atrasa a primeira tela
em rede lenta; quando estourar, a resposta é dividir, não subir a meta.

## App — execução

| Métrica | Meta | Medido | Como se mede |
| --- | --- | --- | --- |
| Abertura da janela até a primeira tela útil | 1500 ms (1500 ms) | não medido | Playwright, do `navigationStart` ao conteúdo da Visão geral |
| Instalador NSIS | 12 MB (12 MB) | não medido | `tauri build`, tamanho do `.exe` gerado |

## API

| Métrica | Meta | Medido | Como se mede |
| --- | --- | --- | --- |
| p95 das rotas quentes | 250 ms (250 ms) | não medido | k6, cenário de carga (#832), por rota |
| Taxa de erro sob carga | 1 % (1 %) | não medido | k6, `http_req_failed` |
| Memória residente da API em repouso | 300 MB (300 MB) | não medido | `process.memoryUsage().rss` após 100 requisições |

As metas da API são as mesmas que a #167 já pedia para o `/reports` (p95 < 250 ms,
erro < 1%); aqui elas valem para as rotas quentes em geral. Medir de verdade
depende do harness do k6 (#832) e do banco de verdade (#842): até lá ficam como
"não medido", e é isso que o relatório mostra.

## O gate

`npm run bench` mede o que dá para medir sem serviço no ar (hoje: tamanho) e
escreve `docs/bench/app-<data>.md`. `npm run bench:check` compara com a meta e
sai com código 1 quando estoura — é o que o workflow `requisitos.yml` roda no CI.

```bash
npm --prefix apps/web run build   # gera dist/
npm run bench                     # relatório
npm run bench:check               # gate
```

Medida que depende de build do Tauri aparece como "não medido" em máquina sem o
toolchain, e não como cumprida.
