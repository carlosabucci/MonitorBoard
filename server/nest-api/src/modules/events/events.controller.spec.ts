import type { MessageEvent } from '@nestjs/common';
import type { RoleName } from '../../shared/types/role.types';
import { EventsController, PING_MS, RETRY_MS } from './events.controller';
import { EventsBusService } from './events.service';

/**
 * O que o controller entrega ao fio (ADR 0016).
 *
 * O `@Sse()` do Nest cuida do formato SSE; aqui interessa o contrato do frame:
 * `id` é a sequência do barramento (é o que o `Last-Event-ID` devolve), o
 * primeiro frame leva o `retry`, e o `data` não carrega audiência.
 */
function montar() {
  const bus = new EventsBusService();
  const controller = new EventsController(bus);
  return { bus, controller };
}

function frames(controller: EventsController, usuarioId: string, cargo: RoleName, ultimoId?: string) {
  const recebidos: MessageEvent[] = [];
  const assinatura = controller.stream(usuarioId, cargo, ultimoId).subscribe((f) => recebidos.push(f));
  return { recebidos, fechar: () => assinatura.unsubscribe() };
}

describe('EventsController', () => {
  it('abre com um ping que ensina o retry ao cliente', () => {
    const { controller } = montar();

    const conexao = frames(controller, 'u1', 'employee');

    expect(conexao.recebidos[0]).toMatchObject({ type: 'ping', retry: RETRY_MS });
    conexao.fechar();
  });

  it('o ping periódico é mais curto que a paciência de um proxy', () => {
    expect(PING_MS).toBeLessThan(30_000);
  });

  it('entrega o evento do barramento com id igual à sequência', () => {
    const { bus, controller } = montar();
    const conexao = frames(controller, 'u1', 'employee');

    bus.emit('tasks.changed', { usuarios: ['u1'] }, ['t1']);

    const frame = conexao.recebidos.find((f) => f.type === 'tasks.changed');
    expect(frame).toBeDefined();
    expect(frame?.id).toBe('1');
    const dados = frame?.data as { v: number; type: string; at: string; ids: string[] };
    expect(dados.v).toBe(1);
    expect(dados.type).toBe('tasks.changed');
    expect(typeof dados.at).toBe('string');
    expect(dados.ids).toEqual(['t1']);
    conexao.fechar();
  });

  it('não entrega evento de outro usuário', () => {
    const { bus, controller } = montar();
    const conexao = frames(controller, 'u2', 'employee');

    bus.emit('tasks.changed', { usuarios: ['u1'] }, ['t1']);

    expect(conexao.recebidos.filter((f) => f.type === 'tasks.changed')).toHaveLength(0);
    conexao.fechar();
  });

  it('reconecta com Last-Event-ID e recebe o que perdeu', () => {
    const { bus, controller } = montar();
    const primeira = frames(controller, 'u1', 'employee');
    bus.emit('tasks.changed', { usuarios: ['u1'] }, ['t1']);
    primeira.fechar();

    const segunda = frames(controller, 'u1', 'employee', '1');
    bus.emit('tasks.changed', { usuarios: ['u1'] }, ['t2']);

    const ids = segunda.recebidos.filter((f) => f.type === 'tasks.changed').map((f) => f.id);
    expect(ids).toEqual(['2']);
    segunda.fechar();
  });

  it('Last-Event-ID inválido não vira replay do histórico inteiro', () => {
    const { bus, controller } = montar();
    bus.emit('tasks.changed', { usuarios: ['u1'] }, ['t1']);

    const conexao = frames(controller, 'u1', 'employee', 'lixo');

    expect(conexao.recebidos.filter((f) => f.type === 'tasks.changed')).toHaveLength(0);
    conexao.fechar();
  });
});
