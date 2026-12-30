/**
 * api.ts — Camada de comunicação Tauri ↔ API REST Inserth
 */

// Detecta ambiente via import.meta.env.DEV (injetado pelo Vite automaticamente)
// No modo de demonstração (`npm run dev:mock`) quem responde é o próprio dev
// server: o plugin `apiDeDemonstracao` do vite.config serve `/api/v1` com os
// dados de `packages/mocks`. Em dev normal, a API local do Nest.
const BASE_URL =
  import.meta.env.VITE_MOCKS === "1"
    ? "/api/v1"
    : import.meta.env.DEV
      ? "http://localhost:3000/api/v1"
      : "https://monitorboard-api.onrender.com/api/v1";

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

export interface Notification {
  id: string; icon: string; iconBg: string; iconColor: string;
  title: string; body: string; time: string; isNew: boolean;
}

export interface TeamMember {
  id: string; name: string; initials: string; role: string;
  roleBg: string; roleColor: string; dept: string;
  status: "online" | "offline" | "away"; avatarGradient: string;
  avatarUrl?: string | null;
}

export interface Activity { id: string; dotColor: string; text: string; time: string; }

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

export interface ProjectMember {
  id: string; name: string; initials: string; avatarGradient: string;
}

export interface ProjectFull {
  id: string; name: string; description?: string; color: string;
  progress: number; status: string; statusLabel?: string;
  /** Situação derivada pela API (#727): todo, in_progress, in_review, late, paused, done, cancelled. */
  situation?: string;
  /** Contagem de tarefas do projeto, do servidor (#727). */
  tasks?: { total: number; done: number; review: number };
  deadline: string | null; startDate?: string | null;
  team: string[]; teamFull: ProjectMember[];
  taskCount: number; statusBg: string; statusColor: string;
  createdAt?: string; updatedAt?: string;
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

export const projectsApi = {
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
export interface LoginResult   { accessToken: string; refreshToken: string; user: Pick<User,"id"|"name"|"email"|"initials"|"dept"|"roleName"|"avatarGradient">; }
export interface Login2FAResult { requires2FA: boolean; tempToken: string; }
export interface ChangePasswordPayload { currentPassword: string; newPassword: string; }
export interface Verify2FAPayload { token: string; }
export interface Setup2FAResult { secret: string; qrCode: string; }

// ─── TOKEN STORE ──────────────────────────────────────────────────────────────

const KEYS = { access: "inserth:accessToken", refresh: "inserth:refreshToken" };
const REMEMBER_KEY = "inserth:rememberMe";

export const TokenStore = {
  getAccess:     ()          => localStorage.getItem(KEYS.access),
  getRefresh:    ()          => localStorage.getItem(KEYS.refresh),
  setAccess:     (t: string) => localStorage.setItem(KEYS.access,  t),
  setRefresh:    (t: string) => localStorage.setItem(KEYS.refresh, t),
  setTokens:     (a: string, r: string) => { TokenStore.setAccess(a); TokenStore.setRefresh(r); },
  clearTokens:   () => { localStorage.removeItem(KEYS.access); localStorage.removeItem(KEYS.refresh); },
  isLoggedIn:    () => !!TokenStore.getAccess(),
  // Persistência de sessão — "Lembrar de mim"
  setRememberMe: (val: boolean) => val
    ? localStorage.setItem(REMEMBER_KEY, "1")
    : localStorage.removeItem(REMEMBER_KEY),
  isRemembered:  () => localStorage.getItem(REMEMBER_KEY) === "1",
  hasSession:    () => !!(localStorage.getItem(KEYS.access) || localStorage.getItem(KEYS.refresh)),
};

// ─── HTTP CLIENT ──────────────────────────────────────────────────────────────

type HttpMethod = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

// ─── ERROS DE REDE ────────────────────────────────────────────────────────────

/**
 * De onde veio a falha. Antes, toda falha virava a mesma coisa num `catch {}`:
 * a tela não tinha como distinguir rede caída de servidor fora de responder.
 */
export type ApiErrorKind = "offline" | "timeout" | "http" | "parse";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly errors?: { field: string; message: string }[],
    public readonly kind: ApiErrorKind = "http",
  ) {
    super(message); this.name = "ApiError";
  }
  get userMessage(): string { return this.errors?.length ? this.errors.map(e => e.message).join(". ") : this.message; }
  /** Vale repetir: resposta que não veio a tempo, ou servidor instável. */
  get podeRepetir(): boolean { return this.kind === "timeout" || (this.kind === "http" && this.status >= 500); }
}

/** Qualquer coisa jogada num `catch` vira ApiError, para a tela poder olhar `kind`. */
export function classificarErro(e: unknown): ApiError {
  if (e instanceof ApiError) return e;
  const mensagem = e instanceof Error && e.message ? e.message : "Erro inesperado";
  return new ApiError(0, mensagem, undefined, "http");
}

/**
 * Ajustes do cliente HTTP. Exportado para o teste encurtar o prazo e o backoff
 * sem esperar 10 s por caso.
 */
export const httpConfig = {
  /** Prazo por tentativa. Uma API que responde em 5 s ainda cabe: aparece esqueleto, não erro. */
  timeoutMs: 10_000,
  /** Repetições automáticas — só em timeout e 5xx, e nunca em POST. */
  repeticoes: 2,
  /** Espera antes de repetir: 400 ms, depois 800 ms. */
  esperaBaseMs: 400,
};

const MENSAGEM_OFFLINE = "Sem conexão com a internet. Verifique sua rede.";
const MENSAGEM_TIMEOUT = "A API demorou demais para responder.";
const MENSAGEM_PARSE   = "Resposta inesperada do servidor.";

/** POST fica de fora: repetir um POST pode duplicar o efeito. */
function repetivel(method: HttpMethod): boolean { return method !== "POST"; }

async function esperar(tentativa: number): Promise<void> {
  const ms = httpConfig.esperaBaseMs * 2 ** tentativa;
  if (ms > 0) await new Promise((r) => setTimeout(r, ms));
}

/** fetch com prazo. Sem prazo, uma conexão pendurada deixa a tela girando para sempre. */
async function fetchComPrazo(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), httpConfig.timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (e) {
    if ((e as { name?: string })?.name === "AbortError") throw new ApiError(0, MENSAGEM_TIMEOUT, undefined, "timeout");
    throw new ApiError(0, MENSAGEM_OFFLINE, undefined, "offline");
  } finally {
    clearTimeout(timer);
  }
}

// ─── HTTP CLIENT ──────────────────────────────────────────────────────────────

let isRefreshing = false;
let refreshQueue: Array<(token: string) => void> = [];

function flushQueue(token: string) { refreshQueue.forEach(cb => cb(token)); refreshQueue = []; }

async function doRefresh(): Promise<string> {
  const refreshToken = TokenStore.getRefresh();
  if (!refreshToken) throw new Error("Sem refresh token");
  const res = await fetch(`${BASE_URL}/auth/refresh`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken }),
  });
  if (!res.ok) { TokenStore.clearTokens(); throw new Error("Sessão expirada"); }
  // A API embrulha toda resposta em `{ success, timestamp, data }` (o
  // TransformInterceptor é global), então o token está em `data`. Lendo
  // `json.accessToken` o valor vinha `undefined` e a sessão renovada ficava com
  // "Bearer undefined" na chamada seguinte.
  const json = await res.json();
  const data = json?.data ?? json;
  const novo = data?.accessToken;
  if (!novo) { TokenStore.clearTokens(); throw new Error("Sessão expirada"); }
  TokenStore.setAccess(novo);
  return novo;
}

async function request<T>(
  method: HttpMethod, path: string, body?: unknown,
  options: { auth?: boolean; tempToken?: string } = { auth: true },
): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (options.tempToken) headers["Authorization"] = `Bearer ${options.tempToken}`;
  else if (options.auth !== false) {
    const t = TokenStore.getAccess(); if (t) headers["Authorization"] = `Bearer ${t}`;
  }

  const enviar = () => fetchComPrazo(`${BASE_URL}${path}`, {
    method, headers, body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  let res: Response;
  for (let tentativa = 0; ; tentativa++) {
    try {
      res = await enviar();
    } catch (e) {
      const erro = classificarErro(e);
      // Só timeout se repete: rede caída não volta em 400 ms.
      if (erro.kind === "timeout" && repetivel(method) && tentativa < httpConfig.repeticoes) { await esperar(tentativa); continue; }
      throw erro;
    }
    if (res.status >= 500 && repetivel(method) && tentativa < httpConfig.repeticoes) { await esperar(tentativa); continue; }
    break;
  }

  if (res.status === 401 && options.auth !== false && !options.tempToken) {
    if (isRefreshing) {
      await new Promise<string>((resolve, reject) => {
        refreshQueue.push(resolve);
        setTimeout(() => reject(new Error("Timeout no refresh")), 10_000);
      });
      return request<T>(method, path, body, options);
    }
    isRefreshing = true;
    try {
      const newToken = await doRefresh();
      flushQueue(newToken);
      headers["Authorization"] = `Bearer ${newToken}`;
      const retry = await fetch(`${BASE_URL}${path}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
      if (!retry.ok) { const err = await retry.json().catch(() => ({})); throw new ApiError(retry.status, (err as { message?: string }).message ?? "Erro na requisição"); }
      const rj = await retry.json();
      return (rj?.data !== undefined ? rj.data : rj) as T;
    } finally { isRefreshing = false; }
  }

  if (!res.ok) {
    const p = (await res.json().catch(() => ({}))) as ErroDaApi;
    throw new ApiError(res.status, p.message ?? p.data?.message ?? "Erro na requisição", p.errors ?? p.data?.errors);
  }
  if (res.status === 204) return undefined as T;
  try {
    const json = await res.json();
    return (json?.data !== undefined ? json.data : json) as T;
  } catch {
    throw new ApiError(res.status, MENSAGEM_PARSE, undefined, "parse");
  }
}

/** Corpo de erro que a API devolve: mensagem direta ou aninhada em `data`. */
type ErroDeCampo = { field: string; message: string };

type ErroDaApi = {
  message?: string;
  errors?: ErroDeCampo[];
  data?: { message?: string; errors?: ErroDeCampo[] };
};

/** Tarefa como chega da API: campos soltos, às vezes aninhados em `assignee`/`project`. */
type TarefaDaApi = {
  id: string;
  title: string;
  tag?: string | null;
  tagClass?: string | null;
  date?: string | null;
  dueDate?: string | null;
  description?: string | null;
  priority?: string | null;
  status?: string | null;
  done?: boolean | null;
  completedAt?: string | null;
  assigneeId?: string | null;
  assigneeName?: string | null;
  assigneeInitials?: string | null;
  assigneeColor?: string | null;
  creatorId?: string | null;
  creatorName?: string | null;
  projectId?: string | null;
  projectName?: string | null;
  assignee?: { id?: string; name?: string; initials?: string; avatarGradient?: string } | null;
  creator?: { id?: string; name?: string } | null;
  project?: { id?: string; name?: string } | null;
};

/** Usuário na busca do "para quem enviar". */
type UsuarioDaBusca = { id: string; name: string; initials: string; avatarGradient: string; roleName: string; dept: string };

import type { ProjetoItem } from "./features/projects/projects-page";
import type { ObjetivoOkr } from "./Okrs";
import type { Comunicado } from "./features/announcements/announcements-page";
import { formatarComFormato } from "./format";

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
  const res = await request<{ data: TarefaDaApi[] } | TarefaDaApi[]>("GET", `/tasks${qs}`);
  const arr = Array.isArray(res) ? res : res.data ?? [];
  return arr.map(normalizeTask);
}

export async function notificacoesBrutas() { return request<Notification[]>("GET", "/notifications"); }
export async function equipeBruta() { return request<TeamMember[]>("GET", "/team"); }
export async function atividadeBruta() { return request<Activity[]>("GET", "/activity"); }
export async function projetosBrutos() { return request<ProjetoItem[]>("GET", "/projects"); }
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
    date:             t.date ?? (t.dueDate ? formatarComFormato(new Date(t.dueDate), { day: "numeric", month: "short" }) : "Sem prazo"),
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
    const result = await request<LoginResult | Login2FAResult>("POST", "/auth/login", p, { auth: false });
    if (!("requires2FA" in result)) { const r = result as LoginResult; TokenStore.setTokens(r.accessToken, r.refreshToken); }
    return result;
  },
  verify2FA: async (p: Verify2FAPayload, tempToken: string): Promise<LoginResult> => {
    const result = await request<LoginResult>("POST", "/auth/2fa/verify", p, { tempToken });
    TokenStore.setTokens(result.accessToken, result.refreshToken);
    return result;
  },
  refreshToken: () => doRefresh(),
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
        await doRefresh();                   // access expirou → renovar silenciosamente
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
  /** Lista eventos do calendário visíveis ao usuário atual */
  getAll: (): Promise<CalendarEvent[]> =>
    request<CalendarEvent[]>("GET", "/calendar/events"),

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

export async function fetchCalendarEvents(): Promise<CalendarEvent[]> {
  const eventos = await tryApi(() => calendarApi.getAll());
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

// ─── API GENÉRICA COM TOKEN (para uso fora do request() principal) ────────────

export async function apiPost<T = unknown>(
  path: string,
  body: Record<string, unknown>,
): Promise<{ data?: T; error?: string }> {
  try {
    const res = await fetch(`${BASE_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as ErroDaApi;
      return { error: json.message || `Erro ${res.status}` };
    }
    return { data: await res.json() };
  } catch (e) {
    return { error: e instanceof Error && e.message ? e.message : "Falha na conexão com o servidor." };
  }
}

// Helper interno reutilizável (lê token do localStorage)
async function authedReq<T>(method: string, path: string, body?: unknown): Promise<T> {
  const token = TokenStore.getAccess();
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as ErroDaApi;
    throw new Error(err.message ?? err.data?.message ?? `Erro ${res.status}`);
  }
  if (res.status === 204) return undefined as T;
  const json = await res.json();
  return (json?.data !== undefined ? json.data : json) as T;
}

// ─── USERS API (admin) ────────────────────────────────────────────────────────

export const usersApi = {
  list: (limit = 200) =>
    authedReq<ApiUser[] | { data?: ApiUser[] }>("GET", `/users?limit=${limit}`),

  getActivity: (limit = 30) =>
    authedReq<Record<string, unknown>[] | { data?: Record<string, unknown>[] }>("GET", `/activity?limit=${limit}`),

  getAudit: (userId: string, limit = 30) =>
    authedReq<RegistroDeAuditoria[] | { data?: RegistroDeAuditoria[] }>("GET", `/audit?userId=${userId}&limit=${limit}`),

  updateRole: (userId: string, roleName: string) =>
    authedReq<void>("PATCH", `/users/${userId}/role`, { roleName }),

  updateProfile: (userId: string, payload: { name?: string; dept?: string; avatarUrl?: string | null }) =>
    authedReq<ApiUser>("PATCH", `/users/${userId}`, payload),

  suspend: (userId: string) =>
    authedReq<void>("PATCH", `/users/${userId}/suspend`),

  restore: (userId: string) =>
    authedReq<void>("PATCH", `/users/${userId}/restore`),

  remove: (userId: string) =>
    authedReq<void>("DELETE", `/users/${userId}`),

  sendMessage: (recipientId: string, name: string, body: string) =>
    authedReq<void>("POST", "/messages", {
      recipientId,
      subject: `Msg: ${name}`,
      body,
    }),
};

// ─── INVITES API ──────────────────────────────────────────────────────────────

export const invitesApi = {
  list: () =>
    authedReq<InviteCode[]>("GET", "/invites"),

  stats: () =>
    authedReq<InviteStats>("GET", "/invites/stats"),

  create: (expiresInHours: number, note?: string) =>
    authedReq<InviteCode>("POST", "/invites", {
      expiresInHours,
      ...(note?.trim() ? { note: note.trim() } : {}),
    }),

  revoke: (code: string) =>
    authedReq<void>("DELETE", "/invites/revoke", { code }),

  revokeAll: () =>
    authedReq<{ message: string }>("DELETE", "/invites/revoke-all"),

  cleanup: () =>
    authedReq<{ message: string }>("DELETE", "/invites/cleanup"),

  updateExpiry: (code: string, expiresInHours: number) =>
    authedReq<InviteCode>("PATCH", `/invites/${code}`, { expiresInHours }),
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
    authedReq<FullReport>("GET", `/reports${period ? `?period=${period}` : ""}`),

  getOverview: (period?: string) =>
    authedReq<ReportOverview>("GET", `/reports/overview${period ? `?period=${period}` : ""}`),

  getTeam:     () =>
    authedReq<TeamPerformanceMember[]>("GET", "/reports/team"),

  getFinancial:(months = 6) =>
    authedReq<FinancialTrendPoint[]>("GET", `/reports/financial?months=${months}`),

  getExpenses: () =>
    authedReq<ExpenseBreakdownItem[]>("GET", "/reports/expenses"),

  getActivity: () =>
    authedReq<WeeklyActivityDay[]>("GET", "/reports/activity"),

  getNps:      () =>
    authedReq<NpsBreakdown>("GET", "/reports/nps"),

  getOperations: () =>
    authedReq<OperationsStatus>("GET", "/reports/operations"),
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
    authedReq<FinanceOverview>("GET", "/finances/overview"),

  getHealth: () =>
    authedReq<FinanceHealthStats>("GET", "/finances/health"),

  getTeamPayroll: () =>
    authedReq<FinanceTeamPayroll>("GET", "/finances/payroll"),

  getTransactions: (params: TransactionListParams = {}) => {
    const q = new URLSearchParams();
    if (params.page   != null) q.set("page",   String(params.page));
    if (params.limit  != null) q.set("limit",  String(params.limit));
    if (params.type)            q.set("type",   params.type);
    if (params.search)          q.set("search", params.search);
    const qs = q.toString();
    return authedReq<TransactionListResult>("GET", `/finances/transactions${qs ? `?${qs}` : ""}`);
  },

  createTransaction: (payload: CreateTransactionPayload) =>
    authedReq<FinanceTransaction>("POST", "/finances/transactions", payload),

  deleteTransaction: (id: string) =>
    authedReq<{ message: string }>("DELETE", `/finances/transactions/${id}`),
};

// ─── HR / Kudos ───────────────────────────────────────────────────────────────
export interface ApiKudos {
  id:        string;
  createdAt: string;
  message:   string;
  giver:     { id: string; name: string };
  receiver:  { id: string; name: string };
}

/** Agregados do pulse: `null` onde não há fonte no banco. */
export interface PulseAgregados {
  totalMes: number;
  pessoasReconhecidas: number;
  pessoasTotal: number;
  topReconhecidos: { id: string; nome: string; iniciais: string; kudos: number }[];
  saude: number | null;
  categoriasMes: null;
  reacoesEnviadas: null;
}

export interface PulseData {
  survey: null | { id: string; score: number; createdAt: string };
  kudos:  ApiKudos[];
  agregados?: PulseAgregados;
}

export const hrApi = {
  getPulse:     ()                                  => authedReq<PulseData>("GET",  "/hr/pulse"),
  createKudos:  (toId: string, message: string)    => authedReq<ApiKudos>("POST", "/hr/kudos", { toId, message }),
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
    authedReq<{ preferences: UserPreferences }>("GET", "/users/me/preferences"),
  update: (preferences: Partial<UserPreferences>) =>
    authedReq<{ preferences: UserPreferences }>("PATCH", "/users/me/preferences", preferences),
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
    authedReq<{ hasAccess: boolean; isOwner: boolean }>("GET", "/feedback/access/check"),

  getAccessList: () =>
    authedReq<FeedbackAccessEntry[]>("GET", "/feedback/access"),

  getUsers: () =>
    authedReq<FeedbackAccessUser[]>("GET", "/feedback/access/users"),

  grantAccess: (userId: string) =>
    authedReq<FeedbackAccessEntry>("POST", "/feedback/access", { userId }),

  revokeAccess: (userId: string) =>
    authedReq<{ message: string }>("DELETE", `/feedback/access/${userId}`),

  list: () =>
    authedReq<Feedback[]>("GET", "/feedback"),

  create: (dto: CreateFeedbackDto) =>
    authedReq<Feedback>("POST", "/feedback", dto),

  updateStatus: (id: string, status: FeedbackStatus) =>
    authedReq<Feedback>("PATCH", `/feedback/${id}/status`, { status }),

  delete: (id: string) =>
    authedReq<{ message: string }>("DELETE", `/feedback/${id}`),
};