import { Button, CabecalhoPagina, CartaoNumero, CartaoPainel, Table } from "@monitorboard/ui-kit";
import type { Coluna } from "@monitorboard/ui-kit";

import { texto } from "../../i18n";
import type { Task } from "../../api";
import { CHAVE_PAPEL, CHAVE_SITUACAO } from "./papeis";
import type { MembroEquipe } from "./team-page";

/**
 * Página da pessoa, fiel a `docs/design/mockups/detalhe.html`.
 *
 * Só entra o que tem fonte no sistema: nome, cargo, departamento, papel,
 * e-mail, situação da conta, último acesso e as tarefas atribuídas. O mockup
 * também mostra horas da semana, tempo de casa, carga em %, tags, notas e uma
 * linha do tempo; nada disso existe hoje na API, então não aparece. Número
 * inventado não entra, nem com rótulo de demonstração.
 */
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
  return data.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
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
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <CabecalhoPagina
        titulo={membro.nome}
        subtitulo={[membro.cargo, membro.departamento].filter(Boolean).join(" · ")}
        acoes={
          <>
            {aoAnterior ? (
              <Button tamanho="sm" variante="secundaria" onClick={aoAnterior}>
                {texto("pessoa.anterior")}
              </Button>
            ) : null}
            {aoProximo ? (
              <Button tamanho="sm" variante="secundaria" onClick={aoProximo}>
                {texto("pessoa.proxima")}
              </Button>
            ) : null}
            <Button tamanho="sm" variante="secundaria" onClick={aoVoltar}>
              {texto("pessoa.voltar")}
            </Button>
          </>
        }
      />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(215px, 1fr))", gap: 16 }}>
        <CartaoNumero titulo={texto("pessoa.kpi.abertas")} valor={String(abertas)} />
        <CartaoNumero titulo={texto("pessoa.kpi.concluidas")} valor={String(concluidas)} />
        <CartaoNumero titulo={texto("pessoa.kpi.ultimoAcesso")} valor={membro.ultimoAcesso} />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.6fr) minmax(0, 1fr)", gap: 16, alignItems: "start" }}>
        <CartaoPainel titulo={texto("pessoa.tarefas.titulo")}>
          <Table
            rotulo={texto("pessoa.tarefas.titulo")}
            colunas={colunas}
            linhas={tarefas}
            chave={(t) => t.id}
            vazio={texto("pessoa.tarefas.vazio")}
          />
        </CartaoPainel>

        <CartaoPainel titulo={texto("pessoa.contato.titulo")}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            {linhaContato(texto("pessoa.contato.email"), membro.email)}
            {linhaContato(texto("pessoa.contato.papel"), texto(CHAVE_PAPEL[membro.papel]))}
            {linhaContato(texto("pessoa.contato.situacao"), texto(CHAVE_SITUACAO[membro.situacao]))}
            {linhaContato(texto("pessoa.contato.ultimoAcesso"), membro.ultimoAcesso)}
          </div>
        </CartaoPainel>
      </div>
    </div>
  );
}
