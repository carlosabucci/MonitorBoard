import { navegadorDe, sistemaDe } from './user-agent';

describe('user-agent — o mesmo rótulo do Rust', () => {
  it('reconhece os cinco navegadores', () => {
    expect(navegadorDe('Mozilla/5.0 ... Edg/120.0')).toBe('Edge');
    expect(navegadorDe('Mozilla/5.0 ... OPR/105.0')).toBe('Opera');
    expect(navegadorDe('Mozilla/5.0 ... Firefox/121.0')).toBe('Firefox');
    expect(navegadorDe('Mozilla/5.0 ... Chrome/120.0 Safari/537.36')).toBe('Chrome');
    expect(navegadorDe('Mozilla/5.0 ... Version/17.0 Safari/605.1.15')).toBe('Safari');
  });

  it('reconhece os sistemas, com iOS antes de macOS', () => {
    expect(sistemaDe('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('Windows');
    expect(sistemaDe('Mozilla/5.0 (Linux; Android 14)')).toBe('Android');
    expect(sistemaDe('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)')).toBe('iOS');
    expect(sistemaDe('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toBe('macOS');
    expect(sistemaDe('Mozilla/5.0 (X11; Linux x86_64)')).toBe('Linux');
  });

  it('agente vazio ou ausente não inventa navegador', () => {
    expect(navegadorDe(null)).toBe('Desconhecido');
    expect(navegadorDe(undefined)).toBe('Desconhecido');
    expect(sistemaDe('algo-estranho')).toBe('Desconhecido');
  });
});
