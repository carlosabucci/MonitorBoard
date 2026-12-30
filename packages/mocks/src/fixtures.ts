/**
 * Dados de demonstração do MonitorBoard.
 *
 * São os mesmos nomes, cargos e números que aparecem no mockup aprovado: serve
 * para desenvolver e revisar tela sem depender da API, e para o print sair com
 * conteúdo de verdade em vez de "Lorem ipsum".
 *
 * Regra: nada aqui chama a API. São objetos puros; quem monta resposta é o
 * `handlers.ts`.
 */

const hoje = "2026-12-28";

/** Instantes relativos ao dia em que a demonstração roda. */
const agora = new Date();
const minutosAtras = (m: number) => new Date(agora.getTime() - m * 60_000).toISOString();
const ontemAs = (h: number) => {
  const d = new Date(agora);
  d.setDate(d.getDate() - 1);
  d.setHours(h, 0, 0, 0);
  return d.toISOString();
};

/** E-mail de demonstração de uma pessoa, a partir do primeiro nome. */
const emailDemo = (nome: string) => `${nome.split(" ")[0].toLowerCase()}@inserth.com`;

export const usuarioDemo = {
  id: "u-001",
  name: "Ana Ribeiro",
  email: "ana@inserth.com",
  initials: "AR",
  dept: "Produto",
  role: "admin" as const,
  roleName: "owner",
  avatarGradient: "linear-gradient(135deg, #6d5efc, #b18cff)",
  avatarUrl: null,
  twoFactorEnabled: false,
  emailVerified: true,
  lastLoginAt: `${hoje}T09:12:00.000Z`,
  createdAt: "2025-03-02T12:00:00.000Z",
};

const membrosBase = [
  { id: "u-001", name: "Ana Ribeiro", initials: "AR", role: "Product Designer", roleBg: "#efe9ff", roleColor: "#5b3df5", dept: "Design", acesso: "admin", ultimoLogin: "hoje 09:02", status: "online" as const, avatarGradient: "linear-gradient(135deg,#6d5efc,#b18cff)" },
  { id: "u-002", name: "Diego Prado", initials: "DP", role: "Dev sênior", roleBg: "#e7f8ef", roleColor: "#0a7d4f", dept: "Engenharia", acesso: "admin", ultimoLogin: "hoje 08:41", status: "online" as const, avatarGradient: "linear-gradient(135deg,#11998e,#38ef7d)" },
  { id: "u-003", name: "Carla Nunes", initials: "CN", role: "Analista financeiro", roleBg: "#ffe9f2", roleColor: "#c11574", dept: "Financeiro", acesso: "financeiro", ultimoLogin: "ontem", status: "online" as const, avatarGradient: "linear-gradient(135deg,#f857a6,#ff5858)" },
  { id: "u-004", name: "Marina Alves", initials: "MA", role: "Product Manager", roleBg: "#e6f4ff", roleColor: "#0b62d6", dept: "Produto", acesso: "manager", ultimoLogin: "hoje 07:55", status: "online" as const, avatarGradient: "linear-gradient(135deg,#2f80ed,#56ccf2)" },
  { id: "u-005", name: "Bruno Salles", initials: "BS", role: "Dev pleno", roleBg: "#eef0ff", roleColor: "#3b3bd6", dept: "Engenharia", acesso: "membro", ultimoLogin: "ontem", status: "online" as const, avatarGradient: "linear-gradient(135deg,#4b6cb7,#182848)" },
  { id: "u-006", name: "Rafael Lima", initials: "RL", role: "Tech lead", roleBg: "#fff4e5", roleColor: "#b25e09", dept: "Engenharia", acesso: "manager", ultimoLogin: "ontem", status: "away" as const, avatarGradient: "linear-gradient(135deg,#f2994a,#f2c94c)" },
  { id: "u-007", name: "Luiza Ferraz", initials: "LF", role: "Suporte", roleBg: "#fdeaf1", roleColor: "#a0104f", dept: "Operações", acesso: "membro", ultimoLogin: "3 dias", status: "offline" as const, avatarGradient: "linear-gradient(135deg,#ee9ca7,#ffdde1)" },
  { id: "u-008", name: "Pedro Mota", initials: "PM", role: "Dev pleno", roleBg: "#eef0ff", roleColor: "#3b3bd6", dept: "Engenharia", acesso: "admin", ultimoLogin: "ontem", status: "online" as const, avatarGradient: "linear-gradient(135deg,#4b6cb7,#182848)" },
  { id: "u-009", name: "Sofia Barros", initials: "SB", role: "Designer", roleBg: "#ffe9f2", roleColor: "#c11574", dept: "Design", acesso: "membro", ultimoLogin: "ontem", status: "online" as const, avatarGradient: "linear-gradient(135deg,#f857a6,#ff5858)" },
  { id: "u-010", name: "Tiago Ramos", initials: "TR", role: "Backend", roleBg: "#e7f8ef", roleColor: "#0a7d4f", dept: "Engenharia", acesso: "membro", ultimoLogin: "2 dias", status: "away" as const, avatarGradient: "linear-gradient(135deg,#11998e,#38ef7d)" },
  { id: "u-011", name: "Nina Castro", initials: "NC", role: "Product Manager", roleBg: "#e6f4ff", roleColor: "#0b62d6", dept: "Produto", acesso: "manager", ultimoLogin: "hoje 08:10", status: "online" as const, avatarGradient: "linear-gradient(135deg,#2f80ed,#56ccf2)" },
  { id: "u-012", name: "Otávio Lima", initials: "OL", role: "Suporte", roleBg: "#fff4e5", roleColor: "#b25e09", dept: "Operações", acesso: "membro", ultimoLogin: "3 dias", status: "offline" as const, avatarGradient: "linear-gradient(135deg,#f2994a,#f2c94c)" },
  { id: "u-013", name: "Helena Reis", initials: "HR", role: "People", roleBg: "#efe9ff", roleColor: "#5b3df5", dept: "Pessoas", acesso: "manager", ultimoLogin: "ontem", status: "online" as const, avatarGradient: "linear-gradient(135deg,#6d5efc,#b18cff)" },
  { id: "u-014", name: "Caio Freitas", initials: "CF", role: "QA", roleBg: "#fdeaf1", roleColor: "#a0104f", dept: "Engenharia", acesso: "membro", ultimoLogin: "hoje 09:40", status: "online" as const, avatarGradient: "linear-gradient(135deg,#ee9ca7,#ffdde1)" },
  { id: "u-015", name: "Beatriz Alves", initials: "BA", role: "Analista financeiro", roleBg: "#ffe9f2", roleColor: "#c11574", dept: "Financeiro", acesso: "financeiro", ultimoLogin: "ontem", status: "online" as const, avatarGradient: "linear-gradient(135deg,#f857a6,#ff5858)" },
  { id: "u-016", name: "Murilo Pinto", initials: "MP", role: "Frontend", roleBg: "#eef0ff", roleColor: "#3b3bd6", dept: "Engenharia", acesso: "admin", ultimoLogin: "hoje 08:05", status: "online" as const, avatarGradient: "linear-gradient(135deg,#4b6cb7,#182848)" },
  { id: "u-017", name: "Lara Nogueira", initials: "LN", role: "Designer", roleBg: "#ffe9f2", roleColor: "#c11574", dept: "Design", acesso: "membro", ultimoLogin: "4 dias", status: "offline" as const, avatarGradient: "linear-gradient(135deg,#f857a6,#ff5858)" },
  { id: "u-018", name: "Vitor Hugo", initials: "VH", role: "Backend", roleBg: "#e7f8ef", roleColor: "#0a7d4f", dept: "Engenharia", acesso: "membro", ultimoLogin: "ontem", status: "away" as const, avatarGradient: "linear-gradient(135deg,#11998e,#38ef7d)" },
  { id: "u-019", name: "Aline Duarte", initials: "AD", role: "Product Manager", roleBg: "#e6f4ff", roleColor: "#0b62d6", dept: "Produto", acesso: "membro", ultimoLogin: "2 dias", status: "online" as const, avatarGradient: "linear-gradient(135deg,#2f80ed,#56ccf2)" },
  { id: "u-020", name: "Renan Costa", initials: "RC", role: "Suporte", roleBg: "#fff4e5", roleColor: "#b25e09", dept: "Operações", acesso: "membro", ultimoLogin: "5 dias", status: "offline" as const, avatarGradient: "linear-gradient(135deg,#f2994a,#f2c94c)" },
  { id: "u-021", name: "Iara Mendes", initials: "IM", role: "People", roleBg: "#efe9ff", roleColor: "#5b3df5", dept: "Pessoas", acesso: "membro", ultimoLogin: "ontem", status: "online" as const, avatarGradient: "linear-gradient(135deg,#6d5efc,#b18cff)" },
];

/**
 * A equipe como a API devolve, mais o que a página da pessoa mostra: e-mail e
 * data de entrada em todas, e horas da semana e carga na Ana — os dois números
 * que a referência do `detalhe.html` traz e que a API ainda não calcula.
 */
export const membros = membrosBase.map((m) => ({
  ...m,
  email: emailDemo(m.name),
  createdAt: "2025-03-02T12:00:00.000Z",
  ...(m.id === "u-001" ? { horasSemana: 32, carga: 88 } : {}),
}));

export const stats = {
  inbox: 12, inboxUnread: 4, todo: 18, todoPending: 7,
  notifications: 5, onlineNow: 5, onlineTotal: 8, meetings: 3,
  teamOnline: 5, openProjects: 6,
};

export type TarefaFixture = {
  id: string;
  title: string;
  tag: string;
  tagClass: string;
  date: string;
  assigneeInitials: string;
  assigneeColor: string;
  done: boolean;
  priority: "low" | "medium" | "high" | "urgent";
  status: "todo" | "in_progress" | "review" | "done" | "cancelled";
  dueDate: string | null;
  projectId: string | null;
  projectName: string | null;
  assigneeName: string;
};

export const tarefas: TarefaFixture[] = [
  { id: "t-001", title: "Fechar contrato com a Vitta", tag: "Vendas", tagClass: "tag-vendas", date: "Hoje", assigneeInitials: "BS", assigneeColor: "#2f80ed", done: false, priority: "high", status: "in_progress", dueDate: "2026-12-29", projectId: "p-001", projectName: "Expansão Sul", assigneeName: "Bruno Salles" },
  { id: "t-002", title: "Revisar proposta do plano anual", tag: "Financeiro", tagClass: "tag-fin", date: "Amanhã", assigneeInitials: "HA", assigneeColor: "#43cea2", done: false, priority: "medium", status: "todo", dueDate: "2026-12-30", projectId: "p-002", projectName: "Plano 2027", assigneeName: "Hugo Alves" },
  { id: "t-003", title: "Publicar release 3.2", tag: "Engenharia", tagClass: "tag-eng", date: "Hoje", assigneeInitials: "DM", assigneeColor: "#11998e", done: false, priority: "urgent", status: "review", dueDate: "2026-12-28", projectId: "p-003", projectName: "Plataforma", assigneeName: "Diego Matos" },
  { id: "t-004", title: "Onboarding da nova QA", tag: "Pessoas", tagClass: "tag-pes", date: "26 dez", assigneeInitials: "EP", assigneeColor: "#f2994a", done: true, priority: "low", status: "done", dueDate: "2026-12-26", projectId: null, projectName: null, assigneeName: "Elisa Prado" },
  { id: "t-005", title: "Testes do quadro de tarefas", tag: "Engenharia", tagClass: "tag-eng", date: "Hoje", assigneeInitials: "GL", assigneeColor: "#ee9ca7", done: false, priority: "medium", status: "in_progress", dueDate: "2026-12-28", projectId: "p-003", projectName: "Plataforma", assigneeName: "Gabi Lima" },
];

export const projetos = [
  { id: "p-001", name: "Redesign do app", color: "#6d5efc", progress: 82, team: ["AR"], owner: "Ana Ribeiro", deadline: "2026-12-28", status: "Em dia", tasks: { done: 24, total: 29 } },
  { id: "p-002", name: "API em Rust", color: "#2f80ed", progress: 46, team: ["DP"], owner: "Diego Prado", deadline: "2026-12-30", status: "Em risco", tasks: { done: 11, total: 24 } },
  { id: "p-003", name: "Onboarding", color: "#11998e", progress: 91, team: ["MA"], owner: "Marina Alves", deadline: "2026-12-22", status: "Em dia", tasks: { done: 20, total: 22 } },
  { id: "p-004", name: "Financeiro 2.0", color: "#f857a6", progress: 34, team: ["CN"], owner: "Carla Nunes", deadline: "2027-01-15", status: "Em risco", tasks: { done: 7, total: 21 } },
  { id: "p-005", name: "Contratação", color: "#f2994a", progress: 58, team: ["RL"], owner: "Rafael Lima", deadline: "2027-01-20", status: "Em dia", tasks: { done: 9, total: 16 } },
  { id: "p-006", name: "Pulse", color: "#43cea2", progress: 71, team: ["BS"], owner: "Bruno Salles", deadline: "2027-01-10", status: "Em dia", tasks: { done: 12, total: 17 } },
];

const pessoasDaCaixa = [
  { id: "u-002", name: "Diego Prado", initials: "DP", avatarGradient: "linear-gradient(135deg,#2f80ed,#56ccf2)", roleName: "Tech Lead", dept: "Engenharia" },
  { id: "u-001", name: "Ana Ribeiro", initials: "AR", avatarGradient: "linear-gradient(135deg,#6d5efc,#b18cff)", roleName: "owner", dept: "Produto" },
  { id: "u-003", name: "Carla Nunes", initials: "CN", avatarGradient: "linear-gradient(135deg,#f2994a,#f2c94c)", roleName: "Financeiro", dept: "Financeiro" },
  { id: "u-004", name: "Marina Alves", initials: "MA", avatarGradient: "linear-gradient(135deg,#11998e,#38ef7d)", roleName: "Produto", dept: "Produto" },
  { id: "u-005", name: "Bruno Salles", initials: "BS", avatarGradient: "linear-gradient(135deg,#4b6cb7,#182848)", roleName: "Frontend", dept: "Engenharia" },
  { id: "u-006", name: "Rafael Lima", initials: "RL", avatarGradient: "linear-gradient(135deg,#eb5757,#f2994a)", roleName: "Backend", dept: "Engenharia" },
  { id: "u-007", name: "Plataforma", initials: "P", avatarGradient: "linear-gradient(135deg,#6d5efc,#2f80ed)", roleName: "Time", dept: "Engenharia" },
];

const caixaVisivel = [
  { assunto: "Contrato da API", previa: "Subi o esqueleto em Rust com **health** e **version**. O tasks ainda está no Nest, migro hoje à noite.", quando: "08:40", naoLida: true, quem: 0 },
  { assunto: "Revisão do redesign", previa: "Os tokens do ui-kit já estão no package", quando: "09:12", naoLida: true, quem: 1 },
  { assunto: "Folha de dezembro", previa: "Fechamento confirmado, faltam 2 notas", quando: "ontem", naoLida: false, quem: 2 },
  { assunto: "Onboarding semana 1", previa: "Checklist da primeira semana completo", quando: "ontem", naoLida: false, quem: 3 },
  { assunto: "CI do monorepo", previa: "Cache do pnpm caiu de 3 min para 40 s", quando: "ontem", naoLida: true, quem: 4 },
  { assunto: "ADR do monorepo", previa: "Preciso da sua revisão antes do merge", quando: "2 dias", naoLida: false, quem: 5 },
  { assunto: "Kickoff do trimestre", previa: "Pauta do kickoff de 05/01", quando: "3 dias", naoLida: false, quem: 6 },
];

/**
 * A caixa de demonstração tem as 48 conversas e as 12 não lidas do mockup: as
 * sete primeiras são as que aparecem no mock, as outras completam a contagem
 * do cabeçalho. Conteúdo de demonstração, rotulado na tela.
 */
export const mensagens = [
  ...caixaVisivel.map((m, i) => ({
    id: `m-${String(i + 1).padStart(3, "0")}`,
    subject: m.assunto,
    body: m.previa,
    isBroadcast: false,
    unread: m.naoLida,
    starred: false,
    archived: false,
    deleted: false,
    time: m.quando,
    createdAt: `${hoje}T12:00:00.000Z`,
    folder: "inbox",
    sender: pessoasDaCaixa[m.quem],
  })),
  ...Array.from({ length: 41 }, (_, i) => ({
    id: `m-${String(i + 8).padStart(3, "0")}`,
    subject: ["Revisão de sprint", "Nota fiscal", "Pauta da retrospectiva", "Ajuste no kanban", "Relatório semanal", "Reunião de equipe"][i % 6] + ` ${i + 1}`,
    body: "Conversa de demonstração da caixa de entrada.",
    isBroadcast: false,
    unread: i < 9,
    starred: false,
    archived: false,
    deleted: false,
    time: "ontem",
    createdAt: "2026-12-27T10:00:00.000Z",
    folder: "inbox",
    sender: pessoasDaCaixa[i % pessoasDaCaixa.length],
  })),
];

export const notificacoes = [
  { id: "n-001", icon: "💬", iconBg: "#e7f8ef", iconColor: "#0a7d4f", title: "Ana Ribeiro comentou em Revisar tokens do ui-kit", body: "Redesign do app · menção a você", time: "12 min", group: "hoje", isNew: true, kind: "mencao" },
  { id: "n-002", icon: "✓", iconBg: "#e6f4ff", iconColor: "#0b62d6", title: "Tarefa atribuída a você: Revisar contrato do tema escuro", body: "Redesign do app · prazo 29 dez", time: "1 h", group: "hoje", isNew: true, kind: "atribuida" },
  { id: "n-003", icon: "⑃", iconBg: "#efe9ff", iconColor: "#5b3df5", title: "Diego Prado abriu o PR #41 · migra auth para Rust", body: "API em Rust · revisão pedida", time: "2 h", group: "hoje", isNew: true, kind: "atribuida" },
  { id: "n-004", icon: "◷", iconBg: "#fff4e5", iconColor: "#b25e09", title: "Entrevista às 14:30 · Backend júnior (Rust)", body: "Contratação · Diego Prado", time: "3 h", group: "hoje", isNew: false, kind: "outro" },
  { id: "n-005", icon: "▤", iconBg: "#e7f8ef", iconColor: "#0a7d4f", title: "Fechamento financeiro de dezembro aprovado", body: "Financeiro 2.0 · Carla Nunes", time: "18 h", group: "ontem", isNew: false, kind: "outro" },
  { id: "n-006", icon: "👥", iconBg: "#eef0ff", iconColor: "#3b3bd6", title: "Bruno Salles entrou no projeto Pulse", body: "Equipe · acesso de membro", time: "ontem", group: "ontem", isNew: false, kind: "outro" },
  { id: "n-007", icon: "◴", iconBg: "#fdeaf1", iconColor: "#a0104f", title: "Check-in do OKR Migrar a API para Rust pendente", body: "OKR · Rafael Lima", time: "ontem", group: "ontem", isNew: false, kind: "outro" },
];

export const eventos = [
  { id: "e-001", title: "Daily de produto", description: "Sincronizar a semana", date: hoje, time: "09:30", endTime: "09:45", color: "#6d5efc", type: "meeting", createdAt: `${hoje}T08:00:00.000Z`, updatedAt: `${hoje}T08:00:00.000Z`, creator: { id: "u-001", name: "Ana Ribeiro", initials: "AR" }, attendees: [{ id: "u-002", name: "Bruno Salles", initials: "BS", avatarGradient: "linear-gradient(135deg,#2f80ed,#56ccf2)" }] },
  { id: "e-002", title: "Revisão do plano 2027", description: null, date: "2026-12-30", time: "14:00", endTime: "15:30", color: "#2f80ed", type: "event", createdAt: `${hoje}T08:00:00.000Z`, updatedAt: `${hoje}T08:00:00.000Z`, creator: { id: "u-001", name: "Ana Ribeiro", initials: "AR" }, attendees: [] },
];

export const okrs = [
  {
    id: "o-001",
    title: "Publicar o redesign completo",
    description: "Objetivo da empresa · trimestre atual",
    progress: 82,
    colorClass: "okr-roxo",
    quarter: "Q4",
    year: 2026,
    projectId: "p-001",
    owner: "Ana Ribeiro",
    keyResults: [
      { id: "kr-001", label: "Cobertura do design system", note: "4 de 5 resultados-chave", pct: 82 },
      { id: "kr-002", label: "Telas migradas para o kit", note: "16 de 16 telas", pct: 100 },
      { id: "kr-003", label: "Contraste AA em todas as telas", note: "meta 100% · hoje 64%", pct: 64 },
      { id: "kr-004", label: "i18n em PT, EN e ES", note: "3 de 3 idiomas", pct: 88 },
    ],
  },
  {
    id: "o-002",
    title: "Reduzir o ciclo de entrega para 2 dias",
    description: "Objetivo de engenharia",
    progress: 64,
    colorClass: "okr-azul",
    quarter: "Q4",
    year: 2026,
    projectId: "p-003",
    owner: "Diego Prado",
    keyResults: [
      { id: "kr-005", label: "Tempo médio de ciclo", note: "meta 2,0 dias · hoje 2,4", pct: 64 },
      { id: "kr-006", label: "PRs com revisão em 24 h", note: "meta 90% · hoje 76%", pct: 76 },
      { id: "kr-007", label: "Pipeline verde no primeiro push", note: "meta 85% · hoje 71%", pct: 71 },
    ],
  },
  {
    id: "o-003",
    title: "Migrar a API para Rust",
    description: "Objetivo de plataforma",
    progress: 38,
    colorClass: "okr-verde",
    quarter: "Q4",
    year: 2026,
    projectId: "p-003",
    owner: "Rafael Lima",
    keyResults: [
      { id: "kr-008", label: "Módulos migrados", note: "3 de 8 módulos", pct: 38 },
      { id: "kr-009", label: "Cobertura de testes do núcleo", note: "meta 80% · hoje 52%", pct: 52 },
      { id: "kr-010", label: "p99 abaixo de 120 ms", note: "meta 120 ms · hoje 168 ms", pct: 28 },
    ],
  },
];

export const financeiro = {
  kpis: { mrr: 84200, arr: 1010400, expenses: 51480, profit: 32720, profitMargin: 38.9 },
  trend: [
    { month: "jul", revenue: 62000, expenses: 40200 },
    { month: "ago", revenue: 64200, expenses: 41100 },
    { month: "set", revenue: 66800, expenses: 42300 },
    { month: "out", revenue: 70400, expenses: 44200 },
    { month: "nov", revenue: 77600, expenses: 47100 },
    { month: "dez", revenue: 84200, expenses: 51480 },
  ],
  transactions: [
    { id: "tr-001", description: "Assinatura Render", category: "Infra", amount: -1240, date: "2026-12-28", type: "expense", status: "paid" },
    { id: "tr-002", description: "Contrato Inserth · mensal", category: "Receita", amount: 42000, date: "2026-12-27", type: "revenue", status: "paid" },
    { id: "tr-003", description: "Figma · 12 assentos", category: "Ferramentas", amount: -3480, date: "2026-12-26", type: "expense", status: "paid" },
    { id: "tr-004", description: "Consultoria de arquitetura", category: "Serviços", amount: -8900, date: "2026-12-24", type: "expense", status: "pending" },
    { id: "tr-005", description: "Contrato Studio Norte", category: "Receita", amount: 18400, date: "2026-12-22", type: "revenue", status: "paid" },
    { id: "tr-006", description: "Folha de dezembro", category: "Pessoal", amount: -32700, date: "2026-12-20", type: "expense", status: "paid" },
  ],
  byCategory: [
    { category: "Pessoal", val: 32700, pct: 64 },
    { category: "Ferramentas", val: 8860, pct: 17 },
    { category: "Infra", val: 4520, pct: 9 },
    { category: "Marketing", val: 3400, pct: 7 },
    { category: "Impostos", val: 2160, pct: 4 },
  ],
};

/**
 * Forma do `Activity` da API (`{ id, dotColor, text, time }`), não a forma que
 * o mock tinha antes (`tipo`, `texto`, `quando`). A diferença passou despercebida
 * enquanto o mock só rodava em teste de rota; quando o app passou a consumir de
 * verdade, a tela quebrou com `text` indefinido.
 */
const autorDemo = (id: string) => {
  const m = membrosBase.find((x) => x.id === id);
  if (!m) return null;
  return { id: m.id, name: m.name, initials: m.initials, avatarGradient: m.avatarGradient };
};

/**
 * O feed de atividade. Cada item leva o autor e o instante: é o que permite a
 * linha do tempo de uma pessoa na página dela (Hoje, Ontem, data).
 */
export const atividade = [
  { id: "a-001", dotColor: "var(--green)", text: "Bruno concluiu “Revisar contrato Vitta”", time: "há 12 min", createdAt: minutosAtras(12), user: autorDemo("u-005") },
  { id: "a-002", dotColor: "var(--blue)", text: "Ana enviou um comunicado para 8 pessoas", time: "há 40 min", createdAt: minutosAtras(40), user: autorDemo("u-001") },
  { id: "a-003", dotColor: "var(--purple)", text: "Gabi entrou no time de Engenharia", time: "ontem", createdAt: ontemAs(9), user: autorDemo("u-009") },
  // A linha do tempo da Ana, como no `detalhe.html`: agora, 12 min e ontem.
  { id: "a-004", dotColor: "var(--green)", text: "Ana moveu 3 tarefas para Concluída", time: "agora", createdAt: minutosAtras(1), user: autorDemo("u-001") },
  { id: "a-005", dotColor: "var(--blue)", text: "Ana comentou em Revisar tokens do ui-kit", time: "12 min", createdAt: minutosAtras(12), user: autorDemo("u-001") },
  { id: "a-006", dotColor: "var(--purple)", text: "Ana entrou no projeto Redesign do app", time: "18h", createdAt: ontemAs(18), user: autorDemo("u-001") },
];

export const convites = { total: 12, usados: 7, pendentes: 4, expirados: 1, revogados: 0 };

/**
 * As vagas do processo seletivo, nas seis etapas do servidor (#472).
 *
 * A tela de Contratação lê `GET /hr/hiring` e grava a etapa com
 * `PATCH /hr/hiring/:id`: sem estas vagas no mock, o quadro abria vazio (ou em
 * erro) no modo de demonstração.
 */
export type VagaFixture = {
  id: string;
  title: string;
  dept: string;
  stage: "screening" | "technical" | "interview" | "offer" | "hired" | "rejected";
  candidates: number;
  deadline: string | null;
  urgency: string;
  urgencyColor: string;
  open: boolean;
  createdAt: string;
  updatedAt: string;
};

const vaga = (
  id: string,
  title: string,
  dept: string,
  stage: VagaFixture["stage"],
  candidates: number,
  urgency = "normal",
): VagaFixture => ({
  id,
  title,
  dept,
  stage,
  candidates,
  deadline: null,
  urgency,
  urgencyColor: urgency === "alta" ? "#f857a6" : "#6d5efc",
  open: true,
  createdAt: "2026-12-01T09:00:00.000Z",
  updatedAt: "2026-12-01T09:00:00.000Z",
});

export const vagas: VagaFixture[] = [
  vaga("v-001", "Backend júnior (Rust)", "Engenharia", "screening", 12, "alta"),
  vaga("v-002", "Frontend pleno", "Engenharia", "technical", 8),
  vaga("v-003", "Designer de produto", "Design", "interview", 5),
  vaga("v-004", "Analista de dados", "Dados", "interview", 3),
  vaga("v-005", "Pessoa desenvolvedora sênior", "Engenharia", "offer", 2, "alta"),
  vaga("v-006", "Coordenador de RH", "Pessoas", "hired", 1),
];

export const pulse = {
  media: 8.1,
  respostas: 6,
  distribuicao: [0, 0, 1, 0, 2, 1, 1, 0, 1, 0],
  comentarios: [{ id: "pu-001", nota: 9, texto: "Semana pesada, mas o time ajudou muito.", anonimo: true }],
};
