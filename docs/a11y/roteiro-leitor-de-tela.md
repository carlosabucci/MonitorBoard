# Roteiro de leitor de tela

Roteiro manual dos cinco fluxos principais (#171). O teste automatizado
(`apps/desktop/src/a11y/estrutura.test.tsx`) prova estrutura — um `h1` por tela,
hierarquia sem pulo, cabeçalho em `<header>`, coluna da direita em `<aside>`
nomeado. Ele não prova o que o leitor de tela **anuncia**, e é isso que este
roteiro cobre.

Alvo principal: **NVDA no Windows**, que é onde o app roda de verdade. VoiceOver
no macOS serve para conferir o que é do navegador e não do Windows.

## Antes de começar

```bash
cd apps/desktop
npm run dev:mock    # sobe o app com os dados de demonstração
```

Com o NVDA: `Ctrl+Alt+N` abre o NVDA; `Insert+Q` fecha. No navegador, o modo de
navegação é o padrão — `H` anda de título em título, `D` de landmark em
landmark, `Insert+F7` lista títulos, landmarks e links da página.

Anote, por fluxo, três coisas: o que foi anunciado, o que ficou confuso e o que
faltou ouvir. O que não der para corrigir no mesmo PR vira issue filha.

## 1. Entrar

1. Abrir o app na tela de login.
2. Tab até "E-mail": deve anunciar o rótulo, o tipo do campo e que é obrigatório.
3. Submeter vazio: o foco deve ir para o primeiro campo inválido e a mensagem
   deve ser lida — não só a borda vermelha.
4. Entrar com credencial válida e ouvir o que é anunciado na troca de tela.

Esperado: foco no título da tela nova (`h1`), sem precisar de Tab; a lateral
anuncia "Navegação principal" quando se entra nela.

## 2. Criar tarefa

1. Em Tarefas, acionar "Nova tarefa" pelo teclado.
2. Ao abrir o modal, o foco deve estar no primeiro campo, e o título do modal
   deve ser lido.
3. Preencher título, projeto, responsável (o seletor é um combobox: setas andam,
   Enter escolhe, Esc fecha devolvendo o foco ao gatilho) e prazo.
4. Salvar e ouvir se a criação é anunciada.
5. `Esc` fecha o modal e o foco volta ao botão que o abriu.

## 3. Mover tarefa no quadro

1. Em Tarefas, ir para o quadro (`Kanban`) pelo teclado.
2. Focar um cartão: `Espaço` pega, setas movem, `Espaço` solta, `Esc` cancela.
3. Ouvir se a troca de coluna é anunciada e se o cartão continua no lugar certo
   depois de soltar.

## 4. Abrir comunicado

1. Em Comunicados, navegar pela lista com `H` e `Tab`.
2. Abrir um comunicado: o foco deve ir para o conteúdo, não ficar no item da
   lista.
3. Conferir se o selo de estado ("Publicado", "Rascunho") é lido como texto e
   não só como cor.

## 5. Sair

1. Abrir o menu da conta na lateral.
2. Acionar "Sair" pelo teclado.
3. Ouvir a confirmação: o foco não pode ficar preso no menu fechado, e a tela de
   login deve anunciar o título.

## Registro

Preencher a cada execução. "Pendência" vira issue filha com o número ao lado.

| Data | Leitor | Fluxo | O que foi anunciado | Confuso | Pendência |
| --- | --- | --- | --- | --- | --- |
| — | NVDA | entrar | — | — | ainda não executado |
| — | NVDA | criar tarefa | — | — | ainda não executado |
| — | NVDA | mover no quadro | — | — | ainda não executado |
| — | NVDA | abrir comunicado | — | — | ainda não executado |
| — | NVDA | sair | — | — | ainda não executado |

A última coluna só muda com a execução feita numa máquina Windows com NVDA. O
resto do que dá para provar sem leitor de tela está no teste automatizado.
