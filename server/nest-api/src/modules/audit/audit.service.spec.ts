import { AuditService } from './audit.service';

/**
 * Auditoria (#168): os filtros e o recorte de sete dias do resumo.
 *
 * O resumo é o que o dono olha para saber se houve movimento sensível: se o
 * recorte de data sair errado, ele lê "nenhuma ação sensível" numa semana em que
 * houve — e é justamente a tela em que errar calado custa caro.
 */
describe('AuditService', () => {
  function montar() {
    const prisma = {
      auditLog: {
        findMany: jest.fn().mockResolvedValue([{ id: 'log-1' }]),
        count: jest.fn().mockResolvedValue(3),
      },
    };
    return { service: new AuditService(prisma as never), prisma };
  }

  it('lista sem filtro quando nada é informado', async () => {
    const { service, prisma } = montar();

    const resultado = await service.findAll();

    expect(prisma.auditLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: {}, skip: 0, take: 50 }),
    );
    expect(resultado.meta).toMatchObject({ total: 3, page: 1, limit: 50 });
  });

  it('aplica os dois filtros juntos', async () => {
    const { service, prisma } = montar();

    await service.findAll(2, 10, 'u1', 'login');

    expect(prisma.auditLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'u1', action: 'login' }, skip: 10, take: 10 }),
    );
  });

  it('resume a última semana contando cada ação sensível', async () => {
    const { service, prisma } = montar();
    const antes = Date.now();

    const resumo = await service.getSummary();

    expect(resumo).toEqual({ totalLastWeek: 3, logins: 3, roleChanges: 3, sensitiveActions: 3 });

    // O recorte é de sete dias: nem mais, nem menos.
    const recorte = prisma.auditLog.count.mock.calls[0][0].where.createdAt.gte as Date;
    const dias = (antes - recorte.getTime()) / 86_400_000;
    expect(dias).toBeGreaterThan(6.9);
    expect(dias).toBeLessThan(7.1);

    // A ação sensível é a lista fechada: se alguém acrescentar uma ação nova e
    // esquecer daqui, o resumo passa a mentir.
    expect(prisma.auditLog.count.mock.calls[3][0].where.action.in).toEqual([
      'finance_view',
      'hr_view',
      'user_delete',
      'user_suspend',
    ]);
  });
});
