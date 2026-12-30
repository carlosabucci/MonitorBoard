import { useState } from "react";
import { Button, Field, Modal } from "@monitorboard/ui-kit";
import { texto } from "@monitorboard/i18n";

/**
 * Excluir conta, na tela nova de Preferências.
 *
 * A tela antiga mostrava um confirm de uma linha e, ao confirmar, só limpava o
 * token: a conta continuava lá. Agora quem exclui é quem chama
 * (`aoExcluirConta`), que fala com `DELETE /users/me` (#390), e a confirmação
 * pede a palavra EXCLUIR digitada — apagar conta não pode sair de um clique
 * distraído.
 */
export type DeleteAccountModalProps = {
  aberto: boolean;
  aoFechar: () => void;
  /** Exclui de verdade e desloga. Se lançar, o erro aparece aqui. */
  aoExcluirConta: () => Promise<void>;
};

const PALAVRA = "EXCLUIR";

export function DeleteAccountModal({ aberto, aoFechar, aoExcluirConta }: DeleteAccountModalProps) {
  const [confirmacao, setConfirmacao] = useState("");
  const [excluindo, setExcluindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  function fechar() {
    setConfirmacao("");
    setErro(null);
    aoFechar();
  }

  async function excluir() {
    setExcluindo(true);
    setErro(null);
    try {
      await aoExcluirConta();
    } catch (e) {
      setErro(e instanceof Error && e.message ? e.message : texto("preferencias.excluirConta.erro"));
      setExcluindo(false);
    }
  }

  return (
    <Modal
      aberto={aberto}
      onFechar={fechar}
      titulo={texto("preferencias.excluirConta.titulo")}
      descricao={texto("preferencias.excluirConta.descricao")}
      tamanho="sm"
      /* Clique fora não fecha: apagar conta não pode sair de um clique
         distraído. O Esc continua fechando — é a saída do teclado. */
      fecharNoVeu={false}
      acoes={
        <>
          <Button variante="fantasma" onClick={fechar}>
            {texto("comum.cancelar")}
          </Button>
          <Button
            variante="primaria"
            carregando={excluindo}
            disabled={confirmacao.trim().toUpperCase() !== PALAVRA}
            onClick={() => void excluir()}
          >
            {texto("preferencias.excluirConta.acao")}
          </Button>
        </>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <p style={{ margin: 0, fontSize: 13, color: "var(--mb-text-2)" }}>
          {texto("preferencias.excluirConta.confirmacao", undefined, { palavra: PALAVRA })}
        </p>
        <Field
          rotulo={texto("preferencias.excluirConta.campo")}
          value={confirmacao}
          onChange={(e) => setConfirmacao(e.target.value)}
          erro={erro ?? undefined}
        />
      </div>
    </Modal>
  );
}
