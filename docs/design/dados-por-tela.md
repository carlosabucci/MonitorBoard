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
| — | kudos de `/hr/pulse` (`montarPulse`) | hoje nenhuma tela: o componente de kudos existe e não está na navegação (ver o item 3) |

Todas as 16 telas da navegação são as telas novas: as antigas (`PageOverview`, `PageCalendar`, …) saíram do repositório no #795, junto com o interruptor que escolhia entre elas.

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
| **Pulse** | eNPS, respostas, energia, comentários, média por pergunta, participação, próximo ciclo | **demonstração, rotulada no cabeçalho e no nome do arquivo** | `CICLO_DEMO`, `PERGUNTAS_DEMO`, `COMENTARIOS_DEMO`; não há endpoint de pesquisa |
| **Gestão** | pessoas | real | `dadosReaisDeListas.membros` |
| **Gestão** | convites | real; demonstração só sem convites e com `mocksAtivos()` | `dadosReaisDeConvites`; `CONVITES_DEMO` como referência |
| **Notificações** | lista | real | `dadosReaisDeListas.notificacoes` |
| **Comunicados** | lista, pendentes, leitura | real | `dadosReaisDeAgenda.comunicados` |
| **Feedback** | relatos, acessos, votos | real; demonstração só sem relatos e com `mocksAtivos()` | `dadosReaisDoFeedback`; `DEMO_RELATOS` como referência |
| **Configurações** | conta, segurança, notificações, aparência | real | props do usuário e da sessão |
| **Configurações** | integrações | demonstração, **sem rótulo na tela** | `CANAIS_DEMO` é o default; a tela de integrações não tem backend (#404) |

## O que o inventário encontrou

1. **Quase tudo já está ligado.** A contagem depende da regra, então aqui vão as duas, com a regra dita:

   - **Constante de demonstração existe no componente, em algum modo: 10 das 16 telas.** São as que têm um `*_DEMO` como default ou como conteúdo de referência: Calendário, Equipe, Contratação, Relatórios, Financeiro, OKR, Pulse, Gestão, Configurações e Feedback. As seis sem nenhuma constante são Visão geral, Caixa de entrada, Tarefas, Projetos, Notificações e Comunicados.
   - **Demonstração aparece em produção, sem `VITE_MOCKS`: 3 das 16.** Calendário (ocupação da equipe), Pulse (eNPS) e Configurações (integrações). As outras sete só chegam à demonstração com o modo ligado (`mocksAtivos()`) ou quando a prop não vem, e o `App.tsx` sempre passa a prop: Contratação, por exemplo, mostra zero em produção, não exemplo.

   Nos três casos de produção o motivo é falta de backend, não falta de ligação.

2. **O rótulo de demonstração do Pulse não aparecia** (corrigido junto com este documento). O `App.tsx` renderizava `<Pulse demonstracao={!pulse} />` e só chegava ali quando `pulse` existia, então `demonstracao` era sempre falso; e o componente da tela nova (`PulseEnps.tsx`) não recebe kudos nenhum, seus números vêm de `CICLO_DEMO`, `PERGUNTAS_DEMO` e `COMENTARIOS_DEMO`. A tela mostrava exemplo sem dizer que era exemplo, e o arquivo exportado saía sem o rótulo no nome. Agora a navegação monta a tela sem props, o rótulo aparece no cabeçalho e no nome do arquivo, e o teste `pulse-enps.test.tsx` guarda as duas coisas.

   O efeito colateral é que a tela não depende mais de `/hr/pulse`: o estado "não deu para carregar" do Pulse saiu, porque o que ele avisava não era o que a tela mostra. A rota `/hr/pulse` continua em `api.ts` (`hrApi.getPulse`) e o componente segue no repo, esperando decisão.

3. **O componente de kudos não está na tela nova.** `Pulse.tsx` (reconhecimentos, top reconhecidos, categorias do mês) tem dado real disponível e só é usado no catálogo de componentes e no próprio teste. O mockup aprovado de Pulse é a tela de eNPS, então não é uma peça faltando na referência: é código antigo que ficou sem consumidor na navegação.

4. **Carga e erro só existem em uma tela.** O Financeiro distingue `carregando`, `sem_acesso` e `indisponivel`. As demais usam `tryApi`, que devolve `undefined` na falha, e a tela desenha o estado vazio. Isso atende ao #169 no sentido de "não travar", mas não distingue "não há dado" de "a API falhou".

## Decisão tomada

**O Pulse sai sempre marcado como demonstração** e sem o portão de kudos, porque é o que segue o mockup e é o que a regra do projeto pede: número de exemplo nunca aparece sem rótulo.

## Decisão pendente

**Os kudos voltam para a tela?** `Pulse.tsx` (reconhecimentos, top reconhecidos, categorias do mês) tem dado real de `/hr/pulse` e hoje só é usado no catálogo de componentes. O mockup aprovado de Pulse é a tela de eNPS, então trazer os kudos é desenho novo, não correção. O componente e o montador ficam no repo até a resposta.

## O que falta para fechar o #286

Além deste inventário: separar carga de erro nas telas que usam `tryApi` e rotular as integrações de Configurações, que hoje é demonstração sem aviso. Os blocos de demonstração que restam dependem de backend. O resto do issue vira issue de backend, não dado fake.
