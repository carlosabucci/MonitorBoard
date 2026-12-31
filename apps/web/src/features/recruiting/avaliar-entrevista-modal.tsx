import { useState } from "react";
import { Button, Field, Modal, Select } from "@monitorboard/ui-kit";
import { texto } from "@monitorboard/i18n";

/**
 * Feedback de uma entrevista, aberto no painel do candidato (#963).
 *
 * Nota de 1 a 5, pontos fortes, riscos e a recomendação. A API só aceita de
 * quem entrevistou aquela conversa e guarda um registro por pessoa — reavaliar
 * edita a própria linha, então o formulário não precisa saber se é a primeira
 * ou a segunda vez.
 */

export type Recomendacao = "seguir" | "nao_seguir" | "talvez";

export type DadosDoFeedback = {
  score: number;
  strengths: string;
  risks: string;
  recommendation: Recomendacao;
};

export type AvaliarEntrevistaModalProps = {
  aberto: boolean;
  onFechar: () => void;
  /** Quando a entrevista acontece, para o título dizer de qual se trata. */
  quando: string;
  aoSalvar: (dados: DadosDoFeedback) => Promise<void>;
};

const NOTAS = [1, 2, 3, 4, 5];

const CHAVE_DA_RECOMENDACAO: Record<Recomendacao, "entrevista.recomendacao.seguir" | "entrevista.recomendacao.nao_seguir" | "entrevista.recomendacao.talvez"> = {
  seguir: "entrevista.recomendacao.seguir",
  nao_seguir: "entrevista.recomendacao.nao_seguir",
  talvez: "entrevista.recomendacao.talvez",
};

export function AvaliarEntrevistaModal({ aberto, onFechar, quando, aoSalvar }: AvaliarEntrevistaModalProps) {
  const [nota, setNota] = useState(3);
  const [fortes, setFortes] = useState("");
  const [riscos, setRiscos] = useState("");
  const [recomendacao, setRecomendacao] = useState<Recomendacao>("seguir");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const fechar = () => {
    if (salvando) return;
    setErro(null);
    onFechar();
  };

  const salvar = async () => {
    setErro(null);
    // A API exige os dois lados: um feedback sem riscos não ajuda a decidir.
    if (!fortes.trim() || !riscos.trim()) {
      setErro(texto("entrevista.feedback.erro"));
      return;
    }
    setSalvando(true);
    try {
      await aoSalvar({
        score: nota,
        strengths: fortes.trim(),
        risks: riscos.trim(),
        recommendation: recomendacao,
      });
      setNota(3);
      setFortes("");
      setRiscos("");
      setRecomendacao("seguir");
      onFechar();
    } catch {
      setErro(texto("entrevista.feedback.erro"));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal
      aberto={aberto}
      onFechar={fechar}
      titulo={texto("entrevista.feedback.titulo")}
      descricao={`${quando} · ${texto("entrevista.feedback.descricao")}`}
      acoes={
        <>
          <Button variante="fantasma" onClick={fechar}>
            {texto("comum.cancelar")}
          </Button>
          <Button variante="primaria" carregando={salvando} onClick={() => void salvar()}>
            {texto("entrevista.feedback.salvar")}
          </Button>
        </>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <Select
          rotulo={texto("entrevista.campo.nota")}
          value={String(nota)}
          onChange={(e) => setNota(Number(e.target.value))}
          opcoes={NOTAS.map((n) => ({ valor: String(n), rotulo: String(n) }))}
        />
        <Field
          rotulo={texto("entrevista.campo.fortes")}
          value={fortes}
          onChange={(e) => setFortes(e.target.value)}
        />
        <Field
          rotulo={texto("entrevista.campo.riscos")}
          value={riscos}
          onChange={(e) => setRiscos(e.target.value)}
        />
        <Select
          rotulo={texto("entrevista.campo.recomendacao")}
          value={recomendacao}
          onChange={(e) => setRecomendacao(e.target.value as Recomendacao)}
          opcoes={(Object.keys(CHAVE_DA_RECOMENDACAO) as Recomendacao[]).map((valor) => ({
            valor,
            rotulo: texto(CHAVE_DA_RECOMENDACAO[valor]),
          }))}
        />
        {erro ? (
          <p role="alert" style={{ margin: 0, fontSize: 12.5, color: "var(--mb-danger)" }}>
            {erro}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
