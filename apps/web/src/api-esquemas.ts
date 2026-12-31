/**
 * O formato das respostas da API, verificado em execução (#836).
 *
 * O `packages/contracts` garante o formato em tempo de compilação — e compilar
 * não é verificar: se a API parar de mandar um campo, o app continua compilando
 * e a tela quebra em silêncio na hora de renderizar. Aqui o mesmo formato vira
 * schema Zod, o tipo passa a sair do schema (`z.infer`), e a resposta é
 * conferida antes de virar dado.
 *
 * A migração é incremental: rota que ainda não tem schema continua como antes.
 */
import { z } from "zod";

/** Pessoa resumida dentro de uma tarefa. */
const pessoaResumida = z.object({
  id: z.string().optional(),
  name: z.string().optional(),
  initials: z.string().optional(),
  avatarGradient: z.string().optional(),
});

const criadorResumido = z.object({
  id: z.string().optional(),
  name: z.string().optional(),
});

const projetoResumido = z.object({
  id: z.string().optional(),
  name: z.string().optional(),
});

/**
 * Tarefa como a API devolve.
 *
 * Os campos opcionais são opcionais de verdade (`undefined` ou `null`), porque é
 * assim que a API responde hoje — o schema descreve o que existe, não o que
 * seria mais bonito.
 */
export const esquemaTarefa = z.object({
  id: z.string(),
  title: z.string(),
  tag: z.string().nullish(),
  tagClass: z.string().nullish(),
  date: z.string().nullish(),
  dueDate: z.string().nullish(),
  description: z.string().nullish(),
  priority: z.string().nullish(),
  status: z.string().nullish(),
  done: z.boolean().nullish(),
  completedAt: z.string().nullish(),
  assigneeId: z.string().nullish(),
  assigneeName: z.string().nullish(),
  assigneeInitials: z.string().nullish(),
  assigneeColor: z.string().nullish(),
  creatorId: z.string().nullish(),
  creatorName: z.string().nullish(),
  projectId: z.string().nullish(),
  projectName: z.string().nullish(),
  assignee: pessoaResumida.nullish(),
  creator: criadorResumido.nullish(),
  project: projetoResumido.nullish(),
});

export type TarefaDaApi = z.infer<typeof esquemaTarefa>;

/**
 * `GET /tasks` responde de duas formas no código atual (lista direta ou
 * embrulhada em `data`); o schema aceita as duas e quem consome normaliza.
 */
export const esquemaListaDeTarefas = z.union([
  z.array(esquemaTarefa),
  z.object({ data: z.array(esquemaTarefa) }),
]);

export type ListaDeTarefasDaApi = z.infer<typeof esquemaListaDeTarefas>;

// ─── Notificação, equipe, projeto e login (#836, segunda fatia) ───────────────

export const esquemaNotificacao = z.object({
  id: z.string(),
  icon: z.string(),
  iconBg: z.string(),
  iconColor: z.string(),
  title: z.string(),
  body: z.string(),
  time: z.string(),
  isNew: z.boolean(),
  // O servidor manda os dois desde sempre; o schema descartava (#867). `type`
  // diz o assunto e `link` é o caminho do item — é com eles que o clique na
  // notificação nativa abre a tela certa.
  type: z.string().nullish(),
  link: z.string().nullish(),
  // A demonstração manda o dia a que o item pertence (`group`: "hoje",
  // "ontem") e o assunto (`kind`: menção, atribuída). Sem eles no schema, o
  // zod descartava os dois e a tela agrupava tudo em "Hoje" — o tempo
  // relativo ("12 min", "ontem") não é data, então o fallback não tinha como
  // acertar. Opcionais: a API de produção não serve nenhum dos dois.
  group: z.string().nullish(),
  kind: z.string().nullish(),
});

export type Notification = z.infer<typeof esquemaNotificacao>;
export const esquemaNotificacoes = z.array(esquemaNotificacao);

export const esquemaMembroDaEquipe = z.object({
  id: z.string(),
  name: z.string(),
  initials: z.string(),
  role: z.string(),
  roleBg: z.string(),
  roleColor: z.string(),
  dept: z.string(),
  status: z.enum(["online", "offline", "away"]),
  avatarGradient: z.string(),
  avatarUrl: z.string().nullish(),
  // A página da pessoa (#815) mostra e copia o e-mail, o "no time desde" e as
  // horas da semana; a demonstração também manda a carga atual. São opcionais
  // porque a API de produção ainda não serve todos.
  email: z.string().nullish(),
  createdAt: z.string().nullish(),
  horasSemana: z.number().nullish(),
  carga: z.number().nullish(),
  // O papel do membro. A API de produção manda `roleName` (o cargo interno) e
  // a demonstração manda `acesso`; os dois sumiam daqui porque o zod descarta
  // chave que o schema não declara — e a Gestão, que lê o papel, contava zero
  // administradores e escrevia "Membro" em todo mundo (#897).
  roleName: z.string().nullish(),
  acesso: z.enum(["owner", "admin", "manager", "techLead", "pessoas", "recrutamento", "financeiro", "membro"]).nullish(),
  // Último acesso: a API manda a data ISO, a demonstração manda o texto pronto.
  lastLoginAt: z.string().nullish(),
  ultimoLogin: z.string().nullish(),
});

export type TeamMember = z.infer<typeof esquemaMembroDaEquipe>;
export const esquemaEquipe = z.array(esquemaMembroDaEquipe);

/** Contagem de tarefas do projeto, do servidor (#727). */
const contagemDeTarefas = z.object({ total: z.number(), done: z.number(), review: z.number() });

export const esquemaMembroDoProjeto = z.object({
  id: z.string(),
  name: z.string(),
  initials: z.string(),
  avatarGradient: z.string(),
});

export type ProjectMember = z.infer<typeof esquemaMembroDoProjeto>;

/**
 * O projeto da lista (#836, #955).
 *
 * Os campos que a API pode mandar nulos são `nullish`, não `optional`: `null` é
 * resposta legítima — projeto sem descrição, sem situação, sem data — e com
 * `optional` o Zod recusava o valor e **a lista inteira** caía por causa de um
 * projeto sem descrição. `optional` só aceita `undefined`; `nullish` aceita os
 * dois, que é o que a API faz.
 */
export const esquemaProjeto = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullish(),
  color: z.string(),
  progress: z.number(),
  status: z.string(),
  statusLabel: z.string().nullish(),
  situation: z.string().nullish(),
  tasks: contagemDeTarefas.nullish(),
  deadline: z.string().nullable(),
  startDate: z.string().nullish(),
  team: z.array(z.string()),
  teamFull: z.array(esquemaMembroDoProjeto),
  taskCount: z.number(),
  statusBg: z.string(),
  statusColor: z.string(),
  createdAt: z.string().nullish(),
  updatedAt: z.string().nullish(),
  /** Só o dado de demonstração manda; a API real não tem dono de projeto. */
  owner: z.string().nullish(),
});

export type ProjectFull = z.infer<typeof esquemaProjeto>;

/**
 * `ProjectFull` descreve a resposta detalhada (com `teamFull`, `taskCount` e as
 * cores do selo). Ela **não** é o que `GET /projects` devolve hoje — ver
 * `esquemaProjetoDaLista` abaixo.
 */
export const esquemaProjetosDetalhados = z.array(esquemaProjeto);

/**
 * `GET /projects` devolve o formato **completo**: time com nome e iniciais,
 * contagem de tarefas separando concluídas de em revisão, cores do selo e a
 * situação derivada pelo servidor (#727).
 *
 * O dado de demonstração foi alinhado a isto — antes ele mandava só o
 * subconjunto antigo (`team`, `tasks.done/total`), e era isso que impedia a
 * validação de valer nesta rota.
 *
 * `owner` não vem da API real: fica aceito e opcional porque o cartão do
 * mockup mostra o dono e o `App` lê o campo quando existe.
 */
export const esquemaProjetos = z.array(esquemaProjeto);

/** O mesmo tipo, com o nome que a rota usa. */
export type ProjetoDaLista = ProjectFull;

/** O usuário que vem no login: só os campos que a sessão guarda. */
export const esquemaUsuarioDaSessao = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  initials: z.string(),
  dept: z.string(),
  roleName: z.string(),
  avatarGradient: z.string(),
});

export const esquemaLogin = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  user: esquemaUsuarioDaSessao,
});

export type LoginResult = z.infer<typeof esquemaLogin>;

export const esquemaLogin2FA = z.object({
  requires2FA: z.boolean(),
  tempToken: z.string(),
});

export type Login2FAResult = z.infer<typeof esquemaLogin2FA>;

/** `POST /auth/login` responde uma coisa ou outra, dependendo do 2FA. */
export const esquemaResultadoLogin = z.union([esquemaLogin, esquemaLogin2FA]);
