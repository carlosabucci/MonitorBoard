import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import "./toast.css";
import { podarFila } from "./fila";

export type ToastTom = "info" | "success" | "danger";

export type ToastEntrada = {
  title: string;
  description?: string;
  tone?: ToastTom;
  /** Milissegundos. `danger` ignora: erro só sai com ação do usuário. */
  duration?: number;
};

type ToastNaFila = ToastEntrada & { id: number; saindo?: boolean };

/** Tempo da animação de saída. O item só sai da fila depois dela. */
const SAIDA_MS = 140;

type ContextoToast = { show: (t: ToastEntrada) => void; fechar: (id: number) => void };

const Contexto = createContext<ContextoToast | null>(null);

/** Quantos ficam visíveis ao mesmo tempo; o resto espera na fila. */
const LIMITE = 3;
/** Teto da fila. Passa disso, o mais antigo que não é `danger` sai de vez. */
const TETO_DA_FILA = LIMITE * 3;
const DURACAO_PADRAO = 5000;

/**
 * Fila de toasts do produto.
 *
 * Uma fila só, no shell (`<ToastProvider>`), e não um toast por tela: é o que
 * garante ordem, limite de visíveis e **um único `aria-live`** — três regiões
 * vivas na mesma página fazem o leitor de tela interromper a si mesmo.
 *
 * `danger` não desaparece sozinho: erro que some antes de ser lido é erro que
 * volta. Os outros saem em 5s, e o hover pausa a contagem.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [fila, setFila] = useState<ToastNaFila[]>([]);
  const proximoId = useRef(1);

  /** Marca para sair: a animação roda e só então o item deixa a fila. */
  const fechar = useCallback((id: number) => {
    setFila((atual) => atual.map((t) => (t.id === id ? { ...t, saindo: true } : t)));
  }, []);

  const remover = useCallback((id: number) => {
    setFila((atual) => atual.filter((t) => t.id !== id));
  }, []);

  const show = useCallback((t: ToastEntrada) => {
    const id = proximoId.current++;
    // A fila não cresce sem fim: o excedente ficava no array para sempre,
    // invisível, e voltava a aparecer conforme os da frente saíam.
    setFila((atual) => podarFila([...atual, { ...t, id }], TETO_DA_FILA));
  }, []);

  const valor = useMemo(() => ({ show, fechar }), [show, fechar]);
  const visiveis = fila.slice(-LIMITE);

  return (
    <Contexto.Provider value={valor}>
      {children}
      <ToastViewport visiveis={visiveis} fechar={fechar} remover={remover} />
    </Contexto.Provider>
  );
}

function ToastViewport({
  visiveis,
  fechar,
  remover,
}: {
  visiveis: ToastNaFila[];
  fechar: (id: number) => void;
  remover: (id: number) => void;
}) {
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="mb-toast-porto" role="region" aria-label="Avisos" aria-live="polite">
      {visiveis.map((t) => (
        <ToastItem key={t.id} toast={t} fechar={fechar} remover={remover} />
      ))}
    </div>,
    document.body,
  );
}

function ToastItem({
  toast,
  fechar,
  remover,
}: {
  toast: ToastNaFila;
  fechar: (id: number) => void;
  remover: (id: number) => void;
}) {
  const [pausado, setPausado] = useState(false);
  const tom = toast.tone ?? "info";
  const semSaidaAutomatica = tom === "danger";
  const duracao = toast.duration ?? DURACAO_PADRAO;

  // Permanência: o relógio só corre com o aviso parado, visível e fora da saída.
  useEffect(() => {
    if (semSaidaAutomatica || pausado || toast.saindo) return;
    const t = window.setTimeout(() => fechar(toast.id), duracao);
    return () => window.clearTimeout(t);
  }, [semSaidaAutomatica, pausado, duracao, fechar, toast.id, toast.saindo]);

  // Saída: tira da fila depois da animação, para o aviso não desaparecer no corte.
  useEffect(() => {
    if (!toast.saindo) return;
    const t = window.setTimeout(() => remover(toast.id), SAIDA_MS);
    return () => window.clearTimeout(t);
  }, [toast.saindo, remover, toast.id]);

  return (
    <div
      className={`mb-toast mb-toast--${tom}${toast.saindo ? " mb-toast--saindo" : ""}`}
      data-saindo={toast.saindo ? "true" : undefined}
      aria-hidden={toast.saindo ? true : undefined}
      onMouseEnter={() => setPausado(true)}
      onMouseLeave={() => setPausado(false)}
      role={tom === "danger" ? "alert" : "status"}
    >
      <div className="mb-toast__texto">
        <p className="mb-toast__titulo">{toast.title}</p>
        {toast.description ? <p className="mb-toast__descricao">{toast.description}</p> : null}
      </div>
      <button type="button" className="mb-toast__fechar" aria-label="Fechar aviso" onClick={() => fechar(toast.id)}>
        ×
      </button>
    </div>
  );
}

/** Acesso à fila. Precisa estar dentro de `<ToastProvider>`. */
export function useToast(): ContextoToast {
  const ctx = useContext(Contexto);
  if (!ctx) throw new Error("useToast precisa estar dentro de <ToastProvider>");
  return ctx;
}
