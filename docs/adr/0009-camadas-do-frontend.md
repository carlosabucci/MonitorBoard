# ADR 0009 — Camadas do frontend: platform, lib, features, components e pages

- **Status**: aceito
- **Data**: 30/12/2026
- **Issues**: #767 (épica), #768

## Contexto

O dono pediu em 30/12/2026 que o frontend do MonitorBoard siga a mesma arquitetura do
frontend do Cadence (`cadence-web`). O que existe hoje em `apps/desktop/src`:

- **três gerações de arquivo na mesma pasta**: as telas novas por feature
  (`features/todo/todo-page.tsx`), as telas antigas em arquivo único (`PageFinances.tsx`,
  1.886 linhas; `PageReports.tsx`, 1.611) e o resto solto na raiz do `src` (`Gestao.tsx`,
  `Relatorios.tsx`, `Recrutamento.tsx`, `Pulse.tsx`);
- **`App.tsx` com 3.575 linhas** fazendo casco, navegação, roteamento, permissões e estado
  global, com `App.css` de 4.568 linhas ao lado;
- **`api.ts` com 1.365 linhas** misturando transporte HTTP, tipos de resposta, refresh de
  token e estado de sessão;
- **`@tauri-apps/*` importado em três lugares fora de qualquer fronteira**: `App.tsx`
  (janela), `csv.ts` (salvar arquivo) e `hooks/useUpdater.ts` (updater);
- **`@monitorboard/mocks` importado por quatro telas** (`Feedback`, `Gestao`,
  `Recrutamento`, `Relatorios`), então dado de demonstração pode entrar em produção;
- **`i18n.ts` com 1.743 linhas** dentro do app, sem pacote e sem chave tipada.

No Cadence esse desenho já existe e é conferido por script (`scripts/check-structure.mjs`
do `cadence-web`): cinco camadas, uma direção de dependência, e oito regras que reprovam o
PR. O ganho não é estético: a fronteira é o que permite testar a tela sem a janela nativa,
trocar o cliente HTTP sem tocar em tela, e revisar uma mudança sabendo quais arquivos ela
pode legitimamente alcançar.

## Decisão

O `src` do frontend tem **cinco camadas**, e a dependência anda em uma direção só:

```
src/platform/    a ÚNICA fronteira de I/O: API nativa (Tauri, com detecção de
                 disponibilidade) e http.ts, a única porta de saída para a API
src/lib/         puro: sem DOM, sem fetch, sem Tauri. Regra de tela, formatação,
                 permissão, cálculo
src/features/    a lógica de UI de cada área (tarefas, inbox, financeiro…)
src/components/  apresentacional e reutilizável, sem dono de área
src/pages/       a tela fina de cada rota: monta a feature, não tem regra
```

Fora do `src` continuam as peças que não são camada: `main.tsx` (entrada), `App.tsx`
(casco: layout, navegação, roteamento) e o CSS global.

As regras, e o que cada uma impede:

| # | Regra | O que ela impede |
| --- | --- | --- |
| 1 | API nativa (Tauri) só em `src/platform/` | tela depender da janela nativa e não rodar em teste |
| 2 | `components/` não importa `features/` nem `pages/` | componente genérico virar tela |
| 3 | `pages/` não importa `pages/` | tela depender de tela, e o grafo virar teia |
| 4 | `lib/` é puro: sem `node:`, sem Tauri, sem `fetch` | cálculo arrastar I/O para dentro do teste |
| 5 | `features/` não importa `pages/` | regra de área depender da tela que a monta |
| 6 | `@monitorboard/mocks` só em `main.tsx` e em teste | dado de demonstração em produção |
| 7 | pacote só pelo alias `@monitorboard/*` | caminho relativo atravessando a fronteira do pacote |
| 8 | pacote não importa código do app | a fronteira virar mão dupla |
| 9 | `src/` só tem as camadas declaradas | camada nova nascer sem decisão |
| 10 | a raiz do repositório só tem o que está na lista branca | pasta nova na raiz nascer sem decisão |
| 11 | `crates/domain` é Rust puro (ADR 0010) | I/O entrar na regra do casco |
| 12 | arquivo com cara de segredo nunca entra no repositório | chave privada versionada por acidente |

Quem confere é `scripts/check-structure.mjs` (`npm run estrutura`), em CI pelo workflow
`estrutura.yml`.

**Rampa**: regra que já está zerada no repositório entra como **gate** — reprova o PR.
Regra com dívida entra como **relatório** — conta, mostra os arquivos e não reprova — e
vira gate no PR que a zera. É o mesmo critério da rampa do Biome (#219) e da cobertura
(#168): gate sobre dívida conhecida só deixa a fila vermelha para todo mundo, inclusive
para quem não tem culpa. O estado de cada regra está na tabela `REGRAS` do script, e o
`--estrito` roda todas como gate (é o critério de aceite da épica).

## Alternativas consideradas

- **Manter o `src` plano e só renomear arquivos.** É o estado atual com nome novo: as três
  gerações continuam convivendo e nada impede o próximo arquivo de nascer solto.
- **Pasta por tipo (`screens/`, `hooks/`, `styles/`).** É a organização que já falhou aqui
  (ADR 0008): quem mexe em uma tela abre três pastas e um `App.css` de 4.568 linhas.
- **Ligar as nove regras como gate de uma vez.** Reprovaria os PRs da fila por dívida que
  não é deles, e a saída seria desligar o gate na primeira semana.
- **Copiar o `check-structure.mjs` do Cadence como está.** Ele nomeia os aliases
  `@cadence/*`, a anatomia do `cadence-web` e as regras de crypto e E2EE, que aqui não
  existem. O script daqui é escrito para este repositório, com as mesmas ideias.
- **Deixar a regra só no `CLAUDE.md`.** Regra que depende de alguém lembrar na revisão é
  regra que cai no primeiro PR com pressa.

## Consequências

- Fica mais fácil: achar onde uma mudança pode tocar, testar tela sem janela nativa, trocar
  o transporte HTTP sem editar tela, e provar que a fronteira está de pé (o script é o
  mesmo antes e depois).
- Fica mais difícil: durante a migração, `casca/`, `hooks/`, `ui/` e os arquivos soltos
  convivem com as camadas novas — o relatório do script é a lista do que falta, e o
  `--estrito` é o medidor.
- Passa a ser obrigatório: todo PR que move arquivo de camada roda `npm run estrutura`, e a
  regra que ele zera vira gate no mesmo PR.
- Custo aceito: renomear arquivo quebra `git log` por caminho (`git log --follow` recupera).
- Desfaz: cada regra é uma linha na tabela do script; desligar é apagar a regra, e o ADR se
  substitui por outro que o diga.
