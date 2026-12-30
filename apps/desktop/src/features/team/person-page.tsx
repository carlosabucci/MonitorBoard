import { CartaoPainel, Table } from "@monitorboard/ui-kit";
import type { Coluna } from "@monitorboard/ui-kit";

import { texto } from "@monitorboard/i18n";
import type { Task } from "../../api";
import { CHAVE_PAPEL, CHAVE_SITUACAO } from "./papeis";
import type { MembroEquipe } from "./team-page";
import { formatarComFormato } from "../../lib/format";

/**
 * Página da pessoa, fiel a `docs/design/mockups/detalhe.html`.
 *
 * Só entra o que tem fonte no sistema: nome, cargo, departamento, papel,
 * e-mail, situação da conta, último acesso e as tarefas atribuídas. O mockup
 * também mostra horas da semana, tempo de casa, carga em %, tags, notas e uma
 * linha do tempo; nada disso existe hoje na API, então não aparece. Número
 * inventado não entra, nem com rótulo de demonstração.
 */
/** Seta do pager do cabeçalho, como no `detalhe.html`. */
function IconeSeta({ paraCima }: { paraCima: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paraCima ? "m6.5 14.5 5.5-5.5 5.5 5.5" : "m6.5 9.5 5.5 5.5 5.5-5.5"} />
    </svg>
  );
}

export type PessoaProps = {
  membro: MembroEquipe;
  /** Já filtradas pelo dono da tela: as tarefas desta pessoa. */
  tarefas: Task[];
  aoVoltar: () => void;
  aoAnterior?: () => void;
  aoProximo?: () => void;
};

function prazo(iso: string | null | undefined): string {
  if (!iso) return "—";
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return "—";
  return formatarComFormato(data, { day: "2-digit", month: "short" });
}

export function PersonPage({ membro, tarefas, aoVoltar, aoAnterior, aoProximo }: PessoaProps) {
  const abertas = tarefas.filter((t) => !t.done && t.status !== "done" && t.status !== "cancelled").length;
  const concluidas = tarefas.filter((t) => t.done || t.status === "done").length;

  const colunas: Coluna<Task>[] = [
    {
      chave: "title",
      titulo: texto("pessoa.coluna.tarefa"),
      largura: "52%",
      comparar: (a, b) => a.title.localeCompare(b.title, "pt-BR"),
      render: (t) => <span style={{ fontWeight: 500 }}>{t.title}</span>,
    },
    {
      chave: "projeto",
      titulo: texto("pessoa.coluna.projeto"),
      largura: "30%",
      comparar: (a, b) => (a.projectName ?? "").localeCompare(b.projectName ?? "", "pt-BR"),
      render: (t) => (
        <span style={{ color: t.projectName ? undefined : "var(--mb-text-3)" }}>{t.projectName ?? texto("pessoa.semProjeto")}</span>
      ),
    },
    {
      chave: "prazo",
      titulo: texto("pessoa.coluna.prazo"),
      largura: 110,
      comparar: (a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? ""),
      render: (t) => prazo(t.dueDate),
    },
  ];

  const linhaContato = (rotulo: string, valor: string) => (
    <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, padding: "7px 0" }}>
      <span style={{ fontSize: 12.5, color: "var(--mb-text-3)" }}>{rotulo}</span>
      <span style={{ fontSize: 13, textAlign: "right", wordBreak: "break-word" }}>{valor}</span>
    </div>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, padding: "0 22px 12px 21px" }}>
      {/* Cabeçalho do `detalhe.html`: botão redondo de voltar (34x34, borda de
          1px), a migalha "Equipe" com o ícone de pessoas ao lado dele, e o pager
          numa pílula com borda à direita. */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
        <button
          type="button"
          onClick={aoVoltar}
          aria-label={texto("pessoa.voltar")}
          style={{
            width: 34,
            height: 34,
            borderRadius: "50%",
            border: "1px solid var(--mb-border)",
            background: "var(--mb-surface)",
            color: "var(--mb-text)",
            display: "grid",
            placeItems: "center",
            cursor: "pointer",
            padding: 0,
          }}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m15 18-6-6 6-6" />
          </svg>
        </button>
        <span style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 14, color: "var(--mb-text-2)" }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="9.7" cy="8.5" r="3.5" />
            <path d="M3.9 19.5c0-2.8 2.6-4.7 5.8-4.7s5.8 1.9 5.8 4.7" />
            <path d="M16.2 5.6a3.4 3.4 0 0 1 0 6.5" />
            <path d="M17.6 15.1c1.7.6 2.8 1.9 2.8 3.9" />
          </svg>
          {texto("pessoa.equipe")}
        </span>
        <span style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8 }}>
          {/* O pager é uma pílula com borda e dois botões redondos de 28px, e
              fica sempre no lugar: com uma pessoa só, as duas setas aparecem
              apagadas, como na referência. */}
          <span
              style={{
                display: "flex",
                alignItems: "center",
                gap: 2,
                border: "1px solid var(--mb-border)",
                borderRadius: 999,
                padding: 2,
              }}
            >
              <button
                type="button"
                onClick={aoAnterior}
                disabled={!aoAnterior}
                aria-label={texto("pessoa.anterior")}
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: "50%",
                  border: 0,
                  background: "transparent",
                  color: "var(--mb-text-2)",
                  display: "grid",
                  placeItems: "center",
                  cursor: aoAnterior ? "pointer" : "default",
                  opacity: aoAnterior ? 1 : 0.4,
                }}
              >
                <IconeSeta paraCima />
              </button>
              <button
                type="button"
                onClick={aoProximo}
                disabled={!aoProximo}
                aria-label={texto("pessoa.proxima")}
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: "50%",
                  border: 0,
                  background: "transparent",
                  color: "var(--mb-text-2)",
                  display: "grid",
                  placeItems: "center",
                  cursor: aoProximo ? "pointer" : "default",
                  opacity: aoProximo ? 1 : 0.4,
                }}
              >
                <IconeSeta paraCima={false} />
              </button>
          </span>
        </span>
      </div>

      {/* `.det-title` da referência é um `h1` de 28px/600. */}
      <div style={{ display: "flex", flexDirection: "column", gap: 4, marginBottom: 18 }}>
        <h1 style={{ fontSize: 28, fontWeight: 600, letterSpacing: "-0.022em", margin: 0 }}>{membro.nome}</h1>
        {[membro.cargo, membro.departamento].filter(Boolean).length > 0 ? (
          <span style={{ fontSize: 13.5, color: "var(--mb-text-2)" }}>
            {[membro.cargo, membro.departamento].filter(Boolean).join(" · ")}
          </span>
        ) : null}
      </div>

      {/* `.stats` da referência: rótulo pequeno em cima, número em 15px/600. */}
      <div style={{ display: "flex", gap: 52, flexWrap: "wrap", marginBottom: 26 }}>
        {[
          { rotulo: texto("pessoa.kpi.abertas"), valor: String(abertas) },
          { rotulo: texto("pessoa.kpi.concluidas"), valor: String(concluidas) },
          { rotulo: texto("pessoa.kpi.ultimoAcesso"), valor: membro.ultimoAcesso },
        ].map((n) => (
          <span key={n.rotulo} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontSize: 13.5, color: "var(--mb-text-2)" }}>{n.rotulo}</span>
            <span style={{ fontSize: 15, fontWeight: 600 }}>{n.valor}</span>
          </span>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.6fr) minmax(0, 1fr)", gap: 16, alignItems: "start" }}>
        <CartaoPainel titulo={texto("pessoa.tarefas.titulo")}>
          <div style={{ marginTop: 10 }}>
          <Table
            rotulo={texto("pessoa.tarefas.titulo")}
            colunas={colunas}
            linhas={tarefas}
            chave={(t) => t.id}
            vazio={texto("pessoa.tarefas.vazio")}
          />
          </div>
        </CartaoPainel>

        <aside aria-label={texto("pessoa.contato.titulo")} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <CartaoPainel titulo={texto("pessoa.contato.titulo")}>
          <div style={{ display: "flex", flexDirection: "column", marginTop: 10 }}>
            {linhaContato(texto("pessoa.contato.email"), membro.email?.trim() ? membro.email : texto("pessoa.indisponivel"))}
            {linhaContato(texto("pessoa.contato.papel"), texto(CHAVE_PAPEL[membro.papel]))}
            {linhaContato(texto("pessoa.contato.situacao"), texto(CHAVE_SITUACAO[membro.situacao]))}
            {linhaContato(texto("pessoa.contato.ultimoAcesso"), membro.ultimoAcesso)}
          </div>
        </CartaoPainel>
        <CartaoPainel titulo={texto("pessoa.funcao.titulo")}>
          <div style={{ display: "flex", flexDirection: "column", marginTop: 10 }}>
            {linhaContato(texto("pessoa.funcao.cargo"), membro.cargo?.trim() ? membro.cargo : texto("pessoa.indisponivel"))}
            {linhaContato(texto("pessoa.funcao.departamento"), membro.departamento?.trim() ? membro.departamento : texto("pessoa.indisponivel"))}
          </div>
        </CartaoPainel>
        </aside>
      </div>
    </div>
  );
}
