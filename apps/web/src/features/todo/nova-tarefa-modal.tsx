import { useState } from "react";
import { Button, Field, Modal } from "@monitorboard/ui-kit";
import { texto } from "@monitorboard/i18n";

/**
 * Modal de criação de tarefa, como a referência (`modal-dark.html`).
 *
 * Antes, o botão "Nova tarefa" da tela nova chamava um modal legado do `App`,
 * que ficou sem estilo no redesenho e não aparecia: o botão parecia morto. Aqui
 * o modal é o do kit, com os campos da referência, e quem grava é o `App`.
 *
 * A referência também tem Esforço (pontos); a API de criação não aceita esse
 * campo, então ele não entra até existir do outro lado.
 */

export type DadosDaNovaTarefa = {
  titulo: string;
  descricao?: string;
  projetoId?: string;
  responsavelId?: string;
  prazo?: string;
  prioridade: PrioridadeTarefa;
  etiqueta?: string;
};

export type NovaTarefaModalProps = {
  aberto: boolean;
  aoFechar: () => void;
  aoCriar: (dados: DadosDaNovaTarefa) => Promise<void> | void;
  projetos?: { id: string; nome: string }[];
  equipe?: { id: string; nome: string }[];
};

export type PrioridadeTarefa = "alta" | "normal" | "baixa";

/** A tela fala em alta/normal/baixa; a API grava high/medium/low. */
const PRIORIDADES: { chave: PrioridadeTarefa; rotulo: "prioridade.alta" | "prioridade.normal" | "prioridade.baixa"; api: string }[] = [
  { chave: "alta", rotulo: "prioridade.alta", api: "high" },
  { chave: "normal", rotulo: "prioridade.normal", api: "medium" },
  { chave: "baixa", rotulo: "prioridade.baixa", api: "low" },
];
const ETIQUETAS = ["design", "dev", "produto", "pesquisa", "bug"] as const;

/** O rodapé do `Modal` fica fora do `<form>`: o botão se liga a ele por `id`. */
const ID_DO_FORMULARIO = "mb-nova-tarefa";

export function NovaTarefaModal({ aberto, aoFechar, aoCriar, projetos = [], equipe = [] }: NovaTarefaModalProps) {
  const [titulo, setTitulo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [projetoId, setProjetoId] = useState("");
  const [responsavelId, setResponsavelId] = useState("");
  const [prazo, setPrazo] = useState("");
  const [prioridade, setPrioridade] = useState<PrioridadeTarefa>("normal");
  const [etiqueta, setEtiqueta] = useState("");
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);

  const limpar = () => {
    setTitulo("");
    setDescricao("");
    setProjetoId("");
    setResponsavelId("");
    setPrazo("");
    setPrioridade("normal");
    setEtiqueta("");
    setErro("");
  };

  const fechar = () => {
    limpar();
    aoFechar();
  };

  const criar = async () => {
    // Enter agora envia o formulário: sem esta guarda, um segundo Enter com a
    // gravação no ar criaria a tarefa duas vezes.
    if (salvando) return;
    if (!titulo.trim()) {
      setErro(texto("tarefas.nova.semTitulo"));
      return;
    }
    setErro("");
    setSalvando(true);
    try {
      await aoCriar({
        titulo: titulo.trim(),
        descricao: descricao.trim() || undefined,
        projetoId: projetoId || undefined,
        responsavelId: responsavelId || undefined,
        prazo: prazo || undefined,
        prioridade,
        etiqueta: etiqueta || undefined,
      });
      limpar();
      aoFechar();
    } catch {
      setErro(texto("tarefas.nova.erro"));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal
      aberto={aberto}
      onFechar={fechar}
      titulo={texto("tarefas.nova")}
      tamanho="md"
      acoes={
        <>
          <Button type="button" variante="fantasma" onClick={fechar}>
            {texto("tarefas.cancelar")}
          </Button>
          {/* `type="submit"` + `form`: o rodapé do Modal fica fora do
              `<form>`, e sem um botão de submit associado o Enter não envia
              nada (a especificação só envia sozinha com um único campo). */}
          <Button type="submit" form={ID_DO_FORMULARIO} variante="primaria" carregando={salvando}>
            {texto("tarefas.criar")}
          </Button>
        </>
      }
    >
      <form
        id={ID_DO_FORMULARIO}
        style={{ display: "flex", flexDirection: "column", gap: 12 }}
        onSubmit={(e) => {
          e.preventDefault();
          void criar();
        }}
      >
        <Field
          rotulo={texto("tarefas.coluna.tarefa")}
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
          erro={erro || undefined}
          autoFocus
        />
        {projetos.length > 0 && (
          <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5, color: "var(--mb-text-2)" }}>
            {texto("tarefas.coluna.projeto")}
            <select value={projetoId} onChange={(e) => setProjetoId(e.target.value)} style={CAMPO}>
              <option value="">—</option>
              {projetos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </select>
          </label>
        )}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          {equipe.length > 0 && (
            <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5, color: "var(--mb-text-2)" }}>
              {texto("tarefas.coluna.responsavel")}
              <select value={responsavelId} onChange={(e) => setResponsavelId(e.target.value)} style={CAMPO}>
                <option value="">—</option>
                {equipe.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nome}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5, color: "var(--mb-text-2)" }}>
            {texto("tarefas.coluna.prazo")}
            <input type="date" value={prazo} onChange={(e) => setPrazo(e.target.value)} style={CAMPO} />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5, color: "var(--mb-text-2)" }}>
            {texto("tarefas.coluna.prioridade")}
            <select
              value={prioridade}
              onChange={(e) => setPrioridade(e.target.value as PrioridadeTarefa)}
              style={CAMPO}
            >
              {PRIORIDADES.map((p) => (
                <option key={p.chave} value={p.chave}>
                  {texto(p.rotulo)}
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5, color: "var(--mb-text-2)" }}>
            {texto("tarefas.campo.etiqueta")}
            <select value={etiqueta} onChange={(e) => setEtiqueta(e.target.value)} style={CAMPO}>
              <option value="">—</option>
              {ETIQUETAS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
        </div>
        <Field
          rotulo={texto("tarefas.campo.descricao")}
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
          placeholder={texto("tarefas.campo.descricaoDica")}
        />
      </form>
    </Modal>
  );
}

const CAMPO: React.CSSProperties = {
  height: 34,
  borderRadius: 8,
  border: "1px solid var(--mb-border)",
  background: "var(--p-campo, var(--mb-surface))",
  color: "var(--mb-text)",
  padding: "0 10px",
  fontSize: 13,
};
