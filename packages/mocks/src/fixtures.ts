/**
 * Dados de demonstração do MonitorBoard.
 *
 * São os mesmos nomes, cargos e números que aparecem no mockup aprovado: serve
 * para desenvolver e revisar tela sem depender da API, e para o print sair com
 * conteúdo de verdade em vez de "Lorem ipsum".
 *
 * Regra: nada aqui chama a API. São objetos puros; quem monta resposta é o
 * `handlers.ts`.
 *
 * Atenção ao mexer num fixture: estes dados são o que a regressão visual
 * fotografa nas 16 telas. Um convite a mais, um número diferente, e o diff de
 * imagem aparece no CI como se fosse regressão de tela — quando é só dado novo.
 * Quem muda fixture roda `npm --prefix apps/web run test:visual` e, se o diff for
 * só o dado, atualiza a baseline na mesma PR (o passo a passo está no
 * CONTRIBUTING, em "Testes").
 */

import { agora as instanteAgora } from "./agora";

const hoje = "2026-12-28";

/** Instantes relativos ao dia em que a demonstração roda. */
const agora = instanteAgora();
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
  { id: "u-001", name: "Ana Ribeiro", initials: "AR", role: "Product Designer", roleBg: "#efe9ff", roleColor: "#5b3df5", dept: "Design", acesso: "owner", ultimoLogin: "hoje 09:02", status: "online" as const, avatarGradient: "linear-gradient(135deg,#6d5efc,#b18cff)" },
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

/**
 * Comentários da linha do tempo da pessoa (#918). A API devolve da mais recente
 * para a mais antiga, com o autor já resolvido — o mock guarda o `personId` só
 * para separar a lista de cada pessoa.
 */
export const comentarios = [
  {
    id: "c-001",
    personId: "u-001",
    body: "Fechamos o handoff do onboarding na sexta, o Figma já está atualizado.",
    createdAt: "2026-12-29T17:20:00.000Z",
    author: {
      id: "u-004",
      name: "Marina Alves",
      initials: "MA",
      avatarGradient: "linear-gradient(135deg,#2f80ed,#56ccf2)",
      avatarUrl: null,
    },
  },
  {
    id: "c-002",
    personId: "u-001",
    body: "Combinado: 1:1 toda terça às 10h.",
    createdAt: "2026-12-22T13:05:00.000Z",
    author: {
      id: "u-006",
      name: "Rafael Lima",
      initials: "RL",
      avatarGradient: "linear-gradient(135deg,#f2994a,#f2c94c)",
      avatarUrl: null,
    },
  },
];

/**
 * Candidatos das vagas da demonstração (#963). A página da vaga abre a partir
 * do cartão e precisa de gente em mais de uma etapa: com uma coluna só, o
 * pipeline não mostra o que faz.
 */
export type CandidatoFixture = {
  id: string;
  hiringRoleId: string;
  name: string;
  email: string;
  source: string;
  stage: "screening" | "technical" | "interview" | "offer" | "hired" | "rejected";
  stageChangedAt: string;
  createdAt: string;
  updatedAt: string;
};

export const candidatos: CandidatoFixture[] = [
  {
    id: "cd-001",
    hiringRoleId: "v-001",
    name: "Nina Castro",
    email: "nina.castro@exemplo.com",
    source: "linkedin",
    stage: "screening",
    stageChangedAt: "2026-12-28T14:00:00.000Z",
    createdAt: "2026-12-27T10:00:00.000Z",
    updatedAt: "2026-12-28T14:00:00.000Z",
  },
  {
    id: "cd-002",
    hiringRoleId: "v-001",
    name: "Otávio Lima",
    email: "otavio.lima@exemplo.com",
    source: "indicacao",
    stage: "technical",
    stageChangedAt: "2026-12-29T16:30:00.000Z",
    createdAt: "2026-12-26T09:00:00.000Z",
    updatedAt: "2026-12-29T16:30:00.000Z",
  },
  {
    id: "cd-003",
    hiringRoleId: "v-002",
    name: "Lara Nogueira",
    email: "lara.nogueira@exemplo.com",
    source: "site",
    stage: "interview",
    stageChangedAt: "2026-12-30T11:00:00.000Z",
    createdAt: "2026-12-20T09:00:00.000Z",
    updatedAt: "2026-12-30T11:00:00.000Z",
  },
];

/**
 * Histórico de etapa da demonstração (#963).
 *
 * A API grava um evento a cada mudança de etapa; aqui eles nascem prontos, para
 * a ficha do candidato mostrar a linha do tempo sem ninguém precisar mover
 * ninguém. Quem move na tela também acrescenta um, como a API faz.
 */
export type EventoDeEtapaFixture = {
  id: string;
  candidateId: string;
  from: CandidatoFixture["stage"] | null;
  to: CandidatoFixture["stage"];
  by: { id: string; name: string; initials: string };
  at: string;
  note?: string | null;
};

const autoraDaEtapa = { id: "u-001", name: "Ana Ribeiro", initials: "AR" };

export const eventosDeEtapa: EventoDeEtapaFixture[] = [
  { id: "ev-001", candidateId: "cd-001", from: null, to: "screening", by: autoraDaEtapa, at: "2026-12-27T10:00:00.000Z" },
  { id: "ev-002", candidateId: "cd-002", from: null, to: "screening", by: autoraDaEtapa, at: "2026-12-26T09:00:00.000Z" },
  { id: "ev-003", candidateId: "cd-002", from: "screening", to: "technical", by: autoraDaEtapa, at: "2026-12-29T16:30:00.000Z", note: "Prova técnica agendada." },
  { id: "ev-004", candidateId: "cd-003", from: null, to: "screening", by: autoraDaEtapa, at: "2026-12-20T09:00:00.000Z" },
  { id: "ev-005", candidateId: "cd-003", from: "screening", to: "technical", by: autoraDaEtapa, at: "2026-12-24T15:00:00.000Z" },
  { id: "ev-006", candidateId: "cd-003", from: "technical", to: "interview", by: autoraDaEtapa, at: "2026-12-30T11:00:00.000Z", note: "Portfólio aprovado." },
];

/**
 * Entrevistas da demonstração (#963). Começam vazias: a página da vaga mostra
 * "Nenhuma entrevista marcada" e a primeira é marcada na própria tela — é esse
 * o fluxo que vai para print.
 */
export type EntrevistaFixture = {
  id: string;
  candidateId: string;
  scheduledAt: string;
  durationMin: number;
  kind: string;
  interviewers: { id: string; name: string; initials: string }[];
  createdAt: string;
  updatedAt: string;
};

export const entrevistas: EntrevistaFixture[] = [];

/**
 * Feedback de entrevista na demonstração (#963). Nasce vazio: a ficha mostra
 * "Avaliar entrevista" e o primeiro feedback é escrito na própria tela — é esse
 * o fluxo que vai para print.
 */
export type FeedbackDeEntrevistaFixture = {
  id: string;
  interviewId: string;
  author: { id: string; name: string; initials: string };
  score: number;
  strengths: string;
  risks: string;
  recommendation: "seguir" | "nao_seguir" | "talvez";
  createdAt: string;
  updatedAt: string;
};

export const feedbackDeEntrevista: FeedbackDeEntrevistaFixture[] = [];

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
  /** Quem responde pela tarefa: é o que liga a tarefa à página da pessoa. */
  assigneeId?: string;
  done: boolean;
  priority: "low" | "medium" | "high" | "urgent";
  status: "todo" | "in_progress" | "review" | "done" | "cancelled";
  /** Quando foi concluída: a tela conta "esta semana" e "hoje" por aqui. */
  completedAt?: string | null;
  dueDate: string | null;
  projectId: string | null;
  projectName: string | null;
  assigneeName: string;
};

// ─── Tarefas e projetos de demonstração ─────────────────────────────────────

/**
 * Os oito projetos da referência (`projetos.html`), no formato que
 * `GET /projects` devolve.
 *
 * A rota real manda `teamFull`, `taskCount`, as cores do selo e a contagem
 * separando concluídas de em revisão (#727) — sem isso o contrato da #836 não
 * podia valer nesta rota. `owner` não vem da API: fica aqui porque o cartão do
 * mockup mostra o dono e o `App` lê o campo quando ele existe.
 *
 * `situation` só entra onde o texto do status não basta: "A fazer" não é
 * reconhecido pelo mapeamento da tela, então vai como `todo`.
 */
const PESSOAS_DOS_PROJETOS = {
  AR: { id: "u-001", name: "Ana Ribeiro", initials: "AR", avatarGradient: "linear-gradient(135deg,#6d5efc,#b18cff)" },
  DP: { id: "u-002", name: "Diego Prado", initials: "DP", avatarGradient: "linear-gradient(135deg,#2f80ed,#56ccf2)" },
  CN: { id: "u-003", name: "Carla Nunes", initials: "CN", avatarGradient: "linear-gradient(135deg,#f2994a,#f2c94c)" },
  MA: { id: "u-004", name: "Marina Alves", initials: "MA", avatarGradient: "linear-gradient(135deg,#11998e,#38ef7d)" },
  BS: { id: "u-005", name: "Bruno Salles", initials: "BS", avatarGradient: "linear-gradient(135deg,#4b6cb7,#182848)" },
  RL: { id: "u-006", name: "Rafael Lima", initials: "RL", avatarGradient: "linear-gradient(135deg,#eb5757,#f2994a)" },
};

const AZUL = { statusBg: "var(--blue-tint)", statusColor: "var(--blue)" };
const LARANJA = { statusBg: "var(--orange-tint)", statusColor: "var(--orange)" };

export const projetos = [
  { id: "p-001", name: "Redesign do app", color: "#6d5efc", progress: 82, team: ["AR"], owner: "Ana Ribeiro", deadline: "2026-12-28", status: "No prazo", teamFull: [PESSOAS_DOS_PROJETOS.AR], taskCount: 29, ...AZUL, tasks: { done: 24, total: 29, review: 2 }, situation: "in_progress" },
  { id: "p-002", name: "API em Rust", color: "#2f80ed", progress: 46, team: ["DP"], owner: "Diego Prado", deadline: "2026-12-30", status: "Em risco", teamFull: [PESSOAS_DOS_PROJETOS.DP], taskCount: 24, ...LARANJA, tasks: { done: 11, total: 24, review: 3 }, situation: "in_review" },
  { id: "p-003", name: "Onboarding", color: "#11998e", progress: 91, team: ["MA"], owner: "Marina Alves", deadline: "2026-12-22", status: "No prazo", teamFull: [PESSOAS_DOS_PROJETOS.MA], taskCount: 22, ...AZUL, tasks: { done: 20, total: 22, review: 0 }, situation: "in_progress" },
  { id: "p-004", name: "Financeiro 2.0", color: "#f857a6", progress: 34, team: ["CN"], owner: "Carla Nunes", deadline: "2027-01-15", status: "Atrasado", teamFull: [PESSOAS_DOS_PROJETOS.CN], taskCount: 21, ...LARANJA, tasks: { done: 7, total: 21, review: 1 }, situation: "late" },
  { id: "p-005", name: "Contratação", color: "#f2994a", progress: 58, team: ["RL"], owner: "Rafael Lima", deadline: "2027-01-20", status: "Em andamento", teamFull: [PESSOAS_DOS_PROJETOS.RL], taskCount: 16, ...AZUL, tasks: { done: 9, total: 16, review: 2 }, situation: "in_progress" },
  { id: "p-006", name: "Pulse", color: "#43cea2", progress: 71, team: ["BS"], owner: "Bruno Salles", deadline: "2027-01-10", status: "No prazo", teamFull: [PESSOAS_DOS_PROJETOS.BS], taskCount: 17, ...AZUL, tasks: { done: 12, total: 17, review: 1 }, situation: "in_progress" },
  { id: "p-007", name: "Migração do design system", color: "#5b3df5", progress: 63, team: ["MA"], owner: "Marina Alves", deadline: "2027-02-08", status: "Em andamento", teamFull: [PESSOAS_DOS_PROJETOS.MA], taskCount: 27, ...AZUL, tasks: { done: 17, total: 27, review: 2 }, situation: "in_progress" },
  { id: "p-008", name: "Site institucional", color: "#0b62d6", progress: 25, team: ["BS"], owner: "Bruno Salles", deadline: "2027-02-28", status: "A fazer", teamFull: [PESSOAS_DOS_PROJETOS.BS], taskCount: 16, ...AZUL, tasks: { done: 4, total: 16, review: 0 }, situation: "todo" },
];

/** Títulos usados nas tarefas geradas: curtos e no vocabulário da empresa. */
const TITULOS = [
  "Revisar tokens do ui-kit", "Migrar módulo de auth", "Fechar folha de dezembro", "Escrever ADR do monorepo",
  "Traduzir telas para espanhol", "Configurar CI do monorepo", "Revisar contrato do tema escuro", "Documentar endpoints do app",
  "Testar exportação em CSV", "Onboarding roteiro da semana", "Ajustar contraste do tema escuro", "Publicar release 3.2",
  "Revisar proposta do plano anual", "Fechar contrato com a Vitta", "Testes do quadro de tarefas", "Onboarding da nova QA",
  "Mapear cargos e permissões", "Revisar fluxo de convite", "Revisar paginação da lista", "Ajustar foco do modal",
  "Cobrir formulário de login", "Revisar cache de imagens", "Medir tempo de carga", "Revisar log de auditoria",
  "Ajustar notificações de prazo", "Revisar relatório semanal", "Documentar rotina de backup", "Revisar sessão expirada",
  "Ajustar teclado do modal", "Revisar contraste dos botões", "Criar teste de contrato", "Revisar mensagens de erro",
  "Ajustar grade do calendário", "Revisar anexos da caixa", "Documentar permissões", "Revisar ordem das colunas",
  "Ajustar busca da equipe", "Revisar cartão de projeto", "Criar semente do banco", "Revisar deploy do app",
];

/** Pessoas usadas nas tarefas geradas, na ordem em que são distribuídas. */
const PESSOAS_DAS_TAREFAS = ["u-002", "u-003", "u-004", "u-005", "u-006", "u-007", "u-008", "u-009", "u-010", "u-011", "u-012", "u-013", "u-014", "u-015", "u-016", "u-017", "u-018", "u-019", "u-020", "u-021"];

const pessoaPorId = (id: string) => membrosBase.find((m) => m.id === id);

/** Data de hoje somada (ou subtraída) de dias, no formato ISO da API. */
const dia = (dias: number, hora = 12) => {
  const d = new Date(agora);
  d.setDate(d.getDate() + dias);
  d.setHours(hora, 0, 0, 0);
  return d.toISOString();
};

/** 98 a fazer, 32 em andamento, 18 em revisão: os 148 abertos da referência. */
const STATUS_ABERTOS: TarefaFixture["status"][] = [
  ...Array<TarefaFixture["status"]>(98).fill("todo"),
  ...Array<TarefaFixture["status"]>(32).fill("in_progress"),
  ...Array<TarefaFixture["status"]>(18).fill("review"),
];

type Vaga = { projetoId: string | null; projetoName: string | null };

/** As vagas abertas dos projetos, mais as 80 sem projeto, fecham 148. */
const vagasAbertas: Vaga[] = [];
for (const p of projetos) {
  for (let i = 0; i < p.tasks.total - p.tasks.done; i++) vagasAbertas.push({ projetoId: p.id, projetoName: p.name });
}
while (vagasAbertas.length < 148) vagasAbertas.push({ projetoId: null, projetoName: null });

/** As vagas concluídas dos projetos fecham 104: 62 na semana (9 hoje) e 42 antes. */
const vagasConcluidas: Vaga[] = [];
for (const p of projetos) {
  for (let i = 0; i < p.tasks.done; i++) vagasConcluidas.push({ projetoId: p.id, projetoName: p.name });
}

/** Ana tem as 24 concluídas do Redesign do app; as abertas dela são 9. */
const ANA = "u-001";
const INDICES_DA_ANA_ABERTAS = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8]);

const tarefasGeradas: TarefaFixture[] = [];

// Concluídas: 62 na semana (9 delas hoje), 42 mais antigas.
vagasConcluidas.forEach((vaga, i) => {
  const naSemana = i < 62;
  const hoje = i < 9;
  const concluidaEm = hoje ? dia(0, 10) : naSemana ? dia(-(1 + (i % 5)), 16) : dia(-(10 + (i % 30)), 15);
  const dono = vaga.projetoId === "p-001" ? ANA : PESSOAS_DAS_TAREFAS[i % PESSOAS_DAS_TAREFAS.length];
  const pessoa = pessoaPorId(dono);
  tarefasGeradas.push({
    id: `t-${String(tarefasGeradas.length + 1).padStart(3, "0")}`,
    title: TITULOS[i % TITULOS.length],
    tag: vaga.projetoName ?? "Geral",
    tagClass: "tag-default",
    date: "concluída",
    assigneeInitials: pessoa?.initials ?? "??",
    assigneeColor: pessoa?.avatarGradient ?? "#0071e3",
    assigneeId: dono,
    assigneeName: pessoa?.name ?? "—",
    done: true,
    completedAt: concluidaEm,
    priority: "medium",
    status: "done",
    dueDate: dia(-(2 + (i % 20)), 12),
    projectId: vaga.projetoId,
    projectName: vaga.projetoName,
  });
});

// Abertas: 148, com as nove da Ana no começo para a página dela fechar 9.
const ordemAbertas = [...vagasAbertas];
ordemAbertas.forEach((vaga, i) => {
  const status = STATUS_ABERTOS[i];
  const daAna = INDICES_DA_ANA_ABERTAS.has(i);
  const semDono = !daAna && i >= 100 && i < 112;
  const dono = daAna ? ANA : semDono ? null : PESSOAS_DAS_TAREFAS[i % PESSOAS_DAS_TAREFAS.length];
  const pessoa = dono ? pessoaPorId(dono) : undefined;
  // Nove atrasadas, como a referência: Ana 2, Carla 4, Diego 3.
  const atrasada = (daAna && i < 2) || i === 20 || i === 21 || i === 22 || i === 23 || i === 24 || i === 25 || i === 26;
  const donoAtraso = i === 20 || i === 21 || i === 22 || i === 23 ? "u-003" : i >= 24 && i <= 26 ? "u-002" : dono;
  const pessoaFinal = donoAtraso ? pessoaPorId(donoAtraso) : pessoa;
  // Sete sem prazo, como a referência.
  const semPrazo = i >= 60 && i < 67;
  tarefasGeradas.push({
    id: `t-${String(tarefasGeradas.length + 1).padStart(3, "0")}`,
    title: TITULOS[(i + 7) % TITULOS.length],
    tag: vaga.projetoName ?? "Geral",
    tagClass: "tag-default",
    date: semPrazo ? "" : atrasada ? "ontem" : "Hoje",
    assigneeInitials: pessoaFinal?.initials ?? "—",
    assigneeColor: pessoaFinal?.avatarGradient ?? "#71717a",
    assigneeId: donoAtraso ?? undefined,
    assigneeName: pessoaFinal?.name ?? "—",
    done: false,
    completedAt: null,
    priority: i % 7 === 0 ? "urgent" : i % 3 === 0 ? "high" : "medium",
    status,
    dueDate: semPrazo ? null : atrasada ? dia(-(2 + (i % 6)), 12) : dia(1 + (i % 21), 12),
    projectId: vaga.projetoId,
    projectName: vaga.projetoName,
  });
});

export const tarefas: TarefaFixture[] = tarefasGeradas;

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
  { id: "n-001", icon: "message", iconBg: "#e7f8ef", iconColor: "#0a7d4f", title: "Ana Ribeiro comentou em Revisar tokens do ui-kit", body: "Redesign do app · menção a você", time: "12 min", group: "hoje", isNew: true, kind: "mencao" },
  { id: "n-002", icon: "check", iconBg: "#e6f4ff", iconColor: "#0b62d6", title: "Tarefa atribuída a você: Revisar contrato do tema escuro", body: "Redesign do app · prazo 29 dez", time: "1 h", group: "hoje", isNew: true, kind: "atribuida" },
  { id: "n-003", icon: "briefcase", iconBg: "#efe9ff", iconColor: "#5b3df5", title: "Diego Prado abriu o PR #41 · migra auth para Rust", body: "API em Rust · revisão pedida", time: "2 h", group: "hoje", isNew: true, kind: "atribuida" },
  { id: "n-004", icon: "calendar", iconBg: "#fff4e5", iconColor: "#b25e09", title: "Entrevista às 14:30 · Backend júnior (Rust)", body: "Contratação · Diego Prado", time: "3 h", group: "hoje", isNew: false, kind: "outro" },
  { id: "n-005", icon: "money", iconBg: "#e7f8ef", iconColor: "#0a7d4f", title: "Fechamento financeiro de dezembro aprovado", body: "Financeiro 2.0 · Carla Nunes", time: "18 h", group: "ontem", isNew: false, kind: "outro" },
  { id: "n-006", icon: "team", iconBg: "#eef0ff", iconColor: "#3b3bd6", title: "Bruno Salles entrou no projeto Pulse", body: "Equipe · acesso de membro", time: "ontem", group: "ontem", isNew: false, kind: "outro" },
  { id: "n-007", icon: "target", iconBg: "#fdeaf1", iconColor: "#a0104f", title: "Check-in do OKR Migrar a API para Rust pendente", body: "OKR · Rafael Lima", time: "ontem", group: "ontem", isNew: false, kind: "outro" },
];

const TITULOS_DE_AGENDA = [
  "Daily de produto", "Revisão do plano 2027", "1:1 com o time de design", "Retrospectiva do trimestre",
  "Planejamento da sprint", "Revisão de contrato", "Entrevista backend júnior", "Alinhamento de arquitetura",
  "Demonstração do redesign", "Fechamento financeiro", "Revisão de acessibilidade", "Oficina de tokens",
  "Kickoff do trimestre", "Revisão de métricas", "Comitê de pessoas", "Revisão do roadmap",
];

/**
 * A agenda de demonstração do mês corrente, como a grade cheia da referência:
 * reuniões curtas de manhã, eventos à tarde e o expediente de sexta mais leve.
 */
export const eventos = (() => {
  const primeiro = new Date(agora.getFullYear(), agora.getMonth(), 1);
  const ultimoDia = new Date(agora.getFullYear(), agora.getMonth() + 1, 0).getDate();
  const cores = ["#6d5efc", "#2f80ed", "#11998e", "#f2994a", "#f857a6"];
  const lista = [];
  for (let diaDoMes = 1; diaDoMes <= ultimoDia; diaDoMes++) {
    const data = new Date(primeiro.getFullYear(), primeiro.getMonth(), diaDoMes);
    const diaDaSemana = data.getDay();
    if (diaDaSemana === 0 || diaDaSemana === 6) continue;
    const iso = `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}-${String(diaDoMes).padStart(2, "0")}`;
    const quantos = diaDaSemana === 5 ? 1 : diaDoMes % 3 === 0 ? 3 : 2;
    for (let i = 0; i < quantos; i++) {
      const titulo = TITULOS_DE_AGENDA[(diaDoMes * 3 + i) % TITULOS_DE_AGENDA.length];
      const reuniao = i === 0;
      const inicio = reuniao ? 9 : 13 + i;
      const hora = `${String(inicio).padStart(2, "0")}:${reuniao ? "30" : "00"}`;
      const fim = `${String(inicio + (reuniao ? 0 : 1)).padStart(2, "0")}:${reuniao ? "45" : "30"}`;
      lista.push({
        id: `e-${String(lista.length + 1).padStart(3, "0")}`,
        title: titulo,
        description: reuniao ? "Sincronizar a semana" : null,
        date: iso,
        time: hora,
        endTime: fim,
        color: cores[(diaDoMes + i) % cores.length],
        type: reuniao ? "meeting" : "event",
        createdAt: dia(0, 8),
        updatedAt: dia(0, 8),
        creator: { id: "u-001", name: "Ana Ribeiro", initials: "AR" },
        attendees: i === 0 ? [{ id: "u-002", name: "Bruno Salles", initials: "BS", avatarGradient: "linear-gradient(135deg,#2f80ed,#56ccf2)" }] : [],
      });
    }
  }
  return lista;
})();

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

/**
 * Estatísticas dos convites, com as chaves do `InviteStats` do app
 * (`total, active, used, revoked, expired`). Antes vinham em português, e o
 * front lia `undefined` em três campos.
 */
export const convites = { total: 12, active: 4, used: 7, revoked: 0, expired: 1 };

/**
 * A lista de convites que a Gestão mostra (#837).
 *
 * O `GET /invites` existia no Nest e não no mock: em modo demonstração a tela
 * chamava e levava 404 no console. O formato é o do `ConviteRespostaDto`, com o
 * status já resolvido.
 */
export const listaDeConvites = [
  {
    code: "ABCD-1234",
    status: "active",
    expiresAt: "2027-01-02T12:00:00.000Z",
    usedAt: null,
    note: "Convite do time de design",
    createdAt: "2026-12-31T12:00:00.000Z",
    createdBy: { id: "u-001", name: "Ana Ribeiro", email: "ana@exemplo.com" },
    usedBy: null,
  },
  {
    code: "EFGH-5678",
    status: "active",
    expiresAt: "2027-01-02T12:00:00.000Z",
    usedAt: null,
    note: null,
    createdAt: "2026-12-31T09:30:00.000Z",
    createdBy: { id: "u-001", name: "Ana Ribeiro", email: "ana@exemplo.com" },
    usedBy: null,
  },
  {
    code: "IJKL-9012",
    status: "used",
    expiresAt: "2026-12-30T12:00:00.000Z",
    usedAt: "2026-12-29T15:10:00.000Z",
    note: "Pessoa desenvolvedora",
    createdAt: "2026-12-28T12:00:00.000Z",
    createdBy: { id: "u-002", name: "Bruno Salles", email: "bruno@exemplo.com" },
    usedBy: { id: "u-014", name: "Carla Nunes", email: "carla@exemplo.com" },
  },
  {
    code: "MNOP-3456",
    status: "expired",
    expiresAt: "2026-12-20T12:00:00.000Z",
    usedAt: null,
    note: null,
    createdAt: "2026-12-18T12:00:00.000Z",
    createdBy: { id: "u-002", name: "Bruno Salles", email: "bruno@exemplo.com" },
    usedBy: null,
  },
];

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
  /** #952: o que a vaga passou a guardar para servir de anúncio. Nulo na vaga antiga. */
  linkVaga?: string | null;
  pais?: string | null;
  regiao?: string | null;
  tipoContrato?: "clt" | "pj" | "estagio" | "temporario" | "w2" | "1099" | "c2c" | null;
  remuneracaoMin?: number | null;
  remuneracaoMax?: number | null;
  moeda?: string | null;
  periodoRemuneracao?: "hora" | "dia" | "mes" | "ano" | null;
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
  // As duas primeiras trazem o que a #952 acrescentou, para o quadro mostrar
  // contrato, faixa e anúncio sem ninguém precisar criar uma vaga na demonstração.
  {
    ...vaga("v-001", "Backend júnior (Rust)", "Engenharia", "screening", 12, "alta"),
    linkVaga: "https://linkedin.com/jobs/123",
    pais: "BR",
    regiao: "SP",
    tipoContrato: "clt",
    remuneracaoMin: 5000,
    remuneracaoMax: 7000,
    moeda: "BRL",
    periodoRemuneracao: "mes",
  },
  vaga("v-002", "Frontend pleno", "Engenharia", "technical", 8),
  {
    ...vaga("v-003", "Designer de produto", "Design", "interview", 5),
    linkVaga: "https://boards.greenhouse.io/exemplo/jobs/9",
    pais: "US",
    regiao: "CA",
    tipoContrato: "w2",
    remuneracaoMin: 60,
    moeda: "USD",
    periodoRemuneracao: "hora",
  },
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

/** A pessoa do time como autora do relato, com o que o cartão precisa. */
const autorDoRelato = (id: string) => {
  const m = membros.find((x) => x.id === id) ?? membros[0];
  return { id: m.id, name: m.name, initials: m.initials, avatarGradient: m.avatarGradient };
};

/**
 * Relatos do Feedback no demo: o que `GET /feedback` devolve.
 *
 * O status muda no mock, então `handlers.ts` guarda uma cópia desta lista em
 * vez de mexer no fixture.
 */
export const relatos = [
  {
    id: "fb-001",
    title: "Exportar a lista de tarefas em CSV",
    description: "Consigo filtrar por responsável, mas não consigo levar a lista para a planilha do time.",
    type: "suggestion" as const,
    status: "open" as const,
    priority: "medium" as const,
    author: autorDoRelato("u-002"),
    createdAt: "2026-12-27T14:20:00.000Z",
    updatedAt: "2026-12-27T14:20:00.000Z",
    resolvedAt: null,
    votos: 12,
  },
  {
    id: "fb-002",
    title: "Anexo grande falha sem dizer o motivo",
    description: "Um PDF de 18 MB não sobe e a tela só diz que deu erro. O limite não aparece em lugar nenhum.",
    type: "bug_report" as const,
    status: "in_progress" as const,
    priority: "high" as const,
    author: autorDoRelato("u-006"),
    createdAt: "2026-12-26T09:05:00.000Z",
    updatedAt: "2026-12-29T11:40:00.000Z",
    resolvedAt: null,
    votos: 9,
  },
  {
    id: "fb-003",
    title: "Busca da paleta acha projeto arquivado",
    description: "Projeto encerrado continua aparecendo na paleta de comandos. Arquivado deveria sair do resultado.",
    type: "bug_report" as const,
    status: "resolved" as const,
    priority: "low" as const,
    author: autorDoRelato("u-004"),
    createdAt: "2026-12-21T16:30:00.000Z",
    updatedAt: "2026-12-28T10:12:00.000Z",
    resolvedAt: "2026-12-28T10:12:00.000Z",
    votos: 7,
  },
  {
    id: "fb-004",
    title: "Resumo semanal no e-mail",
    description: "Um e-mail de sexta com o que andou no funil de contratação ajudaria quem acompanha de longe.",
    type: "suggestion" as const,
    status: "closed" as const,
    priority: "low" as const,
    author: autorDoRelato("u-003"),
    createdAt: "2026-12-18T08:00:00.000Z",
    updatedAt: "2026-12-24T17:00:00.000Z",
    resolvedAt: null,
    votos: 5,
  },
];

/**
 * Preferências da conta no demo. Nasce vazio, como na API: quem nunca escolheu
 * não tem tema gravado, e o app aplica o próprio padrão.
 */
export const preferenciasDemo: Record<string, unknown> = {};

/** Quem tem acesso ao Feedback no demo: a dona da conta e o financeiro. */
export const acessosFeedbackDemo = ["u-001", "u-003"];

const salarioPorDepto: Record<string, number> = {
  Engenharia: 11800,
  Design: 9600,
  Produto: 12400,
  Financeiro: 10200,
  Operações: 7200,
};

/**
 * Folha do time no demo: o que `GET /finances/payroll` devolve, derivado do
 * próprio time — salário por área, bônus de 10% e benefício fixo, sem inventar
 * pessoa que não está em `membros`.
 */
export const folha = (() => {
  const members = membros.map((m, i) => {
    const salary = (salarioPorDepto[m.dept] ?? 9000) + i * 350;
    const bonus = Math.round(salary * 0.1);
    const benefits = 1450;
    return {
      id: m.id,
      name: m.name,
      initials: m.initials,
      avatarGradient: m.avatarGradient,
      dept: m.dept,
      role: m.role,
      salary,
      bonus,
      commission: 0,
      benefits,
      status: "ativo",
      performance: Number((4 + (i % 3) * 0.2).toFixed(1)),
      hireDate: "2024-03-11",
      costCenter: m.dept,
      totalCost: salary + bonus + benefits,
    };
  });
  const total = members.reduce((soma, m) => soma + m.totalCost, 0);
  return {
    members,
    summary: {
      totalPayroll: total,
      avgSalary: Math.round(members.reduce((soma, m) => soma + m.salary, 0) / members.length),
      avgPerformance: Number((members.reduce((soma, m) => soma + m.performance, 0) / members.length).toFixed(1)),
      payrollPctRevenue: Math.round((total / financeiro.kpis.mrr) * 100),
      headcount: members.length,
    },
  };
})();

/**
 * Saúde financeira do mês no demo: os mesmos números do overview, para as duas
 * telas nunca contarem história diferente.
 */
export const saudeFinanceira = {
  revenue: financeiro.kpis.mrr,
  expenses: financeiro.kpis.expenses,
  profit: financeiro.kpis.profit,
  margin: financeiro.kpis.profitMargin,
  costPerEmployee: Math.round(financeiro.kpis.expenses / membros.length),
  headcount: membros.length,
  healthScore: Math.round(financeiro.kpis.profitMargin),
  runway: 18,
};

/** O link público da vaga da demonstração (#966). */
export const linkPublicoDaVaga = {
  url: "https://vagas.exemplo.com/v/engenheiro-pleno-4f2a",
  token: "4f2a9c1d7b",
  expiresAt: null,
};
/**
 * Ausências da demonstração (#957).
 *
 * Uma de cada tipo, com um pedido pendente para a fila de aprovação e uma
 * ausência médica de outra pessoa — o mock esconde o tipo dela para quem não é
 * do RH, como a API faz.
 */
export type AusenciaFixture = {
  id: string;
  userId: string;
  kind: string | null;
  startDate: string;
  endDate: string;
  days: number;
  status: "solicitado" | "aprovado" | "recusado" | "cancelado";
  note: string | null;
  approvedById: string | null;
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

/**
 * Modelo de comunicado da demonstração (#1083).
 *
 * `channel` e `audience` são sugestão e podem vir vazios, como na API: o tipo
 * diz isso, senão o array infere `string` e a criação (que aceita nulo) não
 * encaixa.
 */
export type ModeloDeComunicadoFixture = {
  id: string;
  title: string;
  body: string;
  tag: string;
  tagBg: string;
  tagColor: string;
  channel: string | null;
  audience: string | null;
  createdById: string;
  createdAt: string;
  updatedAt: string;
};

export const ausencias: AusenciaFixture[] = [
  {
    id: "ab-001",
    userId: "u-001",
    kind: "ferias",
    startDate: "2027-01-12",
    endDate: "2027-01-26",
    days: 11,
    status: "solicitado",
    note: "Viagem em família, já avisei o time de design.",
    approvedById: null,
    approvedAt: null,
    createdAt: "2026-12-18T14:02:00.000Z",
    updatedAt: "2026-12-18T14:02:00.000Z",
  },
  {
    id: "ab-002",
    userId: "u-002",
    kind: "ferias",
    startDate: "2026-12-21",
    endDate: "2027-01-02",
    days: 9,
    status: "aprovado",
    note: null,
    approvedById: "u-021",
    approvedAt: "2026-12-01T11:30:00.000Z",
    createdAt: "2026-11-28T09:15:00.000Z",
    updatedAt: "2026-12-01T11:30:00.000Z",
  },
  {
    id: "ab-003",
    userId: "u-003",
    kind: "ausencia_medica",
    startDate: "2026-12-29",
    endDate: "2026-12-31",
    days: 3,
    status: "aprovado",
    note: null,
    approvedById: "u-021",
    approvedAt: "2026-12-29T08:10:00.000Z",
    createdAt: "2026-12-29T07:55:00.000Z",
    updatedAt: "2026-12-29T08:10:00.000Z",
  },
  {
    id: "ab-004",
    userId: "u-004",
    kind: "folga",
    startDate: "2027-01-05",
    endDate: "2027-01-05",
    days: 1,
    status: "recusado",
    note: "Compensação da entrega do trimestre.",
    approvedById: "u-021",
    approvedAt: "2026-12-20T16:40:00.000Z",
    createdAt: "2026-12-19T10:05:00.000Z",
    updatedAt: "2026-12-20T16:40:00.000Z",
  },
];

/** O saldo de quem está logado na demonstração: 30 dias de direito, 11 gozados. */
export const saldoDeAusencias = {
  accruedDays: 30,
  takenDays: 11,
  pendingDays: 11,
  availableDays: 19,
};

/** A regra da empresa por tipo, como a aba de ausências edita. */
export const regrasDeAusencia = [
  { kind: "ferias", entitlementDays: 30, accrualMonths: 12, minNoticeDays: 30, maxPendingDays: 30, updatedAt: "2026-12-01T12:00:00.000Z" },
  { kind: "folga", entitlementDays: 0, accrualMonths: 12, minNoticeDays: 2, maxPendingDays: 5, updatedAt: "2026-12-01T12:00:00.000Z" },
  { kind: "licenca", entitlementDays: 0, accrualMonths: 12, minNoticeDays: 0, maxPendingDays: 30, updatedAt: "2026-12-01T12:00:00.000Z" },
  { kind: "ausencia_medica", entitlementDays: 0, accrualMonths: 12, minNoticeDays: 0, maxPendingDays: 30, updatedAt: "2026-12-01T12:00:00.000Z" },
];

/** Quem está fora no dia da demonstração: nome e data de volta, sem o tipo. */
export const foraHoje = [
  { userId: "u-002", name: "Rafael Nunes", backOn: "2027-01-03", kind: null },
  { userId: "u-003", name: "Bia Ferraz", backOn: "2027-01-01", kind: null },
];
/** Modelos de comunicado da demonstração (#1083). */
export const modelosDeComunicado: ModeloDeComunicadoFixture[] = [
  {
    id: "tmpl-001",
    title: "Manutenção programada",
    body: "Na sexta, das 22h às 23h, o MonitorBoard fica fora do ar para manutenção. Nada se perde: o que estiver aberto volta no sábado.",
    tag: "Sistema",
    tagBg: "#e6f4ff",
    tagColor: "#0b62d6",
    channel: "plataforma",
    audience: "empresa",
    createdById: "u-001",
    createdAt: "2026-11-12T10:00:00.000Z",
    updatedAt: "2026-11-12T10:00:00.000Z",
  },
  {
    id: "tmpl-002",
    title: "Fechamento do trimestre",
    body: "O trimestre fecha na sexta. Até quinta, cada área atualiza os OKRs e o que ficou para o próximo ciclo.",
    tag: "Gestão",
    tagBg: "#efe9ff",
    tagColor: "#5b3df5",
    channel: "email",
    audience: "empresa",
    createdById: "u-001",
    createdAt: "2026-12-01T09:30:00.000Z",
    updatedAt: "2026-12-01T09:30:00.000Z",
  },
];
