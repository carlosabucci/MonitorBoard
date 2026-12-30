import { useRef, useState } from "react";
import { Button, Field, Modal } from "@monitorboard/ui-kit";
import { invitesApi, type InviteCode } from "../../api";
import { texto } from "@monitorboard/i18n";

/**
 * Convite de pessoa, a partir da tela de equipe.
 *
 * O botão "Convidar pessoa" da tela nova estava ligado a um callback que o app
 * não passava, então clicar não fazia nada (#382). Este modal é o destino dele:
 * expiração, nota opcional, e o código gerado mostrado uma vez para copiar.
 *
 * Acessibilidade (#175): o erro de faixa mora no campo de horas, com foco nele
 * ao recusar — antes ele aparecia na nota, então quem usa leitor de tela ouvia
 * a recusa no campo errado. Falha da API é um aviso no topo do formulário, que
 * não pertence a campo nenhum. O bloco do código gerado é `role="status"`: o
 * modal muda de conteúdo e a troca precisa ser anunciada, não só desenhada.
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
  const [erroHoras, setErroHoras] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [codigo, setCodigo] = useState<string | null>(null);
  // O `Field` do kit serve input e textarea com o mesmo ref.
  const campoHoras = useRef<HTMLInputElement & HTMLTextAreaElement>(null);

  function fechar() {
    setCodigo(null);
    setErro(null);
    setErroHoras(null);
    setNota("");
    setHoras(String(EXPIRACAO_PADRAO));
    aoFechar();
  }

  async function gerar() {
    const expira = Number(horas);
    if (!Number.isFinite(expira) || expira < EXPIRACAO_MIN || expira > EXPIRACAO_MAX) {
      setErroHoras(texto("equipe.convite.horasErro", undefined, { min: EXPIRACAO_MIN, max: EXPIRACAO_MAX }));
      setErro(null);
      // Foco no primeiro campo inválido, como nos outros formulários (#175).
      campoHoras.current?.focus();
      return;
    }
    setErroHoras(null);
    setCriando(true);
    setErro(null);
    try {
      const convite = await invitesApi.create(expira, nota.trim() || undefined);
      setCodigo(convite.code);
      aoCriar?.(convite);
    } catch (e) {
      setErro(e instanceof Error ? e.message : texto("equipe.convite.erro"));
    } finally {
      setCriando(false);
    }
  }

  return (
    <Modal
      aberto={aberto}
      onFechar={fechar}
      titulo={texto("equipe.convite.titulo")}
      descricao={texto("equipe.convite.descricao")}
      tamanho="sm"
      acoes={
        codigo ? (
          <Button variante="primaria" onClick={fechar}>
            {texto("comum.pronto")}
          </Button>
        ) : (
          <>
            <Button variante="fantasma" onClick={fechar}>
              {texto("comum.cancelar")}
            </Button>
            <Button variante="primaria" carregando={criando} onClick={gerar}>
              {texto("equipe.convite.gerar")}
            </Button>
          </>
        )
      }
    >
      {codigo ? (
        <div role="status" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <p style={{ margin: 0, fontSize: 13, color: "var(--mb-text-2)" }}>
            {texto("equipe.convite.gerado")}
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
          {erro ? (
            <p role="alert" style={{ margin: 0, fontSize: 13, color: "var(--mb-danger, #b42318)" }}>
              {erro}
            </p>
          ) : null}
          <Field
            ref={campoHoras}
            rotulo={texto("equipe.convite.horas")}
            type="number"
            min={EXPIRACAO_MIN}
            max={EXPIRACAO_MAX}
            value={horas}
            onChange={(e) => setHoras(e.target.value)}
            erro={erroHoras ?? undefined}
            obrigatorio
            dica={texto("equipe.convite.horasDica", undefined, { min: EXPIRACAO_MIN, max: EXPIRACAO_MAX })}
          />
          <Field
            rotulo={texto("equipe.convite.nota")}
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            dica={texto("equipe.convite.notaDica")}
          />
        </div>
      )}
    </Modal>
  );
}
