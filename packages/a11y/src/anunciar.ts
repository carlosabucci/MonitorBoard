const ID_REGIAO = "mb-anuncio";

const ESTILO: Partial<CSSStyleDeclaration> = {
  position: "absolute",
  width: "1px",
  height: "1px",
  margin: "-1px",
  padding: "0",
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
  border: "0",
};

function regiao(prioridade: "polite" | "assertive"): HTMLElement {
  const existente = document.getElementById(`${ID_REGIAO}-${prioridade}`);
  if (existente) return existente;

  const div = document.createElement("div");
  div.id = `${ID_REGIAO}-${prioridade}`;
  div.setAttribute("role", "status");
  div.setAttribute("aria-live", prioridade);
  div.setAttribute("aria-atomic", "true");
  Object.assign(div.style, ESTILO);
  document.body.appendChild(div);
  return div;
}

/**
 * Anuncia um texto para leitor de tela sem mudar a tela.
 *
 * Serve para o que muda por ação assíncrona e não tem onde aparecer: "3 tarefas
 * movidas", "convite enviado", "sincronizado". `assertive` interrompe a leitura
 * atual — use só para erro que precisa de ação imediata.
 *
 * O texto é limpo antes de entrar porque leitor de tela só anuncia quando o
 * conteúdo muda: repetir a mesma mensagem sem limpar não fala nada.
 */
export function anunciar(mensagem: string, prioridade: "polite" | "assertive" = "polite"): void {
  if (typeof document === "undefined") return;
  const alvo = regiao(prioridade);
  alvo.textContent = "";
  const escrever = () => {
    alvo.textContent = mensagem;
  };
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(escrever);
  else setTimeout(escrever, 0);
}
