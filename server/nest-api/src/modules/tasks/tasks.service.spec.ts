import { BadRequestException } from '@nestjs/common';
import { CreateTaskSchema, TasksService } from './tasks.service';

/**
 * O corpo da tarefa sem título (#1148).
 *
 * `title` é obrigatório no `CreateTaskSchema` desde sempre, mas nada provava: quem
 * mexesse no schema podia trocar o 400 por um 500 no Prisma sem teste nenhum acusar.
 * O serviço recebe um Prisma de mentira porque a recusa acontece no `parseInput`,
 * antes de qualquer consulta — se ela deixar de acontecer, este teste falha.
 */
describe('criar tarefa sem título (#1148)', () => {
  const prismaDeMentira = {} as never;
  const servico = new TasksService(prismaDeMentira);
  const criador = '11111111-1111-4111-8111-111111111111';

  it('recusa corpo sem `title` com 400, não 500', async () => {
    const corpo = { description: 'sem título' };

    await expect(servico.create(corpo, criador)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('a mensagem do 400 diz qual campo faltou', async () => {
    const corpo = { description: 'sem título' };

    await expect(servico.create(corpo, criador)).rejects.toThrow(/title/);
  });

  it('recusa `title` vazio com 400', async () => {
    const corpo = { title: '' };

    await expect(servico.create(corpo, criador)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('recusa `title` só com espaço com 400 (#1151)', async () => {
    const corpo = { title: '   ' };

    await expect(servico.create(corpo, criador)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('título com espaço nas pontas entra aparado (#1151)', async () => {
    // O `trim` não pode virar recusa de título legítimo: só espaço some, o resto fica.
    const esquema = CreateTaskSchema;

    const resultado = esquema.safeParse({ title: '  Revisar contrato  ' });

    expect(resultado.success).toBe(true);
    expect(resultado.success && resultado.data.title).toBe('Revisar contrato');
  });
});
