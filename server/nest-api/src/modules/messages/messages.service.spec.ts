import { MessagesService } from './messages.service';

/**
 * Caixa de entrada paginada e com prévia (auditoria A17).
 *
 * A rota devolvia `take: 100` fixo: quem tinha 140 mensagens via 100 e não sabia
 * que faltavam 40. A paginação entra sem mudar o padrão (100), para a tela atual
 * não perder mensagem enquanto não aprende a pedir a próxima página, e o
 * `preview` entra como campo a mais — o corpo continua no payload até o app ler
 * a prévia.
 */
function montar(mensagens: Record<string, unknown>[] = []) {
  const prisma = {
    message: {
      findMany: jest.fn().mockResolvedValue(mensagens),
      count:    jest.fn().mockResolvedValue(mensagens.length),
    },
  };
  return { service: new MessagesService(prisma as never), prisma };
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

  it('o corpo continua no payload e a prévia vem ao lado, em uma linha', async () => {
    const corpo = `Primeira linha\n\nSegunda linha ${'x'.repeat(200)}`;
    const { service } = montar([mensagem({ body: corpo })]);

    const [primeira] = await service.getInbox('u1');

    expect(primeira.body).toBe(corpo);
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
