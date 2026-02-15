export interface User {
  id: string;
  name: string;
  initials: string;
  role: "admin" | "employee";
  dept: string;
  avatarGradient: string;
}

export interface Message {
  id: string;
  name: string;
  initials: string;
  avatarColor: string;
  preview: string;
  time: string;
  unread: boolean;
}

export interface Task {
  id: string;
  title: string;
  tag: string;
  tagClass: string;
  date: string;
  assigneeInitials: string;
  assigneeColor: string;
  done: boolean;
}

export interface Notification {
  id: string;
  title: string;
  body: string;
  time: string;
  isNew: boolean;
  iconBg: string;
  iconColor: string;
  icon: string;
}

export interface TeamMember {
  id: string;
  name: string;
  dept: string;
  initials: string;
  avatarGradient: string;
  status: "online" | "away" | "offline";
  role: string;
  roleBg: string;
  roleColor: string;
}

export interface Activity {
  id: string;
  text: string;
  boldParts: string[];
  time: string;
  dotColor: string;
}

export interface Project {
  id: string;
  name: string;
  progress: number;
  color: string;
  status: string;
  statusBg: string;
  statusColor: string;
  team: string[];
  deadline: string;
}

export interface OKR {
  id: string;
  title: string;
  progress: number;
  colorClass: string;
  description: string;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  date: string;
  tag: string;
  tagBg: string;
  tagColor: string;
}

export interface Stats {
  inbox: number;
  inboxUnread: number;
  todo: number;
  todoPending: number;
  notifications: number;
  onlineNow: number;
  onlineTotal: number;
}

// ─── MOCK DATA — substitua o corpo de cada função por um fetch real ───────────

export async function fetchCurrentUser(role: "admin" | "employee"): Promise<User> {
  const users: Record<string, User> = {
    admin: {
      id: "1",
      name: "Rafael Alves",
      initials: "RA",
      role: "admin",
      dept: "Admin · Gerente",
      avatarGradient: "linear-gradient(135deg,#0071e3,#5856d6)",
    },
    employee: {
      id: "2",
      name: "Ana Beatriz",
      initials: "AB",
      role: "employee",
      dept: "Funcionário · Design",
      avatarGradient: "linear-gradient(135deg,#28cd41,#0071e3)",
    },
  };
  return users[role];
}

export async function fetchStats(): Promise<Stats> {
  return {
    inbox: 7,
    inboxUnread: 2,
    todo: 15,
    todoPending: 8,
    notifications: 3,
    onlineNow: 6,
    onlineTotal: 8,
  };
}

export async function fetchMessages(): Promise<Message[]> {
  return [
    { id: "1", name: "Carlos Lima", initials: "CL", avatarColor: "linear-gradient(135deg,#0071e3,#32ade6)", preview: "Preciso de acesso ao servidor de produção...", time: "09:41", unread: true },
    { id: "2", name: "Mariana Costa", initials: "MC", avatarColor: "linear-gradient(135deg,#af52de,#5856d6)", preview: "Relatório do Q1 finalizado, você pode revisar?", time: "08:30", unread: true },
    { id: "3", name: "Pedro Souza", initials: "PS", avatarColor: "linear-gradient(135deg,#28cd41,#0071e3)", preview: "A reunião de amanhã foi confirmada às 10h.", time: "Ontem", unread: false },
    { id: "4", name: "Juliana Rocha", initials: "JR", avatarColor: "linear-gradient(135deg,#ff9500,#ff3b30)", preview: "Atualização do projeto Omega — etapa 2 concluída", time: "Ontem", unread: false },
    { id: "5", name: "Fernando Dias", initials: "FD", avatarColor: "linear-gradient(135deg,#5856d6,#af52de)", preview: "Você tem os arquivos do cliente Brasiltech?", time: "Seg", unread: false },
    { id: "6", name: "Lucia Fernandes", initials: "LF", avatarColor: "linear-gradient(135deg,#32ade6,#28cd41)", preview: "Deploy feito com sucesso no ambiente de homologação", time: "Sex", unread: false },
    { id: "7", name: "Sistema", initials: "S!", avatarColor: "linear-gradient(135deg,#ff3b30,#ff9500)", preview: "Backup automático concluído — 14/02 02:00", time: "Sex", unread: false },
  ];
}

export async function fetchTasks(): Promise<Task[]> {
  return [
    { id: "1", title: "Revisar proposta comercial — Brasiltech", tag: "Urgente", tagClass: "tag-urgent", date: "Hoje", assigneeInitials: "RA", assigneeColor: "#0071e3", done: false },
    { id: "2", title: "Aprovar layouts do novo dashboard", tag: "Design", tagClass: "tag-design", date: "Hoje", assigneeInitials: "AB", assigneeColor: "#af52de", done: false },
    { id: "3", title: "Revisar PRs do sprint #14", tag: "Dev", tagClass: "tag-dev", date: "Amanhã", assigneeInitials: "PS", assigneeColor: "#5856d6", done: false },
    { id: "4", title: "Enviar notas da reunião de onboarding", tag: "Reunião", tagClass: "tag-meeting", date: "Amanhã", assigneeInitials: "MC", assigneeColor: "#32ade6", done: false },
    { id: "5", title: "Atualizar documentação da API v2", tag: "Dev", tagClass: "tag-dev", date: "16 Fev", assigneeInitials: "FD", assigneeColor: "#5856d6", done: false },
    { id: "6", title: "Criar campanha de email — março", tag: "Mkt", tagClass: "tag-mkt", date: "17 Fev", assigneeInitials: "JR", assigneeColor: "#ff9500", done: false },
    { id: "7", title: "Configurar pipeline CI/CD para staging", tag: "Dev", tagClass: "tag-dev", date: "18 Fev", assigneeInitials: "PS", assigneeColor: "#5856d6", done: false },
    { id: "8", title: "Planejar offsite da equipe — T1", tag: "Reunião", tagClass: "tag-meeting", date: "20 Fev", assigneeInitials: "RA", assigneeColor: "#0071e3", done: false },
  ];
}

export async function fetchNotifications(): Promise<Notification[]> {
  return [
    { id: "1", title: "Nova mensagem de Carlos Lima", body: "Preciso de acesso ao servidor de produção com urgência.", time: "Há 12 min", isNew: true, iconBg: "var(--blue-tint)", iconColor: "var(--blue)", icon: "mail" },
    { id: "2", title: "Sprint #14 atrasado", body: "2 tarefas críticas ainda não foram concluídas.", time: "Há 1h", isNew: true, iconBg: "var(--red-tint)", iconColor: "var(--red)", icon: "alert-circle" },
    { id: "3", title: "PR aprovado — Ana Beatriz", body: "Dashboard v2: componentes de gráfico foram aprovados.", time: "Há 2h", isNew: true, iconBg: "var(--green-tint)", iconColor: "var(--green)", icon: "check-circle" },
    { id: "4", title: "Reunião em 30 minutos", body: "Sprint Review com toda a equipe — Sala A.", time: "Há 3h", isNew: false, iconBg: "var(--purple-tint)", iconColor: "var(--purple)", icon: "calendar" },
    { id: "5", title: "Relatório mensal disponível", body: "O relatório de janeiro já pode ser baixado.", time: "Ontem", isNew: false, iconBg: "var(--orange-tint)", iconColor: "var(--orange)", icon: "file-text" },
    { id: "6", title: "Novo membro adicionado", body: "Lucas Mendes entrou no time de Desenvolvimento.", time: "Há 2 dias", isNew: false, iconBg: "var(--blue-tint)", iconColor: "var(--blue)", icon: "user-plus" },
  ];
}

export async function fetchTeam(): Promise<TeamMember[]> {
  return [
    { id: "1", name: "Rafael Alves", dept: "Gestão · Admin", initials: "RA", avatarGradient: "linear-gradient(135deg,#0071e3,#5856d6)", status: "online", role: "Admin", roleBg: "var(--blue-tint)", roleColor: "var(--blue)" },
    { id: "2", name: "Ana Beatriz", dept: "Design · UI/UX", initials: "AB", avatarGradient: "linear-gradient(135deg,#28cd41,#0071e3)", status: "online", role: "Designer", roleBg: "var(--purple-tint)", roleColor: "var(--purple)" },
    { id: "3", name: "Pedro Souza", dept: "Desenvolvimento · Back", initials: "PS", avatarGradient: "linear-gradient(135deg,#5856d6,#af52de)", status: "online", role: "Dev", roleBg: "var(--blue-tint)", roleColor: "var(--blue)" },
    { id: "4", name: "Mariana Costa", dept: "Produtos · PM", initials: "MC", avatarGradient: "linear-gradient(135deg,#af52de,#5856d6)", status: "online", role: "PM", roleBg: "var(--orange-tint)", roleColor: "var(--orange)" },
    { id: "5", name: "Fernando Dias", dept: "Desenvolvimento · Front", initials: "FD", avatarGradient: "linear-gradient(135deg,#0071e3,#32ade6)", status: "away", role: "Dev", roleBg: "var(--blue-tint)", roleColor: "var(--blue)" },
    { id: "6", name: "Juliana Rocha", dept: "Comercial · SDR", initials: "JR", avatarGradient: "linear-gradient(135deg,#ff9500,#ff3b30)", status: "online", role: "Comercial", roleBg: "var(--green-tint)", roleColor: "var(--green)" },
    { id: "7", name: "Lucas Mendes", dept: "Desenvolvimento · Front", initials: "LM", avatarGradient: "linear-gradient(135deg,#32ade6,#5856d6)", status: "offline", role: "Dev", roleBg: "var(--blue-tint)", roleColor: "var(--blue)" },
    { id: "8", name: "Lucia Fernandes", dept: "DevOps · Infra", initials: "LF", avatarGradient: "linear-gradient(135deg,#28cd41,#32ade6)", status: "away", role: "DevOps", roleBg: "var(--red-tint)", roleColor: "var(--red)" },
  ];
}

export async function fetchActivity(): Promise<Activity[]> {
  return [
    { id: "1", text: "{Ana Beatriz} enviou os novos layouts do dashboard para revisão", boldParts: ["Ana Beatriz"], time: "Há 15 min", dotColor: "var(--blue)" },
    { id: "2", text: "{Pedro Souza} fez deploy no ambiente de homologação", boldParts: ["Pedro Souza"], time: "Há 42 min", dotColor: "var(--green)" },
    { id: "3", text: "{Mariana Costa} criou o projeto {Omega v2}", boldParts: ["Mariana Costa", "Omega v2"], time: "Há 1h", dotColor: "var(--purple)" },
    { id: "4", text: "{Rafael Alves} aprovou 3 PRs do sprint #14", boldParts: ["Rafael Alves"], time: "Há 2h", dotColor: "var(--orange)" },
    { id: "5", text: "{Sistema} executou backup automático com sucesso", boldParts: ["Sistema"], time: "Há 4h", dotColor: "var(--text4)" },
  ];
}

export async function fetchProjects(): Promise<Project[]> {
  return [
    { id: "1", name: "Dashboard v2", progress: 78, color: "var(--blue)", status: "Em andamento", statusBg: "var(--blue-tint)", statusColor: "var(--blue)", team: ["RA", "AB", "PS"], deadline: "28 Fev" },
    { id: "2", name: "API de Integração", progress: 45, color: "var(--purple)", status: "Em andamento", statusBg: "var(--purple-tint)", statusColor: "var(--purple)", team: ["PS", "FD", "LF"], deadline: "15 Mar" },
    { id: "3", name: "Campanha Q1", progress: 90, color: "var(--green)", status: "Concluindo", statusBg: "var(--green-tint)", statusColor: "var(--green)", team: ["JR", "MC"], deadline: "18 Fev" },
    { id: "4", name: "App Mobile Inserth", progress: 22, color: "var(--orange)", status: "Iniciando", statusBg: "var(--orange-tint)", statusColor: "var(--orange)", team: ["AB", "FD", "LM"], deadline: "30 Abr" },
  ];
}

export async function fetchOKRs(): Promise<OKR[]> {
  return [
    { id: "1", title: "Crescimento de receita em 30%", progress: 68, colorClass: "okr-blue", description: "Expandir base de clientes e aumentar ticket médio" },
    { id: "2", title: "NPS acima de 72 pontos", progress: 82, colorClass: "okr-green", description: "Melhorar suporte e experiência do produto" },
    { id: "3", title: "Reduzir time-to-deploy em 40%", progress: 54, colorClass: "okr-purple", description: "Automatizar pipelines e melhorar processos CI/CD" },
    { id: "4", title: "Lançar 3 novas integrações", progress: 33, colorClass: "okr-orange", description: "Conectar com Slack, Jira e Salesforce" },
  ];
}

export async function fetchAnnouncements(): Promise<Announcement[]> {
  return [
    { id: "1", title: "Novo processo de code review aprovado", body: "A partir desta semana, todos os PRs precisam de 2 aprovações antes do merge. Detalhes na wiki.", date: "14 Fev", tag: "Update", tagBg: "var(--blue-tint)", tagColor: "var(--blue)" },
    { id: "2", title: "Inserth fechou parceria com TechBrasil!", body: "Grande conquista do time comercial. Contrato assinado por 24 meses — celebrações na sexta!", date: "13 Fev", tag: "Conquista", tagBg: "var(--green-tint)", tagColor: "var(--green)" },
    { id: "3", title: "Manutenção programada — Sábado 00h–04h", body: "Os sistemas ficarão indisponíveis para atualização da infra. Planeje suas atividades.", date: "12 Fev", tag: "Urgente", tagBg: "var(--red-tint)", tagColor: "var(--red)" },
    { id: "4", title: "Bem-vindo Lucas Mendes ao time de Dev!", body: "Lucas inicia nesta segunda no squad de frontend. Passem para se apresentar!", date: "10 Fev", tag: "Equipe", tagBg: "var(--purple-tint)", tagColor: "var(--purple)" },
  ];
}