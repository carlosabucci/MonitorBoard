/**
 * Ícones que mais de uma tela usa.
 *
 * O mesmo desenho estava copiado em cada tela que precisava dele: dez cópias do
 * "três pontos" do menu de ações, cada uma com o seu `svg`. O desenho é o mesmo,
 * então a cópia única fica aqui e as telas importam. O ícone é markup, não
 * componente de kit: nasceu dentro do app e não tem API própria.
 */
export const IconeTresPontos = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="5" cy="12" r="1.7" />
    <circle cx="12" cy="12" r="1.7" />
    <circle cx="19" cy="12" r="1.7" />
  </svg>
);
