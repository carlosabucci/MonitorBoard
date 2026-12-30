import { envValidation } from './env';

const baseEnv = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
  JWT_SECRET: 'x'.repeat(32),
  JWT_REFRESH_SECRET: 'y'.repeat(32),
  UPDATER_SECRET: 'z'.repeat(16),
  COMPANY_INVITE_CODE: 'convite-unico-2026',
  TOTP_ENC_KEY: 'w'.repeat(32),
};

describe('envValidation — código de convite', () => {
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => errorSpy.mockRestore());

  it('aceita um código definido no ambiente', () => {
    const env = envValidation({ ...baseEnv });
    expect(env.COMPANY_INVITE_CODE).toBe('convite-unico-2026');
  });

  it('derruba a subida quando COMPANY_INVITE_CODE não está definido', () => {
    const semCodigo: Record<string, unknown> = { ...baseEnv };
    delete semCodigo.COMPANY_INVITE_CODE;
    expect(() => envValidation(semCodigo)).toThrow('Environment validation failed');
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('COMPANY_INVITE_CODE'));
  });

  it('recusa o valor antigo publicado no repositório', () => {
    for (const v of ['INST-2025', 'inst-2025', '  INST-2025  ']) {
      expect(() => envValidation({ ...baseEnv, COMPANY_INVITE_CODE: v })).toThrow(
        'Environment validation failed',
      );
    }
  });

  it('recusa código curto', () => {
    expect(() => envValidation({ ...baseEnv, COMPANY_INVITE_CODE: 'curto' })).toThrow(
      'Environment validation failed',
    );
  });
});
