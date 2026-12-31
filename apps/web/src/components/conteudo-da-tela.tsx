import { useContext, type ReactNode } from "react";
import { texto } from "@monitorboard/i18n";
import { EstadoIndisponivel } from "./estado-indisponivel";
import { AvisoDaCasca } from "./aviso-da-casca";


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
 *
 * Falha com dado na mão é outro caso: o conteúdo fica e uma faixa no topo avisa
 * que o que está ali pode estar velho. Antes a tela mostrava o número antigo com
 * cara de fresco, sem aviso nenhum, e quem olhasse não tinha como saber que a
 * última busca tinha falhado.
 */
export function ConteudoDaTela({ falha, vazio, aoTentarDeNovo, children }: ConteudoDaTelaProps) {
  const cascaFalando = useContext(AvisoDaCasca);

  if (!falha) return <>{children}</>;

  const tentar = aoTentarDeNovo ?? (() => undefined);

  if (vazio) {
    return (
      <div style={{ padding: "48px 0", display: "flex", justifyContent: "center", fontSize: 13, color: "var(--mb-text-2)" }}>
        <EstadoIndisponivel mensagem={texto("comum.telaIndisponivel")} aoTentarDeNovo={tentar} />
      </div>
    );
  }

  // A casca já avisou: a faixa cala para não dizer a mesma frase duas vezes.
  // O caso `vazio` acima não entra aqui — ali a tela não tem dado nenhum, e o
  // aviso dela é o único que diz que aquela tela não carregou.
  if (cascaFalando) return <>{children}</>;

  // Falha com dado na mão: o conteúdo continua, e a faixa diz que ele pode
  // estar desatualizado. O texto é o de "não carregou tudo", não o de "esta
  // tela não carregou": a tela está ali, o que falhou foi a busca.
  //
  // A faixa não é região viva por conta própria: quem anuncia é o
  // `EstadoIndisponivel`, que já traz `role="status"`. Um `role` no invólucro
  // faria a mesma frase ser anunciada duas vezes, e o anúncio sai quando a
  // faixa aparece, não a cada render — o texto é o mesmo, então o DOM não muda
  // e a região não repete.
  return (
    <>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          marginBottom: 12,
          padding: "10px 14px",
          borderRadius: 10,
          border: "1px solid var(--p-linha, var(--mb-border))",
          background: "var(--p-painel, var(--mb-surface))",
          color: "var(--mb-text-2)",
          fontSize: 13,
        }}
      >
        <EstadoIndisponivel
          mensagem={texto("comum.apiIndisponivel")}
          aoTentarDeNovo={tentar}
          arranjo="linha"
        />
      </div>
      {children}
    </>
  );
}
