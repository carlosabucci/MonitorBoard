/**
 * Nome do navegador e do sistema a partir do `User-Agent`.
 *
 * A regra é a mesma do `browser_of`/`os_of` do Rust (`server/backend/libs/domain/src/session.rs`):
 * as duas APIs listam a mesma linha com o mesmo rótulo, senão o contrato diverge.
 * A ordem importa: Edge e Opera se apresentam como Chrome, e Chrome como Safari.
 */
export function navegadorDe(userAgent?: string | null): string {
  const agente = userAgent ?? '';

  if (agente.includes('Edg/')) return 'Edge';
  if (agente.includes('OPR/') || agente.includes('Opera')) return 'Opera';
  if (agente.includes('Firefox/')) return 'Firefox';
  if (agente.includes('Chrome/') || agente.includes('Chromium/')) return 'Chrome';
  if (agente.includes('Safari/')) return 'Safari';

  return 'Desconhecido';
}

export function sistemaDe(userAgent?: string | null): string {
  const agente = userAgent ?? '';

  if (agente.includes('Windows')) return 'Windows';
  if (agente.includes('Android')) return 'Android';
  if (agente.includes('iPhone') || agente.includes('iPad') || agente.includes('iPod')) return 'iOS';
  if (agente.includes('Mac OS X') || agente.includes('Macintosh')) return 'macOS';
  if (agente.includes('Linux')) return 'Linux';

  return 'Desconhecido';
}
