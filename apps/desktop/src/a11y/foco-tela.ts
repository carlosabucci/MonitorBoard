/**
 * Foco ao trocar de tela (#170).
 *
 * Trocar de tela pelo menu trocava o conteúdo e deixava o foco onde estava, no
 * item da lateral: quem navega por Tab continuava preso na navegação e quem usa
 * leitor de tela seguia lendo a tela antiga, sem saber que a nova tinha
 * entrado. Aqui o foco vai para o título da tela nova — que recebe
 * `tabIndex={-1}` no cabeçalho do kit, então é focável por programa e não entra
 * na ordem do Tab.
 *
 * A tela nova pode não estar montada ainda: cada tela carrega depois da
 * primeira visita (Suspense), então o título só existe alguns quadros depois.
 * Por isso a versão `focarTelaQuandoMontar` tenta de novo por um tempo curto e,
 * se o título não chegar, foca o contêiner da tela — que sempre existe — para o
 * foco nunca ficar para trás na lateral.
 */

const TENTATIVAS = 12;
const ESPERA_MS = 40;

/** Contêiner da tela ativa, ou nulo quando nenhuma está ativa. */
function telaAtiva(raiz: ParentNode): HTMLElement | null {
  return raiz.querySelector<HTMLElement>(".page.active");
}

/**
 * Foca o título da tela ativa na hora. Devolve o elemento focado, ou nulo
 * quando não há tela ativa.
 */
export function focarTelaAtiva(raiz: ParentNode = document): HTMLElement | null {
  const ativa = telaAtiva(raiz);
  if (!ativa) return null;
  const alvo = ativa.querySelector<HTMLElement>("h1") ?? ativa;
  // O contêiner não é focável por natureza: `tabIndex=-1` o coloca no foco por
  // programa sem entrar na ordem do Tab.
  if (alvo === ativa) ativa.setAttribute("tabindex", "-1");
  alvo.focus();
  return alvo;
}

/**
 * Foca a tela ativa assim que o título dela montar. Devolve a função que
 * cancela as tentativas pendentes (é o retorno do efeito do React: trocar de
 * tela de novo antes do título chegar não pode deixar um timer focando a tela
 * anterior).
 */
export function focarTelaQuandoMontar(raiz: ParentNode = document): () => void {
  let cancelado = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const tentar = (restantes: number) => {
    if (cancelado) return;
    const ativa = telaAtiva(raiz);
    const titulo = ativa?.querySelector<HTMLElement>("h1");
    if (titulo) {
      titulo.focus();
      return;
    }
    if (restantes > 0) {
      timer = setTimeout(() => tentar(restantes - 1), ESPERA_MS);
      return;
    }
    // Sem título depois das tentativas: foca o contêiner para não deixar o foco
    // na lateral. A tela vazia é o caso do esqueleto de carregamento.
    ativa?.setAttribute("tabindex", "-1");
    ativa?.focus();
  };

  timer = setTimeout(() => tentar(TENTATIVAS), 0);

  return () => {
    cancelado = true;
    if (timer) clearTimeout(timer);
  };
}
