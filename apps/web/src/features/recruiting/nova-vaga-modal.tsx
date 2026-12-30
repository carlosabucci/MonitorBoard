import { useState } from "react";
import type { CSSProperties } from "react";
import { Button, Field, Modal } from "@monitorboard/ui-kit";
import { texto } from "@monitorboard/i18n";
import type { UrgenciaDaVaga } from "../../api";

/**
 * Formulário de vaga, aberto pelo "Nova vaga" da Contratação (#800).
 *
 * O botão estava na faixa da tela e não fazia nada — clicava e não acontecia
 * nada, o que é pior que não ter botão. A rota de criação já existia na API
 * (`POST /hr/hiring`, `HiringRoleSchema`): título e departamento são
 * obrigatórios, a etapa nasce em `screening`, o prazo é data e a urgência é
 * texto com a cor da etiqueta. O formulário pede só isso; campo que a API não
 * guarda não entra, e escolha que a criação não aceita (a etapa) não é
 * oferecida.
 *
 * A urgência é gravada como chave estável (`alta`), não como o rótulo da tela:
 * o banco não guarda idioma, e a tela traduz na hora de desenhar a etiqueta.
 */

export type DadosDaNovaVaga = {
  titulo: string;
  departamento: string;
  urgencia: UrgenciaDaVaga;
  /** Data no formato do `<input type="date">` (`2026-12-30`); sem ela, a vaga nasce sem prazo. */
  prazo?: string;
};

const URGENCIAS: { chave: UrgenciaDaVaga; rotulo: "contratacao.urgencia.baixa" | "contratacao.urgencia.normal" | "contratacao.urgencia.alta" }[] = [
  { chave: "baixa", rotulo: "contratacao.urgencia.baixa" },
  { chave: "normal", rotulo: "contratacao.urgencia.normal" },
  { chave: "alta", rotulo: "contratacao.urgencia.alta" },
];

export type NovaVagaModalProps = {
  aberto: boolean;
  aoFechar: () => void;
  /** Quem grava é o `App`; erro aqui vira mensagem no formulário, não toast solto. */
  aoCriar: (dados: DadosDaNovaVaga) => Promise<void> | void;
};

export function NovaVagaModal({ aberto, aoFechar, aoCriar }: NovaVagaModalProps) {
  const [titulo, setTitulo] = useState("");
  const [departamento, setDepartamento] = useState("");
  const [urgencia, setUrgencia] = useState<UrgenciaDaVaga>("normal");
  const [prazo, setPrazo] = useState("");
  const [erroTitulo, setErroTitulo] = useState("");
  const [erroDepartamento, setErroDepartamento] = useState("");
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);

  const limpar = () => {
    setTitulo("");
    setDepartamento("");
    setUrgencia("normal");
    setPrazo("");
    setErroTitulo("");
    setErroDepartamento("");
    setErro("");
  };

  const fechar = () => {
    limpar();
    aoFechar();
  };

  const criar = async () => {
    const tituloLimpo = titulo.trim();
    const departamentoLimpo = departamento.trim();
    // Os dois erros aparecem juntos: quem esqueceu os dois campos não deve
    // descobrir o segundo só depois de corrigir o primeiro.
    setErroTitulo(tituloLimpo ? "" : texto("contratacao.nova.semTitulo"));
    setErroDepartamento(departamentoLimpo ? "" : texto("contratacao.nova.semDepartamento"));
    if (!tituloLimpo || !departamentoLimpo) return;

    setErro("");
    setSalvando(true);
    try {
      await aoCriar({
        titulo: tituloLimpo,
        departamento: departamentoLimpo,
        urgencia,
        prazo: prazo || undefined,
      });
      limpar();
      aoFechar();
    } catch {
      setErro(texto("contratacao.nova.erro"));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal
      aberto={aberto}
      onFechar={fechar}
      titulo={texto("contratacao.nova.titulo")}
      tamanho="md"
      rotuloFechar={texto("contratacao.nova.cancelar")}
      acoes={
        <>
          <Button variante="fantasma" onClick={fechar}>
            {texto("contratacao.nova.cancelar")}
          </Button>
          <Button variante="primaria" onClick={() => void criar()} carregando={salvando}>
            {texto("contratacao.nova.criar")}
          </Button>
        </>
      }
    >
      <form
        style={{ display: "flex", flexDirection: "column", gap: 12 }}
        onSubmit={(e) => {
          e.preventDefault();
          void criar();
        }}
      >
        <Field
          rotulo={texto("contratacao.nova.campoTitulo")}
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
          erro={erroTitulo || undefined}
          autoFocus
        />
        <Field
          rotulo={texto("contratacao.nova.campoDepartamento")}
          value={departamento}
          onChange={(e) => setDepartamento(e.target.value)}
          erro={erroDepartamento || undefined}
        />
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <label style={ROTULO}>
            {texto("contratacao.nova.campoUrgencia")}
            <select
              value={urgencia}
              onChange={(e) => setUrgencia(e.target.value as UrgenciaDaVaga)}
              style={CAMPO}
            >
              {URGENCIAS.map((u) => (
                <option key={u.chave} value={u.chave}>
                  {texto(u.rotulo)}
                </option>
              ))}
            </select>
          </label>
          <label style={ROTULO}>
            {texto("contratacao.nova.campoPrazo")}
            <input type="date" value={prazo} onChange={(e) => setPrazo(e.target.value)} style={CAMPO} />
          </label>
        </div>
        {erro ? (
          <span role="alert" style={{ fontSize: 12.5, color: "var(--mb-danger, #d13b3b)" }}>
            {erro}
          </span>
        ) : null}
      </form>
    </Modal>
  );
}

const ROTULO: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 4,
  fontSize: 12.5,
  color: "var(--mb-text-2)",
};

const CAMPO: CSSProperties = {
  height: 34,
  borderRadius: 8,
  border: "1px solid var(--mb-border)",
  background: "var(--p-campo, var(--mb-surface))",
  color: "var(--mb-text)",
  padding: "0 10px",
  fontSize: 13.5,
};
