import { MessagesService } from './messages.service';
import type { PrismaService } from '../../config/prisma.module';
import type { EventsBusService } from '../events/events.service';

/**
 * Duas coisas moram neste arquivo, e as duas são de contrato:
 *
 * 1. **A caixa é paginada e manda prévia** (auditoria A17). A rota devolvia
 *    `take: 100` fixo: quem tinha 140 mensagens via 100 e não sabia que faltavam
 *    40. A paginação entra sem mudar o padrão (100), para a tela atual não perder
 *    mensagem enquanto não aprende a pedir a próxima página, e o `preview` entra
 *    como campo a mais — o corpo continua no payload até o app ler a prévia.
 * 2. **Mensagem publica a mudança no barramento** (ADR 0016). Mensagem direta
 *    avisa **só** o destinatário, broadcast avisa todo mundo, e a central de
 *    notificações do broadcast também é avisada — sem isso o badge fica velho
 *    até o próximo poll.
 */
function montar(mensagens: Record<string, unknown>[] = []) {
  const prisma = {
    message: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      findMany: jest.fn().mockResolvedValue(mensagens),
      count:    jest.fn().mockResolvedValue(mensagens.length),
    },
    user: { findUnique: jest.fn(), findMany: jest.fn() },
    notification: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
  };
  const events = { emit: jest.fn().mockReturnValue(true) };
  const service = new MessagesService(
    prisma as unknown as PrismaService,
    events as unknown as EventsBusService,
  );
  return { prisma, events, service };
}

function mensagem(over: Record<string, unknown> = {}) {
  return {
    id: 'm1',
    subject: 'Contrato da API',
    body: 'Subi o esqueleto em Rust com health e version.',
    isBroadcast: false,
    readAt: null,
    starredAt: null,
    archivedAt: null,
    deletedAt: null,
    createdAt: new Date(),
    sender: {
      id: 'u1', name: 'Ana', initials: 'AB',
      avatarGradient: 'g', roleName: 'owner', dept: 'Design',
    },
    ...over,
  };
}

const REMETENTE = '11111111-1111-4111-8111-111111111111';
const DESTINO = '22222222-2222-4222-8222-222222222222';

describe('MessagesService — caixa de entrada', () => {
  it('sem página pedida, mantém o teto antigo de 100 e começa na primeira', async () => {
    const { service, prisma } = montar();

    await service.getInbox('u1');

    expect(prisma.message.findMany.mock.calls[0][0]).toMatchObject({ skip: 0, take: 100 });
  });

  it('página 3 com 20 por página pula 40', async () => {
    const { service, prisma } = montar();

    await service.getInbox('u1', 3, 20);

    expect(prisma.message.findMany.mock.calls[0][0]).toMatchObject({ skip: 40, take: 20 });
  });

  it('limite acima de 100 é cortado em 100, não aceito', async () => {
    const { service, prisma } = montar();

    await service.getInbox('u1', 1, 500);

    expect(prisma.message.findMany.mock.calls[0][0].take).toBe(100);
  });

  it('a lista leva a prévia em uma linha e não leva o corpo', async () => {
    const corpo = `Primeira linha\n\nSegunda linha ${'x'.repeat(200)}`;
    const { service } = montar([mensagem({ body: corpo })]);

    const [primeira] = await service.getInbox('u1');

    // O corpo não vai na lista: a tela busca o texto inteiro ao abrir (#1253).
    expect(primeira).not.toHaveProperty('body');
    expect(primeira.preview).toHaveLength(121); // 120 letras + reticências
    expect(primeira.preview.startsWith('Primeira linha Segunda linha')).toBe(true);
    expect(primeira.preview.endsWith('…')).toBe(true);
    expect(primeira.preview).not.toContain('\n');
  });

  it('corpo curto vai inteiro na prévia, sem reticências', async () => {
    const { service } = montar([mensagem({ body: 'Curta' })]);

    const [primeira] = await service.getInbox('u1');

    expect(primeira.preview).toBe('Curta');
  });
});

describe('MessagesService — publicação no barramento', () => {
  it('mensagem direta avisa só o destinatário', async () => {
    const m = montar();
    m.prisma.user.findUnique.mockResolvedValue({ id: DESTINO });
    m.prisma.message.create.mockResolvedValue({ id: 'm1' });

    await m.service.send(REMETENTE, { recipientId: DESTINO, body: 'oi' });

    expect(m.events.emit).toHaveBeenCalledWith('messages.changed', { usuarios: [DESTINO] }, ['m1']);
  });

  it('broadcast avisa todo mundo e a central de todo mundo', async () => {
    const m = montar();
    m.prisma.message.create.mockResolvedValue({ id: 'm2' });
    m.prisma.user.findMany.mockResolvedValue([{ id: DESTINO }]);

    await m.service.broadcast(REMETENTE, { body: 'aviso geral' });

    expect(m.events.emit).toHaveBeenCalledWith('messages.changed', { todos: true }, ['m2']);
    expect(m.events.emit).toHaveBeenCalledWith('notifications.changed', { todos: true });
  });

  it('marcar como lida avisa só quem leu', async () => {
    const m = montar();
    m.prisma.message.findUnique.mockResolvedValue({
      id: 'm1',
      recipientId: DESTINO,
      senderId: REMETENTE,
      isBroadcast: false,
      starredAt: null,
    });
    m.prisma.message.update.mockResolvedValue({ id: 'm1' });

    await m.service.markRead('m1', DESTINO);

    expect(m.events.emit).toHaveBeenCalledWith('messages.changed', { usuarios: [DESTINO] }, ['m1']);
  });
});
