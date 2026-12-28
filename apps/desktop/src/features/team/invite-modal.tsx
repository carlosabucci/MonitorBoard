import { useState } from "react";
import { Button, Field, Modal } from "@monitorboard/ui-kit";
import { invitesApi, type InviteCode } from "../../api";

/**
 * Convite de pessoa, a partir da tela de equipe.
 *
 * O botão "Convidar pessoa" da tela nova estava ligado a um callback que o app
 * não passava, então clicar não fazia nada (#382). Este modal é o destino dele:
 * expiração, nota opcional, e o código gerado mostrado uma vez para copiar.
 */
export type InviteModalProps = {
  aberto: boolean;
  aoFechar: () => void;
  /** Avisa a tela para atualizar a lista de convites. */
  aoCriar?: (convite: InviteCode) => void;
};

const EXPIRACAO_PADRAO = 48;
const EXPIRACAO_MIN = 1;
const EXPIRACAO_MAX = 720;

export function InviteModal({ aberto, aoFechar, aoCriar }: InviteModalProps) {
  const [horas, setHoras] = useState(String(EXPIRACAO_PADRAO));
  const [nota, setNota] = useState("");
  const [criando, setCriando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [codigo, setCodigo] = useState<string | null>(null);

  function fechar() {
    setCodigo(null);
    setErro(null);
    setNota("");
    setHoras(String(EXPIRACAO_PADRAO));
    aoFechar();
  }

  async function gerar() {
    const expira = Number(horas);
    if (!Number.isFinite(expira) || expira < EXPIRACAO_MIN || expira > EXPIRACAO_MAX) {
      setErro(`A expiração vai de ${EXPIRACAO_MIN} a ${EXPIRACAO_MAX} horas.`);
      return;
    }
    setCriando(true);
    setErro(null);
    try {
      const convite = await invitesApi.create(expira, nota.trim() || undefined);
      setCodigo(convite.code);
      aoCriar?.(convite);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível gerar o convite. Tente de novo.");
    } finally {
      setCriando(false);
    }
  }

  return (
    <Modal
      aberto={aberto}
      onFechar={fechar}
      titulo="Convidar pessoa"
      descricao="Gera um código de convite para alguém entrar na empresa."
      tamanho="sm"
      acoes={
        codigo ? (
          <Button variante="primaria" onClick={fechar}>
            Pronto
          </Button>
        ) : (
          <>
            <Button variante="fantasma" onClick={fechar}>
              Cancelar
            </Button>
            <Button variante="primaria" carregando={criando} onClick={gerar}>
              Gerar código
            </Button>
          </>
        )
      }
    >
      {codigo ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <p style={{ margin: 0, fontSize: 13, color: "var(--mb-text-2)" }}>
            Código gerado. Ele aparece uma vez aqui — copie e mande para a pessoa.
          </p>
          <code
            style={{
              fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
              fontSize: 18,
              fontWeight: 600,
              letterSpacing: "0.06em",
              padding: "10px 12px",
              borderRadius: 8,
              border: "1px solid var(--mb-border)",
              background: "var(--mb-surface-2)",
              userSelect: "all",
            }}
          >
            {codigo}
          </code>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <Field
            rotulo="Expira em (horas)"
            type="number"
            min={EXPIRACAO_MIN}
            max={EXPIRACAO_MAX}
            value={horas}
            onChange={(e) => setHoras(e.target.value)}
            dica={`De ${EXPIRACAO_MIN} a ${EXPIRACAO_MAX} horas. Depois disso o código não vale mais.`}
          />
          <Field
            rotulo="Nota (opcional)"
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            dica="Para quem é este convite. Só você vê."
            erro={erro ?? undefined}
          />
        </div>
      )}
    </Modal>
  );
}
