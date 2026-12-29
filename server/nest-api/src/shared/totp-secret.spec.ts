import { abrirSegredo, chaveDoAmbiente, cifrarSegredo, estaCifrado, MIN_CHAVE, PREFIXO, SegredoTotpError } from './totp-secret';

const CHAVE = 'k'.repeat(MIN_CHAVE);

describe('cifra do segredo TOTP', () => {
  it('cifra com o prefixo e abre de volta', () => {
    const chave = chaveDoAmbiente(CHAVE)!;
    const guardado = cifrarSegredo('JBSWY3DPEHPK3PXP', chave);

    expect(guardado.startsWith(PREFIXO)).toBe(true);
    expect(estaCifrado(guardado)).toBe(true);
    expect(guardado).not.toContain('JBSWY3DPEHPK3PXP');
    expect(abrirSegredo(guardado, chave)).toBe('JBSWY3DPEHPK3PXP');
  });

  it('não abre com outra chave', () => {
    const guardado = cifrarSegredo('JBSWY3DPEHPK3PXP', chaveDoAmbiente(CHAVE)!);

    expect(() => abrirSegredo(guardado, chaveDoAmbiente('z'.repeat(MIN_CHAVE))!)).toThrow(SegredoTotpError);
  });

  it('recusa chave curta ou ausente', () => {
    expect(chaveDoAmbiente(undefined)).toBeNull();
    expect(chaveDoAmbiente('curta')).toBeNull();
    expect(chaveDoAmbiente('   ')).toBeNull();
    expect(chaveDoAmbiente(CHAVE)).toHaveLength(32);
  });

  it('recusa o formato antigo em texto claro', () => {
    // Espelha `an_old_plaintext_secret_does_not_read` da API em Rust: linha antiga
    // em claro não abre, senão o segundo fator valeria a partir do banco. A saída
    // é migrar (`encrypt-totp`) ou recadastrar.
    expect(() => abrirSegredo('JBSWY3DPEHPK3PXP', chaveDoAmbiente(CHAVE)!)).toThrow(SegredoTotpError);
  });

  it('recusa valor truncado em vez de devolver lixo', () => {
    const guardado = cifrarSegredo('JBSWY3DPEHPK3PXP', chaveDoAmbiente(CHAVE)!);
    const truncado = `${PREFIXO}${Buffer.from('curto').toString('base64')}`;

    expect(() => abrirSegredo(truncado, chaveDoAmbiente(CHAVE)!)).toThrow(SegredoTotpError);
    expect(guardado).toHaveLength(PREFIXO.length + guardado.slice(PREFIXO.length).length);
  });
});
