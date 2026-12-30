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

export const esquemaProjeto = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().optional(),
  color: z.string(),
  progress: z.number(),
  status: z.string(),
  statusLabel: z.string().optional(),
  situation: z.string().optional(),
  tasks: contagemDeTarefas.optional(),
  deadline: z.string().nullable(),
  startDate: z.string().nullish(),
  team: z.array(z.string()),
  teamFull: z.array(esquemaMembroDoProjeto),
  taskCount: z.number(),
  statusBg: z.string(),
  statusColor: z.string(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});

export type ProjectFull = z.infer<typeof esquemaProjeto>;

/**
 * `ProjectFull` descreve a resposta detalhada (com `teamFull`, `taskCount` e as
 * cores do selo). Ela **não** é o que `GET /projects` devolve hoje — ver
 * `esquemaProjetoDaLista` abaixo.
 */
export const esquemaProjetosDetalhados = z.array(esquemaProjeto);

/**
 * O que `GET /projects` devolve de verdade (#836).
 *
 * A lista é a forma que o dado de demonstração e o `App` usam: `team` com as
 * iniciais, `owner`, `deadline`, `status` como texto e a contagem em
 * `tasks.done`/`tasks.total`. O tipo `ProjetoItem` da tela é outro (em
 * português) e é montado a partir deste no `App` — antes, `projetosBrutos()`
 * dizia devolver `ProjetoItem[]`, o que nunca foi verdade.
 */
export const esquemaProjetoDaLista = z.object({
  id: z.string(),
  name: z.string(),
  color: z.string(),
  progress: z.number(),
  team: z.array(z.string()),
  owner: z.string().optional(),
  deadline: z.string().nullish(),
  status: z.string(),
  situation: z.string().optional(),
  tasks: z.object({ done: z.number(), total: z.number() }).optional(),
});

export type ProjetoDaLista = z.infer<typeof esquemaProjetoDaLista>;
export const esquemaProjetos = z.array(esquemaProjetoDaLista);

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
