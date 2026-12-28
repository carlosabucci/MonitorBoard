import { useMemo, useState } from "react";
import { Button, Card, Field, IconButton, Menu, Modal, Table } from "@monitorboard/ui-kit";
import type { Coluna } from "@monitorboard/ui-kit";
import { texto, type ChaveSemVariaveis } from "../../i18n";

/**
 * Tarefas — a tela de To-Do refeita com os primitivos do kit.
 *
 * Antes: filtro em pílulas soltas, dropdown de ordenação próprio, cartões por
 * linha e quatro estilos de etiqueta. Agora: busca e filtro numa linha, uma
 * tabela com ordenação por coluna, seleção para ação em lote e um rodapé que
 * diz quantas linhas estão à vista.
 *
 * Todo texto vem do i18n (`i18n.ts`), então a tela nasce em pt/en/es.
 */

export type Prioridade = "baixa" | "normal" | "alta" | "critica";
export type StatusTarefa = "todo" | "emAndamento" | "emAnalise" | "concluida";

export type TarefaItem = {
  id: string;
  titulo: string;
  projeto: string;
  responsavel: string;
  prazo: string;
  prioridade: Prioridade;
  status: StatusTarefa;
};

export type TarefasProps = {
  tarefas?: TarefaItem[];
  aoCriar?: () => void;
  /** Concluir / reabrir / excluir. Sem eles, a coluna de ações não aparece. */
  aoConcluir?: (tarefa: TarefaItem) => void | Promise<void>;
  aoReabrir?: (tarefa: TarefaItem) => void | Promise<void>;
  aoExcluir?: (tarefa: TarefaItem) => void | Promise<void>;
};

const TAREFAS_DEMO: TarefaItem[] = [
  { id: "t1", titulo: "Revisar proposta da Aurora", projeto: "Redesign do painel", responsavel: "Marina Prado", prazo: "hoje", prioridade: "alta", status: "emAndamento" },
  { id: "t2", titulo: "Fechar contrato do Cais Digital", projeto: "Migração de dados", responsavel: "Rafael Nunes", prazo: "amanhã", prioridade: "critica", status: "emAnalise" },
  { id: "t3", titulo: "Subir relatório de outubro", projeto: "Relatórios", responsavel: "Marina Prado", prazo: "28 dez", prioridade: "normal", status: "todo" },
  { id: "t4", titulo: "Onboarding da equipe de campo", projeto: "App de campo", responsavel: "Bia Ferraz", prazo: "29 dez", prioridade: "alta", status: "todo" },
  { id: "t5", titulo: "Fechamento do mês", projeto: "Financeiro", responsavel: "Rafael Nunes", prazo: "ontem", prioridade: "normal", status: "concluida" },
  { id: "t6", titulo: "Revisar contrato de suporte", projeto: "Jurídico", responsavel: "Bia Ferraz", prazo: "30 dez", prioridade: "baixa", status: "todo" },
  { id: "t7", titulo: "Ajustar permissões do portal", projeto: "Portal do cliente", responsavel: "Marina Prado", prazo: "27 dez", prioridade: "critica", status: "emAndamento" },
  { id: "t8", titulo: "Fechar cronograma do trimestre", projeto: "Projetos", responsavel: "Rafael Nunes", prazo: "31 dez", prioridade: "normal", status: "emAnalise" },
  { id: "t9", titulo: "Publicar notas da versão", projeto: "Release", responsavel: "Bia Ferraz", prazo: "ontem", prioridade: "baixa", status: "concluida" },
];

const COR_PRIORIDADE: Record<Prioridade, string> = {
  baixa: "#8a8a8a",
  normal: "#1f6feb",
  alta: "#b54708",
  critica: "#e81123",
};

const COR_STATUS: Record<StatusTarefa, string> = {
  todo: "#8a8a8a",
  emAndamento: "#1f7a4d",
  emAnalise: "#b54708",
  concluida: "#616161",
};

const CHAVE_PRIORIDADE: Record<Prioridade, ChaveSemVariaveis> = {
  baixa: "prioridade.baixa",
  normal: "prioridade.normal",
  alta: "prioridade.alta",
  critica: "prioridade.critica",
};

const CHAVE_STATUS: Record<StatusTarefa, ChaveSemVariaveis> = {
  todo: "status.todo",
  emAndamento: "status.emAndamento",
  emAnalise: "status.emAnalise",
  concluida: "status.concluida",
};

function Ponto({ cor, children }: { cor: string; children: React.ReactNode }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13 }}>
      <span style={{ width: 6, height: 6, borderRadius: 999, background: cor, flex: "0 0 auto" }} aria-hidden="true" />
      {children}
    </span>
  );
}

const IconeTresPontos = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="5" cy="12" r="1.7" />
    <circle cx="12" cy="12" r="1.7" />
    <circle cx="19" cy="12" r="1.7" />
  </svg>
);

const IconeMais = () => (
  <svg viewBox="0 0 12 12" aria-hidden="true">
    <path d="M6 2v8M2 6h8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

const IconeBusca = () => (
  <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <circle cx="7" cy="7" r="4.4" stroke="currentColor" strokeWidth="1.4" />
    <path d="M10.4 10.4L14 14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

type Filtro = "todas" | StatusTarefa;

export function TodoPage({ tarefas = TAREFAS_DEMO, aoCriar, aoConcluir, aoReabrir, aoExcluir }: TarefasProps) {
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [busca, setBusca] = useState("");
  const [selecionadas, setSelecionadas] = useState<string[]>([]);
  const [ocupada, setOcupada] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState<TarefaItem | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  async function executar(tarefa: TarefaItem, acao: (t: TarefaItem) => void | Promise<void>) {
    setOcupada(tarefa.id);
    setErro(null);
    try {
      await acao(tarefa);
    } catch (e) {
      setErro(e instanceof Error && e.message ? e.message : "Não foi possível concluir a ação.");
    } finally {
      setOcupada(null);
    }
  }

  async function excluirConfirmado() {
    if (!confirmando || !aoExcluir) return;
    const alvo = confirmando;
    setConfirmando(null);
    await executar(alvo, aoExcluir);
  }

  const visiveis = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return tarefas.filter((t) => {
      if (filtro !== "todas" && t.status !== filtro) return false;
      if (!termo) return true;
      return (
        t.titulo.toLowerCase().includes(termo) ||
        t.responsavel.toLowerCase().includes(termo) ||
        t.projeto.toLowerCase().includes(termo)
      );
    });
  }, [tarefas, filtro, busca]);

  const abertas = tarefas.filter((t) => t.status !== "concluida").length;
  const atrasadas = tarefas.filter((t) => t.prazo === "ontem" && t.status !== "concluida").length;

  const colunas: Coluna<TarefaItem>[] = [
    {
      chave: "titulo",
      titulo: texto("tarefas.coluna.tarefa"),
      largura: "34%",
      comparar: (a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"),
      render: (l) => (
        <span style={{ display: "flex", flexDirection: "column", gap: 1, minWidth: 0 }}>
          <span style={{ fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis" }}>{l.titulo}</span>
          <span style={{ fontSize: 12, color: "var(--mb-text-3)" }}>{l.projeto}</span>
        </span>
      ),
    },
    {
      chave: "responsavel",
      titulo: texto("tarefas.coluna.responsavel"),
      largura: "20%",
      comparar: (a, b) => a.responsavel.localeCompare(b.responsavel, "pt-BR"),
      render: (l) => <span style={{ color: "var(--mb-text-2)" }}>{l.responsavel}</span>,
    },
    {
      chave: "prazo",
      titulo: texto("tarefas.coluna.prazo"),
      largura: 92,
      render: (l) => (
        <span style={{ color: l.prazo === "ontem" && l.status !== "concluida" ? "#e81123" : "var(--mb-text-3)" }}>
          {l.prazo}
        </span>
      ),
    },
    {
      chave: "prioridade",
      titulo: texto("tarefas.coluna.prioridade"),
      largura: 116,
      comparar: (a, b) => a.prioridade.localeCompare(b.prioridade),
      render: (l) => <Ponto cor={COR_PRIORIDADE[l.prioridade]}>{texto(CHAVE_PRIORIDADE[l.prioridade])}</Ponto>,
    },
    {
      chave: "status",
      titulo: texto("tarefas.coluna.status"),
      largura: 136,
      comparar: (a, b) => a.status.localeCompare(b.status),
      render: (l) => <Ponto cor={COR_STATUS[l.status]}>{texto(CHAVE_STATUS[l.status])}</Ponto>,
    },
  ];

  if (aoConcluir || aoReabrir || aoExcluir) {
    colunas.push({
      chave: "acoes",
      titulo: "Ações",
      largura: 168,
      alinhar: "direita",
      render: (l) => (
        <span style={{ display: "inline-flex", gap: 6, justifyContent: "flex-end" }}>
          {l.status === "concluida"
            ? aoReabrir
              ? (
                <Button tamanho="sm" variante="secundaria" carregando={ocupada === l.id} onClick={() => void executar(l, aoReabrir)}>
                  Reabrir
                </Button>
              )
              : null
            : aoConcluir
              ? (
                <Button tamanho="sm" variante="secundaria" carregando={ocupada === l.id} onClick={() => void executar(l, aoConcluir)}>
                  Concluir
                </Button>
              )
              : null}
          {aoExcluir ? (
            <Button tamanho="sm" variante="fantasma" disabled={ocupada === l.id} onClick={() => setConfirmando(l)}>
              Excluir
            </Button>
          ) : null}
        </span>
      ),
    });
  }

  const pilulas: { valor: Filtro; chave: ChaveSemVariaveis }[] = [
    { valor: "todas", chave: "tarefas.filtro.todas" },
    { valor: "todo", chave: "tarefas.filtro.todo" },
    { valor: "emAndamento", chave: "tarefas.filtro.emAndamento" },
    { valor: "emAnalise", chave: "tarefas.filtro.emAnalise" },
    { valor: "concluida", chave: "tarefas.filtro.concluidas" },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 600, letterSpacing: "-0.02em", margin: 0 }}>{texto("tarefas.titulo")}</h1>
          <div style={{ marginTop: 4, fontSize: 13, color: "var(--mb-text-2)" }}>
            {texto("tarefas.resumo", "pt", { abertas, atrasadas })}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Button variante="primaria" icone={<IconeMais />} onClick={aoCriar}>
            {texto("tarefas.nova")}
          </Button>
          <Menu
            rotulo={texto("tarefas.acoes")}
            itens={[
              { rotulo: texto("tarefas.exportarCsv"), onSelect: () => undefined },
              { rotulo: texto("tarefas.arquivarConcluidas"), onSelect: () => undefined },
            ]}
            gatilho={(props) => <IconButton {...props} rotulo={texto("tarefas.acoes")} icone={<IconeTresPontos />} />}
          />
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "flex-end", gap: 12, flexWrap: "wrap" }}>
        <div style={{ width: 280 }}>
          <Field
            rotulo={texto("tarefas.buscar")}
            placeholder={texto("tarefas.buscarPlaceholder")}
            icone={<IconeBusca />}
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </div>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          {pilulas.map((p) => (
            <Button
              key={p.valor}
              tamanho="sm"
              variante={filtro === p.valor ? "primaria" : "secundaria"}
              onClick={() => setFiltro(p.valor)}
            >
              {texto(p.chave)}
            </Button>
          ))}
        </div>
      </div>

      <Card>
        <Table
          rotulo={texto("tarefas.titulo")}
          colunas={colunas}
          linhas={visiveis}
          chave={(l) => l.id}
          selecionavel
          selecionadas={selecionadas}
          aoSelecionar={setSelecionadas}
          vazio={texto("tarefas.vazio")}
          alturaLinha={56}
        />
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: "var(--mb-text-3)" }}>
          <span>{texto("tarefas.rodape", "pt", { visiveis: visiveis.length, total: tarefas.length })}</span>
          {selecionadas.length > 0 ? <span>{texto("tarefas.selecionadas", "pt", { n: selecionadas.length })}</span> : null}
        </div>
        {erro ? (
          <p role="alert" style={{ margin: "8px 0 0", fontSize: 12.5, color: "var(--mb-danger)" }}>
            {erro}
          </p>
        ) : null}
      </Card>

      <Modal
        aberto={confirmando !== null}
        onFechar={() => setConfirmando(null)}
        titulo="Excluir tarefa"
        descricao={confirmando ? `"${confirmando.titulo}" sai da lista para todo mundo.` : undefined}
        tamanho="sm"
        acoes={
          <>
            <Button variante="fantasma" onClick={() => setConfirmando(null)}>
              Cancelar
            </Button>
            <Button variante="primaria" onClick={() => void excluirConfirmado()}>
              Excluir
            </Button>
          </>
        }
      >
        <p style={{ margin: 0, fontSize: 13, color: "var(--mb-text-2)" }}>Não dá para desfazer.</p>
      </Modal>
    </div>
  );
}
