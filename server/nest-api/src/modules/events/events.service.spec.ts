import { Logger } from '@nestjs/common';
import { EventsBusService, TAMANHO_DO_HISTORICO } from './events.service';
import type { EventoDoCliente } from './events.service';

/**
 * O filtro de audiência do barramento (ADR 0016).
 *
 * O que este arquivo protege: evento sem escopo não sai para ninguém (nunca
 * broadcast por omissão), cada conexão recebe só o que o cargo dela pode ver, e
 * o replay do `Last-Event-ID` não é uma porta dos fundos para receber evento de
 * outro usuário.
 */
function coletar(bus: EventsBusService, assinante: { usuarioId: string; cargo: any }, ultimoId?: number) {
  const recebidos: EventoDoCliente[] = [];
  const assinatura = bus.assinar(assinante, ultimoId).subscribe((e) => recebidos.push(e));
  return { recebidos, fechar: () => assinatura.unsubscribe() };
}

describe('EventsBusService', () => {
  let bus: EventsBusService;
  let erroNoLog: jest.SpyInstance;

  beforeEach(() => {
    bus = new EventsBusService();
    erroNoLog = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('escopo obrigatório', () => {
    it('descarta evento sem escopo em vez de virar broadcast', () => {
      const conexao = coletar(bus, { usuarioId: 'u1', cargo: 'employee' });

      const entrou = bus.emit('tasks.changed', {}, ['t1']);

      expect(entrou).toBe(false);
      expect(conexao.recebidos).toHaveLength(0);
      expect(erroNoLog).toHaveBeenCalledWith(expect.stringContaining('sem escopo'));
      conexao.fechar();
    });

    it('descarta escopo com listas vazias', () => {
      const conexao = coletar(bus, { usuarioId: 'u1', cargo: 'owner' });

      expect(bus.emit('tasks.changed', { usuarios: [], cargos: [], permissoes: [] })).toBe(false);
      expect(conexao.recebidos).toHaveLength(0);
      conexao.fechar();
    });

    it('evento descartado não entra no histórico', () => {
      bus.emit('tasks.changed', {});

      const conexao = coletar(bus, { usuarioId: 'u1', cargo: 'owner' }, 0);

      expect(conexao.recebidos).toHaveLength(0);
      conexao.fechar();
    });
  });

  describe('audiência', () => {
    it('entrega para o usuário listado', () => {
      const conexao = coletar(bus, { usuarioId: 'u2', cargo: 'employee' });

      expect(bus.emit('tasks.changed', { usuarios: ['u1', 'u2'] }, ['t1'])).toBe(true);

      expect(conexao.recebidos).toHaveLength(1);
      expect(conexao.recebidos[0]).toMatchObject({ v: 1, type: 'tasks.changed', ids: ['t1'] });
      conexao.fechar();
    });

    it('não entrega para quem não está no escopo', () => {
      const conexao = coletar(bus, { usuarioId: 'u3', cargo: 'employee' });

      bus.emit('tasks.changed', { usuarios: ['u1'] }, ['t1']);

      expect(conexao.recebidos).toHaveLength(0);
      conexao.fechar();
    });

    it('entrega por cargo', () => {
      const gestor = coletar(bus, { usuarioId: 'u9', cargo: 'manager' });
      const funcionario = coletar(bus, { usuarioId: 'u8', cargo: 'employee' });

      bus.emit('tasks.changed', { usuarios: ['u1'], cargos: ['owner', 'admin', 'manager'] }, ['t1']);

      expect(gestor.recebidos).toHaveLength(1);
      expect(funcionario.recebidos).toHaveLength(0);
      gestor.fechar();
      funcionario.fechar();
    });

    it('entrega por permissão, que é o que a rota exige', () => {
      const financeiro = coletar(bus, { usuarioId: 'u4', cargo: 'finance' });
      const design = coletar(bus, { usuarioId: 'u5', cargo: 'senior_designer' });

      bus.emit('finance.changed', { permissoes: ['view:finance_reports'] }, ['f1']);

      expect(financeiro.recebidos).toHaveLength(1);
      expect(design.recebidos).toHaveLength(0);
      financeiro.fechar();
      design.fechar();
    });

    it('owner recebe por permissão por causa do curinga', () => {
      const dono = coletar(bus, { usuarioId: 'u0', cargo: 'owner' });

      bus.emit('finance.changed', { permissoes: ['view:finance_reports'] });

      expect(dono.recebidos).toHaveLength(1);
      dono.fechar();
    });

    it('`todos` entrega para qualquer sessão autenticada', () => {
      const conexao = coletar(bus, { usuarioId: 'u7', cargo: 'intern' });

      bus.emit('user.changed', { todos: true }, ['u1']);

      expect(conexao.recebidos).toHaveLength(1);
      conexao.fechar();
    });

    it('para de entregar quando a conexão fecha', () => {
      const conexao = coletar(bus, { usuarioId: 'u1', cargo: 'employee' });
      conexao.fechar();

      bus.emit('tasks.changed', { usuarios: ['u1'] });

      expect(conexao.recebidos).toHaveLength(0);
    });
  });

  describe('replay do Last-Event-ID', () => {
    it('reenvia do próximo em diante, e só o que a conexão pode ver', () => {
      bus.emit('tasks.changed', { usuarios: ['u1'] }, ['t1']); // seq 1
      bus.emit('tasks.changed', { usuarios: ['u2'] }, ['t2']); // seq 2
      bus.emit('tasks.changed', { usuarios: ['u1'] }, ['t3']); // seq 3

      const conexao = coletar(bus, { usuarioId: 'u1', cargo: 'employee' }, 1);

      expect(conexao.recebidos.map((e) => e.seq)).toEqual([3]);
      expect(conexao.recebidos.map((e) => e.ids[0])).toEqual(['t3']);
      conexao.fechar();
    });

    it('sem último id não reenvia nada do histórico', () => {
      bus.emit('tasks.changed', { usuarios: ['u1'] }, ['t1']);

      const conexao = coletar(bus, { usuarioId: 'u1', cargo: 'employee' });

      expect(conexao.recebidos).toHaveLength(0);
      conexao.fechar();
    });

    it('o histórico não cresce sem limite', () => {
      for (let i = 0; i < TAMANHO_DO_HISTORICO + 5; i++) {
        bus.emit('tasks.changed', { usuarios: ['u1'] }, [`t${i}`]);
      }

      const conexao = coletar(bus, { usuarioId: 'u1', cargo: 'employee' }, 0);

      expect(conexao.recebidos).toHaveLength(TAMANHO_DO_HISTORICO);
      expect(conexao.recebidos[0].seq).toBe(6);
      conexao.fechar();
    });
  });

  it('o frame que vai para a conexão não carrega o escopo', () => {
    const conexao = coletar(bus, { usuarioId: 'u1', cargo: 'employee' });

    bus.emit('tasks.changed', { usuarios: ['u1', 'u2'], cargos: ['admin'] }, ['t1']);

    const frame = conexao.recebidos[0] as unknown as Record<string, unknown>;
    expect(frame.escopo).toBeUndefined();
    expect(JSON.stringify(frame)).not.toContain('u2');
    conexao.fechar();
  });
});
