import { PrismaClient, RoleName, UserStatus, AccountStatus, TaskStatus, TaskPriority, ProjectStatus, NotificationType, AuditAction, TransactionType } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  const hash = (p: string) => bcrypt.hashSync(p, 12);

  // Senha dos usuários de demonstração: vem do ambiente, nunca do código.
  // Ex.: SEED_PASSWORD=minha-senha npm run prisma:seed
  const seedPassword = process.env.SEED_PASSWORD;
  if (!seedPassword) {
    console.error('Defina SEED_PASSWORD no ambiente antes de rodar o seed.');
    process.exit(1);
  }

  const usersData = [
    { email: 'rafael@inserth.com',   name: 'Rafael Alves',    initials: 'RA', dept: 'Gestão · Admin',           roleName: RoleName.admin,           avatarGradient: 'linear-gradient(135deg,#0071e3,#5856d6)', status: UserStatus.online },
    { email: 'ana@inserth.com',      name: 'Ana Beatriz',     initials: 'AB', dept: 'Design · UI/UX',            roleName: RoleName.senior_designer,  avatarGradient: 'linear-gradient(135deg,#28cd41,#0071e3)', status: UserStatus.online },
    { email: 'pedro@inserth.com',    name: 'Pedro Souza',     initials: 'PS', dept: 'Desenvolvimento · Back',    roleName: RoleName.senior_dev,       avatarGradient: 'linear-gradient(135deg,#5856d6,#af52de)', status: UserStatus.online },
    { email: 'mariana@inserth.com',  name: 'Mariana Costa',   initials: 'MC', dept: 'Produtos · PM',             roleName: RoleName.senior_pm,        avatarGradient: 'linear-gradient(135deg,#af52de,#5856d6)', status: UserStatus.online },
    { email: 'fernando@inserth.com', name: 'Fernando Dias',   initials: 'FD', dept: 'Desenvolvimento · Front',   roleName: RoleName.junior_dev,       avatarGradient: 'linear-gradient(135deg,#0071e3,#32ade6)', status: UserStatus.away },
    { email: 'juliana@inserth.com',  name: 'Juliana Rocha',   initials: 'JR', dept: 'Comercial · SDR',           roleName: RoleName.employee,         avatarGradient: 'linear-gradient(135deg,#ff9500,#ff3b30)', status: UserStatus.online },
    { email: 'lucas@inserth.com',    name: 'Lucas Mendes',    initials: 'LM', dept: 'Desenvolvimento · Front',   roleName: RoleName.junior_dev,       avatarGradient: 'linear-gradient(135deg,#32ade6,#5856d6)', status: UserStatus.offline },
    { email: 'lucia@inserth.com',    name: 'Lucia Fernandes', initials: 'LF', dept: 'DevOps · Infra',            roleName: RoleName.devops,           avatarGradient: 'linear-gradient(135deg,#28cd41,#32ade6)', status: UserStatus.away },
  ];

  const users: any[] = [];
  for (const u of usersData) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: {
        ...u,
        passwordHash: hash(seedPassword),
        emailVerified: true,
        accountStatus: AccountStatus.active,
        lastLoginAt: new Date(),
      },
    });
    users.push(user);
  }
  console.log(`✓ ${users.length} users created`);

  const projectsData = [
    { name: 'Dashboard v2',        progress: 78, color: 'var(--blue)',   status: ProjectStatus.active,    statusLabel: 'Em andamento', deadline: new Date('2025-02-28') },
    { name: 'API de Integração',   progress: 45, color: 'var(--purple)', status: ProjectStatus.active,    statusLabel: 'Em andamento', deadline: new Date('2025-03-15') },
    { name: 'Campanha Q1',         progress: 90, color: 'var(--green)',  status: ProjectStatus.active,    statusLabel: 'Concluindo',   deadline: new Date('2025-02-18') },
    { name: 'App Mobile Inserth',  progress: 22, color: 'var(--orange)', status: ProjectStatus.planning,  statusLabel: 'Iniciando',    deadline: new Date('2025-04-30') },
  ];

  const projects: any[] = [];
  for (const p of projectsData) {
    const proj = await prisma.project.upsert({
      where: { id: p.name.toLowerCase().replace(/\s/g, '-') },
      update: {},
      create: { id: p.name.toLowerCase().replace(/\s/g, '-'), ...p },
    });
    projects.push(proj);
  }
  console.log(`✓ ${projects.length} projects created`);

  const tasksData = [
    { title: 'Revisar proposta comercial — Brasiltech',  tag: 'Urgente',  tagClass: 'tag-urgent',   status: TaskStatus.todo,      priority: TaskPriority.urgent, assigneeId: users[0].id, creatorId: users[0].id },
    { title: 'Aprovar layouts do novo dashboard',         tag: 'Design',   tagClass: 'tag-design',   status: TaskStatus.todo,      priority: TaskPriority.high,   assigneeId: users[1].id, creatorId: users[0].id },
    { title: 'Revisar PRs do sprint #14',                tag: 'Dev',      tagClass: 'tag-dev',      status: TaskStatus.in_progress, priority: TaskPriority.medium, assigneeId: users[2].id, creatorId: users[0].id },
    { title: 'Enviar notas da reunião de onboarding',    tag: 'Reunião',  tagClass: 'tag-meeting',  status: TaskStatus.todo,      priority: TaskPriority.medium, assigneeId: users[3].id, creatorId: users[0].id },
    { title: 'Atualizar documentação da API v2',         tag: 'Dev',      tagClass: 'tag-dev',      status: TaskStatus.todo,      priority: TaskPriority.medium, assigneeId: users[4].id, creatorId: users[2].id },
    { title: 'Criar campanha de email — março',          tag: 'Mkt',      tagClass: 'tag-mkt',      status: TaskStatus.todo,      priority: TaskPriority.low,    assigneeId: users[5].id, creatorId: users[3].id },
    { title: 'Configurar pipeline CI/CD para staging',   tag: 'Dev',      tagClass: 'tag-dev',      status: TaskStatus.in_progress, priority: TaskPriority.high,   assigneeId: users[2].id, creatorId: users[0].id },
    { title: 'Planejar offsite da equipe — T1',          tag: 'Reunião',  tagClass: 'tag-meeting',  status: TaskStatus.todo,      priority: TaskPriority.low,    assigneeId: users[0].id, creatorId: users[0].id },
  ];

  for (const t of tasksData) {
    await prisma.task.create({ data: { ...t, dueDate: new Date(Date.now() + 86400000 * 3) } });
  }
  console.log(`✓ ${tasksData.length} tasks created`);

  const announcementsData = [
    { title: 'Novo processo de code review aprovado', body: 'A partir desta semana, todos os PRs precisam de 2 aprovações antes do merge.', tag: 'Update',   tagBg: 'var(--blue-tint)',   tagColor: 'var(--blue)' },
    { title: 'Inserth fechou parceria com TechBrasil!', body: 'Grande conquista do time comercial. Contrato assinado por 24 meses.',      tag: 'Conquista', tagBg: 'var(--green-tint)',  tagColor: 'var(--green)' },
    { title: 'Manutenção programada — Sábado 00h–04h', body: 'Os sistemas ficarão indisponíveis para atualização da infra.',              tag: 'Urgente',   tagBg: 'var(--red-tint)',    tagColor: 'var(--red)' },
    { title: 'Bem-vindo Lucas Mendes ao time de Dev!', body: 'Lucas inicia nesta segunda no squad de frontend.',                          tag: 'Equipe',    tagBg: 'var(--purple-tint)', tagColor: 'var(--purple)' },
  ];

  for (const a of announcementsData) {
    await prisma.announcement.create({ data: { ...a, authorId: users[0].id } });
  }
  console.log(`✓ ${announcementsData.length} announcements created`);

  const okrsData = [
    { title: 'Crescimento de receita em 30%', progress: 68, colorClass: 'okr-blue',   description: 'Expandir base de clientes e aumentar ticket médio' },
    { title: 'NPS acima de 72 pontos',        progress: 82, colorClass: 'okr-green',  description: 'Melhorar suporte e experiência do produto' },
    { title: 'Reduzir time-to-deploy em 40%', progress: 54, colorClass: 'okr-purple', description: 'Automatizar pipelines e melhorar processos CI/CD' },
    { title: 'Lançar 3 novas integrações',    progress: 33, colorClass: 'okr-orange', description: 'Conectar com Slack, Jira e Salesforce' },
  ];

  for (const o of okrsData) {
    await prisma.oKR.create({ data: o });
  }
  console.log(`✓ ${okrsData.length} OKRs created`);

  const txData = [
    { description: 'Fatura Brasiltech — Fev/25',    amount: 24000,  type: TransactionType.revenue,  category: 'Receita',  tag: 'Receita', tagColor: 'var(--green)' },
    { description: 'AWS — Infraestrutura Fev',       amount: 4320,   type: TransactionType.expense,  category: 'Infra',    tag: 'Infra',   tagColor: 'var(--purple)' },
    { description: 'Fatura TechBrasil — Fev/25',    amount: 18500,  type: TransactionType.revenue,  category: 'Receita',  tag: 'Receita', tagColor: 'var(--green)' },
    { description: 'Folha Fev/25',                  amount: 68400,  type: TransactionType.expense,  category: 'Folha',    tag: 'Folha',   tagColor: 'var(--blue)' },
    { description: 'Google Workspace — Fev',         amount: 1240,   type: TransactionType.expense,  category: 'SaaS',     tag: 'SaaS',    tagColor: 'var(--teal)' },
    { description: 'Fatura Nexus Ltda — Jan/25',    amount: 31000,  type: TransactionType.revenue,  category: 'Receita',  tag: 'Receita', tagColor: 'var(--green)' },
  ];

  for (const tx of txData) {
    await prisma.financeTransaction.create({ data: { ...tx, createdById: users[0].id } });
  }
  console.log(`✓ ${txData.length} finance transactions created`);

  await prisma.kudos.createMany({
    data: [
      { giverId: users[0].id, toId: users[1].id, message: 'Entrega incrível do Dashboard v2 🚀' },
      { giverId: users[3].id, toId: users[2].id, message: 'Deploy zero-downtime, mestre 🏆' },
      { giverId: users[5].id, toId: users[6].id, message: 'Boas-vindas ao time! 🎉' },
    ]
  });
  console.log('✓ Kudos created');

  await prisma.auditLog.create({
    data: {
      userId: users[0].id,
      action: AuditAction.login,
      resource: 'auth',
      ipAddress: '127.0.0.1',
      metadata: { seed: true },
    },
  });

  console.log('\n✅ Seed complete!');
  console.log('\nCredenciais de acesso:');
  console.log('  Email: rafael@inserth.com (admin)');
  console.log('  Email: ana@inserth.com    (designer)');
  console.log('  Senha: a definida em SEED_PASSWORD');
}

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
