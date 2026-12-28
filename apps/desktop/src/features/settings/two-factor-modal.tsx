import { useState } from "react";
import { Button, Field, Modal } from "@monitorboard/ui-kit";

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
      setErro(e instanceof Error && e.message ? e.message : "Não foi possível começar a configuração.");
    } finally {
      setOcupado(false);
    }
  }

  async function confirmar(acao: "ativar" | "desativar") {
    if (!/^\d{6}$/.test(codigo.trim())) {
      setErro("O código tem 6 dígitos.");
      return;
    }
    setOcupado(true);
    setErro(null);
    try {
      if (acao === "ativar") await aoAtivar(codigo.trim());
      else await aoDesativar(codigo.trim());
      aoMudar?.(acao === "ativar");
      setPronto(acao === "ativar" ? "Verificação em duas etapas ativada." : "Verificação em duas etapas desativada.");
      setCodigo("");
      setQrCode(null);
    } catch (e) {
      setErro(e instanceof Error && e.message ? e.message : "Código inválido. Tente de novo.");
    } finally {
      setOcupado(false);
    }
  }

  const acoes = pronto ? (
    <Button variante="primaria" onClick={fechar}>
      Pronto
    </Button>
  ) : (
    <>
      <Button variante="fantasma" onClick={fechar}>
        Cancelar
      </Button>
      {ativo ? (
        <Button variante="primaria" carregando={ocupado} onClick={() => void confirmar("desativar")}>
          Desativar
        </Button>
      ) : qrCode ? (
        <Button variante="primaria" carregando={ocupado} onClick={() => void confirmar("ativar")}>
          Ativar
        </Button>
      ) : (
        <Button variante="primaria" carregando={ocupado} onClick={() => void pedirQr()}>
          Começar
        </Button>
      )}
    </>
  );

  return (
    <Modal
      aberto={aberto}
      onFechar={fechar}
      titulo="Verificação em duas etapas"
      descricao="Além da senha, um código do aplicativo autenticador."
      tamanho="sm"
      acoes={acoes}
    >
      {pronto ? (
        <p style={{ margin: 0, fontSize: 13, color: "var(--mb-text-2)" }}>{pronto}</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {ativo ? (
            <p style={{ margin: 0, fontSize: 13, color: "var(--mb-text-2)" }}>
              A verificação está ativa. Para desligar, informe o código atual do aplicativo.
            </p>
          ) : qrCode ? (
            <>
              <p style={{ margin: 0, fontSize: 13, color: "var(--mb-text-2)" }}>
                Leia o código no aplicativo autenticador e digite os 6 dígitos.
              </p>
              <img
                src={qrCode}
                alt="QR code para configurar o aplicativo autenticador"
                style={{ width: 168, height: 168, alignSelf: "center", borderRadius: 8, background: "#fff" }}
              />
            </>
          ) : (
            <p style={{ margin: 0, fontSize: 13, color: "var(--mb-text-2)" }}>
              O aplicativo vai mostrar um código de 6 dígitos a cada login.
            </p>
          )}

          {ativo || qrCode ? (
            <Field
              rotulo="Código de 6 dígitos"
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
