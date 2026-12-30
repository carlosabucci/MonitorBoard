# Dado por tela: o que é real, o que é demonstração

Inventário do #286, primeiro critério de aceite. A pergunta que este documento responde: **em cada uma das 16 telas, cada bloco mostra dado da API, dado de demonstração ou nada?**

Critério de leitura: o código, não a impressão. Onde a tela recebe prop montada no `App.tsx` a partir de `api.ts`, é real. Onde ela cai num `*_DEMO` do próprio arquivo, é demonstração. Onde a prop chega vazia e a tela desenha "—", é ausente.

## Como a tela recebe dado

`apps/desktop/src/App.tsx` monta os conjuntos e passa por prop:

| Conjunto no `App.tsx` | De onde vem | Alimenta |
| --- | --- | --- |
| `dadosReaisDoPainel` | tarefas, equipe, projetos e stats da API | Visão geral, Tarefas |
| `dadosReaisDoInbox` | mensagens da API | Caixa de entrada |
| `dadosReaisDoFeedback` | relatos e acessos da API | Feedback |
| `dadosReaisDeAgenda` | eventos, comunicados e objetivos da API | Calendário, Comunicados, OKR |
| `dadosReaisDeListas` | membros, projetos e notificações da API | Equipe, Projetos, Notificações, Gestão |
| `dadosReaisDeConvites` | convites pendentes da API | Gestão |
| `dadosRelatorios` | derivado de tarefas + equipe + projetos (`montarRelatorios`) | Relatórios |
| `financeiro` | API financeira, com `carregando` / `sem_acesso` / `indisponivel` | Financeiro |
| `pulse` | kudos de `/hr/pulse` (`montarPulse`) | hoje só como portão de estado na tela Pulse (ver a linha do eNPS) |

Cada tela nova entra por `telaNova("<chave>")`; com a chave desligada aparece a tela antiga (`PageOverview`, `PageCalendar`, …).

## Tela por tela

| Tela | Bloco | Estado | Fonte |
| --- | --- | --- | --- |
| **Visão geral** | cartões de número, gráfico de concluídas, resumo da semana, próximos prazos, equipe online | real | `dadosReaisDoPainel` |
| **Caixa de entrada** | lista, conversa, contadores, abas | real | `dadosReaisDoInbox` |
| **Tarefas** | quadro, lista, cartões de número, coluna da direita | real | `dadosReaisDoPainel.tarefasTela` |
| **Projetos** | cartões, tabela, resumo | real | `dadosReaisDeListas.projetos` (com situação e tarefas do #727) |
| **Calendário** | grade do mês, eventos do dia, prazos | real | `dadosReaisDeAgenda.eventos` |
| **Calendário** | "Ocupação da equipe" (reunião, foco, livre) | demonstração, **rotulada na tela** | `OCUPACAO_DEMO`; não existe API de ocupação no backend |
| **Equipe** | tabela de pessoas | real; demonstração se a prop não vier | `dadosReaisDeListas.membros`; `MEMBROS_DEMO` é default do componente |
| **Contratação** | cartões de número, colunas do processo, candidatos | demonstração, **rotulada na faixa** | `<Recrutamento />` sem props: `DEMO_CANDIDATOS`, e só com `mocksAtivos()`; não há módulo de contratação no backend (#419) |
| **Relatórios** | concluídas no mês, semanas, por área, projetos, situação | real (derivado); demonstração só com `mocksAtivos()` | `montarRelatorios`; `DEMO` do componente é o conteúdo de referência |
| **Financeiro** | cartões, gráfico, lançamentos, categorias, custo por pessoa | real, com estado de carga, sem acesso e indisponível | `financeiro`; `MESES_DEMO`, `CATEGORIAS_DEMO`, `LANCAMENTOS_DEMO`, `PESSOAS_DEMO` são default do componente |
| **OKR** | objetivos e resultados-chave | real | `dadosReaisDeAgenda.objetivos` |
| **OKR** | cartão de check-in | demonstração, só no modo de demonstração | `checkin` só existe quando `mocksAtivos()`; o backend não guarda check-in |
| **Pulse** | eNPS, respostas, energia, comentários, média por pergunta, participação, próximo ciclo | **demonstração**, mas o rótulo hoje não aparece (ver abaixo) | `CICLO_DEMO`, `PERGUNTAS_DEMO`, `COMENTARIOS_DEMO`; não há endpoint de pesquisa |
| **Gestão** | pessoas | real | `dadosReaisDeListas.membros` |
| **Gestão** | convites | real; demonstração só sem convites e com `mocksAtivos()` | `dadosReaisDeConvites`; `CONVITES_DEMO` como referência |
| **Notificações** | lista | real | `dadosReaisDeListas.notificacoes` |
| **Comunicados** | lista, pendentes, leitura | real | `dadosReaisDeAgenda.comunicados` |
| **Feedback** | relatos, acessos, votos | real; demonstração só sem relatos e com `mocksAtivos()` | `dadosReaisDoFeedback`; `DEMO_RELATOS` como referência |
| **Configurações** | conta, segurança, notificações, aparência | real | props do usuário e da sessão |
| **Configurações** | integrações | demonstração | `CANAIS_DEMO` é o default; a tela de integrações não tem backend (#404) |

## O que o inventário encontrou

1. **Quase tudo já está ligado.** Das 16 telas, 12 não têm nenhum bloco de demonstração. O que sobra de demonstração está em quatro lugares, e em três deles o motivo é falta de backend, não falta de ligação: Contratação, eNPS do Pulse e integrações de Configurações.

2. **O rótulo de demonstração do Pulse não aparece.** `App.tsx` renderiza `<Pulse demonstracao={!pulse} />` e só chega aí quando `pulse` existe — então `demonstracao` é sempre falso. Mas o componente da tela nova (`PulseEnps.tsx`) não recebe kudos nenhum: seus números vêm de `CICLO_DEMO`, `PERGUNTAS_DEMO` e `COMENTARIOS_DEMO`, fixos. Resultado: a tela mostra conteúdo de exemplo sem dizer que é exemplo, e o arquivo exportado sai sem o rótulo no nome. É o contrário do que as outras telas fazem.

3. **O componente de kudos não está na tela nova.** `Pulse.tsx` (reconhecimentos, top reconhecidos, categorias do mês) tem dado real disponível e só é usado no catálogo de componentes e no próprio teste. O mockup aprovado de Pulse é a tela de eNPS, então não é uma peça faltando na referência: é código antigo que ficou sem consumidor na navegação.

4. **Carga e erro só existem em duas telas.** O Financeiro distingue `carregando`, `sem_acesso` e `indisponivel`; o Pulse distingue `carregando` e `indisponivel`. As demais usam `tryApi`, que devolve `undefined` na falha, e a tela desenha o estado vazio. Isso atende ao #169 no sentido de "não travar", mas não distingue "não há dado" de "a API falhou".

## Decisão pendente

A linha 2 precisa de decisão antes de virar código, porque muda o que a tela mostra em caso de falha:

- **marcar sempre como demonstração** e tirar o portão de kudos da tela Pulse, já que os kudos não aparecem nela. Simples, honesto, e o estado "sem API" deixa de existir para uma tela que não depende de API;
- **levar os kudos para a tela** (bloco novo, que a referência não tem) e aí sim o portão faz sentido.

A primeira é a que segue o mockup. Enquanto não houver decisão, a tela continua como está, e este documento registra o desvio.

## O que falta para fechar o #286

Além deste inventário: ligar os blocos que já têm endpoint (nenhum caso novo apareceu; os quatro de demonstração dependem de backend ou de decisão) e separar carga de erro nas telas que usam `tryApi`. O resto do issue vira issue de backend, não dado fake.
