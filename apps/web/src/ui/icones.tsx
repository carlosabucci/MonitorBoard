/**
 * Ícones do cabeçalho do Painel — SVG desenhado no projeto, não caractere.
 *
 * O botão em si é o `Button` do `@monitorboard/ui-kit`; o que morava aqui era
 * uma segunda implementação do mesmo primitivo, com estilo inline próprio, e
 * foi apagada na migração das telas (#94).
 */

/** "+" do Nova tarefa: traço, não caractere. */
export function IconeMais({ cor = "currentColor" }: { cor?: string }) {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path d="M6 1.8v8.4M1.8 6h8.4" stroke={cor} strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/** Seta circular única do Atualizar (o mockup não tem duas setas). */
export function IconeAtualizar({ cor = "currentColor" }: { cor?: string }) {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M13.9 7.4a5.9 5.9 0 1 1-2.6-4.9" stroke={cor} strokeWidth="1.4" strokeLinecap="round" />
      <path d="M14.1 1.4v3.6h-3.6" stroke={cor} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
