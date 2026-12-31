import { useId, useState } from "react";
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
  const idTitulo = useId();
  const temFilhos = Array.isArray(children) ? children.length > 0 : Boolean(children);
  const [sobre, setSobre] = useState(false);

  const aceitaSolta = (evento: DragEvent<HTMLDivElement>) => {
    if (!aoReceber) return;
    evento.preventDefault();
    setSobre(true);
  };

  return (
    // A coluna é uma região com nome: quem usa leitor de tela precisa saber em
    // que etapa está ao entrar nos cartões, e o título é o nome dela.
    <section
      aria-labelledby={idTitulo}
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
        padding: 11,
        display: "flex",
        flexDirection: "column",
        gap: 9,
        minHeight: 420,
        minWidth: 0,
        ...style,
      }}
    >
      <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
        {cor ? <span style={{ width: 7, height: 7, borderRadius: 999, background: cor }} aria-hidden="true" /> : null}
        <h2
          id={idTitulo}
          style={{ margin: 0, fontSize: 13.5, fontWeight: 600, color: "var(--p-texto, var(--mb-text))" }}
        >
          {titulo}
        </h2>
        <span
          style={{
            fontSize: 12,
            fontWeight: 500,
            color: "var(--p-suave, var(--mb-text-3))",
            background: "var(--p-chip-fundo, var(--mb-surface-2))",
            border: "1px solid var(--p-linha, var(--mb-border))",
            borderRadius: 6,
            padding: "0 6px",
          }}
        >
          {contagem}
        </span>
      </div>
      {temFilhos ? (
        // Linhas de altura igual: todos os cartões da coluna ficam com a altura
        // do mais alto, sem reservar espaço dentro do cartão. A sobra aparece
        // acima do rodapé, que é empurrado para baixo pelo `marginTop: auto`.
        <div className="mb-stagger" style={{ display: "grid", gridAutoRows: "1fr", gap: 9 }}>{children}</div>
      ) : (
        <div style={{ fontSize: 12.5, color: "var(--p-suave, var(--mb-text-2))", padding: "10px 2px" }}>{vazio}</div>
      )}
    </section>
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
  /** Gravação em curso: o cartão já andou na tela e o servidor ainda não confirmou. */
  salvando?: boolean;
  /**
   * Link de fora do cartão (o anúncio da vaga, #952). Fica abaixo do contexto e
   * acima das etiquetas: é o que a pessoa clica quando quer ler o anúncio
   * inteiro, e o cartão em si não abre nada.
   */
  link?: { href: string; rotulo: string };
  /**
   * Abre o item do cartão (a vaga, no recrutamento — #963). Sem ele o título é
   * texto e o cartão continua só arrastável: abrir é ação de quem tem para onde
   * abrir, e o cartão em si não abre nada por omissão.
   */
  aoAbrir?: () => void;
};

export function CartaoKanban({ titulo, meta, tags = [], dono, selo, id, aoMover, salvando = false, link, aoAbrir }: CartaoKanbanProps) {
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
      className={`mb-kanban-cartao${levantado ? " mb-kanban-cartao--arrastando" : ""}${salvando ? " mb-kanban-cartao--salvando" : ""}`}
      aria-busy={salvando || undefined}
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
        borderRadius: 10,
        padding: 10,
        // Em gravação o cartão fica apagado: ele já andou na tela, o servidor
        // ainda não confirmou. Sem isso o movimento parece feito e não está.
        opacity: salvando ? 0.55 : undefined,
        display: "flex",
        flexDirection: "column",
        gap: 7,
      }}
    >
      {/*
        Altura reservada para duas linhas de título e duas de contexto: quando o
        título ou o subtítulo quebram, o cartão nao cresce e todos os cartoes do
        quadro ficam com a mesma altura naquela largura. Nada e cortado.
      */}
      {aoAbrir ? (
        <button
          type="button"
          onClick={(evento) => {
            // O cartão arrasta: sem parar aqui, o clique também levantaria o cartão.
            evento.stopPropagation();
            aoAbrir();
          }}
          style={{
            alignSelf: "flex-start",
            padding: 0,
            border: 0,
            background: "transparent",
            font: "inherit",
            fontSize: 13.5,
            fontWeight: 500,
            lineHeight: 1.45,
            textAlign: "left",
            color: "var(--p-texto, var(--mb-text))",
            cursor: "pointer",
          }}
        >
          {titulo}
        </button>
      ) : (
        <div style={{ fontSize: 13.5, fontWeight: 500, lineHeight: 1.45, color: "var(--p-texto, var(--mb-text))" }}>{titulo}</div>
      )}
      {meta ? <div style={{ fontSize: 12, lineHeight: 1.45, color: "var(--p-suave, var(--mb-text-3))" }}>{meta}</div> : null}
      {link ? (
        <a
          href={link.href}
          target="_blank"
          rel="noreferrer noopener"
          // O cartão é arrastável: sem isto, o arraste que começa no link
          // levanta o link em vez do cartão.
          draggable={false}
          onPointerDown={(evento) => evento.stopPropagation()}
          style={{
            alignSelf: "flex-start",
            fontSize: 12,
            color: "var(--p-acento, var(--mb-accent))",
            textDecoration: "underline",
            textUnderlineOffset: 2,
          }}
        >
          {link.rotulo}
        </a>
      ) : null}
      {tags.length > 0 ? (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {tags.map((tag) => (
            <span
              key={tag}
              style={{
                fontSize: 12.5,
                color: "var(--p-chip-texto, var(--mb-text-2))",
                background: "var(--p-chip-fundo, var(--mb-surface-2))",
                border: "1px solid var(--p-linha, var(--mb-border))",
                borderRadius: 6,
                padding: "1px 6px",
                lineHeight: 1.35,
              }}
            >
              {tag}
            </span>
          ))}
        </div>
      ) : null}
      {dono || selo ? (
        // Uma linha só, como o `.kfoot` do mockup: dono à esquerda, selo à direita.
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 1 }}>
          {dono ? (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 13.5, whiteSpace: "nowrap", minWidth: 0, color: "var(--p-dono-texto, var(--mb-text))" }}>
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
          ) : null}
          {selo ? <span style={{ marginLeft: "auto", display: "inline-flex", flex: "0 0 auto" }}>{selo}</span> : null}
        </div>
      ) : null}
    </div>
  );
}
