import {
  PrismaClient,
  RoleName,
  UserStatus,
  AccountStatus,
  TaskStatus,
  TaskPriority,
  ProjectStatus,
  NotificationType,
  AuditAction,
  TransactionType,
  HiringStage,
  FeedbackType,
  FeedbackStatus,
  CalendarEventType,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';

/**
 * Seed de demonstração (#196), idempotente.
 *
 * Regra do arquivo: **rodar duas vezes tem de dar o mesmo banco**. Cada linha de demonstração tem id
 * fixo (`seed-...`) e entra por `upsert`, então rodar de novo atualiza em vez de duplicar — antes,
 * `create` puro duplicava tarefa, comunicado e lançamento financeiro na segunda rodada.
 *
 * Cobre as telas que existem: pessoas, projetos e equipe, tarefas, comunicados, OKR, financeiro,
 * kudos, RH (notas, vagas, pulse), feedback, agenda, notificações, mensagens e atividade.
 *
 * Senha dos usuários: `SEED_PASSWORD` do ambiente, nunca do código.
 */
const prisma = new PrismaClient();

const id = (slug: string) => `seed-${slug}`;
const diasAtras = (dias: number) => new Date(Date.now() - dias * 86_400_000);
const dia = (dias: number) => diasAtras(-dias).toISOString().slice(0, 10);

async function seedUsers(senha: string) {
  const pessoas = [
    { email: 'rafael@inserth.com',   name: 'Rafael Alves',    initials: 'RA', dept: 'Gestão · Admin',         roleName: RoleName.admin,           avatarGradient: 'linear-gradient(135deg,#0071e3,#5856d6)', status: UserStatus.online },
    { email: 'ana@inserth.com',      name: 'Ana Beatriz',     initials: 'AB', dept: 'Design · UI/UX',          roleName: RoleName.senior_designer, avatarGradient: 'linear-gradient(135deg,#28cd41,#0071e3)', status: UserStatus.online },
    { email: 'pedro@inserth.com',    name: 'Pedro Souza',     initials: 'PS', dept: 'Desenvolvimento · Back',  roleName: RoleName.senior_dev,      avatarGradient: 'linear-gradient(135deg,#5856d6,#af52de)', status: UserStatus.online },
    { email: 'mariana@inserth.com',  name: 'Mariana Costa',   initials: 'MC', dept: 'Produtos · PM',           roleName: RoleName.senior_pm,       avatarGradient: 'linear-gradient(135deg,#af52de,#5856d6)', status: UserStatus.online },
    { email: 'fernando@inserth.com', name: 'Fernando Dias',   initials: 'FD', dept: 'Desenvolvimento · Front', roleName: RoleName.junior_dev,      avatarGradient: 'linear-gradient(135deg,#0071e3,#32ade6)', status: UserStatus.away },
    { email: 'juliana@inserth.com',  name: 'Juliana Rocha',   initials: 'JR', dept: 'Comercial · SDR',         roleName: RoleName.employee,        avatarGradient: 'linear-gradient(135deg,#ff9500,#ff3b30)', status: UserStatus.online },
    { email: 'lucas@inserth.com',    name: 'Lucas Mendes',    initials: 'LM', dept: 'Desenvolvimento · Front', roleName: RoleName.junior_dev,      avatarGradient: 'linear-gradient(135deg,#32ade6,#5856d6)', status: UserStatus.offline },
    { email: 'lucia@inserth.com',    name: 'Lucia Fernandes', initials: 'LF', dept: 'DevOps · Infra',          roleName: RoleName.devops,          avatarGradient: 'linear-gradient(135deg,#28cd41,#32ade6)', status: UserStatus.away },
  ];

  const usuarios: any[] = [];
  for (const pessoa of pessoas) {
    usuarios.push(
      await prisma.user.upsert({
        where: { email: pessoa.email },
        update: {
          name: pessoa.name,
          initials: pessoa.initials,
          dept: pessoa.dept,
          roleName: pessoa.roleName,
        },
        create: {
          ...pessoa,
          passwordHash: bcrypt.hashSync(senha, 12),
          emailVerified: true,
          accountStatus: AccountStatus.active,
          lastLoginAt: new Date(),
        },
      }),
    );
  }

  console.log(`✓ ${usuarios.length} usuários`);
  return usuarios;
}

async function seedProjects(usuarios: any[]) {
  const projetos = [
    { slug: 'projeto-dashboard', name: 'Dashboard v2',       progress: 78, color: 'var(--blue)',   status: ProjectStatus.active,   statusLabel: 'Em andamento', deadline: diasAtras(30) },
    { slug: 'projeto-api',       name: 'API de Integração',  progress: 45, color: 'var(--purple)', status: ProjectStatus.active,   statusLabel: 'Em andamento', deadline: diasAtras(14) },
    { slug: 'projeto-campanha',  name: 'Campanha Q1',        progress: 90, color: 'var(--green)',  status: ProjectStatus.active,   statusLabel: 'Concluindo',   deadline: diasAtras(45) },
    { slug: 'projeto-mobile',    name: 'App Mobile Inserth', progress: 22, color: 'var(--orange)', status: ProjectStatus.planning, statusLabel: 'Iniciando',    deadline: diasAtras(120) },
  ];

  const criados: any[] = [];
  for (const { slug, ...dados } of projetos) {
    criados.push(
      await prisma.project.upsert({
        where: { id: id(slug) },
        update: { progress: dados.progress, status: dados.status, statusLabel: dados.statusLabel },
        create: { id: id(slug), ...dados },
      }),
    );
  }

  const equipe = [
    { projeto: 0, pessoa: 0, cargo: 'owner' },
    { projeto: 0, pessoa: 1, cargo: 'designer' },
    { projeto: 0, pessoa: 4, cargo: 'dev' },
    { projeto: 1, pessoa: 2, cargo: 'owner' },
    { projeto: 1, pessoa: 7, cargo: 'devops' },
    { projeto: 2, pessoa: 5, cargo: 'owner' },
    { projeto: 3, pessoa: 3, cargo: 'owner' },
  ];

  for (const linha of equipe) {
    await prisma.projectMember.upsert({
      where: {
        projectId_userId: {
          projectId: criados[linha.projeto].id,
          userId: usuarios[linha.pessoa].id,
        },
      },
      update: { role: linha.cargo },
      create: {
        projectId: criados[linha.projeto].id,
        userId: usuarios[linha.pessoa].id,
        role: linha.cargo,
      },
    });
  }

  console.log(`✓ ${criados.length} projetos e a equipe de cada um`);
  return criados;
}

async function seedTasks(usuarios: any[], projetos: any[]) {
  const tarefas = [
    { title: 'Revisar proposta comercial — Brasiltech', tag: 'Urgente', tagClass: 'tag-urgent',  status: TaskStatus.todo,        priority: TaskPriority.urgent, assignee: 0, creator: 0, projeto: 0 },
    { title: 'Aprovar layouts do novo dashboard',       tag: 'Design',  tagClass: 'tag-design',  status: TaskStatus.todo,        priority: TaskPriority.high,   assignee: 1, creator: 0, projeto: 0 },
    { title: 'Revisar PRs do sprint #14',               tag: 'Dev',     tagClass: 'tag-dev',     status: TaskStatus.in_progress, priority: TaskPriority.medium, assignee: 2, creator: 0, projeto: 1 },
    { title: 'Enviar notas da reunião de onboarding',   tag: 'Reunião', tagClass: 'tag-meeting', status: TaskStatus.todo,        priority: TaskPriority.medium, assignee: 3, creator: 0, projeto: null },
    { title: 'Atualizar documentação da API v2',        tag: 'Dev',     tagClass: 'tag-dev',     status: TaskStatus.todo,        priority: TaskPriority.medium, assignee: 4, creator: 2, projeto: 1 },
    { title: 'Criar campanha de email — março',         tag: 'Mkt',     tagClass: 'tag-mkt',     status: TaskStatus.todo,        priority: TaskPriority.low,    assignee: 5, creator: 3, projeto: 2 },
    { title: 'Configurar pipeline CI/CD para staging',  tag: 'Dev',     tagClass: 'tag-dev',     status: TaskStatus.in_progress, priority: TaskPriority.high,   assignee: 7, creator: 0, projeto: 1 },
    { title: 'Planejar offsite da equipe — T1',         tag: 'Reunião', tagClass: 'tag-meeting', status: TaskStatus.done,        priority: TaskPriority.low,    assignee: 0, creator: 0, projeto: null },
  ];

  for (const [indice, tarefa] of tarefas.entries()) {
    const dados = {
      title: tarefa.title,
      tag: tarefa.tag,
      tagClass: tarefa.tagClass,
      status: tarefa.status,
      priority: tarefa.priority,
      dueDate: diasAtras(-3),
      completedAt: tarefa.status === TaskStatus.done ? diasAtras(1) : null,
      assigneeId: usuarios[tarefa.assignee].id,
      creatorId: usuarios[tarefa.creator].id,
      projectId: tarefa.projeto === null ? null : projetos[tarefa.projeto].id,
    };

    await prisma.task.upsert({
      where: { id: id(`tarefa-${indice + 1}`) },
      update: { status: dados.status, dueDate: dados.dueDate, completedAt: dados.completedAt },
      create: { id: id(`tarefa-${indice + 1}`), ...dados },
    });
  }

  console.log(`✓ ${tarefas.length} tarefas`);
}

async function seedAnnouncements(usuarios: any[]) {
  const comunicados = [
    { title: 'Novo processo de code review aprovado', body: 'A partir desta semana, todos os PRs precisam de 2 aprovações antes do merge.', tag: 'Update',    tagBg: 'var(--blue-tint)',   tagColor: 'var(--blue)',   pinned: true },
    { title: 'Inserth fechou parceria com TechBrasil!', body: 'Grande conquista do time comercial. Contrato assinado por 24 meses.',    tag: 'Conquista', tagBg: 'var(--green-tint)',  tagColor: 'var(--green)',  pinned: false },
    { title: 'Manutenção programada — sábado 00h–04h', body: 'Os sistemas ficarão indisponíveis para atualização da infra.',             tag: 'Urgente',   tagBg: 'var(--red-tint)',    tagColor: 'var(--red)',    pinned: false },
    { title: 'Bem-vindo Lucas Mendes ao time de Dev!',  body: 'Lucas inicia nesta segunda no squad de frontend.',                        tag: 'Equipe',    tagBg: 'var(--purple-tint)', tagColor: 'var(--purple)', pinned: false },
  ];

  for (const [indice, comunicado] of comunicados.entries()) {
    await prisma.announcement.upsert({
      where: { id: id(`aviso-${indice + 1}`) },
      update: { title: comunicado.title, body: comunicado.body },
      create: { id: id(`aviso-${indice + 1}`), ...comunicado, authorId: usuarios[0].id },
    });
  }

  console.log(`✓ ${comunicados.length} comunicados`);
}

async function seedOkrs(projetos: any[]) {
  const okrs = [
    { title: 'Crescimento de receita em 30%', progress: 68, colorClass: 'okr-blue',   description: 'Expandir base de clientes e aumentar ticket médio', projeto: 2 },
    { title: 'NPS acima de 72 pontos',        progress: 82, colorClass: 'okr-green',  description: 'Melhorar suporte e experiência do produto',         projeto: null },
    { title: 'Reduzir time-to-deploy em 40%', progress: 54, colorClass: 'okr-purple', description: 'Automatizar pipelines e melhorar processos CI/CD',  projeto: 1 },
    { title: 'Lançar 3 novas integrações',    progress: 33, colorClass: 'okr-orange', description: 'Conectar com Slack, Jira e Salesforce',             projeto: 1 },
  ];

  for (const [indice, okr] of okrs.entries()) {
    const dados = {
      title: okr.title,
      description: okr.description,
      progress: okr.progress,
      colorClass: okr.colorClass,
      quarter: 'Q4',
      year: new Date().getFullYear(),
      projectId: okr.projeto === null ? null : projetos[okr.projeto].id,
    };

    await prisma.oKR.upsert({
      where: { id: id(`okr-${indice + 1}`) },
      update: { progress: dados.progress },
      create: { id: id(`okr-${indice + 1}`), ...dados },
    });
  }

  console.log(`✓ ${okrs.length} OKRs`);
}

async function seedFinance(usuarios: any[]) {
  const lancamentos = [
    { description: 'Fatura Brasiltech — Fev/25', amount: 24000, type: TransactionType.revenue, category: 'Receita', tag: 'Receita', tagColor: 'var(--green)' },
    { description: 'AWS — Infraestrutura Fev',   amount: 4320,  type: TransactionType.expense, category: 'Infra',   tag: 'Infra',   tagColor: 'var(--purple)' },
    { description: 'Fatura TechBrasil — Fev/25', amount: 18500, type: TransactionType.revenue, category: 'Receita', tag: 'Receita', tagColor: 'var(--green)' },
    { description: 'Folha Fev/25',               amount: 68400, type: TransactionType.expense, category: 'Folha',   tag: 'Folha',   tagColor: 'var(--blue)' },
    { description: 'Google Workspace — Fev',     amount: 1240,  type: TransactionType.expense, category: 'SaaS',    tag: 'SaaS',    tagColor: 'var(--teal)' },
    { description: 'Fatura Nexus Ltda — Jan/25', amount: 31000, type: TransactionType.revenue, category: 'Receita', tag: 'Receita', tagColor: 'var(--green)' },
  ];

  for (const [indice, lancamento] of lancamentos.entries()) {
    await prisma.financeTransaction.upsert({
      where: { id: id(`fin-${indice + 1}`) },
      update: { amount: lancamento.amount },
      create: {
        id: id(`fin-${indice + 1}`),
        ...lancamento,
        date: diasAtras(30 - indice * 3),
        createdById: usuarios[0].id,
      },
    });
  }

  console.log(`✓ ${lancamentos.length} lançamentos financeiros`);
}

async function seedHr(usuarios: any[]) {
  const vagas = [
    { slug: 'vaga-1', title: 'Pessoa Desenvolvedora Backend (Rust)', dept: 'Desenvolvimento', stage: HiringStage.technical, candidateCount: 7,  urgency: 'Alta',   urgencyColor: 'var(--red)',  deadline: diasAtras(-20) },
    { slug: 'vaga-2', title: 'Designer de Produto Pleno',            dept: 'Design',          stage: HiringStage.interview, candidateCount: 4,  urgency: 'Normal', urgencyColor: 'var(--blue)', deadline: diasAtras(-35) },
    { slug: 'vaga-3', title: 'Analista de Dados',                    dept: 'Dados',           stage: HiringStage.screening, candidateCount: 11, urgency: 'Normal', urgencyColor: 'var(--blue)', deadline: diasAtras(-50) },
  ];

  for (const { slug, ...dados } of vagas) {
    await prisma.hiringRole.upsert({
      where: { id: id(slug) },
      update: { candidateCount: dados.candidateCount, stage: dados.stage },
      create: { id: id(slug), ...dados, open: true },
    });
  }

  const ano = new Date().getFullYear();
  const semana = Math.ceil((Date.now() - new Date(ano, 0, 1).getTime()) / 604_800_000);
  await prisma.pulseSurvey.upsert({
    where: { week_year: { week: semana, year: ano } },
    update: { responseCount: 7 },
    create: {
      week: semana,
      year: ano,
      satisfaction: 78,
      workload: 62,
      recognition: 71,
      alignment: 84,
      responseCount: 7,
      totalExpected: usuarios.length,
    },
  });

  const notas = [
    { slug: 'nota-1', assunto: 4, title: 'Plano de desenvolvimento', body: 'Acompanhamento semanal de Rust por 6 semanas, com revisão de PR em par.' },
    { slug: 'nota-2', assunto: 5, title: 'Feedback do onboarding',   body: 'Primeiro mês fechado com meta batida; ajustar acesso ao CRM.' },
  ];

  for (const nota of notas) {
    await prisma.hrNote.upsert({
      where: { id: id(nota.slug) },
      update: { body: nota.body },
      create: {
        id: id(nota.slug),
        subjectId: usuarios[nota.assunto].id,
        authorId: usuarios[0].id,
        title: nota.title,
        body: nota.body,
        private: true,
      },
    });
  }

  const kudos = [
    { giverId: usuarios[0].id, toId: usuarios[1].id, message: 'Entrega incrível do Dashboard v2 🚀' },
    { giverId: usuarios[3].id, toId: usuarios[2].id, message: 'Deploy zero-downtime, mestre 🏆' },
    { giverId: usuarios[5].id, toId: usuarios[6].id, message: 'Boas-vindas ao time! 🎉' },
  ];

  for (const [indice, item] of kudos.entries()) {
    await prisma.kudos.upsert({
      where: { id: id(`kudos-${indice + 1}`) },
      update: {},
      create: { id: id(`kudos-${indice + 1}`), ...item },
    });
  }

  console.log(`✓ ${vagas.length} vagas, pulse da semana, ${notas.length} notas de RH e ${kudos.length} kudos`);
}

async function seedFeedback(usuarios: any[]) {
  const itens = [
    { slug: 'feedback-1', titulo: 'Filtro de tarefas some ao trocar de tela', descricao: 'Escolho "Em andamento", vou para Projetos e volto: o filtro volta para "Todas".', type: FeedbackType.bug_report, status: FeedbackStatus.open,        priority: 'high',   autor: 4 },
    { slug: 'feedback-2', titulo: 'Atalho para criar tarefa de qualquer tela', descricao: 'Um atalho de teclado que abrisse o formulário já com o projeto atual.',      type: FeedbackType.suggestion, status: FeedbackStatus.in_progress, priority: 'medium', autor: 1 },
    { slug: 'feedback-3', titulo: 'Exportar relatório em CSV',                 descricao: 'Hoje só dá para imprimir. CSV ajudaria a levar para a planilha do mês.',     type: FeedbackType.suggestion, status: FeedbackStatus.resolved,    priority: 'low',    autor: 5 },
  ];

  for (const item of itens) {
    await prisma.feedback.upsert({
      where: { id: id(item.slug) },
      update: { status: item.status },
      create: {
        id: id(item.slug),
        title: item.titulo,
        description: item.descricao,
        type: item.type,
        status: item.status,
        priority: item.priority,
        authorId: usuarios[item.autor].id,
        resolvedAt: item.status === FeedbackStatus.resolved ? diasAtras(2) : null,
      },
    });
  }

  await prisma.feedbackAccess.upsert({
    where: { userId: usuarios[0].id },
    update: {},
    create: { userId: usuarios[0].id, grantedBy: usuarios[0].id },
  });

  console.log(`✓ ${itens.length} feedbacks e acesso liberado para o admin`);
}

async function seedCalendar(usuarios: any[]) {
  const eventos = [
    { slug: 'evento-1', title: 'Daily do time de produto', date: dia(1),  time: '09:30', endTime: '09:45', type: CalendarEventType.meeting, color: 'var(--blue)',   criador: 3, participantes: [0, 1, 2] },
    { slug: 'evento-2', title: 'Revisão de sprint',        date: dia(3),  time: '15:00', endTime: '16:00', type: CalendarEventType.meeting, color: 'var(--purple)', criador: 0, participantes: [1, 2, 4] },
    { slug: 'evento-3', title: 'Offsite da equipe',        date: dia(10), time: null,    endTime: null,    type: CalendarEventType.event,   color: 'var(--green)',  criador: 0, participantes: [1, 5] },
  ];

  for (const evento of eventos) {
    await prisma.calendarEvent.upsert({
      where: { id: id(evento.slug) },
      update: { date: evento.date, time: evento.time },
      create: {
        id: id(evento.slug),
        title: evento.title,
        date: evento.date,
        time: evento.time,
        endTime: evento.endTime,
        type: evento.type,
        color: evento.color,
        creatorId: usuarios[evento.criador].id,
      },
    });

    for (const participante of evento.participantes) {
      await prisma.calendarEventAttendee.upsert({
        where: {
          eventId_userId: { eventId: id(evento.slug), userId: usuarios[participante].id },
        },
        update: {},
        create: { eventId: id(evento.slug), userId: usuarios[participante].id },
      });
    }
  }

  console.log(`✓ ${eventos.length} eventos de agenda`);
}

async function seedInbox(usuarios: any[], projetos: any[]) {
  const notificacoes = [
    { slug: 'notificacao-1', para: 0, title: 'Pedro revisou seu PR',      body: 'A revisão do PR #14 tem dois comentários.',         type: NotificationType.project,  link: '/projetos' },
    { slug: 'notificacao-2', para: 0, title: 'Nova resposta no feedback', body: 'O item "Exportar relatório em CSV" foi resolvido.', type: NotificationType.mention,  link: '/feedback' },
    { slug: 'notificacao-3', para: 1, title: 'Reunião amanhã às 9h30',    body: 'Daily do time de produto.',                         type: NotificationType.calendar, link: '/calendario' },
  ];

  for (const notificacao of notificacoes) {
    await prisma.notification.upsert({
      where: { id: id(notificacao.slug) },
      update: { body: notificacao.body },
      create: {
        id: id(notificacao.slug),
        userId: usuarios[notificacao.para].id,
        title: notificacao.title,
        body: notificacao.body,
        type: notificacao.type,
        link: notificacao.link,
      },
    });
  }

  const mensagens = [
    { slug: 'mensagem-1', de: 0, para: 1, subject: 'Layouts do dashboard', body: 'Os três layouts ficaram bons. Pode seguir com o segundo para a revisão de sexta.' },
    { slug: 'mensagem-2', de: 2, para: 0, subject: 'Revisão do PR #14',    body: 'Deixei dois comentários no PR. O resto está ok para merge.' },
  ];

  for (const mensagem of mensagens) {
    await prisma.message.upsert({
      where: { id: id(mensagem.slug) },
      update: { body: mensagem.body },
      create: {
        id: id(mensagem.slug),
        subject: mensagem.subject,
        body: mensagem.body,
        senderId: usuarios[mensagem.de].id,
        recipientId: usuarios[mensagem.para].id,
      },
    });
  }

  const atividades = [
    { slug: 'atividade-1', texto: 'fechou a tarefa "Planejar offsite da equipe — T1"',  pessoa: 0, entityType: 'task',    entityId: id('tarefa-8') },
    { slug: 'atividade-2', texto: 'comentou no projeto Dashboard v2',                    pessoa: 1, entityType: 'project', entityId: projetos[0].id },
    { slug: 'atividade-3', texto: 'criou a vaga "Pessoa Desenvolvedora Backend (Rust)"', pessoa: 0, entityType: 'hiring',  entityId: id('vaga-1') },
  ];

  for (const atividade of atividades) {
    await prisma.activity.upsert({
      where: { id: id(atividade.slug) },
      update: {},
      create: {
        id: id(atividade.slug),
        userId: usuarios[atividade.pessoa].id,
        text: atividade.texto,
        entityType: atividade.entityType,
        entityId: atividade.entityId,
      },
    });
  }

  console.log(`✓ ${notificacoes.length} notificações, ${mensagens.length} mensagens e ${atividades.length} atividades`);
}

async function seedInviteAndAudit(usuarios: any[]) {
  await prisma.inviteCode.upsert({
    where: { code: 'SEEDDEMO1' },
    update: {},
    create: {
      code: 'SEEDDEMO1',
      expiresAt: diasAtras(-7),
      note: 'Convite de demonstração do seed',
      createdById: usuarios[0].id,
    },
  });

  await prisma.auditLog.upsert({
    where: { id: id('audit-1') },
    update: {},
    create: {
      id: id('audit-1'),
      userId: usuarios[0].id,
      action: AuditAction.login,
      resource: 'auth',
      ipAddress: '127.0.0.1',
      metadata: { seed: true },
    },
  });

  console.log('✓ convite de demonstração e registro de auditoria');
}

async function main() {
  const senha = process.env.SEED_PASSWORD;
  if (!senha) {
    console.error('Defina SEED_PASSWORD no ambiente antes de rodar o seed.');
    process.exit(1);
  }

  console.log('🌱 Seed de demonstração...');

  const usuarios = await seedUsers(senha);
  const projetos = await seedProjects(usuarios);
  await seedTasks(usuarios, projetos);
  await seedAnnouncements(usuarios);
  await seedOkrs(projetos);
  await seedFinance(usuarios);
  await seedHr(usuarios);
  await seedFeedback(usuarios);
  await seedCalendar(usuarios);
  await seedInbox(usuarios, projetos);
  await seedInviteAndAudit(usuarios);

  console.log('\n✅ Seed completo. Rodar de novo não duplica: tudo entra por upsert com id fixo.');
  console.log('   Login: rafael@inserth.com (admin) · ana@inserth.com (designer)');
  console.log('   Senha: a definida em SEED_PASSWORD');
}

main()
  .catch((erro) => {
    console.error(erro);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
