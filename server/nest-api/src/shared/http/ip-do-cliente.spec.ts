import { ipDoCliente } from './ip-do-cliente';

/**
 * O IP de auditoria não pode vir do cliente (auditoria S4).
 *
 * O valor vai para `AuditLog.ipAddress` e para o e-mail de "login de um IP
 * novo", e o mesmo cálculo alimentava o bucket do rate limit. Cabeçalho
 * escrito por quem chama não pode decidir isso.
 */
describe('ipDoCliente', () => {
  it('usa o `req.ip` que o Express resolveu com trust proxy', () => {
    const req = {
      ip: '198.51.100.7',
      socket: { remoteAddress: '10.0.0.2' },
      headers: { 'x-forwarded-for': '1.2.3.4' },
    };

    // O `1.2.3.4` é o que o cliente escreveu no cabeçalho; o `198.51.100.7` é o
    // que o proxy viu. Vale o segundo.
    expect(ipDoCliente(req as never)).toBe('198.51.100.7');
  });

  it('sem `req.ip`, cai no endereço do socket', () => {
    expect(ipDoCliente({ ip: '', socket: { remoteAddress: '10.0.0.2' } } as never)).toBe('10.0.0.2');
  });

  it('sem nada, devolve 0.0.0.0 em vez de string vazia', () => {
    expect(ipDoCliente({ ip: undefined, socket: undefined } as never)).toBe('0.0.0.0');
  });
});
