import {
  type CSSProperties,
  cloneElement,
  type ReactElement,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import "./tooltip.css";

export type TooltipProps = {
  /** Texto do balão. Curto: é rótulo, não parágrafo. */
  label: string;
  /** Lado do alvo onde o balão abre. */
  side?: "top" | "right" | "bottom" | "left";
  /** Espera antes de abrir no hover. No foco abre na hora. */
  delay?: number;
  /** Um único elemento que recebe o `aria-describedby`. */
  children: ReactElement<{ "aria-describedby"?: string }>;
};

type Posicao = { top: number; left: number; seta: number };

/** Folga entre o alvo e o balão — é onde a seta mora. */
const OFFSET = 6;
/** Folga mínima da borda da janela: o balão nunca encosta no canto. */
const MARGEM = 8;

/**
 * Balão de rótulo do design aprovado.
 *
 * Posicionado com `getBoundingClientRect` e `position: fixed` de propósito: em
 * tabela e cartão com `overflow: hidden`, um balão absoluto é cortado — e o
 * problema real do produto não é a seta, é o balão sumir na última linha.
 *
 * A posição é medida depois de o balão existir, com a largura e a altura reais:
 * é isso que permite encostar a seta no alvo mesmo quando o balão foi empurrado
 * para dentro da janela, e nenhum canto fica fora da tela.
 *
 * Abre no hover com atraso (400ms, para não piscar a cada passada de mouse) e no
 * foco **sem** atraso, porque quem chegou de teclado já pediu a informação. Esc
 * fecha. O alvo ganha `aria-describedby` apontando para o balão, então o leitor
 * de tela lê o rótulo junto com o elemento, não como texto solto.
 */
export function Tooltip({ label, side = "top", delay = 400, children }: TooltipProps) {
  const id = useId();
  const [aberto, setAberto] = useState(false);
  const [posicao, setPosicao] = useState<Posicao | null>(null);
  const alvoRef = useRef<HTMLElement | null>(null);
  const balaoRef = useRef<HTMLSpanElement | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const abrir = (comAtraso: boolean) => {
    window.clearTimeout(timer.current);
    if (!comAtraso) {
      setAberto(true);
      return;
    }
    timer.current = window.setTimeout(() => setAberto(true), delay);
  };

  const fechar = () => {
    window.clearTimeout(timer.current);
    setAberto(false);
    setPosicao(null);
  };

  useEffect(() => () => window.clearTimeout(timer.current), []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `fechar` só zera timer e estado
  useEffect(() => {
    if (!aberto) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === "Escape") fechar();
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [aberto]);

  useLayoutEffect(() => {
    if (!aberto) return;
    const alvo = alvoRef.current;
    const balao = balaoRef.current;
    if (!alvo || !balao) return;

    const a = alvo.getBoundingClientRect();
    const b = balao.getBoundingClientRect();
    const centroX = a.left + a.width / 2;
    const centroY = a.top + a.height / 2;

    const bruto: Record<NonNullable<TooltipProps["side"]>, Posicao> = {
      top: { top: a.top - OFFSET - b.height, left: centroX - b.width / 2, seta: b.width / 2 },
      bottom: { top: a.bottom + OFFSET, left: centroX - b.width / 2, seta: b.width / 2 },
      left: { top: centroY - b.height / 2, left: a.left - OFFSET - b.width, seta: b.height / 2 },
      right: { top: centroY - b.height / 2, left: a.right + OFFSET, seta: b.height / 2 },
    };

    const escolhida = bruto[side];
    const top = Math.min(
      Math.max(escolhida.top, MARGEM),
      Math.max(MARGEM, window.innerHeight - MARGEM - b.height),
    );
    const left = Math.min(
      Math.max(escolhida.left, MARGEM),
      Math.max(MARGEM, window.innerWidth - MARGEM - b.width),
    );

    // A seta acompanha o centro do alvo, não o centro do balão: quando o balão
    // foi empurrado para dentro da janela, é a seta que mantém a ligação.
    const seta = side === "top" || side === "bottom" ? centroX - left : centroY - top;

    setPosicao({ top, left, seta });
  }, [aberto, side]);

  // A variável CSS da seta não existe no tipo de `style`: o cast é o caminho
  // para passar custom property por estilo inline sem furar o tipo do resto.
  const estilo = (
    posicao
      ? {
          position: "fixed",
          top: posicao.top,
          left: posicao.left,
          // A seta é desenhada no eixo em que o balão encosta no alvo.
          "--_seta": `${posicao.seta}px`,
        }
      : { position: "fixed", top: 0, left: 0, visibility: "hidden" }
  ) as CSSProperties;

  const alvo = cloneElement(children, {
    "aria-describedby": aberto ? id : children.props["aria-describedby"],
    ref: (el: HTMLElement | null) => {
      alvoRef.current = el;
    },
    onMouseEnter: () => abrir(true),
    onMouseLeave: () => fechar(),
    onFocus: () => abrir(false),
    onBlur: () => fechar(),
  } as Record<string, unknown>);

  return (
    <>
      {alvo}
      {aberto ? (
        <span
          id={id}
          ref={balaoRef}
          role="tooltip"
          className={`mb-tooltip mb-tooltip--${side}`}
          style={estilo}
        >
          {label}
          <span className="mb-tooltip__seta" aria-hidden="true" />
        </span>
      ) : null}
    </>
  );
}
