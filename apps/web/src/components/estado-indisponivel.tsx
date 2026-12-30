/**
 * O estado de "a API não respondeu" de uma tela que busca dados sozinha.
 *
 * Existe porque o mesmo bloco apareceu copiado no Financeiro e no Pulse: a
 * frase que diz o que aconteceu e o botão que refaz a busca. Telas que ainda
 * não têm esse estado (#169) passam a usar este componente em vez de inventar
 * outro texto.
 */
import { texto } from "@monitorboard/i18n";

export type EstadoIndisponivelProps = {
  /** O que aconteceu, em linguagem de gente. Sem código de erro na cara. */
  mensagem: string;
  /** Refaz a busca da tela. */
  aoTentarDeNovo: () => void;
  /**
   * Como o bloco se arruma. `coluna` (padrão) empilha a frase e o botão
   * centrados — é o que a tela inteira usa. `linha` põe a frase e o botão lado
   * a lado, alinhados à esquerda: é a faixa do topo, onde o texto é uma frase
   * corrida e o botão empilhado e centrado ficava solto embaixo dela.
   */
  arranjo?: "coluna" | "linha";
};

export function EstadoIndisponivel({ mensagem, aoTentarDeNovo, arranjo = "coluna" }: EstadoIndisponivelProps) {
  const emLinha = arranjo === "linha";
  return (
    <span
      role="status"
      style={{
        display: "inline-flex",
        flexDirection: emLinha ? "row" : "column",
        alignItems: "center",
        justifyContent: emLinha ? "flex-start" : undefined,
        flexWrap: emLinha ? "wrap" : undefined,
        gap: emLinha ? 12 : 10,
      }}
    >
      {mensagem}
      <button
        type="button"
        onClick={aoTentarDeNovo}
        style={{
          height: 30,
          padding: "0 12px",
          borderRadius: 8,
          border: "1px solid var(--p-linha, var(--mb-border))",
          background: "var(--p-painel, var(--mb-surface))",
          color: "var(--mb-text)",
          fontSize: 12.5,
          cursor: "pointer",
        }}
      >
        {texto("comum.tentarDeNovo")}
      </button>
    </span>
  );
}

