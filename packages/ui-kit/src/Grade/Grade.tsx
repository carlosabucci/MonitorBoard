import type { CSSProperties, ReactNode } from "react";

/**
 * Grade — as colunas das telas, num lugar só.
 *
 * Cada tela escrevia o próprio `gridTemplateColumns` inline, e o resultado era
 * uma coluna de 300px numa tela e 280px na outra, com vão de 12 numa e 16 na
 * seguinte. No mockup a régua é uma: `.row` com vão de 12px e quatro formatos
 * (`.k4`, `.k3`, `.split`, `.split3`). Aqui a régua vira componente, para a
 * próxima tela não inventar a sua.
 *
 * O `gap` não é prop de propósito: no mockup ele é o `--gap` (12px) em toda
 * grade, e deixar a tela escolher é como as divergências voltam.
 */
export type GradeVariante =
  /** Quatro colunas iguais — a fileira de cartões de número (`.k4`). */
  | "k4"
  /** Três colunas iguais (`.k3`). */
  | "k3"
  /** Conteúdo + coluna lateral de 2,05 para 1 (`.split`), a mais usada. */
  | "split"
  /** Conteúdo + lateral de 2 para 1 (`.split3`), a da Visão geral e das Tarefas. */
  | "split3"
  /** Duas colunas iguais. */
  | "split2";

const COLUNAS: Record<GradeVariante, string> = {
  k4: "repeat(4, minmax(0, 1fr))",
  k3: "repeat(3, minmax(0, 1fr))",
  split: "minmax(0, 2.05fr) minmax(0, 1fr)",
  split3: "minmax(0, 2fr) minmax(0, 1fr)",
  split2: "minmax(0, 1fr) minmax(0, 1fr)",
};

export type GradeProps = {
  variante: GradeVariante;
  children: ReactNode;
  /** Alinhamento vertical das colunas. O padrão é esticar, como no mockup. */
  alinhamento?: CSSProperties["alignItems"];
  /** Altura mínima da grade, quando a tela precisa reservar espaço. */
  alturaMinima?: number;
  style?: CSSProperties;
};

/**
 * O mesmo conjunto de colunas como estilo, para as telas que já têm o `<div>` e
 * só querem trocar a régua. Evita reescrever o markup inteiro de cada tela.
 */
export function grade(variante: GradeVariante, alinhamento?: CSSProperties["alignItems"]): CSSProperties {
  return {
    display: "grid",
    gridTemplateColumns: COLUNAS[variante],
    gap: 12,
    minWidth: 0,
    alignItems: alinhamento,
  };
}

export function Grade({ variante, children, alinhamento, alturaMinima, style }: GradeProps) {
  return (
    <div
      style={{ ...grade(variante, alinhamento), minHeight: alturaMinima, ...style }}
    >
      {children}
    </div>
  );
}
