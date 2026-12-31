import type { ReactNode } from "react";

/**
 * Segmentado — o controle de três posições do mockup (`.seg`).
 *
 * Pílula de fundo com os botões dentro; o ativo vira pílula clara. É usado no
 * cabeçalho da lista da caixa de entrada e em Configurações.
 */

export type OpcaoSegmentado<T extends string> = {
  valor: T;
  rotulo: ReactNode;
  /**
   * Opção que existe mas não pode ser escolhida agora (por falta do dado que
   * ela precisa). Fica desligada, com o motivo no `title`, em vez de sumir:
   * opção que aparece e some confunde mais do que opção explicada.
   */
  desabilitada?: boolean;
  /** Motivo de estar desligada, para quem passa o mouse ou usa leitor de tela. */
  titulo?: string;
};

export type SegmentadoProps<T extends string> = {
  opcoes: OpcaoSegmentado<T>[];
  valor: T;
  aoMudar: (valor: T) => void;
  /** Ocupa toda a largura disponível e divide as opções por igual. */
  larguraCheia?: boolean;
  rotulo?: string;
};

export function Segmentado<T extends string>({ opcoes, valor, aoMudar, larguraCheia = false, rotulo }: SegmentadoProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={rotulo}
      style={{
        display: "inline-flex",
        width: larguraCheia ? "100%" : undefined,
        alignItems: "center",
        padding: 2,
        borderRadius: 999,
        // Trilho e pílula saem dos tokens do painel: #f1f1f1/#ffffff fixos
        // deixavam uma pílula branca no meio da lista no tema escuro.
        background: "var(--p-seg-fundo, var(--p-chip-barra, #f1f1f1))",
      }}
    >
      {opcoes.map((o) => {
        const ativo = o.valor === valor;
        return (
          <button
            key={o.valor}
            type="button"
            role="tab"
            aria-selected={ativo}
            disabled={o.desabilitada}
            title={o.titulo}
            onClick={() => aoMudar(o.valor)}
            style={{
              flex: larguraCheia ? 1 : undefined,
              height: 28,
              padding: "0 13px",
              border: 0,
              borderRadius: 999,
              background: ativo ? "var(--p-seg-ativo, var(--p-painel, #ffffff))" : "transparent",
              color: ativo ? "var(--p-texto, #1d1d1f)" : "var(--p-suave, #6e6e73)",
              fontFamily: "inherit",
              fontSize: 13.5,
              fontWeight: ativo ? 500 : 400,
              cursor: o.desabilitada ? "not-allowed" : "pointer",
              opacity: o.desabilitada ? 0.45 : 1,
              whiteSpace: "nowrap",
            }}
          >
            {o.rotulo}
          </button>
        );
      })}
    </div>
  );
}
