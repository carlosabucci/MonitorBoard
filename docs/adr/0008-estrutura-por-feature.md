# ADR 0008 — uma pasta por feature, arquivos em inglês kebab-case

- **Status**: aceito
- **Data**: 28/12/2026
- **Issues**: #42, #312, #286, #39

## Contexto

Depois do #312, `apps/desktop/src` tem três gerações de tela convivendo na mesma
pasta, sem hierarquia:

- **a tela nova**, desenhada no padrão aprovado: `Painel.tsx`, `Tarefas.tsx`,
  `Projetos.tsx`, `Inbox.tsx`, `Notificacoes.tsx`, `Calendario.tsx`, `Okrs.tsx`,
  `Equipe.tsx`, `Gestao.tsx`, `Comunicados.tsx`, `Feedback.tsx`, `Preferencias.tsx`;
- **a tela antiga equivalente**, em `Page*.tsx`: `PageTodo.tsx` (1.400 linhas),
  `PageInbox.tsx` (1.566), `PageFinances.tsx` (1.886), `PageReports.tsx` (1.574),
  `PageCalendar.tsx` (992), `Pagepulse.tsx` (962), `PageNotification.tsx` (837),
  `PageOkr.tsx`, `PageProjects.tsx`, `PageHiring.tsx`;
- **o resto**: `App.tsx` com **5.643 linhas**, `api.ts` com 1.222, mais
  `Financeiro.tsx`, `Relatorios.tsx`, `Recrutamento.tsx`, `Pulse.tsx`.

O mesmo assunto aparece em dois arquivos com nomes diferentes (`Inbox.tsx` e
`PageInbox.tsx`), em dois idiomas (`Tarefas` e `PageTodo`), e quem chega novo não
tem como saber qual é a viva sem abrir o `App.tsx` e procurar o roteamento. O
critério de qual renderiza já existe e está certo (`TELAS_COM_DADOS_REAIS` em
`App.tsx`), mas mora dentro do arquivo maior do repositório.

O #42 pede pasta por feature, `api.ts`/`hooks.ts`/`components/` por feature e
`App.tsx` abaixo de 1.000 linhas. Este ADR fixa **como**, para as entregas não
divergirem entre si.

## Decisão

**Uma pasta por rota, em `apps/desktop/src/features/<rota>/`, e todo arquivo novo
com nome em inglês kebab-case.**

```
apps/desktop/src/
  features/
    inbox/
      inbox-page.tsx          # a tela
      inbox-page.css          # só o que é dela
      inbox-row.tsx           # peça da tela, se passar de ~200 linhas
      use-inbox.ts            # estado e dados da tela
    todo/
      todo-page.tsx
      use-todo.ts
  components/                 # compartilhado entre features, sem dono
  hooks/                      # hooks de app (presença, updater)
  api.ts                      # cliente HTTP único (não muda neste ADR)
  App.tsx                     # shell: layout, navegação, roteamento
```

Regras que valem para cada PR de rota:

1. **Um PR por rota.** Nada de "refatorar cinco telas" no mesmo PR: revisão por
   rota é o que permite comparar print e voltar atrás sem derrubar o resto.
2. **A tela antiga é apagada no mesmo PR**, junto com o import dela no `App.tsx`.
   Arquivo morto que fica "por segurança" vira o próximo `Page*` esquecido.
3. **Exceção: rota sem dado real.** Enquanto a tela nova não cobrir as mesmas
   funções com dado real (`finances`, `hiring`, `reports`, `pulse` hoje), a antiga
   **fica** e continua sendo a que renderiza. Apagar só quando a nova cobrir, e a
   issue da rota é quem diz quando.
4. **Print antes/depois em todo PR que possa mudar pixel.** Mesmo viewport, mesmo
   tema, mesmo dado de mock. O Painel aprovado no #312 é a referência: se o print
   mudar, o PR está errado.
5. **Nada de lógica nova.** Refatoração de rota move código e corta o que é
   duplicado; comportamento novo entra em PR próprio, com teste.
6. **`App.tsx` só encolhe.** Cada rota que sai leva junto o que era dela: estado,
   handlers e tipos. O que sobrar no `App.tsx` é shell.

Nomes: **arquivo em inglês, interface em português.** O produto, os rótulos e o
texto de tela continuam em português (`InboxPage`, `useInbox`; mas o título na
tela é "Caixa de entrada"). Código em inglês é o que permite o mesmo vocabulário
do `api.ts` e do ui-kit, que já são em inglês (`Button`, `Field`, `Card`).

Ordem das rotas: primeiro as que já têm tela nova **com dado real** — `overview`
(Painel), `todo`, `projects`, `team`, `notifications`, `okr`, `calendar`,
`announcements`, `inbox`, `settings`, `management`, `feedback`. As quatro sem dado
real entram depois, quando o mapeamento existir.

## Alternativas consideradas

- **Manter tudo em `src/` e só renomear os arquivos.** É metade do trabalho e não
  resolve o problema real: `api`, `hooks` e `components` de uma tela continuariam
  soltos na raiz, misturados com os das outras quinze.
- **Pasta por tipo (`screens/`, `hooks/`, `styles/`).** É a organização que já
  falhou aqui: quem mexe na caixa de entrada abre três pastas e um `App.css` de
  4.521 linhas. Por feature, a mudança de uma tela fica num diretório.
- **Refatorar o `App.tsx` inteiro de uma vez.** Um PR de 5.000 linhas não tem
  revisão possível, e um erro de roteamento derruba o app todo. Por rota, o pior
  caso é uma tela.
- **Nomes em português, seguindo o produto.** Mais confortável no começo e pior
  no fim: o código passaria a ter dois vocabulários (`api.ts` em inglês, tela em
  português) e a tradução mental viraria regra tácita.

## Consequências

- Fica mais fácil: achar a tela viva, apagar a antiga, revisar por rota, e o
  `App.tsx` encolher até virar shell.
- Fica mais difícil: durante a migração, as duas gerações convivem — quem procura
  `inbox` acha `features/inbox/` e talvez um `PageInbox.tsx` ainda não migrado. A
  issue da rota e o `TELAS_COM_DADOS_REAIS` são a fonte da verdade.
- Passa a ser obrigatório: print antes/depois nos PRs de rota, e apagar a tela
  antiga no mesmo PR (salvo as quatro sem dado real).
- Custo aceito: renomear arquivo quebra `git log` por caminho. O histórico se
  recupera com `git log --follow`.
- Desfaz: cada PR de rota é independente e reversível com um revert; o ADR se
  substitui por outro se a estrutura por feature se mostrar errada na prática.
