import { useState } from "react";
import { Button, Field, Modal } from "@monitorboard/ui-kit";

/**
 * Encaminhar mensagem.
 *
 * O botão existia e não fazia nada (#384). O compositor de mensagem nova não
 * serve aqui: encaminhar mantém o vínculo com a mensagem original e manda uma
 * nota opcional, então quem faz isso é `POST /messages/:id/forward`.
 */
export type PessoaParaEncaminhar = { id: string; name: string };

export type ForwardModalProps = {
  aberto: boolean;
  aoFechar: () => void;
  mensagem: { id: string; assunto: string; remetente: string } | null;
  pessoas: PessoaParaEncaminhar[];
  /** Encaminha de verdade; pode lançar, e o erro aparece no modal. */
  aoEncaminhar: (mensagemId: string, destinatarioId: string, nota?: string) => Promise<void>;
};

export function ForwardModal({ aberto, aoFechar, mensagem, pessoas, aoEncaminhar }: ForwardModalProps) {
  const [destinatario, setDestinatario] = useState("");
  const [nota, setNota] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviado, setEnviado] = useState(false);

  function fechar() {
    setDestinatario("");
    setNota("");
    setErro(null);
    setEnviado(false);
    aoFechar();
  }

  async function encaminhar() {
    if (!mensagem) return;
    if (!destinatario) return setErro("Escolha quem recebe.");
    setEnviando(true);
    setErro(null);
    try {
      await aoEncaminhar(mensagem.id, destinatario, nota.trim() || undefined);
      setEnviado(true);
    } catch (e) {
      setErro(e instanceof Error && e.message ? e.message : "Não foi possível encaminhar.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal
      aberto={aberto}
      onFechar={fechar}
      titulo="Encaminhar mensagem"
      descricao={mensagem ? `"${mensagem.assunto}" — de ${mensagem.remetente}` : undefined}
      tamanho="sm"
      acoes={
        enviado ? (
          <Button variante="primaria" onClick={fechar}>
            Pronto
          </Button>
        ) : (
          <>
            <Button variante="fantasma" onClick={fechar}>
              Cancelar
            </Button>
            <Button variante="primaria" carregando={enviando} onClick={() => void encaminhar()}>
              Encaminhar
            </Button>
          </>
        )
      }
    >
      {enviado ? (
        <p style={{ margin: 0, fontSize: 13, color: "var(--mb-text-2)" }}>Mensagem encaminhada.</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 13, color: "var(--mb-text-2)" }}>
            Para
            <select
              value={destinatario}
              onChange={(e) => setDestinatario(e.target.value)}
              style={{
                height: 34, borderRadius: 8, border: "1px solid var(--mb-border)",
                background: "var(--mb-surface)", color: "var(--mb-text)", padding: "0 8px", fontSize: 13,
              }}
            >
              <option value="">Escolha uma pessoa</option>
              {pessoas.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </label>
          <Field
            rotulo="Nota (opcional)"
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            dica="Vai antes do conteúdo encaminhado."
            erro={erro ?? undefined}
          />
        </div>
      )}
    </Modal>
  );
}
