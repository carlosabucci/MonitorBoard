import { useState } from "react";
import { Button, Field, Modal } from "@monitorboard/ui-kit";
import { messagesApi } from "../../api";
import { texto } from "@monitorboard/i18n";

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
    if (!assunto.trim()) { setErro(texto("inbox.compor.erroAssunto")); return; }
    if (!corpo.trim()) { setErro(texto("inbox.compor.erroCorpo")); return; }
    if (!transmitir && !destinatario) { setErro(texto("inbox.compor.erroDestinatario")); return; }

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
      setErro(e instanceof Error && e.message ? e.message : texto("inbox.compor.erroEnviar"));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal
      aberto={aberto}
      onFechar={fechar}
      titulo={texto("inbox.compor.titulo")}
      descricao={texto("inbox.compor.descricao")}
      tamanho="md"
      acoes={
        enviado ? (
          <Button variante="primaria" onClick={fechar}>{texto("comum.pronto")}</Button>
        ) : (
          <>
            <Button variante="fantasma" onClick={fechar}>{texto("comum.cancelar")}</Button>
            <Button variante="primaria" carregando={enviando} onClick={() => void enviar()}>
              {transmitir ? texto("inbox.compor.enviarComunicado") : texto("comum.enviar")}
            </Button>
          </>
        )
      }
    >
      {enviado ? (
        <p style={{ margin: 0, fontSize: 13, color: "var(--mb-text-2)" }}>
          {transmitir ? texto("inbox.compor.comunicadoEnviado") : texto("inbox.compor.mensagemEnviada")}
        </p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {podeTransmitir ? (
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--mb-text)" }}>
              <input type="checkbox" checked={transmitir} onChange={(e) => setTransmitir(e.target.checked)} />
              {texto("inbox.compor.comoComunicado")}
            </label>
          ) : null}

          {transmitir ? null : (
            <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 13, color: "var(--mb-text-2)" }}>
              {texto("comum.para")}
              <select
                value={destinatario}
                onChange={(e) => setDestinatario(e.target.value)}
                style={{
                  height: 34, borderRadius: 8, border: "1px solid var(--mb-border)",
                  background: "var(--mb-surface)", color: "var(--mb-text)", padding: "0 8px", fontSize: 13,
                }}
              >
                <option value="">{texto("comum.escolhaPessoa")}</option>
                {pessoas.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </label>
          )}

          <Field rotulo={texto("inbox.compor.assunto")} value={assunto} onChange={(e) => setAssunto(e.target.value)} dica={texto("inbox.compor.assuntoDica")} />
          <Field rotulo={texto("inbox.compor.mensagem")} multilinha rows={6} value={corpo} onChange={(e) => setCorpo(e.target.value)} erro={erro ?? undefined} />
        </div>
      )}
    </Modal>
  );
}
