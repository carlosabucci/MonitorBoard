import { Button, CartaoPainel, IconButton, Table } from "@monitorboard/ui-kit";
import type { Coluna } from "@monitorboard/ui-kit";

import { texto } from "../../i18n";
import type { Task } from "../../api";
import { CHAVE_PAPEL, CHAVE_SITUACAO } from "./papeis";
import type { MembroEquipe } from "./team-page";
import { formatarComFormato } from "../../format";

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
    <div style={{ display: "flex", flexDirection: "column", gap: 16, padding: "0 22px 12px 21px" }}>
      {/* Cabeçalho da referência: voltar em migalha à esquerda, pager à direita,
          nome grande e a faixa de números logo abaixo — sem cartão em volta. */}
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <button
          type="button"
          onClick={aoVoltar}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 7,
            height: 30,
            padding: "0 10px 0 6px",
            border: 0,
            borderRadius: 999,
            background: "transparent",
            color: "var(--mb-text-2)",
            fontFamily: "inherit",
            fontSize: 14,
            cursor: "pointer",
          }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m14.5 6.5-5.5 5.5 5.5 5.5" />
          </svg>
          {texto("pessoa.equipe")}
        </button>
        <span style={{ flex: 1 }} />
        {aoAnterior ? (
          <IconButton rotulo={texto("pessoa.anterior")} icone={<IconeSeta paraCima />} onClick={aoAnterior} />
        ) : null}
        {aoProximo ? (
          <IconButton rotulo={texto("pessoa.proxima")} icone={<IconeSeta paraCima={false} />} onClick={aoProximo} />
        ) : null}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <span style={{ fontSize: 28, fontWeight: 600, letterSpacing: "-0.02em" }}>{membro.nome}</span>
        {[membro.cargo, membro.departamento].filter(Boolean).length > 0 ? (
          <span style={{ fontSize: 13.5, color: "var(--mb-text-2)" }}>
            {[membro.cargo, membro.departamento].filter(Boolean).join(" · ")}
          </span>
        ) : null}
      </div>

      {/* `.stats` da referência: rótulo pequeno em cima, número em 15px/600. */}
      <div style={{ display: "flex", gap: 52, flexWrap: "wrap", marginBottom: 2 }}>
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
