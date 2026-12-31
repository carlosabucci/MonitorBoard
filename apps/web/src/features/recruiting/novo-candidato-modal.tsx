import { useState } from "react";
import { Button, Field, Modal, Select } from "@monitorboard/ui-kit";
import { texto, type ChaveSemVariaveis } from "@monitorboard/i18n";
import type { NovoCandidato } from "../../api";

/**
 * Formulário de candidato, aberto na página da vaga (#963).
 *
 * Só os campos que a API exige e os que o funil usa para medir origem: nome,
 * e-mail, de onde veio e o consentimento para guardar o currículo. A etapa não
 * aparece aqui — candidato novo entra em triagem, e mudar de etapa é ação do
 * pipeline, não do cadastro.
 */

/** As origens que a API aceita (`ORIGENS_DO_CANDIDATO`), como o formulário mostra. */
const ORIGENS: { valor: string; chave: ChaveSemVariaveis }[] = [
  { valor: "site", chave: "candidato.origem.site" },
  { valor: "linkedin", chave: "candidato.origem.linkedin" },
  { valor: "indicacao", chave: "candidato.origem.indicacao" },
  { valor: "banco", chave: "candidato.origem.banco" },
  { valor: "outro", chave: "candidato.origem.outro" },
];

export type NovoCandidatoModalProps = {
  aberto: boolean;
  onFechar: () => void;
  /** Grava na API. O modal só fecha quando a gravação dá certo. */
  aoSalvar: (dados: NovoCandidato) => Promise<void>;
};

export function NovoCandidatoModal({ aberto, onFechar, aoSalvar }: NovoCandidatoModalProps) {
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [origem, setOrigem] = useState("site");
  const [consentimento, setConsentimento] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const fechar = () => {
    if (salvando) return;
    setErro(null);
    onFechar();
  };

  const salvar = async () => {
    setErro(null);
    if (!nome.trim() || !email.trim()) {
      setErro(texto("candidato.erro.obrigatorios"));
      return;
    }
    setSalvando(true);
    try {
      await aoSalvar({ name: nome.trim(), email: email.trim(), source: origem, consent: consentimento });
      setNome("");
      setEmail("");
      setOrigem("site");
      setConsentimento(false);
      onFechar();
    } catch {
      setErro(texto("candidato.erro.salvar"));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal
      aberto={aberto}
      onFechar={fechar}
      titulo={texto("candidato.novo.titulo")}
      descricao={texto("candidato.novo.descricao")}
      acoes={
        <>
          <Button variante="fantasma" onClick={fechar}>
            {texto("comum.cancelar")}
          </Button>
          <Button variante="primaria" carregando={salvando} onClick={() => void salvar()}>
            {texto("candidato.novo.salvar")}
          </Button>
        </>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <Field rotulo={texto("candidato.campo.nome")} value={nome} onChange={(e) => setNome(e.target.value)} />
        <Field
          rotulo={texto("candidato.campo.email")}
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Select
          rotulo={texto("candidato.campo.origem")}
          value={origem}
          onChange={(e) => setOrigem(e.target.value)}
          opcoes={ORIGENS.map((o) => ({ valor: o.valor, rotulo: texto(o.chave) }))}
        />
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
          <input type="checkbox" checked={consentimento} onChange={(e) => setConsentimento(e.target.checked)} />
          {texto("candidato.campo.consentimento")}
        </label>
        {erro ? (
          <p role="alert" style={{ margin: 0, fontSize: 12.5, color: "var(--mb-danger)" }}>
            {erro}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
