/**
 * api.ts — as rotas da API, e o formato de cada resposta.
 *
 * O transporte (prazo, repetição, envelope, `ApiError`) mora em
 * `@monitorboard/api-client`, ligado ao app por `src/platform/http.ts` (ADR
 * 0009). Aqui ficam os tipos e uma função por rota; nada de token nem de fetch.
 */
import { ApiError, classificarErro, httpConfig, renovarToken, request, TokenStore } from "./platform/http";
import type {
  Login2FAResult,
  LoginResult,
  Notification,
  ProjetoDaLista,
  ProjectFull,
  TarefaDaApi,
  TeamMember,
} from "./api-esquemas";

/**
 * Os esquemas carregam **sob demanda**: eles trazem o Zod junto, e no chunk
 * inicial isso custava ~97 kB e estourava a meta de tamanho do app (#831).
 * O tipo continua estático; só o validador chega depois.
 */
const esquemas = () => import("./api-esquemas");

// Quem importava estes tipos daqui continua importando: a fonte é o schema.
export type { Login2FAResult, LoginResult, Notification, ProjetoDaLista, ProjectFull, ProjectMember, TeamMember } from "./api-esquemas";

// A superfície pública continua a mesma: quem importava daqui não muda.
export { ApiError, classificarErro, httpConfig, TokenStore };
export type { ApiErrorKind } from "./platform/http";


// ─── TIPOS ────────────────────────────────────────────────────────────────────

export interface User {
  id: string; name: string; email: string; initials: string; dept: string;
  role: "admin" | "employee"; roleName: string; avatarGradient: string;
  avatarUrl?: string | null;
  twoFactorEnabled: boolean; emailVerified: boolean;
  lastLoginAt: string | null; createdAt: string;
}

export interface Stats {
  inbox: number; inboxUnread: number; todo: number; todoPending: number;
  notifications: number; onlineNow: number; onlineTotal: number;
  meetings: number; teamOnline: number; openProjects: number;
}

export interface Message {
  id: string; name: string; initials: string; avatarColor: string;
  preview: string; time: string; unread: boolean; tag?: string;
}

// ─── INBOX / MESSAGE TYPES ────────────────────────────────────────────────────

export interface InboxMessage {
  id: string;
  subject: string;
  body: string;
  isBroadcast: boolean;
  unread: boolean;
  starred: boolean;
  archived: boolean;
  deleted: boolean;
  time: string;
  createdAt: string;
  folder: "inbox" | "sent";
  sender: {
    id: string; name: string; initials: string;
    avatarGradient: string; roleName: string; dept: string;
  };
}

export interface SentMessage {
  id: string;
  subject: string;
  body: string;
  isBroadcast: boolean;
  time: string;
  createdAt: string;
  folder: "sent";
  recipient: {
    id: string; name: string; initials: string; avatarGradient: string;
  } | null;
}

export interface SendMessagePayload {
  recipientId: string;
  subject: string;
  body: string;
}

export interface BroadcastPayload {
  subject: string;
  body: string;
}

export interface ForwardPayload {
  recipientId: string;
  /** Opcional: prefixo personalizado no assunto. Default: "Fwd: <subject original>" */
  subjectPrefix?: string;
  /** Texto adicional antes do corpo original encaminhado */
  note?: string;
}

export type MessageFolder = "inbox" | "starred" | "sent" | "archived" | "trash";

export interface MessageListParams {
  folder?: MessageFolder;
  page?: number;
  limit?: number;
  search?: string;
  sort?: "recent" | "unread" | "name";
}

export interface Task {
  id: string; title: string; tag: string; tagClass: string; date: string;
  assigneeInitials: string; assigneeColor: string; done: boolean;
  description?:  string;
  priority?:     "low" | "medium" | "high" | "urgent";
  status?:       "todo" | "in_progress" | "review" | "done" | "cancelled";
  assigneeId?:   string;
  assigneeName?: string;
  creatorId?:    string;
  creatorName?:  string;
  dueDate?:      string | null;
  completedAt?:  string | null;
  projectId?:    string | null;
  projectName?:  string | null;
  assignees?:    TaskAssignee[]; 
}

export interface TaskAssignee {
  id: string; 
  name: string; 
  initials: string; 
  avatarGradient: string;
}

export interface Activity {
  id: string; dotColor: string; text: string; time: string;
  /** Autor da atividade. É o que permite a linha do tempo de uma pessoa. */
  user?: { id: string; name: string; initials: string; avatarGradient?: string } | null;
  /** Instante da atividade: agrupa a linha do tempo em Hoje, Ontem e data. */
  createdAt?: string;
}

export interface Project {
  id: string; name: string; color: string; progress: number;
  team: string[]; deadline: string; status: string; statusBg: string; statusColor: string;
  /** Situação derivada pela API (#727). Ver `ProjectFull`. */
  situation?: string;
  /** Contagem de tarefas do projeto, do servidor (#727). */
  tasks?: { total: number; done: number; review: number };
}

export interface OKR {
  id: string; title: string; description?: string; progress: number; colorClass: string;
  quarter: string; year: number; projectId?: string;
}

export interface OKRPayload {
  title: string; description?: string; progress?: number; colorClass?: string;
  quarter?: string; year?: number; projectId?: string;
}

export interface ProjectPayload {
  name: string; description?: string; color?: string;
  deadline?: string; memberIds?: string[];
  progress?: number; status?: string; statusLabel?: string;
}

export const okrApi = {
  list: () => request<OKR[]>("GET", "/okr"),
  create: (payload: OKRPayload) => request<OKR>("POST", "/okr", payload),
  update: (id: string, payload: Partial<OKRPayload>) => request<OKR>("PATCH", `/okr/${id}`, payload),
  remove: (id: string) => request<{ message: string }>("DELETE", `/okr/${id}`),
};

/** O relatório do lote de importação (#871). */
export type ResultadoDaImportacao = {
  criados: number;
  atualizados: number;
  pulados: number;
  erros: { linha: number; campo?: string; motivo: string }[];
  convites?: { linha: number; code: string }[];
};

/**
 * Importação em lote (#871). Uma chamada por lote, e não uma por linha: a API
 * grava tudo o que validou numa transação só, então metade do arquivo não fica
 * no banco quando a última linha falha.
 */
export const importsApi = {
  enviar: (alvo: "team" | "tasks", corpo: Record<string, unknown>) =>
    request<ResultadoDaImportacao>("POST", `/imports/${alvo}`, corpo, { auth: true }),
};

export const projectsApi = {
  // Sem validação ainda: o dado de demonstração de `/projects` não devolve
  // `teamFull`, `taskCount` nem `statusBg`, e validar aqui quebraria o modo demo.
  // A issue do mock (#817) e esta precisam se encontrar antes de ligar.
  list: () => request<ProjectFull[]>("GET", "/projects"),
  create: (payload: ProjectPayload) => request<ProjectFull>("POST", "/projects", payload),
  update: (id: string, payload: Partial<ProjectPayload>) => request<ProjectFull>("PATCH", `/projects/${id}`, payload),
  remove: (id: string) => request<{ message: string }>("DELETE", `/projects/${id}`),
};

export interface Announcement {
  id: string; title: string; body: string; author: string; date: string;
  pinned: boolean; tag: string; tagBg: string; tagColor: string;
}

// ─── AUTH TYPES ───────────────────────────────────────────────────────────────

export interface LoginPayload  { email: string; password: string; }
export interface RegisterPayload { name: string; email: string; password: string; inviteCode: string; }
export interface VerifyRegisterPayload { pendingToken: string; code: string; }
export interface ChangePasswordPayload { currentPassword: string; newPassword: string; }
export interface Verify2FAPayload { token: string; }
export interface Setup2FAResult { secret: string; qrCode: string; }

/** Tarefa como chega da API: campos soltos, às vezes aninhados em `assignee`/`project`. */
// O formato da tarefa vem do schema (#836): o tipo é derivado, e a resposta é
// conferida antes de chegar aqui. Ver `api-esquemas.ts`.

/** Usuário na busca do "para quem enviar". */
type UsuarioDaBusca = { id: string; name: string; initials: string; avatarGradient: string; roleName: string; dept: string };

import type { ObjetivoOkr } from "./Okrs";
import type { Comunicado } from "./features/announcements/announcements-page";
import { formatarDataDePrazo } from "./lib/format";
import { diaDoPrazo } from "./lib/prazo";

async function tryApi<T>(fn: () => Promise<T>, fallback?: T): Promise<T | undefined> {
  try { 
    return await fn(); 
  } catch { 
    return fallback; // Se fallback não for enviado, retorna undefined automaticamente
  }
}

/**
 * O mesmo dado, com a falha à mostra.
 *
 * `tryApi` existe para telas que preferem vazio a erro. Quem precisa distinguir
 * "não há dado" de "a API não respondeu" (#286) usa este: devolve o dado ou o
 * erro, e quem chama decide o que fazer — inclusive oferecer "Tentar de novo".
 */
export async function tentarApi<T>(
  fn: () => Promise<T>,
): Promise<{ dados: T; erro: null } | { dados: null; erro: unknown }> {
  try {
    return { dados: await fn(), erro: null };
  } catch (erro) {
    return { dados: null, erro };
  }
}

/* ─── Versões que lançam, para quem precisa saber que falhou (#286) ─────────── */

export async function statsBruto() { return request<Stats>("GET", "/stats"); }

/** InboxMessage[] → Message[], como o `fetchMessages` faz. */
export async function mensagensBrutas(): Promise<Message[]> {
  const inbox = await messagesApi.getInbox();
  return inbox.map((m): Message => ({
    id:          m.id,
    name:        m.sender?.name     ?? "Desconhecido",
    initials:    m.sender?.initials ?? "??",
    avatarColor: m.sender?.avatarGradient ?? "#0071e3",
    preview:     m.subject,
    time:        m.time,
    unread:      m.unread,
    tag:         m.isBroadcast ? "Broadcast" : undefined,
  }));
}

export async function tarefasBrutas(filter?: "pending" | "done"): Promise<Task[]> {
  const qs = filter ? `?filter=${filter}` : "";
  const res = await request<{ data: TarefaDaApi[] } | TarefaDaApi[]>("GET", `/tasks${qs}`, undefined, {
    auth: true,
    esquema: () => esquemas().then((m) => m.esquemaListaDeTarefas),
  });
  const arr = Array.isArray(res) ? res : res.data ?? [];
  return arr.map(normalizeTask);
}

export async function notificacoesBrutas() { return request<Notification[]>("GET", "/notifications", undefined, { auth: true, esquema: () => esquemas().then((m) => m.esquemaNotificacoes) }); }
export async function equipeBruta() { return request<TeamMember[]>("GET", "/team", undefined, { auth: true, esquema: () => esquemas().then((m) => m.esquemaEquipe) }); }
export async function atividadeBruta() { return request<Activity[]>("GET", "/activity"); }
/**
 * A lista de projetos. O tipo é o do schema (`ProjetoDaLista`), não o da tela:
 * o `App` monta o `ProjetoItem` a partir daqui, e antes esta função declarava
 * devolver `ProjetoItem[]` — o que nunca foi verdade e escondia o formato real.
 */
export async function projetosBrutos() {
  return request<ProjetoDaLista[]>("GET", "/projects", undefined, { auth: true, esquema: () => esquemas().then((m) => m.esquemaProjetos) });
}
export async function okrsBrutos() { return request<ObjetivoOkr[]>("GET", "/okr"); }
export async function comunicadosBrutos() { return request<Comunicado[]>("GET", "/announcements"); }

/** Detecta IDs locais/otimistas (ex: "task-1772103494292"). UUIDs reais nunca começam com "task-". */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isLocalOptimisticId(id: string): boolean {
  // IDs locais foram gerados com `task-${Date.now()}` — claramente não são UUIDs
  return !UUID_RE.test(id);
}

function normalizeTask(t: TarefaDaApi): Task {
  return {
    id:               t.id,
    title:            t.title,
    tag:              t.tag      ?? "Geral",
    tagClass:         t.tagClass ?? "tag-default",
    // Data sem hora é dia de calendário: ler ao meio-dia local evita o
    // "27 dez" na tarefa que vence 28 (#41). O formato é o da preferência.
    date:             t.date ?? (t.dueDate ? formatarDataDePrazo(diaDoPrazo(t.dueDate), undefined, false) : "Sem prazo"),
    assigneeInitials: t.assigneeInitials ?? t.assignee?.initials      ?? "??",
    assigneeColor:    t.assigneeColor    ?? t.assignee?.avatarGradient ?? "#0071e3",
    done:             t.done ?? (t.status === "done"),
    description:      t.description  ?? undefined,
    priority:         (t.priority as Task["priority"]) ?? undefined,
    status:           (t.status as Task["status"]) ?? undefined,
    assigneeId:       t.assigneeId   ?? t.assignee?.id   ?? undefined,
    assigneeName:     t.assigneeName ?? t.assignee?.name ?? undefined,
    creatorId:        t.creatorId    ?? t.creator?.id    ?? undefined,
    creatorName:      t.creatorName  ?? t.creator?.name  ?? undefined,
    dueDate:          t.dueDate      ?? undefined,
    completedAt:      t.completedAt  ?? undefined,
    projectId:        t.projectId    ?? t.project?.id    ?? null,
    projectName:      t.projectName  ?? t.project?.name  ?? null,
  };
}

// ─── AUTH API ─────────────────────────────────────────────────────────────────

export const authApi = {
  register: (p: RegisterPayload) => request<{ message: string; pendingToken: string }>("POST", "/auth/register", p, { auth: false }),
  verifyRegister: (p: VerifyRegisterPayload) => request<{ message: string }>("POST", "/auth/register/verify", p, { auth: false }),
  login: async (p: LoginPayload): Promise<LoginResult | Login2FAResult> => {
    const result = await request<LoginResult | Login2FAResult>("POST", "/auth/login", p, {
      auth: false,
      esquema: () => esquemas().then((m) => m.esquemaResultadoLogin),
    });
    if (!("requires2FA" in result)) { const r = result as LoginResult; TokenStore.setTokens(r.accessToken, r.refreshToken); }
    return result;
  },
  verify2FA: async (p: Verify2FAPayload, tempToken: string): Promise<LoginResult> => {
    const result = await request<LoginResult>("POST", "/auth/2fa/verify", p, { tempToken });
    TokenStore.setTokens(result.accessToken, result.refreshToken);
    return result;
  },
  refreshToken: () => renovarToken(),
  logout: async () => { try { await request<void>("POST", "/auth/logout"); } finally { TokenStore.clearTokens(); } },
  me: () => request<User>("GET", "/auth/me"),
  changePassword: (p: ChangePasswordPayload) => request<{ message: string }>("PATCH", "/auth/change-password", p),
  forgotPassword: (email: string) => request<{ message: string }>("POST", "/auth/forgot-password", { email }, { auth: false }),
  resetPassword: (token: string, newPassword: string) => request<{ message: string }>("POST", "/auth/reset-password", { token, newPassword }, { auth: false }),
  setup2FA:          ()                       => request<Setup2FAResult>("POST", "/auth/2fa/setup"),
  enable2FA:         (token: string)          => request<{ message: string }>("POST", "/auth/2fa/enable", { token }),
  disable2FA:        (token: string)          => request<{ message: string }>("POST", "/auth/2fa/disable", { token }),
  getSessions:       ()                       => request<ApiSession[]>("GET", "/auth/sessions"),
  revokeSession:     (id: string)             => request<{ message: string }>("DELETE", `/auth/sessions/${id}`),
  revokeAllSessions: ()                       => request<{ message: string }>("DELETE", "/auth/sessions/all"),
  /** Tenta restaurar a sessão a partir do refresh token armazenado.
   *  Retorna os dados do usuário se bem-sucedido, null caso contrário. */
  tryRestoreSession: async (): Promise<User | null> => {
    if (!TokenStore.hasSession()) return null;
    try {
      return await authApi.me();             // access token ainda válido
    } catch {
      try {
        await renovarToken();                // access expirou → renovar silenciosamente
        return await authApi.me();
      } catch {
        TokenStore.clearTokens();
        TokenStore.setRememberMe(false);
        return null;
      }
    }
  },
};

// ─── SESSÃO ───────────────────────────────────────────────────────────────────
export interface ApiSession {
  id:          string;
  browser?:    string;
  os?:         string;
  ip?:         string;
  location?:   string;
  current:     boolean;
  lastUsed:    string;
  createdAt:   string;
  userAgent?:  string;
}

// ─── FETCH HELPERS ────────────────────────────────────────────────────────────

export async function fetchCurrentUser(_role?: string) { return tryApi(() => authApi.me()); }
export async function fetchStats() { return tryApi(statsBruto); }
/**
 * fetchMessages — normaliza InboxMessage[] → Message[] para o state global.
 * O tipo Message (usado em useAutoSync / overview / inbox card) espera:
 * { id, name, initials, avatarColor, preview, time, unread, tag? }
 */
export async function fetchMessages(): Promise<Message[] | undefined> {
  return tryApi(mensagensBrutas);
}

export async function fetchTasks(filter?: "pending" | "done"): Promise<Task[]> {
  return (await tryApi(() => tarefasBrutas(filter))) ?? [];
}

export async function fetchNotifications() { return tryApi(notificacoesBrutas); }
export async function fetchTeam() { return tryApi(equipeBruta); }
export async function fetchActivity() { return tryApi(atividadeBruta); }
export async function fetchProjects() { return tryApi(projetosBrutos); }
export async function fetchOKRs() { return tryApi(okrsBrutos); }
export async function fetchAnnouncements() { return tryApi(comunicadosBrutos); }

export async function updateProfile(name: string, dept: string) { return request<User>("PATCH", "/users/me", { name, dept }); }
export async function markNotificationRead(id: string) { return request<void>("PATCH", `/notifications/${id}/read`); }
export async function markAllNotificationsRead() { return request<void>("PATCH", "/notifications/read-all"); }

export async function createTask(payload: {
  title: string; tag?: string; tagClass?: string; priority?: string;
  description?: string; assigneeId?: string; dueDate?: string; projectId?: string;
}): Promise<Task> {
  const raw = await request<TarefaDaApi>("POST", "/tasks", payload);
  return normalizeTask(raw);
}

export async function toggleTask(id: string, done: boolean): Promise<Task> {
  if (isLocalOptimisticId(id)) throw new Error("Tarefa ainda não sincronizada — toggle ignorado.");
  const raw = await request<TarefaDaApi>("PATCH", `/tasks/${id}`, { done });
  return normalizeTask(raw);
}

export async function updateTask(id: string, payload: Record<string, unknown>): Promise<Task> {
  if (isLocalOptimisticId(id)) throw new Error("Tarefa ainda não sincronizada — update ignorado.");
  const raw = await request<TarefaDaApi>("PATCH", `/tasks/${id}`, payload);
  return normalizeTask(raw);
}

/**
 * deleteTask — SEMPRE bate na API para IDs reais (UUIDs).
 * Para IDs locais otimistas (task-{timestamp}), remove só do front sem chamar API.
 */
export async function deleteTask(id: string): Promise<{ message: string }> {
  if (isLocalOptimisticId(id)) {
    return { message: "Local task removed" };
  }
  return request<{ message: string }>("DELETE", `/tasks/${id}`);
}

export async function fetchTaskStats() {
  return tryApi(
    () => request<{ total: number; pending: number; done: number; urgent: number }>("GET", "/tasks/stats"),
    { total: 0, pending: 0, done: 0, urgent: 0 },
  );
}

export interface TaskChartDay {
  day:       string; // "Dom", "Seg", ...
  date:      string; // "YYYY-MM-DD"
  created:   number;
  completed: number;
}

/**
 * fetchTasksChart — gera dados dos últimos 7 dias para o gráfico da overview.
 * Tenta GET /tasks/chart?days=7; se o endpoint não existir (404/erro),
 * deriva os dados localmente a partir da lista de tarefas já carregada
 * para não deixar o gráfico em branco.
 */
export async function fetchTasksChart(): Promise<TaskChartDay[]> {
  // 1. Tenta endpoint dedicado
  const remote = await tryApi(() =>
    request<TaskChartDay[]>("GET", "/tasks/chart?days=7"),
  );
  if (remote && remote.length > 0) return remote;

  // 2. Fallback: deriva a partir da lista de tarefas
  const tasks = await fetchTasks();
  return buildTaskChartFromList(tasks ?? []);
}

function buildTaskChartFromList(tasks: Task[]): TaskChartDay[] {
  const DAY_LABELS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  const days: TaskChartDay[] = [];

  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    d.setHours(0, 0, 0, 0);
    const dateStr = d.toISOString().slice(0, 10);

    const created = tasks.filter(t => {
      if (!t.dueDate) return false;
      return t.dueDate.slice(0, 10) === dateStr;
    }).length;

    const completed = tasks.filter(t => {
      if (!t.completedAt) return false;
      return t.completedAt.slice(0, 10) === dateStr;
    }).length;

    days.push({ day: DAY_LABELS[d.getDay()], date: dateStr, created, completed });
  }
  return days;
}

export async function deleteAccount() {
  await request<void>("DELETE", "/users/me");
  TokenStore.clearTokens();
}

// ─── MESSAGES API ─────────────────────────────────────────────────────────────

export const messagesApi = {
  /** Get inbox (received + broadcasts) */
  getInbox: () => request<InboxMessage[]>("GET", "/messages/inbox"),

  /** Get sent messages */
  getSent: () => request<SentMessage[]>("GET", "/messages/sent"),

  /**
   * Listagem genérica por pasta com suporte a paginação e busca.
   * GET /messages?folder=inbox&page=1&limit=30&search=...&sort=recent
   */
  list: (params: MessageListParams = {}) => {
    const qs = new URLSearchParams();
    if (params.folder) qs.set("folder", params.folder);
    if (params.page)   qs.set("page",   String(params.page));
    if (params.limit)  qs.set("limit",  String(params.limit));
    if (params.search) qs.set("search", params.search);
    if (params.sort)   qs.set("sort",   params.sort);
    const query = qs.toString();
    return request<{ data: InboxMessage[]; total: number; page: number; limit: number }>(
      "GET", `/messages${query ? `?${query}` : ""}`,
    );
  },

  /** Unread count */
  getUnreadCount: () => request<{ count: number }>("GET", "/messages/unread-count"),

  /** Send a direct message to a user */
  send: (payload: SendMessagePayload) => request<InboxMessage>("POST", "/messages", payload),

  /** Broadcast to all users — owner/admin only */
  broadcast: (payload: BroadcastPayload) => request<InboxMessage>("POST", "/messages/broadcast", payload),

  /**
   * Forward a received message to another user.
   * POST /messages/:id/forward  { recipientId, subjectPrefix?, note? }
   * O servidor cria uma nova mensagem com o corpo original citado.
   */
  forward: (id: string, payload: ForwardPayload) =>
    request<InboxMessage>("POST", `/messages/${id}/forward`, payload),

  /** Mark a single message as read */
  markRead: (id: string) => request<void>("PATCH", `/messages/${id}/read`),

  /**
   * Mark a single message as unread (útil para "marcar como não lida" no detalhe).
   * PATCH /messages/:id/unread
   */
  markUnread: (id: string) => request<void>("PATCH", `/messages/${id}/unread`),

  /**
   * Mark all inbox messages as read in one shot.
   * POST /messages/read-all
   */
  markAllRead: () => request<{ count: number }>("POST", "/messages/read-all"),

  /** Toggle star */
  toggleStar: (id: string) => request<{ starred: boolean }>("PATCH", `/messages/${id}/star`),

  /** Archive */
  archive: (id: string) => request<void>("PATCH", `/messages/${id}/archive`),

  /**
   * Restore a message from trash or archived back to inbox.
   * PATCH /messages/:id/restore
   */
  restore: (id: string) => request<void>("PATCH", `/messages/${id}/restore`),

  /** Soft delete — move to trash */
  delete: (id: string) => request<{ message: string }>("DELETE", `/messages/${id}`),

  /**
   * Permanently delete a message (already in trash).
   * DELETE /messages/:id/permanent
   */
  deletePermanent: (id: string) => request<{ message: string }>("DELETE", `/messages/${id}/permanent`),

  /**
   * Empty the trash — permanently deletes all messages in trash for the current user.
   * DELETE /messages/trash
   */
  emptyTrash: () => request<{ count: number }>("DELETE", "/messages/trash"),

  /** Search users to send messages to */
  searchUsers: async (q: string): Promise<{ id: string; name: string; initials: string; avatarGradient: string; roleName: string; dept: string }[]> => {
    try {
      const res = await request<{ data?: UsuarioDaBusca[] } | UsuarioDaBusca[]>("GET", `/users?search=${encodeURIComponent(q)}&limit=10`);
      // GET /users returns paginated: { data: [...], total, page, limit }
      const arr = Array.isArray(res) ? res : (res.data ?? []);
      return arr;
    } catch {
      return [];
    }
  },
};
export interface MessageChartDay {
  day:      string; // "Dom", "Seg", ...
  date:     string; // "YYYY-MM-DD"
  received: number;
  sent:     number;
}

/**
 * fetchMessagesChart — dados dos últimos 7 dias para o gráfico de mensagens.
 * Tenta GET /messages/chart?days=7; se não existir, deriva dos dados do inbox+sent.
 */
export async function fetchMessagesChart(): Promise<MessageChartDay[]> {
  const remote = await tryApi(() =>
    request<MessageChartDay[]>("GET", "/messages/chart?days=7"),
  );
  if (remote && remote.length > 0) return remote;

  // Fallback: deriva de inbox + sent
  const [inbox, sent] = await Promise.all([
    tryApi(() => messagesApi.getInbox()),
    tryApi(() => messagesApi.getSent()),
  ]);
  return buildMessageChartFromLists(inbox ?? [], sent ?? []);
}

function buildMessageChartFromLists(inbox: InboxMessage[], sent: SentMessage[]): MessageChartDay[] {
  const DAY_LABELS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  const days: MessageChartDay[] = [];

  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    d.setHours(0, 0, 0, 0);
    const dateStr = d.toISOString().slice(0, 10);

    const received = inbox.filter(m => m.createdAt?.slice(0, 10) === dateStr).length;
    const sentCount = sent.filter(m => m.createdAt?.slice(0, 10) === dateStr).length;

    days.push({ day: DAY_LABELS[d.getDay()], date: dateStr, received, sent: sentCount });
  }
  return days;
}


export interface CalendarEvent {
  id: string;
  title: string;
  description?: string | null;
  date: string;        // "YYYY-MM-DD"
  time?: string | null;
  endTime?: string | null;
  color: string;
  type: "event" | "meeting";
  createdAt: string;
  updatedAt: string;
  creator?: { id: string; name: string; initials: string } | null;
  attendees?: { id: string; name: string; initials: string; avatarGradient: string }[];
}

export interface CreateCalendarEventPayload {
  title: string;
  description?: string;
  date: string;        // "YYYY-MM-DD"
  time?: string;       // "HH:MM"
  endTime?: string;
  color?: string;
  type?: "event" | "meeting";
  /** IDs de membros a notificar. Se omitido → notifica todos os usuários ativos. */
  attendeeIds?: string[];
}

// ─── CALENDAR API ─────────────────────────────────────────────────────────────

export const calendarApi = {
  /**
   * Lista os eventos do calendário na janela pedida.
   *
   * Sem `from`/`to` a API devolve o mês atual com um mês de folga para cada
   * lado; a tela do calendário manda a janela do mês que está mostrando, para
   * a navegação de mês não ficar limitada ao padrão do servidor.
   */
  getAll: (janela?: { from: string; to: string }): Promise<CalendarEvent[]> =>
    request<CalendarEvent[]>(
      "GET",
      janela ? `/calendar/events?from=${janela.from}&to=${janela.to}` : "/calendar/events",
    ),

  /** Cria novo evento — envia notificações para todos (ou attendeeIds) */
  create: (payload: CreateCalendarEventPayload): Promise<CalendarEvent> =>
    request<CalendarEvent>("POST", "/calendar/events", payload),

  /** Atualiza evento — reenvia notificação de alteração para participantes */
  update: (id: string, payload: Partial<CreateCalendarEventPayload>): Promise<CalendarEvent> =>
    request<CalendarEvent>("PATCH", `/calendar/events/${id}`, payload),

  /**
   * Cancela/remove evento.
   * O backend: (1) envia notificação de cancelamento, (2) apaga notificações
   * anteriores do evento, (3) soft-delete do CalendarEvent.
   */
  delete: (id: string): Promise<{ message: string }> =>
    request<{ message: string }>("DELETE", `/calendar/events/${id}`),
};

export async function fetchCalendarEvents(janela?: { from: string; to: string }): Promise<CalendarEvent[]> {
  const eventos = await tryApi(() => calendarApi.getAll(janela));
  // `undefined` é o "a API não respondeu" do tryApi. Devolver [] aqui escondia
  // a falha: a tela ficava sem evento nenhum e sem dizer que a busca falhou
  // (#169). Quem chama decide o que fazer com o erro.
  if (eventos === undefined) throw new Error("calendário indisponível");
  return eventos;
}
// ─── ADMIN USER TYPES ────────────────────────────────────────────────────────

export interface ApiUser {
  id: string; name: string; email: string; initials: string; dept: string;
  roleName: string; accountStatus: "active" | "suspended" | "deleted";
  avatarGradient: string; status?: "online" | "offline" | "away";
  avatarUrl?: string | null;
  createdAt: string; lastLoginAt: string | null;
}

/** Linha do registro de auditoria. Campos além destes passam como `unknown`. */
export interface RegistroDeAuditoria {
  id?: string;
  action?: string;
  at?: string;
  actor?: string;
  target?: string;
  [campo: string]: unknown;
}

export interface InviteCode {
  code: string;
  status: "active" | "used" | "revoked" | "expired";
  expiresAt: string;
  usedAt: string | null;
  note: string | null;
  createdAt: string;
  createdBy: { id: string; name: string; email: string } | null;
  usedBy:    { id: string; name: string; email: string } | null;
}

export interface InviteStats {
  total: number; active: number; used: number; revoked: number; expired: number;
}

// ─── USERS API (admin) ────────────────────────────────────────────────────────

export const usersApi = {
  list: (limit = 200) =>
    request<ApiUser[] | { data?: ApiUser[] }>("GET", `/users?limit=${limit}`),

  getActivity: (limit = 30) =>
    request<Record<string, unknown>[] | { data?: Record<string, unknown>[] }>("GET", `/activity?limit=${limit}`),

  getAudit: (userId: string, limit = 30) =>
    request<RegistroDeAuditoria[] | { data?: RegistroDeAuditoria[] }>("GET", `/audit?userId=${userId}&limit=${limit}`),

  updateRole: (userId: string, roleName: string) =>
    request<void>("PATCH", `/users/${userId}/role`, { roleName }),

  updateProfile: (userId: string, payload: { name?: string; dept?: string; avatarUrl?: string | null }) =>
    request<ApiUser>("PATCH", `/users/${userId}`, payload),

  suspend: (userId: string) =>
    request<void>("PATCH", `/users/${userId}/suspend`),

  restore: (userId: string) =>
    request<void>("PATCH", `/users/${userId}/restore`),

  remove: (userId: string) =>
    request<void>("DELETE", `/users/${userId}`),

  sendMessage: (recipientId: string, name: string, body: string) =>
    request<void>("POST", "/messages", {
      recipientId,
      subject: `Msg: ${name}`,
      body,
    }),
};

// ─── INVITES API ──────────────────────────────────────────────────────────────

export const invitesApi = {
  list: () =>
    request<InviteCode[]>("GET", "/invites"),

  stats: () =>
    request<InviteStats>("GET", "/invites/stats"),

  create: (expiresInHours: number, note?: string) =>
    request<InviteCode>("POST", "/invites", {
      expiresInHours,
      ...(note?.trim() ? { note: note.trim() } : {}),
    }),

  revoke: (code: string) =>
    request<void>("DELETE", "/invites/revoke", { code }),

  revokeAll: () =>
    request<{ message: string }>("DELETE", "/invites/revoke-all"),

  cleanup: () =>
    request<{ message: string }>("DELETE", "/invites/cleanup"),

  updateExpiry: (code: string, expiresInHours: number) =>
    request<InviteCode>("PATCH", `/invites/${code}`, { expiresInHours }),
};

// ─── REPORTS API ──────────────────────────────────────────────────────────────
export interface ReportOverview {
  kpis: {
    mrr: number; arr: number; expenses: number; profit: number; profitMargin: number;
    activeUsers: number; tasksDone: number; tasksTotal: number; messagesSent: number;
    /** `null` = não existe fonte no banco; a tela mostra "indisponível". */
    npsScore: number | null; churnRate: number | null; openTickets: number | null; uptime: number | null;
  };
  period: string;
}

export interface TeamPerformanceMember {
  id: string; name: string; initials: string; dept: string; roleName: string;
  avatarGradient: string;
  /** Fatia das tarefas da pessoa que está concluída. `null` quando ela não tem tarefa. */
  score: number | null;
  tasks: number; tasksDone?: number; tasksOpen?: number; tasksOverdue?: number;
  messages: number;
  /** Não há fonte de commit no banco: sempre `null`. */
  commits: number | null;
}

export interface FinancialTrendPoint {
  month: string; revenue: number; expenses: number; profit: number; margin: number;
}

export interface ExpenseBreakdownItem {
  category: string; val: number; pct: number;
}

export interface WeeklyActivityDay {
  day: string; tasks: number; messages: number;
  completed?: number;
  /** Sem fonte de commit: `null`. */
  commits: number | null;
}

export interface NpsBreakdown {
  /** Tudo `null` quando não há pesquisa de pulse respondida. */
  score: number | null; respondents: number | null;
  expected?: number | null; week?: number | null; year?: number | null;
  distribution: { label: string; pct: number; count: number }[] | null;
}

export interface OperationsStatus {
  /** Sem fonte no banco: todos `null`, e a tela mostra "indisponível". */
  uptime: number | null; mttr: number | null;
  incidentsThisMonth: number | null; deployFrequency: number | null;
  systems: { name: string; status: string; uptime: string }[] | null;
}

export interface FullReport {
  overview:    ReportOverview;
  team:        TeamPerformanceMember[];
  financial:   FinancialTrendPoint[];
  expenses:    ExpenseBreakdownItem[];
  activity:    WeeklyActivityDay[];
  nps:         NpsBreakdown;
  operations:  OperationsStatus;
}

export const reportsApi = {
  getFull:     (period?: string) =>
    request<FullReport>("GET", `/reports${period ? `?period=${period}` : ""}`),

  getOverview: (period?: string) =>
    request<ReportOverview>("GET", `/reports/overview${period ? `?period=${period}` : ""}`),

  getTeam:     () =>
    request<TeamPerformanceMember[]>("GET", "/reports/team"),

  getFinancial:(months = 6) =>
    request<FinancialTrendPoint[]>("GET", `/reports/financial?months=${months}`),

  getExpenses: () =>
    request<ExpenseBreakdownItem[]>("GET", "/reports/expenses"),

  getActivity: () =>
    request<WeeklyActivityDay[]>("GET", "/reports/activity"),

  getNps:      () =>
    request<NpsBreakdown>("GET", "/reports/nps"),

  getOperations: () =>
    request<OperationsStatus>("GET", "/reports/operations"),
};
// ─── FINANCE TYPES ────────────────────────────────────────────────────────────

/** Tipo de lançamento do extrato. */
export type FinanceTxType = "revenue" | "expense" | "transfer";

/** Ponto do gráfico de receita e despesa por mês. */
export interface FinanceTrendPoint {
  month: string;
  revenue: number;
  expenses: number;
  profit: number;
  margin: number;
}

export interface FinanceOverview {
  kpis: { mrr: number; arr: number; expenses: number; profit: number; profitMargin: number };
  trend: FinanceTrendPoint[];
  transactions: FinanceTransaction[];
  byCategory: { category: string; val: number; pct: number }[];
}

export interface FinanceHealthStats {
  revenue: number; expenses: number; profit: number; margin: number;
  costPerEmployee: number; headcount: number; healthScore: number; runway: number | null;
}

export interface FinanceTransaction {
  id: string; type: "revenue" | "expense" | "transfer";
  category: string; description: string; amount: number;
  tag: string; tagColor: string; date: string; rawDate: string;
  val: string; createdById: string; createdAt: string;
}

export interface FinanceMember {
  id: string; name: string; initials: string; avatarGradient: string;
  dept: string; role: string; salary: number; bonus: number;
  commission: number; benefits: number; status: string;
  performance: number; hireDate: string; costCenter: string; totalCost: number;
}

export interface FinanceTeamPayroll {
  members: FinanceMember[];
  summary: {
    totalPayroll: number; avgSalary: number; avgPerformance: number;
    payrollPctRevenue: number; headcount: number;
  };
}

export interface CreateTransactionPayload {
  type: "revenue" | "expense" | "transfer";
  category: string; description: string; amount: number;
  currency?: string; date?: string;
  status?: "paid" | "pending"; tags?: string[];
}

export interface TransactionListParams {
  page?: number; limit?: number;
  type?: "revenue" | "expense" | "transfer"; search?: string;
}

export interface TransactionListResult {
  data: FinanceTransaction[]; total: number; page: number; pages: number;
}

// ─── FINANCE API ──────────────────────────────────────────────────────────────

export const financeApi = {
  getOverview: () =>
    request<FinanceOverview>("GET", "/finances/overview"),

  getHealth: () =>
    request<FinanceHealthStats>("GET", "/finances/health"),

  getTeamPayroll: () =>
    request<FinanceTeamPayroll>("GET", "/finances/payroll"),

  getTransactions: (params: TransactionListParams = {}) => {
    const q = new URLSearchParams();
    if (params.page   != null) q.set("page",   String(params.page));
    if (params.limit  != null) q.set("limit",  String(params.limit));
    if (params.type)            q.set("type",   params.type);
    if (params.search)          q.set("search", params.search);
    const qs = q.toString();
    return request<TransactionListResult>("GET", `/finances/transactions${qs ? `?${qs}` : ""}`);
  },

  createTransaction: (payload: CreateTransactionPayload) =>
    request<FinanceTransaction>("POST", "/finances/transactions", payload),

  deleteTransaction: (id: string) =>
    request<{ message: string }>("DELETE", `/finances/transactions/${id}`),
};

// ─── HR / Kudos ───────────────────────────────────────────────────────────────
export interface ApiKudos {
  id:        string;
  createdAt: string;
  message:   string;
  giver:     { id: string; name: string };
  receiver:  { id: string; name: string };
  /** Categoria do kudo (#1129). Nula nos kudos anteriores ao campo. */
  categoria?: string | null;
}

/** Agregados do pulse: `null` onde não há fonte no banco. */
export interface PulseAgregados {
  totalMes: number;
  pessoasReconhecidas: number;
  pessoasTotal: number;
  topReconhecidos: { id: string; nome: string; iniciais: string; kudos: number }[];
  saude: number | null;
  /** Kudos do mês por categoria (#1129). Lista vazia quando nenhum tem categoria. */
  categoriasMes: { categoria: string; kudos: number }[] | null;
  reacoesEnviadas: null;
}

export interface PulseData {
  survey: null | { id: string; score: number; createdAt: string };
  kudos:  ApiKudos[];
  agregados?: PulseAgregados;
}

export interface HrNote {
  id: string;
  subjectId: string;
  title: string;
  body: string;
  private: boolean;
  createdAt: string;
  author?: { id: string; name: string } | null;
}

export const hrApi = {
  getPulse:     ()                                  => request<PulseData>("GET",  "/hr/pulse"),
  createKudos:  (toId: string, message: string)    => request<ApiKudos>("POST", "/hr/kudos", { toId, message }),
  /** Notas de RH sobre uma pessoa. Exige `view:hr_notes`: sem a permissão a API responde 403. */
  getNotes:     (subjectId: string)                 => request<HrNote[]>("GET",  `/hr/notes?subjectId=${encodeURIComponent(subjectId)}`),
  /**
   * Escreve uma nota de RH sobre a pessoa (menu do bloco "Notas", como no
   * `detalhe.html`). A rota é a mesma que lê, `POST /hr/notes`, e devolve a
   * nota gravada com autor e data.
   */
  createNote:   (subjectId: string, title: string, body: string) =>
    request<HrNote>("POST", "/hr/notes", { subjectId, title, body }),
};

/** Etapa da vaga: é a coluna do quadro de Contratação (#472). */
export type EtapaVaga = "screening" | "technical" | "interview" | "offer" | "hired" | "rejected";

/** Uma vaga de contratação. O cartão do quadro é uma vaga, não um candidato. */
export interface VagaContratacao {
  id: string;
  title: string;
  dept: string;
  stage: EtapaVaga;
  candidates: number;
  deadline: string | null;
  urgency: string;
  urgencyColor: string;
  open: boolean;
  createdAt: string;
  updatedAt: string;
  /** #952: o que a vaga guarda desde que passou a servir de anúncio. Tudo nulo nas vagas antigas. */
  linkVaga?: string | null;
  pais?: string | null;
  regiao?: string | null;
  tipoContrato?: TipoDeContrato | null;
  remuneracaoMin?: number | null;
  remuneracaoMax?: number | null;
  moeda?: string | null;
  periodoRemuneracao?: PeriodoRemuneracao | null;
  modeloTrabalho?: ModeloTrabalho | null;
  cidade?: string | null;
  senioridade?: Senioridade | null;
  requisitos?: string[] | null;
}

/** Urgência da vaga como chave estável; o rótulo quem traduz é a tela. */
export type UrgenciaDaVaga = "baixa" | "normal" | "alta";

/**
 * Tipo de contrato da vaga (#952). A lista é fechada e depende do país:
 * `clt|pj|estagio|temporario` no Brasil, `w2|1099|c2c|estagio` nos Estados
 * Unidos. O mapa país → contratos mora no serviço da API; a tela usa o mesmo
 * recorte para não oferecer o que a API vai recusar.
 */
export type TipoDeContrato = "clt" | "pj" | "estagio" | "temporario" | "w2" | "1099" | "c2c";

/** Período da remuneração: "R$ 5.000" sem período não significa nada (#952). */
export type PeriodoRemuneracao = "hora" | "dia" | "mes" | "ano";

/** Onde a pessoa trabalha (#954). Presencial e híbrido exigem cidade na API. */
export type ModeloTrabalho = "remoto" | "hibrido" | "presencial";

/** Senioridade da vaga (#954). */
export type Senioridade = "estagio" | "junior" | "pleno" | "senior" | "especialista";

/** O que o formulário de vaga entrega para a API gravar (#800, #952). */
export interface NovaVaga {
  titulo: string;
  departamento: string;
  urgencia: UrgenciaDaVaga;
  /** Dia do prazo como o `<input type="date">` devolve (`2026-12-30`). */
  prazo?: string;
  /** Link do anúncio, já validado como http(s). */
  linkVaga?: string;
  /** País em ISO 3166-1 alpha-2 (`BR`, `US`). */
  pais: string;
  /** Estado ou província, quando muda o contrato. */
  regiao?: string;
  tipoContrato: TipoDeContrato;
  /** Valor fixo quando só ele vem; piso quando vem com o máximo. */
  remuneracaoMin?: number;
  /** Teto da faixa. Ausente = valor único. */
  remuneracaoMax?: number;
  /** ISO 4217 (`BRL`, `USD`). */
  moeda?: string;
  periodoRemuneracao?: PeriodoRemuneracao;
  modeloTrabalho?: ModeloTrabalho;
  /** Obrigatória quando o modelo é presencial ou híbrido. */
  cidade?: string;
  senioridade?: Senioridade;
  /** Até 12 itens, 80 caracteres cada; a API recusa repetido e vazio. */
  requisitos?: string[];
}

/** A cor da etiqueta de urgência no cartão do quadro. */
const COR_DA_URGENCIA: Record<UrgenciaDaVaga, string> = {
  baixa: "var(--blue)",
  normal: "var(--blue)",
  alta: "var(--orange)",
};

export const hiringApi = {
  list: async () => {
    const res = await request<VagaContratacao[] | { data?: VagaContratacao[] }>("GET", "/hr/hiring");
    return Array.isArray(res) ? res : (res.data ?? []);
  },
  /**
   * Muda a etapa da vaga: é o que o arrastar do quadro grava (#472). A rota é a
   * que já edita a vaga (`PATCH /hr/hiring/:id`) e devolve a vaga do servidor,
   * para a tela mostrar o que foi gravado e não a própria suposição.
   */
  updateStage: async (id: string, stage: EtapaVaga) => {
    // Movimento de cartão é escrita que a pessoa está vendo: sem repetição e com
    // prazo curto. Com a política global, um servidor pendurado segurava o
    // cartão fora da coluna por ~20 s antes do erro aparecer (#890).
    const res = await request<VagaContratacao | { data?: VagaContratacao }>("PATCH", `/hr/hiring/${id}`, { stage }, {
      auth: true,
      semRepeticao: true,
      prazoMs: 5_000,
    });
    return (res as { data?: VagaContratacao }).data ?? (res as VagaContratacao);
  },
  /**
   * Cria a vaga: é o que o "Nova vaga" da Contratação grava (#800). A rota é a
   * mesma que lista (`POST /hr/hiring`), com o esquema de lá: título e
   * departamento são os únicos obrigatórios, a etapa nasce em `screening` e a
   * urgência é texto. A cor da etiqueta acompanha a urgência aqui, para a tela
   * não repetir a tabela de cores.
   */
  create: async (dados: NovaVaga) => {
    const res = await request<VagaContratacao | { data?: VagaContratacao }>("POST", "/hr/hiring", {
      title: dados.titulo,
      dept: dados.departamento,
      urgency: dados.urgencia,
      urgencyColor: COR_DA_URGENCIA[dados.urgencia],
      // #952: o que o dono pediu no formulário — link do anúncio, país e
      // região, contrato do país e remuneração com moeda e período.
      linkVaga: dados.linkVaga,
      pais: dados.pais,
      regiao: dados.regiao,
      tipoContrato: dados.tipoContrato,
      remuneracaoMin: dados.remuneracaoMin,
      remuneracaoMax: dados.remuneracaoMax,
      moeda: dados.moeda,
      periodoRemuneracao: dados.periodoRemuneracao,
      // #954: onde a pessoa trabalha, a cidade quando o modelo pede, a
      // senioridade e os requisitos do anúncio.
      modeloTrabalho: dados.modeloTrabalho,
      cidade: dados.cidade,
      senioridade: dados.senioridade,
      requisitos: dados.requisitos,
      // O `HiringRoleSchema` pede data-hora; o formulário tem dia. Meio-dia
      // local evita a vaga que "vence ontem" por fuso.
      deadline: dados.prazo ? new Date(`${dados.prazo}T12:00:00`).toISOString() : undefined,
    });
    return (res as { data?: VagaContratacao }).data ?? (res as VagaContratacao);
  },
};

// ─── CANDIDATOS E ENTREVISTAS (#963) ─────────────────────────────────────────

/**
 * Candidato de uma vaga, como `GET /hr/hiring/:id/candidates` devolve.
 *
 * A etapa é a mesma da vaga (`HiringStage`): triagem, técnica, entrevista,
 * proposta, contratado ou recusado. `stageChangedAt` é o que permite dizer há
 * quanto tempo o candidato não se move.
 */
export interface CandidatoDaVaga {
  id: string;
  hiringRoleId: string;
  name: string;
  /** Sempre em minúsculas: a unicidade por vaga depende disso. */
  email: string;
  phone?: string | null;
  source: string;
  linkedinUrl?: string | null;
  stage: EtapaVaga;
  stageChangedAt: string;
  rejectedReason?: string | null;
  consentAt?: string | null;
  retentionUntil?: string | null;
  /**
   * Histórico de etapa, do mais recente para o mais antigo (#963). Vem junto
   * com a lista de candidatos; a ficha mostra como linha do tempo.
   */
  stageEvents?: EventoDeEtapa[];
  createdAt: string;
  updatedAt: string;
}

/** Uma mudança de etapa do candidato, como a API devolve (#963). */
export interface EventoDeEtapa {
  id: string;
  candidateId: string;
  /** Nulo na entrada inicial, quando o candidato nasce na triagem. */
  from?: EtapaVaga | null;
  to: EtapaVaga;
  by: EntrevistadorDaVaga;
  at: string;
  note?: string | null;
}

/** Quem entrevista, já resolvido em pessoa pela API. */
export interface EntrevistadorDaVaga {
  id: string;
  name: string;
  initials: string;
}

/** O que saiu de uma entrevista, na visão de quem entrevistou (#963). */
export interface FeedbackDaEntrevista {
  id: string;
  interviewId: string;
  author: EntrevistadorDaVaga;
  score: number;
  strengths: string;
  risks: string;
  recommendation: "seguir" | "nao_seguir" | "talvez";
  createdAt: string;
  updatedAt: string;
}

/** O que o formulário de feedback manda. */
export interface NovoFeedbackDeEntrevista {
  score: number;
  strengths: string;
  risks: string;
  recommendation: "seguir" | "nao_seguir" | "talvez";
}

/** Entrevista marcada para um candidato. */
export interface EntrevistaDaVaga {
  id: string;
  candidateId: string;
  scheduledAt: string;
  durationMin: number;
  kind: string;
  meetingUrl?: string | null;
  notes?: string | null;
  interviewers: EntrevistadorDaVaga[];
  /** Um por entrevistador; vazio enquanto ninguém avaliou (#963). */
  feedback?: FeedbackDaEntrevista[];
  createdAt: string;
  updatedAt: string;
}

/** O que o formulário de candidato manda. */
export interface NovoCandidato {
  name: string;
  email: string;
  phone?: string;
  source?: string;
  linkedinUrl?: string;
  consent?: boolean;
}

const dadosDoCandidato = (dados: NovoCandidato) => ({
  name: dados.name,
  email: dados.email,
  phone: dados.phone || undefined,
  source: dados.source || undefined,
  linkedinUrl: dados.linkedinUrl || undefined,
  consent: dados.consent ?? false,
});

/**
 * Candidatos e entrevistas da vaga (#963).
 *
 * As rotas vivem em `/hr`: `GET/POST /hr/hiring/:id/candidates`,
 * `PATCH /hr/candidates/:id/stage` e `GET/POST /hr/candidates/:id/interviews`.
 * Quem escreve no funil precisa da permissão própria da #963 — sem ela a API
 * responde 403, e a tela não desenha a ação.
 */
export const candidatosApi = {
  /** Histórico de etapa do candidato, do mais recente para o mais antigo. */
  eventosDeEtapa: async (candidatoId: string) => {
    const res = await request<EventoDeEtapa[] | { data?: EventoDeEtapa[] }>(
      "GET",
      `/hr/candidates/${candidatoId}/stage-events`,
    );
    return Array.isArray(res) ? res : (res.data ?? []);
  },
  listar: async (vagaId: string) => {
    const res = await request<CandidatoDaVaga[] | { data?: CandidatoDaVaga[] }>(
      "GET",
      `/hr/hiring/${vagaId}/candidates`,
    );
    return Array.isArray(res) ? res : (res.data ?? []);
  },
  criar: async (vagaId: string, dados: NovoCandidato) => {
    const res = await request<CandidatoDaVaga | { data?: CandidatoDaVaga }>(
      "POST",
      `/hr/hiring/${vagaId}/candidates`,
      dadosDoCandidato(dados),
    );
    return (res as { data?: CandidatoDaVaga }).data ?? (res as CandidatoDaVaga);
  },
  mover: async (candidatoId: string, stage: EtapaVaga, extras: { note?: string; rejectedReason?: string } = {}) => {
    const res = await request<CandidatoDaVaga | { data?: CandidatoDaVaga }>(
      "PATCH",
      `/hr/candidates/${candidatoId}/stage`,
      { stage, ...extras },
    );
    return (res as { data?: CandidatoDaVaga }).data ?? (res as CandidatoDaVaga);
  },
  entrevistas: async (candidatoId: string) => {
    const res = await request<EntrevistaDaVaga[] | { data?: EntrevistaDaVaga[] }>(
      "GET",
      `/hr/candidates/${candidatoId}/interviews`,
    );
    return Array.isArray(res) ? res : (res.data ?? []);
  },
  /** O que saiu da entrevista. */
  feedbackDaEntrevista: async (entrevistaId: string) => {
    const res = await request<FeedbackDaEntrevista[] | { data?: FeedbackDaEntrevista[] }>(
      "GET",
      `/hr/interviews/${entrevistaId}/feedback`,
    );
    return Array.isArray(res) ? res : (res.data ?? []);
  },
  /** Avaliar a entrevista. Reavaliar edita a linha de quem escreve. */
  avaliarEntrevista: async (entrevistaId: string, dados: NovoFeedbackDeEntrevista) => {
    const res = await request<FeedbackDaEntrevista | { data?: FeedbackDaEntrevista }>(
      "POST",
      `/hr/interviews/${entrevistaId}/feedback`,
      dados,
    );
    return (res as { data?: FeedbackDaEntrevista }).data ?? (res as FeedbackDaEntrevista);
  },
  marcarEntrevista: async (
    candidatoId: string,
    dados: { scheduledAt: string; interviewerIds: string[]; durationMin?: number; kind?: string; meetingUrl?: string; notes?: string },
  ) => {
    const res = await request<EntrevistaDaVaga | { data?: EntrevistaDaVaga }>(
      "POST",
      `/hr/candidates/${candidatoId}/interviews`,
      dados,
    );
    return (res as { data?: EntrevistaDaVaga }).data ?? (res as EntrevistaDaVaga);
  },
};

// ─── COMENTÁRIOS DA PESSOA ───────────────────────────────────────────────────

/** Um comentário da página da pessoa (#918). */
export interface ComentarioDaPessoa {
  id: string;
  /** Texto já sem espaços nas pontas, como a API grava. */
  body: string;
  createdAt: string;
  author: {
    id: string;
    name: string;
    initials: string;
    avatarGradient: string;
    avatarUrl?: string | null;
  };
}

/**
 * Comentários da linha do tempo da pessoa (#918).
 *
 * A rota é `GET/POST /team/:id/comments`: quem escreve é a pessoa logada (a API
 * tira o autor do token, não do corpo) e a lista volta da mais recente para a
 * mais antiga.
 */
export const comentariosApi = {
  listar: async (pessoaId: string) => {
    const res = await request<ComentarioDaPessoa[] | { data?: ComentarioDaPessoa[] }>(
      "GET",
      `/team/${pessoaId}/comments`,
    );
    return Array.isArray(res) ? res : (res.data ?? []);
  },
  comentar: async (pessoaId: string, body: string) => {
    const res = await request<ComentarioDaPessoa | { data?: ComentarioDaPessoa }>(
      "POST",
      `/team/${pessoaId}/comments`,
      { body },
    );
    return (res as { data?: ComentarioDaPessoa }).data ?? (res as ComentarioDaPessoa);
  },
};

// ─── PREFERENCES API ──────────────────────────────────────────────────────────
export interface UserPreferences {
  notifPush?:  boolean;
  notifEmail?: boolean;
  notifTasks?: boolean;
  notifTeam?:  boolean;
  compact?:      boolean;
  dark?:         boolean;
  lang?:         string;
  dataShare?:    boolean;
  analytics?:    boolean;
  loginAlerts?:  boolean;
  soundMaster?:  boolean;
  sounds?: {
    messages?:      boolean;
    tasks?:         boolean;
    notifications?: boolean;
    mentions?:      boolean;
    calendar?:      boolean;
    alerts?:        boolean;
  };
  theme?:   "light" | "dark" | "system"
          | "midnight" | "warm" | "sepia" | "high-contrast"
          | "ocean" | "forest" | "rose" | "nord"
          | "glass" | "aurora" | "carbon" | "mesh"
          | "crimson" | "dracula" | "catppuccin" | "gruvbox" | "tokyo"
          | "cyberpunk" | "void" | "neon" | "onyx" | "cobalt"
          | "emerald" | "monokai" | "slate" | "sunset" | "copper"
          | "sakura" | "lavender" | "mint" | "ivory" | "sand"
          | "custom";
  accent?:  string;
  [key: string]: unknown;
}

export const preferencesApi = {
  get: () =>
    request<{ preferences: UserPreferences }>("GET", "/users/me/preferences"),
  update: (preferences: Partial<UserPreferences>) =>
    request<{ preferences: UserPreferences }>("PATCH", "/users/me/preferences", preferences),
};

// ─── FEEDBACK TYPES ───────────────────────────────────────────────────────────

export type FeedbackType   = "bug_report" | "suggestion";
export type FeedbackStatus = "open" | "in_progress" | "resolved" | "closed";
export type FeedbackPriority = "low" | "medium" | "high" | "critical";

export interface FeedbackAuthor {
  id: string; name: string; initials: string; avatarGradient: string;
}

export interface Feedback {
  id: string;
  title: string;
  description: string;
  type: FeedbackType;
  status: FeedbackStatus;
  priority: FeedbackPriority;
  author: FeedbackAuthor;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string | null;
  /**
   * Votos da equipe. Só a demonstração manda; a API ainda não serve, então é
   * opcional — sem ele a coluna e o cartão "Mais votados" não aparecem.
   */
  votos?: number;
}

export interface FeedbackAccessUser {
  id: string; name: string; email: string; initials: string;
  roleName: string; avatarGradient: string; hasAccess?: boolean;
}

export interface FeedbackAccessEntry {
  id: string;
  userId: string;
  grantedBy: string;
  grantedAt: string;
  user: FeedbackAccessUser;
}

export interface CreateFeedbackDto {
  title: string;
  description: string;
  type: FeedbackType;
  priority: FeedbackPriority;
}

// ─── FEEDBACK API ─────────────────────────────────────────────────────────────

export const feedbackApi = {
  checkAccess: () =>
    request<{ hasAccess: boolean; isOwner: boolean }>("GET", "/feedback/access/check"),

  getAccessList: () =>
    request<FeedbackAccessEntry[]>("GET", "/feedback/access"),

  getUsers: () =>
    request<FeedbackAccessUser[]>("GET", "/feedback/access/users"),

  grantAccess: (userId: string) =>
    request<FeedbackAccessEntry>("POST", "/feedback/access", { userId }),

  revokeAccess: (userId: string) =>
    request<{ message: string }>("DELETE", `/feedback/access/${userId}`),

  list: () =>
    request<Feedback[]>("GET", "/feedback"),

  create: (dto: CreateFeedbackDto) =>
    request<Feedback>("POST", "/feedback", dto),

  updateStatus: (id: string, status: FeedbackStatus) =>
    request<Feedback>("PATCH", `/feedback/${id}/status`, { status }),

  delete: (id: string) =>
    request<{ message: string }>("DELETE", `/feedback/${id}`),
};

// ─── LINK PÚBLICO DA VAGA ────────────────────────────────────────────────────

/**
 * O link público de candidatura de uma vaga (#966).
 *
 * `url` é o endereço que circula fora do app; `token` fica à mão para a tela
 * mostrar sem montar a URL de novo. `expiresAt` só vem quando o RH marcou prazo.
 */
export interface LinkPublicoDaVaga {
  url: string;
  token: string;
  expiresAt: string | null;
}

export const linkPublicoApi = {
  /** Gera (ou devolve) o link da vaga. Vaga fechada invalida o link na leitura. */
  gerar: (vagaId: string) => request<LinkPublicoDaVaga>("POST", `/hr/hiring/${vagaId}/public-link`),
  /** Desliga o link: quem tinha o endereço deixa de conseguir se candidatar. */
  desligar: (vagaId: string) => request<{ message: string }>("DELETE", `/hr/hiring/${vagaId}/public-link`),
};

// ─── AUSÊNCIAS API ───────────────────────────────────────────────────────────

/** Tipo de ausência, como a API grava (`AbsenceKind`). */
export type TipoAusencia = "ferias" | "folga" | "licenca" | "ausencia_medica";

/** Estado do pedido de ausência. */
export type SituacaoAusencia = "solicitado" | "aprovado" | "recusado" | "cancelado";

/**
 * Uma ausência, como `GET /hr/absences` devolve.
 *
 * `kind` vem nulo quando a API esconde o tipo: ausência médica de outra pessoa
 * só aparece como "Indisponível" para quem não é do RH (#957).
 */
export interface Ausencia {
  id: string;
  userId: string;
  kind: TipoAusencia | null;
  startDate: string;
  endDate: string;
  days: number;
  status: SituacaoAusencia;
  note: string | null;
  approvedById: string | null;
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** O pedido criado, com as ausências que cruzam o período: aviso, não bloqueio. */
export type AusenciaCriada = Ausencia & { overlaps: Ausencia[] };

/** Saldo de férias da pessoa, somado na leitura a partir das aprovadas. */
export interface SaldoDeAusencias {
  accruedDays: number;
  takenDays: number;
  pendingDays: number;
  availableDays: number;
}

/** Quem está fora num dia. */
export interface ForaHoje {
  userId: string;
  name: string;
  backOn: string;
  kind: TipoAusencia | null;
}

/** Regra da empresa para um tipo de ausência. */
export interface RegraDeAusencia {
  kind: TipoAusencia;
  entitlementDays: number;
  accrualMonths: number;
  minNoticeDays: number;
  maxPendingDays: number;
  updatedAt: string;
}

/** O pedido, como `POST /hr/absences` espera. `userId` só vale para quem é de RH. */
export interface PedidoDeAusencia {
  kind: TipoAusencia;
  startDate: string;
  endDate: string;
  note?: string;
  userId?: string;
}

export const ausenciasApi = {
  /** Lista as ausências que quem chamou pode ver, com o recorte da tela. */
  listar: (filtro: { status?: SituacaoAusencia; from?: string; to?: string; userId?: string } = {}) => {
    const query = new URLSearchParams();
    if (filtro.status) query.set("status", filtro.status);
    if (filtro.from) query.set("from", filtro.from);
    if (filtro.to) query.set("to", filtro.to);
    if (filtro.userId) query.set("userId", filtro.userId);
    const cauda = query.toString();
    return request<Ausencia[]>("GET", `/hr/absences${cauda ? `?${cauda}` : ""}`);
  },
  pedir: (dados: PedidoDeAusencia) => request<AusenciaCriada>("POST", "/hr/absences", dados),
  /** A decisão é de quem gerencia a equipe, e nunca do próprio autor (a API responde 403). */
  decidir: (id: string, decision: "aprovado" | "recusado", reason?: string) =>
    request<Ausencia>("PATCH", `/hr/absences/${id}/decision`, reason ? { decision, reason } : { decision }),
  cancelar: (id: string) => request<{ message: string }>("DELETE", `/hr/absences/${id}`),
  saldo: (userId?: string) =>
    request<SaldoDeAusencias>(
      "GET",
      `/hr/absences/balance${userId ? `?userId=${encodeURIComponent(userId)}` : ""}`,
    ),
  foraHoje: (data?: string) =>
    request<ForaHoje[]>("GET", `/hr/absences/away${data ? `?date=${encodeURIComponent(data)}` : ""}`),
  regras: () => request<RegraDeAusencia[]>("GET", "/hr/absence-rules"),
  /** Grava a regra da empresa; a API espera a lista inteira, não um tipo. */
  salvarRegras: (regras: RegraDeAusencia[]) => request<RegraDeAusencia[]>("PUT", "/hr/absence-rules", regras),
};

// ─── MODELOS DE COMUNICADO ───────────────────────────────────────────────────

/**
 * Um modelo de comunicado (#1083): o texto que se repete.
 *
 * `channel` e `audience` são sugestão — o comunicado nasce com os campos dele.
 * Apagar o modelo não toca no que já foi publicado: o comunicado guarda o texto.
 */
export interface ModeloDeComunicado {
  id: string;
  title: string;
  body: string;
  tag: string;
  tagBg: string;
  tagColor: string;
  channel: string | null;
  audience: string | null;
  createdById: string | null;
  createdAt: string;
  updatedAt: string;
}

/** O modelo como a criação manda: só título e corpo são obrigatórios. */
export interface NovoModeloDeComunicado {
  title: string;
  body: string;
  tag?: string;
  channel?: string;
  audience?: string;
}

export const modelosDeComunicadoApi = {
  listar: () => request<ModeloDeComunicado[]>("GET", "/announcements/templates"),
  criar: (modelo: NovoModeloDeComunicado) =>
    request<ModeloDeComunicado>("POST", "/announcements/templates", modelo),
  apagar: (id: string) => request<{ message: string }>("DELETE", `/announcements/templates/${id}`),
};

/** O comunicado novo, como `POST /announcements` aceita (#1083). */
export interface NovoComunicado {
  title: string;
  body: string;
  tag?: string;
  tagBg?: string;
  tagColor?: string;
  pinned?: boolean;
  /** Modelo que preenche o rascunho; o comunicado guarda o texto, não o vínculo. */
  templateId?: string;
}

/** Cria o comunicado. Sem `templateId`, nasce do texto digitado. */
export async function criarComunicado(dados: NovoComunicado) {
  return request<{ id: string }>("POST", "/announcements", dados);
}
