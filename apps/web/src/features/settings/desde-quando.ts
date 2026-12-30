/** "há 5min", "há 3h", "há 2 dias" — o mesmo texto que a tela antiga mostrava. */
export function desdeQuando(iso: string, agora = Date.now()): string {
  const segundos = (agora - new Date(iso).getTime()) / 1000;
  if (!Number.isFinite(segundos) || segundos < 90) return "agora";
  if (segundos < 3600) return `há ${Math.round(segundos / 60)}min`;
  if (segundos < 86400) return `há ${Math.round(segundos / 3600)}h`;
  return `há ${Math.round(segundos / 86400)} dias`;
}
