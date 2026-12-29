import { useState } from "react";
import type { CSSProperties, DragEvent, KeyboardEvent, ReactNode } from "react";
import "./kanban.css";

/**
 * Quadro por etapa: coluna e cartão do kanban.
 *
 * A coluna tem altura de quadro mesmo vazia (`minHeight`), então o grid não
 * quebra quando uma etapa não tem candidato — é o que o dono do produto pediu.
 */

export type ColunaKanbanProps = {
  titulo: ReactNode;
  /** Cor do ponto ao lado do título. */
  cor?: string;
  /** Contador à direita do título. */
  contagem: number;
  /** Texto mostrado quando a coluna está vazia. */
  vazio?: string;
  children?: ReactNode;
  style?: CSSProperties;
  /**
   * Recebe o id do cartão solto nesta coluna (#56). Sem esta função a coluna
   * não é zona de destino: nada de borda tracejada onde não há o que fazer.
   */
  aoReceber?: (id: string) => void;
};

export function ColunaKanban({ titulo, cor, contagem, vazio, children, style, aoReceber }: ColunaKanbanProps) {
  const temFilhos = Array.isArray(children) ? children.length > 0 : Boolean(children);
  const [sobre, setSobre] = useState(false);

  const aceitaSolta = (evento: DragEvent<HTMLDivElement>) => {
    if (!aoReceber) return;
    evento.preventDefault();
    setSobre(true);
  };

  return (
    <div
      className={sobre && aoReceber ? "mb-kanban-coluna mb-kanban-coluna--alvo" : "mb-kanban-coluna"}
      onDragOver={aceitaSolta}
      onDragLeave={() => setSobre(false)}
      onDrop={(evento) => {
        if (!aoReceber) return;
        evento.preventDefault();
        setSobre(false);
        const id = evento.dataTransfer.getData("text/plain");
        if (id) aoReceber(id);
      }}
      style={{
        background: "var(--p-painel, var(--mb-surface))",
        border: "1px solid var(--p-linha, var(--mb-border))",
        borderRadius: 12,
        padding: "14px 18px 16px 23px",
        display: "flex",
        flexDirection: "column",
        gap: 10,
        minHeight: 420,
        minWidth: 0,
        ...style,
      }}
    >
      <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
        {cor ? <span style={{ width: 7, height: 7, borderRadius: 999, background: cor }} aria-hidden="true" /> : null}
        <span style={{ fontSize: 15, fontWeight: 600, color: "var(--p-texto, var(--mb-text))", letterSpacing: "-0.01em" }}>{titulo}</span>
        <span
          style={{
            fontSize: 11.5,
            fontWeight: 600,
            color: "var(--p-chip-texto, var(--mb-text-2))",
            background: "var(--p-chip-fundo, var(--mb-surface-2))",
            borderRadius: 6,
            padding: "1px 7px",
          }}
        >
          {contagem}
        </span>
      </div>
      {temFilhos ? (
        // Linhas de altura igual: todos os cartões da coluna ficam com a altura
        // do mais alto, sem reservar espaço dentro do cartão. A sobra aparece
        // acima do rodapé, que é empurrado para baixo pelo `marginTop: auto`.
        <div className="mb-stagger" style={{ display: "grid", gridAutoRows: "1fr", gap: 10 }}>{children}</div>
      ) : (
        <div style={{ fontSize: 12.5, color: "var(--p-suave, var(--mb-text-2))", padding: "10px 2px" }}>{vazio}</div>
      )}
    </div>
  );
}

export type CartaoKanbanProps = {
  titulo: string;
  /** Linha de contexto: "12 candidatos · remoto". */
  meta?: string;
  /** Etiquetas pequenas (tecnologia, etapa). */
  tags?: string[];
  /** Dono do cartão. */
  dono?: { nome: string; iniciais: string };
  /** Selo de estado à direita. */
  selo?: ReactNode;
  /** Id do item. Com id, o cartão vira arrastável (#56). */
  id?: string;
  /**
   * Move o cartão uma coluna para o lado pelo teclado: -1 é a coluna anterior,
   * +1 a seguinte. Quem conhece a ordem das colunas é a tela.
   */
  aoMover?: (id: string, direcao: -1 | 1) => void;
};

export function CartaoKanban({ titulo, meta, tags = [], dono, selo, id, aoMover }: CartaoKanbanProps) {
  const [arrastando, setArrastando] = useState(false);
  const [pego, setPego] = useState(false);
  const podeArrastar = Boolean(id);
  const levantado = arrastando || pego;

  const aoTeclar = (evento: KeyboardEvent<HTMLDivElement>) => {
    if (!id || !aoMover) return;
    if (evento.key === " " || evento.key === "Enter") {
      evento.preventDefault();
      setPego((anterior) => !anterior);
      return;
    }
    if (evento.key === "Escape") {
      setPego(false);
      return;
    }
    if (!pego) return;
    if (evento.key === "ArrowLeft" || evento.key === "ArrowRight") {
      evento.preventDefault();
      aoMover(id, evento.key === "ArrowLeft" ? -1 : 1);
      setPego(false);
    }
  };

  return (
    <div
      className={`mb-kanban-cartao${levantado ? " mb-kanban-cartao--arrastando" : ""}`}
      draggable={podeArrastar}
      tabIndex={podeArrastar ? 0 : undefined}
      onDragStart={(evento) => {
        if (!id) return;
        evento.dataTransfer.setData("text/plain", id);
        evento.dataTransfer.effectAllowed = "move";
        setArrastando(true);
      }}
      onDragEnd={() => setArrastando(false)}
      onKeyDown={aoTeclar}
      style={{
        background: "var(--p-painel, var(--mb-surface))",
        border: "1px solid var(--p-linha, var(--mb-border))",
        borderRadius: 12,
        padding: "14px 18px 12px 23px",
        display: "flex",
        flexDirection: "column",
        gap: 8,
      }}
    >
      {/*
        Altura reservada para duas linhas de título e duas de contexto: quando o
        título ou o subtítulo quebram, o cartão nao cresce e todos os cartoes do
        quadro ficam com a mesma altura naquela largura. Nada e cortado.
      */}
      <div style={{ fontSize: 14.5, fontWeight: 600, lineHeight: "19px", minHeight: 38, color: "var(--p-texto, var(--mb-text))" }}>{titulo}</div>
      {meta ? <div style={{ fontSize: 12.5, lineHeight: "17px", minHeight: 34, color: "var(--p-suave, var(--mb-text-2))" }}>{meta}</div> : null}
      {tags.length > 0 ? (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", minHeight: 23 }}>
          {tags.map((tag) => (
            <span
              key={tag}
              style={{
                fontSize: 11.5,
                color: "var(--p-chip-texto, var(--mb-text-2))",
                background: "var(--p-chip-fundo, var(--mb-surface-2))",
                border: "1px solid var(--p-chip-borda, var(--mb-border-strong))",
                borderRadius: 6,
                padding: "2px 8px",
                lineHeight: 1.35,
              }}
            >
              {tag}
            </span>
          ))}
        </div>
      ) : null}
      {dono || selo ? (
        // Sempre em duas linhas: dono em cima, selo de etapa embaixo à direita.
        // Assim todo cartão do quadro tem o mesmo desenho e nenhum nome é cortado,
        // em qualquer largura.
        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: "auto", paddingTop: 2 }}>
          {dono ? (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 12.5, whiteSpace: "nowrap", minWidth: 0, color: "var(--p-dono-texto, var(--mb-text))" }}>
              <span
                aria-hidden="true"
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 999,
                  background: "var(--p-avatar, var(--mb-surface-2))",
                  color: "var(--p-avatar-texto, var(--mb-text))",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 10,
                  fontWeight: 600,
                  flex: "0 0 auto",
                }}
              >
                {dono.iniciais}
              </span>
              <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>{dono.nome}</span>
            </span>
          ) : (
            <span />
          )}
          {selo ? <span style={{ flex: "0 0 auto", alignSelf: "flex-end" }}>{selo}</span> : null}
        </div>
      ) : null}
    </div>
  );
}
