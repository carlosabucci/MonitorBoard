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
};

export function EstadoIndisponivel({ mensagem, aoTentarDeNovo }: EstadoIndisponivelProps) {
  return (
    <span role="status" style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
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

