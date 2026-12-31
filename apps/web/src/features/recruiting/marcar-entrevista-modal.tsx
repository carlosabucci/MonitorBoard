import { useState } from "react";
import { Button, Field, Modal, Select } from "@monitorboard/ui-kit";
import { texto } from "@monitorboard/i18n";

/**
 * Formulário de entrevista, aberto no painel do candidato (#963).
 *
 * Data e hora, duração e quem entrevista. A API exige pelo menos um
 * entrevistador e recusa mais de oito; a tela oferece o time e para por aí —
 * quem não está na lista não entrevista.
 */

export type DadosDaEntrevista = {
  /** ISO 8601, do `<input type="datetime-local">`. */
  scheduledAt: string;
  durationMin: number;
  interviewerIds: string[];
  notes?: string;
};

export type MarcarEntrevistaModalProps = {
  aberto: boolean;
  onFechar: () => void;
  /** Quem pode entrevistar: o time, com id e nome. */
  pessoas: { id: string; nome: string }[];
  aoSalvar: (dados: DadosDaEntrevista) => Promise<void>;
};

const DURACOES = [30, 45, 60, 90];

export function MarcarEntrevistaModal({ aberto, onFechar, pessoas, aoSalvar }: MarcarEntrevistaModalProps) {
  const [quando, setQuando] = useState("");
  const [duracao, setDuracao] = useState(60);
  const [escolhidos, setEscolhidos] = useState<string[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const fechar = () => {
    if (salvando) return;
    setErro(null);
    onFechar();
  };

  const alternar = (id: string) =>
    setEscolhidos((atual) => (atual.includes(id) ? atual.filter((x) => x !== id) : [...atual, id]));

  const salvar = async () => {
    setErro(null);
    if (!quando) {
      setErro(texto("entrevista.erro.data"));
      return;
    }
    if (escolhidos.length === 0) {
      setErro(texto("entrevista.erro.entrevistador"));
      return;
    }
    setSalvando(true);
    try {
      // O campo entrega hora local; a API guarda instante.
      await aoSalvar({
        scheduledAt: new Date(quando).toISOString(),
        durationMin: duracao,
        interviewerIds: escolhidos,
      });
      setQuando("");
      setDuracao(60);
      setEscolhidos([]);
      onFechar();
    } catch {
      setErro(texto("entrevista.erro.salvar"));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal
      aberto={aberto}
      onFechar={fechar}
      titulo={texto("entrevista.nova.titulo")}
      descricao={texto("entrevista.nova.descricao")}
      acoes={
        <>
          <Button variante="fantasma" onClick={fechar}>
            {texto("comum.cancelar")}
          </Button>
          <Button variante="primaria" carregando={salvando} onClick={() => void salvar()}>
            {texto("entrevista.nova.salvar")}
          </Button>
        </>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <Field
          rotulo={texto("entrevista.campo.quando")}
          type="datetime-local"
          value={quando}
          onChange={(e) => setQuando(e.target.value)}
        />
        <Select
          rotulo={texto("entrevista.campo.duracao")}
          value={String(duracao)}
          onChange={(e) => setDuracao(Number(e.target.value))}
          opcoes={DURACOES.map((d) => ({ valor: String(d), rotulo: texto("entrevista.duracao.minutos", undefined, { n: d }) }))}
        />
        <fieldset style={{ border: 0, padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 6 }}>
          <legend style={{ fontSize: 12.5, color: "var(--mb-text-3)", marginBottom: 4 }}>
            {texto("entrevista.campo.entrevistadores")}
          </legend>
          {pessoas.map((p) => (
            <label key={p.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
              <input type="checkbox" checked={escolhidos.includes(p.id)} onChange={() => alternar(p.id)} />
              {p.nome}
            </label>
          ))}
        </fieldset>
        {erro ? (
          <p role="alert" style={{ margin: 0, fontSize: 12.5, color: "var(--mb-danger)" }}>
            {erro}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
