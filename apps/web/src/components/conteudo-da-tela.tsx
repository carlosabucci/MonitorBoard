import type { ReactNode } from "react";
import { texto } from "@monitorboard/i18n";
import { EstadoIndisponivel } from "./estado-indisponivel";

export type ConteudoDaTelaProps = {
  /** A busca daquela tela falhou. */
  falha: boolean;
  /** Não há nada para mostrar: a falha vira o conteúdo inteiro. */
  vazio: boolean;
  /** Quem recarrega a busca daquela tela. */
  aoTentarDeNovo?: () => void;
  /**
   * O conteúdo normal da tela. Opcional porque, quando a busca falhou, não há
   * conteúdo para passar: a falha é o conteúdo. Antes cada chamador entregava
   * um `<span />` vazio só para satisfazer o tipo.
   */
  children?: ReactNode;
};

/**
 * O conteúdo de uma tela que sabe falhar (#169).
 *
 * A diferença em relação ao `EstadoDaTela`: este entra **no lugar do conteúdo**,
 * depois do cabeçalho, em vez de substituir a tela inteira. Quem perde a busca
 * continua sabendo onde está — título, pílulas e ação primária ficam na tela,
 * como em Tarefas. Trocar a tela inteira pelo aviso escondia justamente a parte
 * que dizia ao usuário onde ele estava.
 */
export function ConteudoDaTela({ falha, vazio, aoTentarDeNovo, children }: ConteudoDaTelaProps) {
  if (!falha || !vazio) return <>{children}</>;

  return (
    <div style={{ padding: "48px 0", display: "flex", justifyContent: "center", fontSize: 13, color: "var(--mb-text-2)" }}>
      <EstadoIndisponivel
        mensagem={texto("comum.telaIndisponivel")}
        aoTentarDeNovo={aoTentarDeNovo ?? (() => undefined)}
      />
    </div>
  );
}
