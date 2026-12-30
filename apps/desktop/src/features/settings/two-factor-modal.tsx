import { useState } from "react";
import { Button, Field, Modal } from "@monitorboard/ui-kit";
import { texto } from "@monitorboard/i18n";

/**
 * Verificação em duas etapas, na tela nova de Preferências.
 *
 * O fluxo existia no `SecurityModal` do `PageSettings`: pedir o QR, confirmar
 * com o código de 6 dígitos para ativar, e pedir o código de novo para
 * desativar. Aqui ele é um modal só disso, com as chamadas vindo de fora —
 * quem fala com a API é quem abre o modal.
 */
export type TwoFactorModalProps = {
  aberto: boolean;
  aoFechar: () => void;
  ativo: boolean;
  /** Pede o QR code ao servidor. */
  aoIniciar: () => Promise<{ qrCode: string }>;
  aoAtivar: (codigo: string) => Promise<void>;
  aoDesativar: (codigo: string) => Promise<void>;
  /** Avisa a tela para trocar o rótulo Ativo/Inativo. */
  aoMudar?: (ativo: boolean) => void;
};

export function TwoFactorModal({ aberto, aoFechar, ativo, aoIniciar, aoAtivar, aoDesativar, aoMudar }: TwoFactorModalProps) {
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [codigo, setCodigo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [pronto, setPronto] = useState<string | null>(null);

  function limpar() {
    setQrCode(null);
    setCodigo("");
    setErro(null);
    setPronto(null);
  }

  function fechar() {
    limpar();
    aoFechar();
  }

  async function pedirQr() {
    setOcupado(true);
    setErro(null);
    try {
      const { qrCode: qr } = await aoIniciar();
      setQrCode(qr);
    } catch (e) {
      setErro(e instanceof Error && e.message ? e.message : texto("preferencias.doisFatores.erroInicio"));
    } finally {
      setOcupado(false);
    }
  }

  async function confirmar(acao: "ativar" | "desativar") {
    if (!/^\d{6}$/.test(codigo.trim())) {
      setErro(texto("preferencias.doisFatores.erroCodigo"));
      return;
    }
    setOcupado(true);
    setErro(null);
    try {
      if (acao === "ativar") await aoAtivar(codigo.trim());
      else await aoDesativar(codigo.trim());
      aoMudar?.(acao === "ativar");
      setPronto(acao === "ativar" ? texto("preferencias.doisFatores.ativada") : texto("preferencias.doisFatores.desativada"));
      setCodigo("");
      setQrCode(null);
    } catch (e) {
      setErro(e instanceof Error && e.message ? e.message : texto("preferencias.doisFatores.erroCodigoInvalido"));
    } finally {
      setOcupado(false);
    }
  }

  const acoes = pronto ? (
    <Button variante="primaria" onClick={fechar}>
      {texto("comum.pronto")}
    </Button>
  ) : (
    <>
      <Button variante="fantasma" onClick={fechar}>
        {texto("comum.cancelar")}
      </Button>
      {ativo ? (
        <Button variante="primaria" carregando={ocupado} onClick={() => void confirmar("desativar")}>
          {texto("preferencias.doisFatores.desativar")}
        </Button>
      ) : qrCode ? (
        <Button variante="primaria" carregando={ocupado} onClick={() => void confirmar("ativar")}>
          {texto("preferencias.doisFatores.ativar")}
        </Button>
      ) : (
        <Button variante="primaria" carregando={ocupado} onClick={() => void pedirQr()}>
          {texto("preferencias.doisFatores.comecar")}
        </Button>
      )}
    </>
  );

  return (
    <Modal
      aberto={aberto}
      onFechar={fechar}
      titulo={texto("preferencias.doisFatores.titulo")}
      descricao={texto("preferencias.doisFatores.descricao")}
      tamanho="sm"
      acoes={acoes}
    >
      {pronto ? (
        <p style={{ margin: 0, fontSize: 13, color: "var(--mb-text-2)" }}>{pronto}</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {ativo ? (
            <p style={{ margin: 0, fontSize: 13, color: "var(--mb-text-2)" }}>
              {texto("preferencias.doisFatores.explicacaoAtiva")}
            </p>
          ) : qrCode ? (
            <>
              <p style={{ margin: 0, fontSize: 13, color: "var(--mb-text-2)" }}>
                {texto("preferencias.doisFatores.explicacaoQr")}
              </p>
              <img
                src={qrCode}
                alt={texto("preferencias.doisFatores.qrAlt")}
                style={{ width: 168, height: 168, alignSelf: "center", borderRadius: 8, background: "#fff" }}
              />
            </>
          ) : (
            <p style={{ margin: 0, fontSize: 13, color: "var(--mb-text-2)" }}>
              {texto("preferencias.doisFatores.explicacaoInicial")}
            </p>
          )}

          {ativo || qrCode ? (
            <Field
              rotulo={texto("preferencias.doisFatores.codigo")}
              inputMode="numeric"
              maxLength={6}
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))}
              erro={erro ?? undefined}
            />
          ) : erro ? (
            <p role="alert" style={{ margin: 0, fontSize: 12.5, color: "var(--mb-danger)" }}>
              {erro}
            </p>
          ) : null}
        </div>
      )}
    </Modal>
  );
}
