import { useCallback, useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import "./modal.css";

export type ModalProps = {
  aberto: boolean;
  onFechar: () => void;
  titulo: string;
  descricao?: string;
  children: ReactNode;
  /** Ações do rodapé, alinhadas à direita. */
  acoes?: ReactNode;
  tamanho?: "sm" | "md" | "lg";
};

/**
 * Modal do design aprovado.
 *
 * Entra com mola, o fundo escurece e ganha blur progressivo, o foco fica preso
 * dentro enquanto está aberto e volta para onde estava ao fechar. Esc e clique
 * no fundo fecham; clique dentro do cartão não.
 */
export function Modal({ aberto, onFechar, titulo, descricao, children, acoes, tamanho = "md" }: ModalProps) {
  const cartaoRef = useRef<HTMLDivElement>(null);
  const focoAnterior = useRef<HTMLElement | null>(null);

  const aoTeclar = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onFechar();
        return;
      }
      if (e.key !== "Tab" || !cartaoRef.current) return;

      const focaveis = cartaoRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not(:disabled), textarea, input, select, [tabindex]:not([tabindex="-1"])',
      );
      if (focaveis.length === 0) return;
      const primeiro = focaveis[0];
      const ultimo = focaveis[focaveis.length - 1];

      if (!e.shiftKey && document.activeElement === ultimo) {
        e.preventDefault();
        primeiro.focus();
      } else if (e.shiftKey && document.activeElement === primeiro) {
        e.preventDefault();
        ultimo.focus();
      }
    },
    [onFechar],
  );

  // O ouvinte de teclado lê o handler atual por ref: se o efeito dependesse de
  // `aoTeclar`, cada render do conteúdo (uma tecla digitada, por exemplo)
  // trocaria a identidade do callback, o efeito reiniciaria e o cleanup
  // devolveria o foco para fora do modal — o campo perdia o foco a cada letra.
  const aoTeclarRef = useRef(aoTeclar);
  useEffect(() => {
    aoTeclarRef.current = aoTeclar;
  }, [aoTeclar]);

  useEffect(() => {
    if (!aberto) return;
    focoAnterior.current = document.activeElement as HTMLElement;
    const ouvinte = (e: KeyboardEvent) => aoTeclarRef.current(e);
    document.addEventListener("keydown", ouvinte);
    document.body.style.overflow = "hidden";
    const t = window.setTimeout(() => {
      // Não rouba o foco de quem já está digitando: se o cursor já entrou no
      // cartão, o foco inicial não é mais necessário.
      if (cartaoRef.current?.contains(document.activeElement)) return;
      const alvo = cartaoRef.current?.querySelector<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      alvo?.focus();
    }, 30);

    return () => {
      document.removeEventListener("keydown", ouvinte);
      document.body.style.overflow = "";
      window.clearTimeout(t);
      focoAnterior.current?.focus();
    };
  }, [aberto]);

  if (!aberto) return null;

  return createPortal(
    <div
      className="mb-modal__fundo"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onFechar();
      }}
    >
      <div
        ref={cartaoRef}
        className={`mb-modal mb-modal--${tamanho}`}
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
      >
        <header className="mb-modal__cabecalho">
          <h2 className="mb-modal__titulo">{titulo}</h2>
          {descricao ? <p className="mb-modal__descricao">{descricao}</p> : null}
        </header>
        <div className="mb-modal__corpo">{children}</div>
        {acoes ? <footer className="mb-modal__acoes">{acoes}</footer> : null}
      </div>
    </div>,
    document.body,
  );
}
