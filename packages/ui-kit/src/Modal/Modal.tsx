import { useCallback, useEffect, useId, useRef, type ReactNode } from "react";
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
  /**
   * Clique no véu fecha. `false` para o modal que exige uma decisão explícita
   * (confirmação de exclusão, por exemplo), onde fechar por fora é acidente.
   * O Esc continua fechando de qualquer jeito: é a saída do teclado, e um
   * diálogo modal sem saída pelo teclado é armadilha de foco.
   */
  fecharNoVeu?: boolean;
  /** Nome acessível do X do cabeçalho. Chega traduzido de quem usa. */
  rotuloFechar?: string;
};

/**
 * Modal do design aprovado.
 *
 * Entra com mola, o fundo escurece e ganha blur progressivo, o foco fica preso
 * dentro enquanto está aberto e volta para onde estava ao fechar. Esc e clique
 * no fundo fecham; clique dentro do cartão não.
 */
export function Modal({
  aberto,
  onFechar,
  titulo,
  descricao,
  children,
  acoes,
  tamanho = "md",
  fecharNoVeu = true,
  rotuloFechar = "Fechar",
}: ModalProps) {
  const cartaoRef = useRef<HTMLDivElement>(null);
  const focoAnterior = useRef<HTMLElement | null>(null);
  // O nome do diálogo vem do título por `aria-labelledby`: é o texto que está
  // na tela, e o leitor de tela anuncia o mesmo que quem vê.
  const idBase = useId();
  const idTitulo = `${idBase}-titulo`;
  const idDescricao = `${idBase}-descricao`;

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
      // O foco entra no conteúdo, não no X do cabeçalho: em modal de formulário
      // o primeiro campo é o que a pessoa veio preencher, e o X fica a um
      // Shift+Tab de distância. Sem conteúdo focável, o X é o alvo.
      const alvo =
        cartaoRef.current?.querySelector<HTMLElement>(
          '.mb-modal__corpo button, .mb-modal__corpo [href], .mb-modal__corpo input, .mb-modal__corpo select, .mb-modal__corpo textarea, .mb-modal__corpo [tabindex]:not([tabindex="-1"])',
        ) ??
        cartaoRef.current?.querySelector<HTMLElement>(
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
        if (fecharNoVeu && e.target === e.currentTarget) onFechar();
      }}
    >
      <div
        ref={cartaoRef}
        // `mb-ui` porque o modal abre num portal, fora da árvore do app: sem a
        // classe, as regras do kit presas a ela não valem aqui dentro. Era o
        // caso do anel de foco do campo — o input desenhava o contorno nativo
        // do navegador por dentro do halo do Field, dois contornos no mesmo
        // foco, e o nativo ainda aparecia cortado quando o campo encostava na
        // borda. Com a classe, vale a mesma regra do resto do app.
        className={`mb-modal mb-modal--${tamanho} mb-ui`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        aria-describedby={descricao ? idDescricao : undefined}
      >
        <header className="mb-modal__cabecalho">
          <div className="mb-modal__titulos">
            <h2 className="mb-modal__titulo" id={idTitulo}>{titulo}</h2>
            {descricao ? <p className="mb-modal__descricao" id={idDescricao}>{descricao}</p> : null}
          </div>
          <button type="button" className="mb-modal__fechar" aria-label={rotuloFechar} onClick={onFechar}>
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </header>
        <div className="mb-modal__corpo">{children}</div>
        {acoes ? <footer className="mb-modal__acoes">{acoes}</footer> : null}
      </div>
    </div>,
    document.body,
  );
}
