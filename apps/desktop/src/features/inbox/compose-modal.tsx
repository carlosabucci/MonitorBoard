import { useState } from "react";
import { Button, Field, Modal } from "@monitorboard/ui-kit";
import { messagesApi } from "../../api";

/**
 * Compor mensagem, a partir da caixa de entrada.
 *
 * O botão "Escrever" da tela nova estava ligado a um callback que o app não
 * passava (#381). Este modal é o destino dele: mensagem direta para uma pessoa
 * ou comunicado para toda a empresa (quando o cargo permite).
 */
export type PessoaParaEnviar = { id: string; name: string };

export type ComposeModalProps = {
  aberto: boolean;
  aoFechar: () => void;
  pessoas: PessoaParaEnviar[];
  /** Owner e admin podem mandar comunicado para todo mundo. */
  podeTransmitir?: boolean;
  /** Avisa a caixa de entrada para recarregar. */
  aoEnviar?: () => void;
  /** Para responder: o compositor abre já endereçado. */
  destinatarioInicial?: string;
  assuntoInicial?: string;
  corpoInicial?: string;
};

export function ComposeModal({
  aberto,
  aoFechar,
  pessoas,
  podeTransmitir = false,
  aoEnviar,
  destinatarioInicial = "",
  assuntoInicial = "",
  corpoInicial = "",
}: ComposeModalProps) {
  const [destinatario, setDestinatario] = useState(destinatarioInicial);
  const [transmitir, setTransmitir] = useState(false);
  const [assunto, setAssunto] = useState(assuntoInicial);
  const [corpo, setCorpo] = useState(corpoInicial);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviado, setEnviado] = useState(false);

  function limpar() {
    setDestinatario("");
    setTransmitir(false);
    setAssunto("");
    setCorpo("");
    setErro(null);
    setEnviado(false);
  }

  function fechar() {
    limpar();
    aoFechar();
  }

  async function enviar() {
    if (!assunto.trim()) { setErro("Escreva um assunto."); return; }
    if (!corpo.trim()) { setErro("Escreva a mensagem."); return; }
    if (!transmitir && !destinatario) { setErro("Escolha quem recebe."); return; }

    setEnviando(true);
    setErro(null);
    try {
      if (transmitir) {
        await messagesApi.broadcast({ subject: assunto.trim(), body: corpo.trim() });
      } else {
        await messagesApi.send({ recipientId: destinatario, subject: assunto.trim(), body: corpo.trim() });
      }
      setEnviado(true);
      aoEnviar?.();
    } catch (e) {
      setErro(e instanceof Error && e.message ? e.message : "Não foi possível enviar. Tente de novo.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal
      aberto={aberto}
      onFechar={fechar}
      titulo="Escrever mensagem"
      descricao="Mensagem direta para uma pessoa ou comunicado para toda a empresa."
      tamanho="md"
      acoes={
        enviado ? (
          <Button variante="primaria" onClick={fechar}>Pronto</Button>
        ) : (
          <>
            <Button variante="fantasma" onClick={fechar}>Cancelar</Button>
            <Button variante="primaria" carregando={enviando} onClick={() => void enviar()}>
              {transmitir ? "Enviar comunicado" : "Enviar"}
            </Button>
          </>
        )
      }
    >
      {enviado ? (
        <p style={{ margin: 0, fontSize: 13, color: "var(--mb-text-2)" }}>
          {transmitir ? "Comunicado enviado para toda a empresa." : "Mensagem enviada."}
        </p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {podeTransmitir ? (
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--mb-text)" }}>
              <input type="checkbox" checked={transmitir} onChange={(e) => setTransmitir(e.target.checked)} />
              Enviar como comunicado para toda a empresa
            </label>
          ) : null}

          {transmitir ? null : (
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
          )}

          <Field rotulo="Assunto" value={assunto} onChange={(e) => setAssunto(e.target.value)} dica="Uma linha que diga do que se trata." />
          <Field rotulo="Mensagem" multilinha rows={6} value={corpo} onChange={(e) => setCorpo(e.target.value)} erro={erro ?? undefined} />
        </div>
      )}
    </Modal>
  );
}
