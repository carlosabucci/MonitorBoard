/**
 * permissions.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Sistema de permissões por página — controla quais abas cada cargo pode ver.
 *
 * Como funciona:
 *  • PAGE_ACCESS define quais RoleName podem acessar cada página.
 *  • canAccessPage(roleName, page) → booleano
 *  • getAccessiblePages(roleName) → lista de páginas permitidas
 *  • filterNavLinks(links, roleName) → filtra links de navegação
 *
 * Regra geral:
 *  • owner / admin    → acesso total
 *  • manager          → Equipe, Projetos, OKR, Relatórios, Pulse, Comunicados
 *  • finance          → Financeiro, Relatórios
 *  • hr               → Equipe, Pulse, Comunicados
 *  • recruiter        → Recrutamento (hiring), Convites (management)
 *  • tech_lead        → Projetos, OKR, Equipe
 *  • legal            → Relatórios
 *  • data_analyst     → Relatórios, Financeiro (somente leitura via permissão)
 *  • senior_pm        → Projetos, OKR, Pulse
 *  • team_lead        → Equipe, Projetos, Pulse
 *  • devops           → Projetos
 *  • Todos os outros  → apenas páginas básicas (overview, inbox, todo, etc.)
 *
 * Páginas básicas (acessíveis por todos os cargos autenticados):
 *   overview, inbox, todo, notifications, calendar, settings
 */

export type RoleName =
  | "owner" | "admin" | "manager" | "tech_lead"
  | "hr" | "recruiter" | "finance" | "legal"
  | "senior_dev" | "senior_designer" | "senior_pm"
  | "team_lead" | "devops" | "data_analyst" | "qa_engineer"
  | "employee" | "junior_dev" | "junior_designer" | "junior_pm"
  | "intern" | "pending";

export type Page =
  | "overview" | "inbox" | "todo" | "notifications" | "calendar"
  | "team" | "projects" | "okr" | "reports" | "announcements"
  | "settings" | "finances" | "hiring" | "pulse" | "management"
  | "feedback";

// ─── Páginas acessíveis por todos os usuários autenticados ────────────────────
const BASE_PAGES: Page[] = [
  "overview", "inbox", "todo", "notifications", "calendar", "settings",
];

// ─── Mapa de acesso por cargo ─────────────────────────────────────────────────
// "*" significa acesso total (todas as páginas)
const ROLE_PAGE_ACCESS: Record<RoleName, Page[] | ["*"]> = {
  // ── Acesso total ──────────────────────────────────────────────────────────
  owner:   ["*"],
  admin:   ["*"],

  // ── Liderança geral ───────────────────────────────────────────────────────
  manager: [
    ...BASE_PAGES,
    "team", "projects", "okr", "reports", "pulse", "announcements",
  ],

  // ── Tecnologia ────────────────────────────────────────────────────────────
  tech_lead: [
    ...BASE_PAGES,
    "team", "projects", "okr",
  ],
  senior_dev: [
    ...BASE_PAGES,
    "projects",
  ],
  junior_dev: BASE_PAGES,
  devops: [
    ...BASE_PAGES,
    "projects", "reports",
  ],

  // ── Design ────────────────────────────────────────────────────────────────
  senior_designer: [
    ...BASE_PAGES,
    "projects",
  ],
  junior_designer: BASE_PAGES,

  // ── Produto ───────────────────────────────────────────────────────────────
  senior_pm: [
    ...BASE_PAGES,
    "projects", "okr", "pulse", "reports",
  ],
  junior_pm: [
    ...BASE_PAGES,
    "projects",
  ],

  // ── QA ────────────────────────────────────────────────────────────────────
  qa_engineer: [
    ...BASE_PAGES,
    "projects",
  ],

  // ── Liderança de time ─────────────────────────────────────────────────────
  team_lead: [
    ...BASE_PAGES,
    "team", "projects", "pulse",
  ],

  // ── RH / Pessoas ─────────────────────────────────────────────────────────
  hr: [
    ...BASE_PAGES,
    "team", "pulse", "announcements", "management"
  ],

  // ── Recrutamento ─────────────────────────────────────────────────────────
  recruiter: [
    ...BASE_PAGES,
    "hiring", "management", "team",
  ],

  // ── Financeiro ────────────────────────────────────────────────────────────
  finance: [
    ...BASE_PAGES,
    "finances", "reports",
  ],

  // ── Jurídico ─────────────────────────────────────────────────────────────
  legal: [
    ...BASE_PAGES,
    "reports",
  ],

  // ── Dados ─────────────────────────────────────────────────────────────────
  data_analyst: [
    ...BASE_PAGES,
    "reports", "finances",
  ],

  // ── Cargos básicos ────────────────────────────────────────────────────────
  employee: BASE_PAGES,
  intern:   BASE_PAGES,

  // ── Aguardando cargo — sem acesso a nenhuma página (tela própria de bloqueio) ─
  pending: [],
};

// ─── Funções utilitárias ──────────────────────────────────────────────────────

/**
 * Verifica se um cargo pode acessar uma página específica.
 */
export function canAccessPage(roleName: RoleName, page: Page): boolean {
  const access = ROLE_PAGE_ACCESS[roleName] ?? BASE_PAGES;
  if (access[0] === "*") return true;
  return (access as Page[]).includes(page);
}

/**
 * Retorna todas as páginas que um cargo pode acessar.
 */
export function getAccessiblePages(roleName: RoleName): Page[] {
  const access = ROLE_PAGE_ACCESS[roleName] ?? BASE_PAGES;
  if (access[0] === "*") {
    // Todas as páginas existentes
    return [
      "overview", "inbox", "todo", "notifications", "calendar",
      "team", "projects", "okr", "reports", "announcements",
      "settings", "finances", "hiring", "pulse", "management", "feedback",
    ];
  }
  return access as Page[];
}

/**
 * Filtra uma lista de links de navegação pelo que o cargo pode ver.
 * Aceita qualquer array de objetos que tenham a propriedade `page`.
 */
export function filterNavLinks<T extends { page: Page }>(
  links: T[],
  roleName: RoleName,
): T[] {
  return links.filter(l => canAccessPage(roleName, l.page));
}

/**
 * Retorna a primeira página acessível dado um cargo.
 * Útil para redirecionar o usuário se ele tentar acessar uma página proibida.
 */
export function getDefaultPage(_roleName: RoleName): Page {
  return "overview";
}

/**
 * Garante que a página atual é acessível pelo cargo.
 * Se não for, retorna a página padrão do cargo.
 */
export function guardPage(roleName: RoleName, currentPage: Page): Page {
  if (canAccessPage(roleName, currentPage)) return currentPage;
  return getDefaultPage(roleName);
}