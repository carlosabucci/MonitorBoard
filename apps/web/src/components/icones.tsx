/**
 * Ícones que mais de uma tela usa.
 *
 * Cada um destes desenhos estava copiado em várias telas, igual byte por byte.
 * A cópia única fica aqui e as telas importam. São markup, não componente de
 * kit: nasceram dentro do app e não têm API própria.
 *
 * Os tamanhos são parte do desenho, não parâmetro: quem é 15×15 no desenho
 * continua 15×15. Unificar tamanho mudaria pixel na tela.
 */
export const IconeTresPontos = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="5" cy="12" r="1.7" />
    <circle cx="12" cy="12" r="1.7" />
    <circle cx="19" cy="12" r="1.7" />
  </svg>
);

export const IconeTresPontosPequeno = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="5" cy="12" r="1.6" />
    <circle cx="12" cy="12" r="1.6" />
    <circle cx="19" cy="12" r="1.6" />
  </svg>
);

export const IconeMais = () => (
  <svg viewBox="0 0 12 12" aria-hidden="true">
    <path d="M6 2v8M2 6h8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

export const IconeCalendario = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3.7" y="5.5" width="16.6" height="14.8" rx="4.4" />
    <path d="M8.3 3.5v3.2M15.7 3.5v3.2M3.7 10.6h16.6" />
  </svg>
);
