import { hashPassword, comparePassword, validatePasswordStrength } from './bcrypt';

/**
 * O bcrypt nativo no lugar do `bcryptjs` (auditoria P1).
 *
 * O teste não mede tempo: o número depende da máquina e viraria teste instável.
 * Ele prova o que a troca pode quebrar — o hash continua no formato `$2b$` e o
 * `compare` aceita o que o `hash` gerou.
 */
describe('bcrypt', () => {
  it('gera hash no formato $2b$ e confere a senha certa', async () => {
    // 4 rounds: o teste mede compatibilidade, não custo de KDF.
    const hash = await hashPassword('SenhaForte#1', 4);

    expect(hash.startsWith('$2b$')).toBe(true);
    expect(await comparePassword('SenhaForte#1', hash)).toBe(true);
    expect(await comparePassword('SenhaErrada#1', hash)).toBe(false);
  });

  it('mantém a força de senha', () => {
    expect(validatePasswordStrength('SenhaForte#1').valid).toBe(true);
    expect(validatePasswordStrength('fraca').valid).toBe(false);
  });
});
