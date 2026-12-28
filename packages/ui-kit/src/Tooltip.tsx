import {
  cloneElement,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ReactElement,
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

type Posicao = { top: number; left: number };

const OFFSET = 6;

/**
 * Balão de rótulo do design aprovado.
 *
 * Posicionado com `getBoundingClientRect` e `position: fixed` de propósito: em
 * tabela e cartão com `overflow: hidden`, um balão absoluto é cortado — e o
 * problema real do produto não é a seta, é o balão sumir na última linha.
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
  const timer = useRef<number | undefined>(undefined);

  const medir = () => {
    const alvo = alvoRef.current;
    if (!alvo) return;
    const caixa = alvo.getBoundingClientRect();
    const posicoes: Record<NonNullable<TooltipProps["side"]>, Posicao> = {
      top: { top: caixa.top - OFFSET, left: caixa.left + caixa.width / 2 },
      bottom: { top: caixa.bottom + OFFSET, left: caixa.left + caixa.width / 2 },
      left: { top: caixa.top + caixa.height / 2, left: caixa.left - OFFSET },
      right: { top: caixa.top + caixa.height / 2, left: caixa.right + OFFSET },
    };
    setPosicao(posicoes[side]);
  };

  const abrir = (comAtraso: boolean) => {
    window.clearTimeout(timer.current);
    if (!comAtraso) {
      medir();
      setAberto(true);
      return;
    }
    timer.current = window.setTimeout(() => {
      medir();
      setAberto(true);
    }, delay);
  };

  const fechar = () => {
    window.clearTimeout(timer.current);
    setAberto(false);
  };

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    if (!aberto) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === "Escape") fechar();
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [aberto]);

  const estilo: CSSProperties = posicao
    ? {
        position: "fixed",
        top: posicao.top,
        left: posicao.left,
        transform: `translate(${side === "left" || side === "right" ? "-50%, -50%" : "-50%, -100%"})`,
      }
    : { position: "fixed", top: 0, left: 0, visibility: "hidden" };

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
        <span id={id} role="tooltip" className={`mb-tooltip mb-tooltip--${side}`} style={estilo}>
          {label}
        </span>
      ) : null}
    </>
  );
}
