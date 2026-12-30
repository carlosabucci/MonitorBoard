import { ShutdownService } from './shutdown.service';

describe('ShutdownService — desligamento limpo (#841)', () => {
  it('conta requisição em voo na entrada e na saída', () => {
    const servico = new ShutdownService();

    servico.entrar();
    servico.entrar();
    expect(servico.requisicoesEmVoo).toBe(2);

    servico.sair();
    expect(servico.requisicoesEmVoo).toBe(1);
  });

  it('sair sem entrar não deixa o contador negativo', () => {
    const servico = new ShutdownService();
    servico.sair();
    expect(servico.requisicoesEmVoo).toBe(0);
  });

  it('sem requisição em voo, o desligamento conclui na hora', async () => {
    const servico = new ShutdownService();

    await expect(servico.iniciarDesligamento()).resolves.toBeUndefined();
    expect(servico.desligandoAgora).toBe(true);
  });

  it('com requisição em voo, espera ela terminar antes de concluir', async () => {
    const servico = new ShutdownService();
    servico.entrar();

    let concluiu = false;
    const drenagem = servico.iniciarDesligamento().then(() => {
      concluiu = true;
    });

    await new Promise((r) => setTimeout(r, 20));
    expect(concluiu).toBe(false);

    servico.sair();
    await drenagem;
    expect(concluiu).toBe(true);
  });

  it('estoura o teto e conclui mesmo com requisição pendurada', async () => {
    const servico = new ShutdownService();
    servico.tetoMs = 30;
    servico.entrar();

    const inicio = Date.now();
    await servico.iniciarDesligamento();

    expect(Date.now() - inicio).toBeGreaterThanOrEqual(25);
    expect(servico.requisicoesEmVoo).toBe(1);
    expect(servico.desligandoAgora).toBe(true);
  });

  it('o hook do Nest espera a drenagem', async () => {
    const servico = new ShutdownService();
    servico.entrar();

    const hook = servico.onApplicationShutdown('SIGTERM');
    servico.sair();

    await expect(hook).resolves.toBeUndefined();
  });
});
