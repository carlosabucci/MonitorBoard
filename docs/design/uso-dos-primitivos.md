# Design system v3 — como usar

> **Versão 3** · dezembro/2026. Os prints de cada primitivo, nos dois temas, saem do catálogo
> (`#/ui`) por `docs/design/mockups/shoot-primitivos.mjs` — o comando está no cabeçalho do script.
> Primitivo novo no catálogo entra no print do próximo run, sem print manual. Medidas, cores e tipografia ficam em
> [`design-system.md`](./design-system.md); este documento é o **uso**: qual primitivo pegar,
> quando não pegar, e qual token cada variante consome. Medida não se repete aqui.

Duas regras valem para tudo que vem abaixo:

1. **Tela não escreve CSS de componente.** Se a tela precisa de um visual que o kit não tem, o
   primitivo nasce em `packages/ui-kit` com teste e entra neste guia no mesmo PR. CSS solto por
   tela é o que a refatoração está desmontando (#42).
2. **O kit é consumido da fonte** (ADR 0004): `import { Button } from "@monitorboard/ui-kit"`. Sem
   build intermediário, sem pacote publicado, sem cópia de componente dentro de tela.

## Antes de escolher

| A tela precisa de… | Primitivo |
| --- | --- |
| uma ação | `Button` (com texto) ou `IconButton` (só ícone, com `rotulo`) |
| mostrar um estado em texto | `Badge` |
| representar uma pessoa | `Avatar` / `AvatarGroup` |
| agrupar conteúdo | `Card` |
| mostrar um número grande | `Card variante="kpi"` |
| avisar que está carregando | `Skeleton` (conteúdo) ou `Card carregando` |
| dizer que não há nada | `EmptyState` |
| explicar um ícone | `Tooltip` |
| alternar entre visões irmãs | `Tabs` |
| listar muitos registros | `Table` |
| ações secundárias de um item | `Menu` |
| pedir confirmação ou preencher algo | `Modal` |
| receber texto | `Field` |
| confirmar uma ação que acabou | `useToast().show` |

---

## Button

![Button no tema claro](screenshots/primitivos/button-claro.png)
![Button no tema escuro](screenshots/primitivos/button-escuro.png)

**Use** para a ação principal e as secundárias de um bloco. Uma tela tem **uma** `primaria`.
**Não use** para navegação (isso é link) nem para ação de item de lista (isso é `Menu`).

```tsx
<Button variante="primaria" onClick={salvar} carregando={salvando}>
  Salvar
</Button>
<Button variante="secundaria" icone={<IconeFiltro />}>Filtrar</Button>
<Button variante="fantasma" tamanho="sm">Cancelar</Button>
```

- `variante`: `primaria` (fundo `--mb-accent`, texto branco) · `secundaria` (superfície + `--mb-border`) · `fantasma` (sem fundo, texto `--mb-text-2`).
- `tamanho`: `md` (34px) · `sm` (28px, para dentro de cartão e barra de ferramentas).
- `carregando` desabilita e troca o rótulo por um giro — a ação não pode ser disparada duas vezes.
- Movimento: `transition` de `background` em `duration.instant`.

## IconButton

![IconButton no tema claro](screenshots/primitivos/iconbutton-claro.png)
![IconButton no tema escuro](screenshots/primitivos/iconbutton-escuro.png)

**Use** quando o ícone é óbvio no contexto (fechar, ⋯, ordenar).
**Não use** para uma ação que o ícone não explica sozinho — nesse caso, `Button` com texto.

```tsx
<IconButton rotulo="Mais ações" icone={<IconeTresPontos />} onClick={abrirMenu} />
<IconButton rotulo="Excluir tarefa" tom="perigo" icone={<IconeLixeira />} onClick={excluir} />
```

- `rotulo` é **obrigatório**: é o único texto que o leitor de tela recebe. Sem ele o componente
  nem compila, de propósito.
- `tom="perigo"` pinta o hover de `--mb-danger`, para excluir e fechar.

## Badge

![Badge no tema claro](screenshots/primitivos/badge-claro.png)
![Badge no tema escuro](screenshots/primitivos/badge-escuro.png)

**Use** para estado em texto: "Em dia", "Atrasado", "Pago", "Pendente".
**Não use** como contador solto (isso é `Tabs` com `count`) nem como etiqueta colorida sem texto.

```tsx
<Badge tom="success" bolinha>Em dia</Badge>
<Badge tom="danger" bolinha>2 dias de atraso</Badge>
<Badge tom="neutral" contagem={3}>Comentários</Badge>
```

- `tom`: `neutral` · `success` (`--mb-accent`) · `warn` (`--mb-warn`) · `danger` (`--mb-danger`).
- **O estado está no texto, nunca só na cor.** A bolinha de 6px é decorativa; quem não distingue
  verde de vermelho lê a palavra.
- `contagem` no fim para o caso "+3".

## Avatar e AvatarGroup

![Avatar e AvatarGroup no tema claro](screenshots/primitivos/avatar-claro.png)
![Avatar e AvatarGroup no tema escuro](screenshots/primitivos/avatar-escuro.png)

**Use** para pessoa: autor, responsável, participante.
**Não use** para empresa ou projeto — é pessoa, e as iniciais vêm do nome.

```tsx
<Avatar name="Ana Ribeiro" initials="AR" gradient={pessoa.avatarGradient} status="online" size="md" />
<AvatarGroup nomes={["Ana Ribeiro", "Bruno Lima", "Carla Dias", "Diego Alves"]} max={3} size="sm" />
```

- `size`: `xs` (20) · `sm` (24) · `md` (32) · `lg` (40).
- `gradient` é o `avatarGradient` que a API devolve hoje: é dado, não escolha de design. Com
  `src`, a foto manda e o gradiente cobre só o carregamento.
- `status` entra no nome acessível ("Ana Ribeiro, online"), não fica só na bolinha.
- `AvatarGroup` mostra `max` e resume o resto em "+N".

## Card

![Card no tema claro](screenshots/primitivos/card-claro.png)
![Card no tema escuro](screenshots/primitivos/card-escuro.png)

**Use** para agrupar conteúdo com moldura de 1px e raio 12.
**Não use** `Card` dentro de `Card` (um nível só) nem para uma linha só de texto.

```tsx
<Card titulo="Tarefas abertas" subtitulo="Últimos 7 dias" acoes={<IconButton rotulo="Opções" icone={<IconeTresPontos />} />}>
  <NumeroGrande>24</NumeroGrande>
</Card>

<Card variante="kpi" titulo="Receita do mês">R$ 84.200</Card>
<Card interativo carregando onClick={abrirProjeto}>…</Card>
```

- `variante="kpi"` fixa a altura em 86px: é o que mantém os cartões de número alinhados na grade.
- `interativo` só em cartão clicável — levanta no hover e recebe foco. Cartão de conteúdo não se mexe.
- `carregando` troca o conteúdo pelo brilho **sem mudar a altura** (nada de layout pulando).
- `acoes` no canto superior direito: ⋯, link ou botão pequeno.

## Skeleton

![Skeleton no tema claro](screenshots/primitivos/skeleton-claro.png)
![Skeleton no tema escuro](screenshots/primitivos/skeleton-escuro.png)

**Use** enquanto o dado não chegou, no formato do que vai chegar.
**Não use** para espera de ação do usuário (isso é `Button carregando`) nem por mais de ~10 s
(sinal de que algo está errado).

```tsx
<Skeleton width={180} height={24} />          {/* número */}
<Skeleton linhas={3} />                        {/* parágrafo */}
<Skeleton width={32} height={32} raio={999} /> {/* avatar */}
```

- `linhas` monta um parágrafo; a última sai a 60% da largura.
- `rotulo` (padrão "Carregando…") é o texto do leitor de tela.
- Respeita `prefers-reduced-motion`: sem brilho, fica o bloco estático.

## EmptyState

![EmptyState no tema claro](screenshots/primitivos/emptystate-claro.png)
![EmptyState no tema escuro](screenshots/primitivos/emptystate-escuro.png)

**Use** quando não há dado: lista vazia, busca sem resultado, **falha de rede com ação de tentar de novo**.
**Não use** para esconder erro que o usuário precisa ver (erro é `Badge`/`Toast` + `EmptyState` com ação).

```tsx
<EmptyState
  titulo="Nenhuma tarefa por aqui"
  descricao="Quando alguém criar a primeira, ela aparece nesta lista."
  acao={{ rotulo: "Criar tarefa", aoClicar: abrirNovaTarefa }}
/>

<EmptyState
  tamanho="sm"
  titulo="Sem conexão com a internet"
  descricao="Verifique sua rede e tente de novo."
  acao={{ rotulo: "Tentar de novo", aoClicar: recarregar }}
/>
```

- `tamanho="md"` ocupa a tela e mostra ilustração; `sm` vive dentro de um cartão e não mostra.
- Título e descrição chegam prontos da tela: **i18n é de quem usa**, o kit não traduz.

## Tooltip

![Tooltip no tema claro](screenshots/primitivos/tooltip-claro.png)
![Tooltip no tema escuro](screenshots/primitivos/tooltip-escuro.png)

**Use** para explicar ícone ou abreviar rótulo.
**Não use** para informação essencial (não existe no toque) nem para texto longo.

```tsx
<Tooltip label="Arquivar" side="top">
  <IconButton rotulo="Arquivar" icone={<IconeArquivo />} />
</Tooltip>
```

- Abre no hover depois de `delay` (400ms) e **na hora no foco**.
- `children` é **um** elemento: é ele que recebe o `aria-describedby`.

## Tabs

![Tabs no tema claro](screenshots/primitivos/tabs-claro.png)
![Tabs no tema escuro](screenshots/primitivos/tabs-escuro.png)

**Use** para visões irmãs do mesmo assunto ("Abertas", "Concluídas").
**Não use** para navegação entre telas (isso é rota) nem para mais de ~6 abas.

```tsx
<Tabs
  value={aba}
  onValueChange={setAba}
  rotulo="Tarefas"
  tabs={[
    { value: "abertas", label: "Abertas", count: 12 },
    { value: "concluidas", label: "Concluídas" },
    { value: "arquivadas", label: "Arquivadas", desabilitada: true },
  ]}
/>
```

- **Controlado de fora**: aba não guarda estado próprio. `value` + `onValueChange`.
- `variant`: `underline` (padrão, dentro de página) · `pill` (dentro de cartão ou barra).
- `count` vira `Badge` sm; `rotulo` nomeia o conjunto para o leitor de tela.

## Table

![Table no tema claro](screenshots/primitivos/table-claro.png)
![Table no tema escuro](screenshots/primitivos/table-escuro.png)
![Table no tema claro](screenshots/primitivos/table-estados-claro.png)
![Table no tema escuro](screenshots/primitivos/table-estados-escuro.png)
![Table no tema claro](screenshots/primitivos/table-virtualizacao-claro.png)
![Table no tema escuro](screenshots/primitivos/table-virtualizacao-escuro.png)

**Use** para muitos registros com colunas comparáveis.
**Não use** para menos de ~5 linhas (cartões bastam) nem para layout.

```tsx
<Table
  rotulo="Tarefas"
  chave={(t) => t.id}
  linhas={tarefas}
  colunas={[
    { chave: "titulo", titulo: "Tarefa", render: (t) => t.titulo },
    { chave: "responsavel", titulo: "Responsável", render: (t) => <Avatar name={t.responsavel} size="xs" /> },
    { chave: "prazo", titulo: "Prazo", render: (t) => t.prazo, comparar: (a, b) => a.prazo.localeCompare(b.prazo), alinhar: "fim" },
  ]}
  vazio={<EmptyState tamanho="sm" titulo="Nenhuma tarefa" />}
  selecionavel
  aoSelecionar={setSelecionadas}
/>
```

- **Passar `comparar` é o que torna a coluna ordenável** — sem isso, o cabeçalho não é botão.
- `chave(linha)` é a identidade da linha: é o que a seleção guarda.
- `carregando` mostra `Skeleton` nas linhas; `vazio` é o que aparece com zero linhas.
- Acima de `limiteVirtualizacao` linhas, só as visíveis são montadas.
- Coluna numérica: `alinhar="fim"` + `font-variant-numeric: tabular-nums`.

## Menu

![Menu no tema claro](screenshots/primitivos/menu-claro.png)
![Menu no tema escuro](screenshots/primitivos/menu-escuro.png)

**Use** para as ações secundárias de um item ou de um cartão (o ⋯).
**Não use** como menu de navegação do app (isso é a sidebar).

```tsx
<Menu
  rotulo="Ações da tarefa"
  gatilho={(props) => <IconButton {...props} rotulo="Mais ações" icone={<IconeTresPontos />} />}
  itens={[
    { rotulo: "Editar", onSelect: editar },
    { rotulo: "Duplicar", onSelect: duplicar },
    { rotulo: "Excluir", onSelect: excluir, perigo: true },
  ]}
/>
```

- `gatilho` recebe as props de acessibilidade prontas (`aria-haspopup`, `aria-expanded`, `aria-controls`, `ref`) — não invente o botão por fora.
- Navegação por seta, `Esc` fecha e devolve o foco ao gatilho.
- `perigo` fecha e apaga; confirmação é decisão de quem usa, com `Modal`.

## Modal

![Modal no tema claro](screenshots/primitivos/modal-claro.png)
![Modal no tema escuro](screenshots/primitivos/modal-escuro.png)

**Use** para confirmação com consequência e para formulário curto.
**Não use** para conteúdo longo (isso é rota) nem para empilhar modal em modal.

```tsx
<Modal
  aberto={confirmando}
  onFechar={() => setConfirmando(false)}
  titulo="Excluir tarefa?"
  descricao="Ela sai do quadro e do histórico. Não dá para desfazer."
  tamanho="sm"
  acoes={
    <>
      <Button variante="fantasma" onClick={fechar}>Cancelar</Button>
      <Button variante="primaria" onClick={excluir}>Excluir</Button>
    </>
  }
>
  <p>3 pessoas estão acompanhando esta tarefa.</p>
</Modal>
```

- Foco entra no modal, fica preso nele, e volta ao gatilho ao fechar. `Esc` fecha.
- `tamanho`: `sm` (confirmação) · `md` (formulário) · `lg` (detalhe).
- O botão de fechar sempre existe e tem rótulo.

## Field

![Field no tema claro](screenshots/primitivos/field-claro.png)
![Field no tema escuro](screenshots/primitivos/field-escuro.png)
![Field no tema claro](screenshots/primitivos/field-pequeno-claro.png)
![Field no tema escuro](screenshots/primitivos/field-pequeno-escuro.png)

**Use** para todo texto que a pessoa digita.
**Não use** `input` solto: sem `Field` não há rótulo ligado, nem dica, nem erro anunciado.

```tsx
<Field
  rotulo="E-mail"
  type="email"
  obrigatorio
  value={email}
  onChange={(e) => setEmail(e.target.value)}
  erro={emailInvalido ? "Informe um e-mail válido" : undefined}
  dica="O mesmo do seu cadastro"
/>
```

- As props de `input` passam direto (`type`, `value`, `onChange`, `disabled`…); `Field` cuida do rótulo, da moldura, da dica e do erro.
- `erro` liga `aria-invalid` + `aria-describedby`: o leitor de tela ouve **o motivo**, não só que o campo está vermelho.
- O anel de foco é do wrapper (`:focus-within`): ícone e sufixo ficam dentro do mesmo contorno.
- `multilinha` vira `textarea` com a mesma moldura.

## Toast

*Sem print: o toast só existe depois de uma ação (o `useToast().show` de uma tela). No catálogo ele
aparece pelo botão que dispara, e o print mostraria o botão, não o toast.*

**Use** para confirmar uma ação que acabou ("Tarefa criada") e para erro passageiro.
**Não use** para erro que exige decisão (isso é `EmptyState` na tela ou `Modal`).

```tsx
// uma vez, no shell:
<ToastProvider><App /></ToastProvider>

// em qualquer tela abaixo dele:
const { show } = useToast();
show({ title: "Tarefa criada", tone: "success" });
show({ title: "Não foi possível salvar", description: "A API não respondeu. Tente de novo.", tone: "danger" });
```

- **Uma fila só**, no shell: é o que garante ordem, limite de 3 visíveis e **um único `aria-live`**.
- `danger` **não desaparece sozinho** — erro que some antes de ser lido é erro que volta.
- `duration` em ms (padrão 5000); o hover pausa a contagem.

---

## Composição

Os padrões que se repetem nas telas. Todos saem de primitivo; nenhum precisa de CSS novo.

### 1. Cartão de KPI

Rótulo em 12px `--mb-text-2`, valor em 24px semibold `--mb-text`, meta em 11.5px `--mb-text-3`, e a
variação do período como `Badge`.

```tsx
<Card variante="kpi" titulo="Receita do mês">
  <span className="mb-kpi__valor">R$ 84.200</span>
  <Badge tom="success" bolinha>+12% vs. mês passado</Badge>
</Card>
```

Grade de KPI: `grid-template-columns: repeat(auto-fit, minmax(180px, 1fr))`, gap 12px. A altura fixa do
`variante="kpi"` é o que mantém a linha reta.

### 2. Lista de progresso

Nome, barra e número. A barra é `--mb-accent` sobre `--mb-surface-3`, com `role="progressbar"` e
`aria-valuenow` — sem isso o leitor de tela não sabe o progresso.

```tsx
<li>
  <span>{projeto.nome}</span>
  <span role="progressbar" aria-valuenow={projeto.pct} aria-valuemin={0} aria-valuemax={100}
        aria-label={`${projeto.nome}: ${projeto.pct}% concluído`} className="mb-progresso">
    <span className="mb-progresso__barra" style={{ width: `${projeto.pct}%` }} />
  </span>
  <span className="mb-numero">{projeto.pct}%</span>
</li>
```

### 3. Pílula de status

`Badge` com `bolinha`, e o atraso calculado em dias **no texto**: "2 dias de atraso" diz mais que
vermelho. Para prazo que ainda não venceu, `tom="neutral"`.

```tsx
const dias = diasDeAtraso(tarefa);
dias > 0
  ? <Badge tom="danger" bolinha>{dias} {dias === 1 ? "dia" : "dias"} de atraso</Badge>
  : <Badge tom="success" bolinha>Em dia</Badge>
```

### 4. Rosca

Um número no meio, a série em `--mb-accent` e o resto em `--mb-surface-3`. A rosca é **decorativa**:
o valor tem que estar escrito ao lado, porque leitor de tela não lê `stroke-dasharray`.

```tsx
<figure>
  <svg viewBox="0 0 40 40" aria-hidden="true">
    <circle cx="20" cy="20" r="16" fill="none" stroke="var(--mb-surface-3)" strokeWidth="6" />
    <circle cx="20" cy="20" r="16" fill="none" stroke="var(--mb-accent)" strokeWidth="6"
            strokeDasharray={`${(pct / 100) * 100.5} 100.5`} transform="rotate(-90 20 20)" />
  </svg>
  <figcaption>{pct}% concluído</figcaption>
</figure>
```

### 5. Carregando → vazio → erro

A mesma área da tela passa por três estados e **nunca fica em branco**:

```tsx
if (carregando) return <Skeleton linhas={4} />;
if (erro) return <EmptyState tamanho="sm" titulo={mensagemDoErro(erro)} descricao="Tente de novo em instantes."
                        acao={{ rotulo: "Tentar de novo", aoClicar: recarregar }} />;
if (!linhas.length) return <EmptyState tamanho="sm" titulo="Nada por aqui" />;
return <Table … />;
```

A mensagem vem do `kind` do erro da camada de API (`offline`, `timeout`, `http`, `parse`), não de um
texto genérico: "Sem conexão com a internet" e "A API demorou demais para responder" pedem ações
diferentes. API lenta dentro do prazo mostra `Skeleton`, não erro.

## Tokens de contraste (medidos)

Calculado dos valores em `packages/ui-kit/src/base.css`, pela fórmula de luminância relativa da WCAG
2.1. Mínimo AA: **4,5:1** para texto, **3:1** para borda de componente que precisa ser percebida.

| Par | Claro | Escuro | Mínimo |
| --- | --- | --- | --- |
| texto principal sobre superfície | 13,20:1 | 16,59:1 | 4,5 |
| texto secundário sobre superfície | 6,19:1 | 8,89:1 | 4,5 |
| **texto terciário (meta) sobre superfície** | **3,45:1** ⚠️ | 5,28:1 | 4,5 |
| texto principal sobre superfície 2 | 12,32:1 | 15,80:1 | 4,5 |
| texto secundário sobre superfície 3 | 5,48:1 | 7,54:1 | 4,5 |
| destaque (link, série) sobre superfície | 5,32:1 | 5,85:1 | 4,5 |
| aviso sobre superfície | 4,67:1 | 8,35:1 | 4,5 |
| **perigo sobre superfície** | 4,63:1 | **3,94:1** ⚠️ | 4,5 |
| borda contra o cartão | 1,28:1 | 1,28:1 | 3,0¹ |

¹ Borda de 1px é fio de separação, não limite de componente interativo: o contraste de 3:1 vale para a
moldura de `Field` e para o anel de foco, que são o que precisa ser visto. O fio fica como está por
decisão de design (`design-system.md`, "cartão branco com borda de 1px").

**Duas falhas reais, medidas aqui:**

- `--mb-text-3` (`#8a8a8a`) no tema claro dá 3,45:1 e é usado em meta de 11,5–12px — abaixo de AA.
  Candidato: `#767676` (4,54:1 sobre branco), mantendo o mesmo tom.
- `--mb-danger` (`#e81123`) sobre `#151517` no tema escuro dá 3,94:1. Candidato: `#ff5c69` (5,90:1).

Trocar token muda as 16 telas de uma vez, então entra junto do passe visual (#172), não num PR de
documentação.

## Changelog

### v3 (dezembro/2026)

- Guia de uso por primitivo, separado do documento de medidas.
- 14 primitivos cobertos, incluindo os seis novos (#81–#87) e os que já existiam sem documentação
  (`Button`, `IconButton`, `Menu`, `Modal`, `Field`, `Card`, `Table`).
- Cinco padrões de composição com código copiável.
- Tabela de contraste calculada dos tokens, com as duas falhas de AA registradas.
- Tokens de movimento (`duration`, `easing`, `transition`) documentados em `tokens.ts`; nenhum
  componente escreve duração solta.

### v2

- Medidas, raios, densidade e referência visual — agora em [`design-system.md`](./design-system.md).
