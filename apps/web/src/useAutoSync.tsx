/**
 * useAutoSync.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * Sincronização do app — por evento, com poll como saída de emergência.
 *
 * Estratégia (ADR 0016):
 *  • Fetch imediato ao navegar para uma página (só os dados que ela precisa)
 *  • Stream de eventos da API (`/events`) invalidando **só** os grupos afetados
 *  • Grupo que não está na tela fica "sujo" e é buscado na próxima navegação
 *  • Sem stream: poll de 60 s. Com stream: um poll de segurança de 5 min
 *  • Reconexão ressincroniza a página: evento perdido não deixa dado velho
 *  • Pausa ao ir para background, retoma com sync imediata ao voltar
 *
 * Antes disto era um poll de 8 s puxando a lista inteira de cada grupo: 13,5
 * requisições por minuto por cliente (auditoria P8), com o `quickHash` olhando
 * só os primeiros 4.000 caracteres do JSON (auditoria A3).
 *
 * Página → dados buscados ao navegar:
 *   overview      → stats + activity + tasks
 *   inbox         → stats + inbox
 *   todo          → tasks + stats
 *   notifications → notifications
 *   team / hiring / pulse / management → team
 *   *             → stats (sempre, é leve)
 */

import { useEffect, useRef, useCallback, useState } from "react";
import { gruposDoEvento, type GrupoDeDados } from "./lib/eventos-grupos";
import { abrirEventos } from "./platform/eventos";
import {
  fetchCurrentUser,
  fetchStats,
  fetchNotifications,
  fetchTeam,
  fetchTasks,
  fetchActivity,
  fetchOKRs,
  fetchAnnouncements,
  type User,
  type Stats,
  type Notification,
  type TeamMember,
  type Task,
  type Activity,
  type OKR,
  type Announcement,
  TokenStore,
} from "./api";

// ─── Configuração ─────────────────────────────────────────────────────────────
/** Sem stream de pé, o poll é a saída de emergência — 60 s, não os 8 s de antes. */
const POLL_DE_FALLBACK_MS = 60_000;

/** Com o stream de pé, um poll raro limita a defasagem se um evento se perder. */
const POLL_DE_SEGURANCA_MS = 5 * 60_000;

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

type DataGroup = GrupoDeDados;

// O que cada página precisa carregar ao ser navegada
const PAGE_NEEDS: Record<Page, DataGroup[]> = {
  overview:      ["stats", "tasks", "activity"],
  inbox:         ["stats", "inbox"],
  todo:          ["tasks", "stats"],
  notifications: ["notifications"],
  calendar:      ["stats"],
  team:          ["team"],
  projects:      ["stats"],
  okr:           ["okrs", "stats"],
  reports:       ["stats"],
  announcements: ["announcements", "stats"],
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
  setNotifications:  React.Dispatch<React.SetStateAction<Notification[]>>;
  setTeam:           React.Dispatch<React.SetStateAction<TeamMember[]>>;
  setTasks:          React.Dispatch<React.SetStateAction<Task[]>>;
  setOkrs:           React.Dispatch<React.SetStateAction<OKR[]>>;
  setAnnouncements:  React.Dispatch<React.SetStateAction<Announcement[]>>;
  setActivity:       React.Dispatch<React.SetStateAction<Activity[]>>;
  /**
   * Busca a lista da caixa. Mora fora do hook porque a falha dela alimenta o
   * aviso de fundo da casca (#169), que é do App (#1206).
   */
  buscarInbox:       () => Promise<void>;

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

// ─── Revisão: "isto mudou?" sem hashear a lista inteira ─────────────────────
/**
 * A marca de revisão de um grupo: `id` + `updatedAt` de cada item.
 *
 * Substitui o `quickHash`, que só olhava os primeiros 4.000 caracteres do JSON
 * (auditoria A3): mudança no fim da lista dava o mesmo hash e a tela ficava
 * velha em silêncio. Aqui a comparação é sobre dois campos por item, e o custo
 * é do tamanho da lista, não do tamanho do JSON.
 */
function revisao(v: unknown): string {
  if (Array.isArray(v)) {
    return v
      .map((item) => {
        const o = item as { id?: string; updatedAt?: string };
        return `${o.id ?? ""}:${o.updatedAt ?? ""}`;
      })
      .join("|");
  }
  return JSON.stringify(v);
}

/** Só chama o setter se o valor realmente mudou */
function setIfChanged<T>(
  setter: React.Dispatch<React.SetStateAction<T | null>> | React.Dispatch<React.SetStateAction<T>>,
  next: T,
  hashRef: React.MutableRefObject<string>,
) {
  const h = revisao(next);
  if (h === hashRef.current) return;
  hashRef.current = h;
  (setter as React.Dispatch<React.SetStateAction<T>>)(next);
}

// ─── Hook principal ───────────────────────────────────────────────────────────
export function useAutoSync({
  enabled,
  page,
  setUser, setStats, setNotifications,
  setTeam, setTasks, setActivity,
  setOkrs, setAnnouncements,
  buscarInbox,
  setRoleName, setRole,
  ROLE_META,
  initialRoleName,
  onRoleChange,
}: UseAutoSyncOptions) {

  // Revisões para detecção de mudança (não causam re-render)
  const hashStats       = useRef("");
  const hashNotifs      = useRef("");
  const hashTeam        = useRef("");
  const hashTasks       = useRef("");
  const hashActivity    = useRef("");
  const hashOkrs        = useRef("");
  const hashAnnouncements = useRef("");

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

  const syncOkrs = useCallback(async () => {
    if (!TokenStore.isLoggedIn()) return;
    const o = await fetchOKRs();
    // A tela fala a forma antiga; o cast morre junto com ela (#43).
    if (o) setIfChanged(setOkrs, o as unknown as OKR[], hashOkrs);
  }, [setOkrs]);

  const syncAnnouncements = useCallback(async () => {
    if (!TokenStore.isLoggedIn()) return;
    const a = await fetchAnnouncements();
    if (a) setIfChanged(setAnnouncements, a as unknown as Announcement[], hashAnnouncements);
  }, [setAnnouncements]);

  // Mapa grupo → função
  const syncInbox = useCallback(async () => {
    if (!TokenStore.isLoggedIn()) return;
    await buscarInbox();
  }, [buscarInbox]);

  const groupFnRef = useRef<Record<DataGroup, () => Promise<void>>>({
    user:          syncUser,
    stats:         syncStats,
    notifications: syncNotifications,
    team:          syncTeam,
    tasks:         syncTasks,
    activity:      syncActivity,
    okrs:          syncOkrs,
    announcements: syncAnnouncements,
    inbox:         syncInbox,
  });
  // Atualiza as funções no ref quando elas mudam (sem precisar de dependências extras)
  useEffect(() => {
    groupFnRef.current = {
      user: syncUser, stats: syncStats,
      notifications: syncNotifications, team: syncTeam,
      tasks: syncTasks, activity: syncActivity,
      okrs: syncOkrs, announcements: syncAnnouncements,
      inbox: syncInbox,
    };
  }, [syncUser, syncStats, syncNotifications, syncTeam, syncTasks, syncActivity, syncOkrs, syncAnnouncements, syncInbox]);

  const syncGroups = useCallback(async (groups: DataGroup[]) => {
    if (!TokenStore.isLoggedIn()) return;
    await Promise.allSettled(groups.map(g => groupFnRef.current[g]()));
  }, []);

  // ── Página atual, para o evento saber o que a tela mostra ────────────────
  const pageRef = useRef<Page>(page);
  useEffect(() => { pageRef.current = page; }, [page]);

  /** Grupos que mudaram fora da tela aberta: buscados na próxima navegação. */
  const sujos = useRef<Set<DataGroup>>(new Set());

  /** O stream está de pé? Decide entre viver de evento e viver de poll. */
  const [conectado, setConectado] = useState(false);

  // ── Efeito 1: Fetch ao navegar ────────────────────────────────────────────
  const prevPageRef = useRef<Page | null>(null);

  useEffect(() => {
    if (!enabled) return;
    // Não re-busca se ficou na mesma página
    if (prevPageRef.current === page) return;
    prevPageRef.current = page;

    const needs = PAGE_NEEDS[page] ?? [];
    if (needs.length === 0) return;

    // A navegação já busca o que precisa: o que estava sujo deixa de estar.
    for (const grupo of needs) sujos.current.delete(grupo);
    syncGroups(needs);
  }, [enabled, page, syncGroups]);

  // ── Efeito 2: Stream de eventos ───────────────────────────────────────────
  useEffect(() => {
    if (!enabled) return;

    const stream = abrirEventos({
      onEvento: (evento) => {
        const grupos = gruposDoEvento(evento.tipo);
        if (grupos.length === 0) return;

        const needs = PAGE_NEEDS[pageRef.current] ?? [];
        const agora = grupos.filter((grupo) => needs.includes(grupo));
        for (const grupo of grupos) {
          if (!agora.includes(grupo)) sujos.current.add(grupo);
        }

        // Só o que a tela mostra: baixar o resto agora seria o poll de antes.
        if (agora.length > 0) void syncGroups(agora);
      },
      onEstado: (estado) => {
        setConectado(estado === "conectado");
        // (Re)conexão ressincroniza a página: evento perdido não deixa dado velho.
        if (estado === "conectado") void syncGroups(PAGE_NEEDS[pageRef.current] ?? []);
      },
    });

    return () => stream.fechar();
  }, [enabled, syncGroups]);

  // ── Efeito 3: Poll de emergência (ou de segurança) ────────────────────────
  useEffect(() => {
    if (!enabled) return;

    const intervalo = conectado ? POLL_DE_SEGURANCA_MS : POLL_DE_FALLBACK_MS;
    let timer = 0;
    let paused = false;

    const poll = () => {
      // user sempre — cargo pode mudar externamente
      syncUser();
      // Dados da página atual
      const needs = PAGE_NEEDS[pageRef.current] ?? [];
      if (needs.length > 0) syncGroups(needs);
    };

    const startPolling = () => { timer = window.setInterval(poll, intervalo); };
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
  }, [enabled, conectado, syncUser, syncGroups]);

  // ── API pública ───────────────────────────────────────────────────────────
  return {
    /** Força refresh de grupos específicos (use após criar/atualizar dados) */
    refresh: useCallback((groups: DataGroup[]) => syncGroups(groups), [syncGroups]),
    /** Refresh total — use com parcimônia */
    refreshAll: useCallback(() => syncGroups(["user","stats","notifications","team","tasks","activity"]), [syncGroups]),
    /** O stream está de pé? A faixa de aviso usa isto. */
    conectado,
  };
}
