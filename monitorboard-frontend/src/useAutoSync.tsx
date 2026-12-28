/**
 * useAutoSync.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * Hook de sincronização inteligente — orientado a eventos + polling suave.
 *
 * Estratégia:
 *  • Fetch imediato ao navegar para uma página (só os dados que ela precisa)
 *  • Polling leve a cada POLL_MS (60s) para detectar mudanças externas
 *  • Comparação por hash antes de setar state → zero re-renders desnecessários
 *  • Pausa ao ir para background, retoma com sync imediata ao voltar
 *  • Bug de toast de cargo CORRIGIDO: ref é semeada com o valor real do login
 *
 * Página → dados buscados ao navegar:
 *   overview      → stats + activity + tasks
 *   inbox         → messages + stats
 *   todo          → tasks + stats
 *   notifications → notifications
 *   team / hiring / pulse / management → team
 *   *             → stats (sempre, é leve)
 */

import { useEffect, useRef, useCallback } from "react";
import {
  fetchCurrentUser,
  fetchStats,
  fetchMessages,
  fetchNotifications,
  fetchTeam,
  fetchTasks,
  fetchActivity,
  fetchTasksChart,
  fetchMessagesChart,
  type User,
  type Stats,
  type Message,
  type Notification,
  type TeamMember,
  type Task,
  type Activity,
  type TaskChartDay,
  type MessageChartDay,
  TokenStore,
} from "./api";

// ─── Configuração ─────────────────────────────────────────────────────────────
const POLL_MS = 8_000; // polling de fundo: 8s (sincronização rápida)

// ─── Tipos ────────────────────────────────────────────────────────────────────
type RoleName =
  | "owner" | "admin" | "manager" | "tech_lead"
  | "hr" | "recruiter" | "finance" | "legal"
  | "senior_dev" | "senior_designer" | "senior_pm"
  | "team_lead" | "devops" | "data_analyst" | "qa_engineer"
  | "employee" | "junior_dev" | "junior_designer" | "junior_pm"
  | "intern" | "pending";

type Role = "admin" | "employee";

type Page =
  | "overview" | "inbox" | "todo" | "notifications" | "calendar"
  | "team" | "projects" | "okr" | "reports" | "announcements"
  | "settings" | "finances" | "hiring" | "pulse" | "management" | "feedback";

type DataGroup = "user" | "stats" | "messages" | "notifications" | "team" | "tasks" | "activity" | "taskChart" | "messageChart";

// O que cada página precisa carregar ao ser navegada
const PAGE_NEEDS: Record<Page, DataGroup[]> = {
  overview:      ["stats", "tasks", "activity", "taskChart", "messageChart"],
  inbox:         ["messages", "stats", "messageChart"],
  todo:          ["tasks", "stats", "taskChart"],
  notifications: ["notifications"],
  calendar:      ["stats"],
  team:          ["team"],
  projects:      ["stats"],
  okr:           ["stats"],
  reports:       ["stats"],
  announcements: ["stats"],
  settings:      [],
  finances:      ["stats"],
  hiring:        ["team"],
  pulse:         ["team", "stats"],
  management:    ["team"],
  feedback:      [],
};

export interface UseAutoSyncOptions {
  enabled:  boolean;
  page:     Page;

  setUser:           React.Dispatch<React.SetStateAction<User | null>>;
  setStats:          React.Dispatch<React.SetStateAction<Stats | null>>;
  setMessages:       React.Dispatch<React.SetStateAction<Message[]>>;
  setNotifications:  React.Dispatch<React.SetStateAction<Notification[]>>;
  setTeam:           React.Dispatch<React.SetStateAction<TeamMember[]>>;
  setTasks:          React.Dispatch<React.SetStateAction<Task[]>>;
  setActivity:       React.Dispatch<React.SetStateAction<Activity[]>>;
  setTaskChart:      React.Dispatch<React.SetStateAction<TaskChartDay[]>>;
  setMessageChart:   React.Dispatch<React.SetStateAction<MessageChartDay[]>>;

  setRoleName: React.Dispatch<React.SetStateAction<RoleName>>;
  setRole:     React.Dispatch<React.SetStateAction<Role>>;

  ROLE_META: Record<string, unknown>;

  /**
   * Cargo real do usuário no momento do login.
   * Semeado no ref para que o primeiro syncUser não dispare toast falso.
   */
  initialRoleName: RoleName;

  onRoleChange?: (prev: RoleName, next: RoleName) => void;
}

// ─── Utilitário: hash rápido para comparação ─────────────────────────────────
function quickHash(v: unknown): string {
  const s = JSON.stringify(v) ?? "";
  let h = 0;
  const max = Math.min(s.length, 4000);
  for (let i = 0; i < max; i++) {
    h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  }
  return String(h);
}

/** Só chama o setter se o valor realmente mudou */
function setIfChanged<T>(
  setter: React.Dispatch<React.SetStateAction<T | null>> | React.Dispatch<React.SetStateAction<T>>,
  next: T,
  hashRef: React.MutableRefObject<string>,
) {
  const h = quickHash(next);
  if (h === hashRef.current) return;
  hashRef.current = h;
  (setter as React.Dispatch<React.SetStateAction<T>>)(next);
}

// ─── Hook principal ───────────────────────────────────────────────────────────
export function useAutoSync({
  enabled,
  page,
  setUser, setStats, setMessages, setNotifications,
  setTeam, setTasks, setActivity,
  setTaskChart, setMessageChart,
  setRoleName, setRole,
  ROLE_META,
  initialRoleName,
  onRoleChange,
}: UseAutoSyncOptions) {

  // Hashes para detecção de mudança (não causam re-render)
  const hashStats       = useRef("");
  const hashMsgs        = useRef("");
  const hashNotifs      = useRef("");
  const hashTeam        = useRef("");
  const hashTasks       = useRef("");
  const hashActivity    = useRef("");
  const hashTaskChart   = useRef("");
  const hashMsgChart    = useRef("");

  // Ref do cargo atual — semeada com o valor REAL do login para evitar toast falso
  const roleNameRef = useRef<RoleName>(initialRoleName);
  useEffect(() => { roleNameRef.current = initialRoleName; }, [initialRoleName]);

  // ── Derivar role a partir do User ─────────────────────────────────────────
  const deriveRole = useCallback((u: User): { rn: RoleName; role: Role } => {
    const raw = (u.roleName ?? "employee").toString().toLowerCase().replace(/[\s-]/g, "_");
    const valid = Object.keys(ROLE_META);
    const rn = (valid.includes(raw) ? raw : "employee") as RoleName;
    const adminRoles = ["owner","admin","manager","tech_lead","hr","recruiter","finance","legal"];
    return { rn, role: adminRoles.includes(rn) ? "admin" : "employee" };
  }, [ROLE_META]);

  // ── Fetchers individuais ──────────────────────────────────────────────────

  const syncUser = useCallback(async () => {
    if (!TokenStore.isLoggedIn()) return;
    const u = await fetchCurrentUser();
    if (!u) return;
    setUser(prev => (prev && JSON.stringify(prev) === JSON.stringify(u) ? prev : u));
    const { rn, role } = deriveRole(u);
    if (rn !== roleNameRef.current) {
      onRoleChange?.(roleNameRef.current, rn);
      roleNameRef.current = rn;
      setRoleName(rn);
      setRole(role);
    }
  }, [deriveRole, onRoleChange, setRole, setRoleName, setUser]);

  const syncStats = useCallback(async () => {
    if (!TokenStore.isLoggedIn()) return;
    const s = await fetchStats();
    if (s) setIfChanged(setStats, s, hashStats);
  }, [setStats]);

  const syncMessages = useCallback(async () => {
    if (!TokenStore.isLoggedIn()) return;
    const m = await fetchMessages();
    if (m) setIfChanged(setMessages, m, hashMsgs);
  }, [setMessages]);

  const syncNotifications = useCallback(async () => {
    if (!TokenStore.isLoggedIn()) return;
    const n = await fetchNotifications();
    if (n) setIfChanged(setNotifications, n, hashNotifs);
  }, [setNotifications]);

  const syncTeam = useCallback(async () => {
    if (!TokenStore.isLoggedIn()) return;
    const t = await fetchTeam();
    if (t) setIfChanged(setTeam, t, hashTeam);
  }, [setTeam]);

  const syncTasks = useCallback(async () => {
    if (!TokenStore.isLoggedIn()) return;
    const t = await fetchTasks();
    if (t) setIfChanged(setTasks, t, hashTasks);
  }, [setTasks]);

  const syncActivity = useCallback(async () => {
    if (!TokenStore.isLoggedIn()) return;
    const a = await fetchActivity();
    if (a) setIfChanged(setActivity, a, hashActivity);
  }, [setActivity]);

  const syncTaskChart = useCallback(async () => {
    if (!TokenStore.isLoggedIn()) return;
    const c = await fetchTasksChart();
    if (c) setIfChanged(setTaskChart, c, hashTaskChart);
  }, [setTaskChart]);

  const syncMessageChart = useCallback(async () => {
    if (!TokenStore.isLoggedIn()) return;
    const c = await fetchMessagesChart();
    if (c) setIfChanged(setMessageChart, c, hashMsgChart);
  }, [setMessageChart]);

  // Mapa grupo → função
  const groupFnRef = useRef<Record<DataGroup, () => Promise<void>>>({
    user:          syncUser,
    stats:         syncStats,
    messages:      syncMessages,
    notifications: syncNotifications,
    team:          syncTeam,
    tasks:         syncTasks,
    activity:      syncActivity,
    taskChart:     syncTaskChart,
    messageChart:  syncMessageChart,
  });
  // Atualiza as funções no ref quando elas mudam (sem precisar de dependências extras)
  useEffect(() => {
    groupFnRef.current = {
      user: syncUser, stats: syncStats, messages: syncMessages,
      notifications: syncNotifications, team: syncTeam,
      tasks: syncTasks, activity: syncActivity,
      taskChart: syncTaskChart, messageChart: syncMessageChart,
    };
  }, [syncUser, syncStats, syncMessages, syncNotifications, syncTeam, syncTasks, syncActivity, syncTaskChart, syncMessageChart]);

  const syncGroups = useCallback(async (groups: DataGroup[]) => {
    if (!TokenStore.isLoggedIn()) return;
    await Promise.allSettled(groups.map(g => groupFnRef.current[g]()));
  }, []);

  // ── Efeito 1: Fetch ao navegar ────────────────────────────────────────────
  const prevPageRef = useRef<Page | null>(null);

  useEffect(() => {
    if (!enabled) return;
    // Não re-busca se ficou na mesma página
    if (prevPageRef.current === page) return;
    prevPageRef.current = page;

    const needs = PAGE_NEEDS[page] ?? [];
    if (needs.length === 0) return;

    syncGroups(needs);
  }, [enabled, page, syncGroups]);

  // ── Efeito 2: Polling de fundo (60s) ─────────────────────────────────────
  useEffect(() => {
    if (!enabled) return;

    let timer = 0;
    let paused = false;

    const poll = () => {
      // user sempre — cargo pode mudar externamente
      syncUser();
      // Dados da página atual
      const needs = PAGE_NEEDS[page] ?? [];
      if (needs.length > 0) syncGroups(needs);
    };

    const startPolling = () => { timer = window.setInterval(poll, POLL_MS); };
    const stopPolling  = () => { clearInterval(timer); };

    const handleVisibility = () => {
      if (document.hidden) {
        if (!paused) { stopPolling(); paused = true; }
      } else {
        if (paused) {
          paused = false;
          poll();         // sync imediata ao retornar ao foco
          startPolling();
        }
      }
    };

    startPolling();
    document.addEventListener("visibilitychange", handleVisibility);
    return () => { stopPolling(); document.removeEventListener("visibilitychange", handleVisibility); };
  }, [enabled, page, syncUser, syncGroups]);

  // ── API pública ───────────────────────────────────────────────────────────
  return {
    /** Força refresh de grupos específicos (use após criar/atualizar dados) */
    refresh: useCallback((groups: DataGroup[]) => syncGroups(groups), [syncGroups]),
    /** Refresh total — use com parcimônia */
    refreshAll: useCallback(() => syncGroups(["user","stats","messages","notifications","team","tasks","activity","taskChart","messageChart"]), [syncGroups]),
  };
}