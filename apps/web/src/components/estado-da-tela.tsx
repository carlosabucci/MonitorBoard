import type { ReactNode } from "react";
import { texto } from "@monitorboard/i18n";
import { EstadoIndisponivel } from "./estado-indisponivel";

export type EstadoDaTelaProps = {
  /** A busca daquela tela falhou. */
  falha: boolean;
  /**
   * A tela não tem nada para mostrar. É o caso em que a falha vira a tela
   * inteira: sem isto, a tela vazia diria "nenhum projeto" para uma busca que
   * não aconteceu (#169).
   */
  vazio: boolean;
  /** Quem recarrega a busca daquela tela. */
  aoTentarDeNovo: () => void;
  children: ReactNode;
};

/**
 * O estado de erro de uma tela (#169).
 *
 * Com dado antigo na tela, a faixa do topo já avisa e o conteúdo continua
 * visível — perder o que estava ali por causa de uma busca que falhou seria
 * pior. Sem dado nenhum, a tela diz o que aconteceu e oferece "tentar de novo",
 * em vez de afirmar que não há nada.
 *
 * O mesmo componente em todas as telas: a mensagem e o botão são os mesmos, e a
 * única coisa que muda é quem recarrega.
 */
export function EstadoDaTela({ falha, vazio, aoTentarDeNovo, children }: EstadoDaTelaProps) {
  if (!falha || !vazio) return <>{children}</>;

  return (
    <div style={{ display: "flex", justifyContent: "center", padding: "48px 0" }}>
      <EstadoIndisponivel mensagem={texto("comum.telaIndisponivel")} aoTentarDeNovo={aoTentarDeNovo} />
    </div>
  );
}
