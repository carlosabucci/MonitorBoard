import { useMemo, useState } from "react";
import {
  Avatar,
  Badge,
  BarraFiltros,
  Button,
  CabecalhoFaixa,
  Card,
  CartaoNumero,
  CartaoPainel,
  Field,
  IconButton,
  ListaComBarra,
  Menu,
  Modal,
  Table,
} from "@monitorboard/ui-kit";
import type { Coluna, MenuItem } from "@monitorboard/ui-kit";
import { texto, type ChaveSemVariaveis } from "../../i18n";

/**
 * Tarefas — refeita fiel a `docs/design/mockups/tasks.html`.
 *
 * A referência mostra, de cima para baixo: título com o resumo do dia, barra de
 * filtros, quatro cartões de número, a tabela à esquerda e, à direita, um cartão
 * com o andamento por projeto, as atrasadas por pessoa e três contagens.
 *
 * Todo número sai das tarefas que a tela recebe; sem tarefa, o cartão mostra 0 e
 * a tabela mostra o vazio. Nada de número de exemplo.
 *
 * Os cartões de número não têm faísca: o usuário decidiu cartão sem gráfico nas
 * telas novas (variação 2 da Visão geral).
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
  /** Vencida e ainda aberta. Sem o campo, a tela deduz de `prazo === "ontem"`. */
  atrasada?: boolean;
  /** Quando foi concluída, em ISO. É o que separa "na semana" de "hoje". */
  concluidaEm?: string | null;
};

export type TarefasProps = {
  tarefas?: TarefaItem[];
  aoCriar?: () => void;
  /** Concluir / reabrir / excluir. Sem eles, a coluna de ações não aparece. */
  aoConcluir?: (tarefa: TarefaItem) => void | Promise<void>;
  aoReabrir?: (tarefa: TarefaItem) => void | Promise<void>;
  aoExcluir?: (tarefa: TarefaItem) => void | Promise<void>;
};

const POR_PAGINA = 10;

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

const TOM_STATUS: Record<StatusTarefa, "neutral" | "success" | "warn" | "danger"> = {
  todo: "neutral",
  emAndamento: "neutral",
  emAnalise: "warn",
  concluida: "success",
};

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

/** Linha "rótulo … número" do rodapé do cartão da direita. */
function LinhaResumo({ rotulo, valor }: { rotulo: string; valor: number }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "5px 0", fontSize: 12.5 }}>
      <span style={{ color: "var(--p-suave, var(--mb-text-2))" }}>{rotulo}</span>
      <span style={{ fontVariantNumeric: "tabular-nums" }}>{valor}</span>
    </div>
  );
}

export function TodoPage({ tarefas = [], aoCriar, aoConcluir, aoReabrir, aoExcluir }: TarefasProps) {
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [busca, setBusca] = useState("");
  const [pagina, setPagina] = useState(0);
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

  const estaAtrasada = (t: TarefaItem) => t.status !== "concluida" && (t.atrasada ?? t.prazo === "ontem");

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

  const totalPaginas = Math.max(1, Math.ceil(visiveis.length / POR_PAGINA));
  const paginaAtual = Math.min(pagina, totalPaginas - 1);
  const daPagina = visiveis.slice(paginaAtual * POR_PAGINA, paginaAtual * POR_PAGINA + POR_PAGINA);

  const contar = (status: StatusTarefa) => tarefas.filter((t) => t.status === status).length;
  const abertas = tarefas.filter((t) => t.status !== "concluida").length;
  const atrasadas = tarefas.filter(estaAtrasada).length;

  const seteDiasAtras = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const concluidasSemana = tarefas.filter(
    (t) => t.status === "concluida" && t.concluidaEm && new Date(t.concluidaEm).getTime() >= seteDiasAtras,
  ).length;
  const concluidasHoje = tarefas.filter(
    (t) => t.status === "concluida" && t.concluidaEm && new Date(t.concluidaEm).toDateString() === new Date().toDateString(),
  ).length;

  const porProjeto = useMemo(() => {
    const mapa = new Map<string, { total: number; feitas: number }>();
    for (const t of tarefas) {
      const nome = t.projeto?.trim() || texto("tarefas.semProjeto");
      const entrada = mapa.get(nome) ?? { total: 0, feitas: 0 };
      entrada.total += 1;
      if (t.status === "concluida") entrada.feitas += 1;
      mapa.set(nome, entrada);
    }
    return [...mapa.entries()]
      .sort((a, b) => b[1].total - a[1].total)
      .slice(0, 4)
      .map(([nome, v]) => ({
        nome,
        pct: Math.round((v.feitas / v.total) * 100),
        legenda: texto("tarefas.projeto.legenda", undefined, { feitas: v.feitas, total: v.total }),
      }));
  }, [tarefas]);

  const atrasadasPorPessoa = useMemo(() => {
    const mapa = new Map<string, number>();
    for (const t of tarefas) {
      if (!estaAtrasada(t)) continue;
      const nome = t.responsavel?.trim() || texto("tarefas.semResponsavel");
      mapa.set(nome, (mapa.get(nome) ?? 0) + 1);
    }
    return [...mapa.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([nome, n]) => ({ nome, n }));
  }, [tarefas]);

  const semResponsavel = tarefas.filter((t) => !t.responsavel || t.responsavel === "—").length;
  const semPrazo = tarefas.filter((t) => !t.prazo || t.prazo === "—").length;

  const colunas: Coluna<TarefaItem>[] = [
    {
      chave: "titulo",
      titulo: texto("tarefas.coluna.tarefa"),
      largura: 152,
      comparar: (a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"),
      render: (l) => (
        <span
          style={{
            fontWeight: 500,
            textDecoration: l.status === "concluida" ? "line-through" : undefined,
            color: l.status === "concluida" ? "var(--p-fraco, var(--mb-text-3))" : undefined,
          }}
        >
          {l.titulo}
        </span>
      ),
    },
    {
      chave: "projeto",
      titulo: texto("tarefas.coluna.projeto"),
      largura: 114,
      comparar: (a, b) => a.projeto.localeCompare(b.projeto, "pt-BR"),
      render: (l) => <Badge tamanho="sm">{l.projeto}</Badge>,
    },
    {
      chave: "responsavel",
      titulo: texto("tarefas.coluna.responsavel"),
      largura: 136,
      comparar: (a, b) => a.responsavel.localeCompare(b.responsavel, "pt-BR"),
      render: (l) =>
        l.responsavel && l.responsavel !== "—" ? (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8, color: "var(--mb-text-2)" }}>
            <Avatar name={l.responsavel} size="xs" />
            {l.responsavel}
          </span>
        ) : (
          <span style={{ color: "var(--mb-text-3)" }}>{texto("tarefas.semResponsavel")}</span>
        ),
    },
    {
      chave: "prazo",
      titulo: texto("tarefas.coluna.prazo"),
      largura: 70,
      render: (l) => (
        <span style={{ color: estaAtrasada(l) ? "var(--p-erro, #e81123)" : "var(--mb-text-3)", whiteSpace: "nowrap" }}>
          {l.prazo}
        </span>
      ),
    },
    {
      chave: "status",
      titulo: texto("tarefas.coluna.status"),
      largura: 134,
      comparar: (a, b) => a.status.localeCompare(b.status),
      render: (l) => (
        <Badge tom={TOM_STATUS[l.status]} bolinha tamanho="sm">
          {texto(CHAVE_STATUS[l.status])}
        </Badge>
      ),
    },
    {
      chave: "prioridade",
      titulo: texto("tarefas.coluna.prioridade"),
      largura: 99,
      comparar: (a, b) => a.prioridade.localeCompare(b.prioridade),
      render: (l) => (
        <span style={{ color: "var(--mb-text-2)", whiteSpace: "nowrap" }}>{texto(CHAVE_PRIORIDADE[l.prioridade])}</span>
      ),
    },
  ];

  if (aoConcluir || aoReabrir || aoExcluir) {
    // Duas ações por linha em botão largo comiam metade da tabela. A referência
    // não tem coluna de ações; aqui elas entram num menu ⋯ de 28px, que cabe.
    colunas.push({
      chave: "acoes",
      titulo: "",
      largura: 56,
      alinhar: "direita",
      render: (l) => {
        const itens: MenuItem[] = [];
        if (l.status === "concluida" && aoReabrir) itens.push({ rotulo: "Reabrir", onSelect: () => void executar(l, aoReabrir) });
        if (l.status !== "concluida" && aoConcluir) itens.push({ rotulo: "Concluir", onSelect: () => void executar(l, aoConcluir) });
        if (aoExcluir) itens.push({ rotulo: "Excluir", onSelect: () => setConfirmando(l) });
        return (
          <Menu
            rotulo={`Ações da tarefa ${l.titulo}`}
            itens={itens}
            gatilho={(props) => (
              <IconButton
                {...props}
                rotulo={`Ações da tarefa ${l.titulo}`}
                icone={<IconeTresPontos />}
                disabled={ocupada === l.id}
              />
            )}
          />
        );
      },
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
    <div style={{ display: "flex", flexDirection: "column", gap: 16, padding: "0 22px 12px 21px" }}>
      <CabecalhoFaixa
        icone={
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <rect x="1" y="1" width="5.6" height="5.6" rx="1.4" stroke="currentColor" strokeWidth="1.2" />
            <rect x="9.4" y="1" width="5.6" height="5.6" rx="1.4" stroke="currentColor" strokeWidth="1.2" />
            <rect x="1" y="9.4" width="5.6" height="5.6" rx="1.4" stroke="currentColor" strokeWidth="1.2" />
            <rect x="9.4" y="9.4" width="5.6" height="5.6" rx="1.4" stroke="currentColor" strokeWidth="1.2" />
          </svg>
        }
        titulo={texto("tarefas.titulo")}
        meta={texto("tarefas.resumo", undefined, { abertas, atrasadas })}
        acoes={
          <>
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
          </>
        }
      />

      <BarraFiltros
        filtros={
          <>
            <div style={{ width: 300 }}>
              <Field
                tamanho="sm"
                rotulo={texto("tarefas.buscar")}
                rotuloOculto
                placeholder={texto("tarefas.buscarPlaceholder")}
                icone={<IconeBusca />}
                value={busca}
                onChange={(e) => {
                  setBusca(e.target.value);
                  setPagina(0);
                }}
              />
            </div>
            {pilulas.map((p) => (
              <Button
                key={p.valor}
                tamanho="sm"
                variante={filtro === p.valor ? "primaria" : "secundaria"}
                onClick={() => {
                  setFiltro(p.valor);
                  setPagina(0);
                }}
              >
                {texto(p.chave)}
              </Button>
            ))}
          </>
        }
      />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(215px, 1fr))", gap: 16 }}>
        <CartaoNumero titulo={texto("tarefas.filtro.todo")} valor={String(contar("todo"))} variacao="sem-faisca" />
        <CartaoNumero titulo={texto("tarefas.filtro.emAndamento")} valor={String(contar("emAndamento"))} variacao="sem-faisca" />
        <CartaoNumero titulo={texto("tarefas.filtro.emAnalise")} valor={String(contar("emAnalise"))} variacao="sem-faisca" />
        <CartaoNumero titulo={texto("tarefas.kpi.concluidasSemana")} valor={String(concluidasSemana)} variacao="sem-faisca" />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 300px", gap: 16, alignItems: "start" }}>
        <Card>
          <Table
            larguraMinima={801}
            rotulo={texto("tarefas.titulo")}
            colunas={colunas}
            linhas={daPagina}
            chave={(l) => l.id}
            selecionavel
            selecionadas={selecionadas}
            aoSelecionar={setSelecionadas}
            vazio={texto("tarefas.vazio")}
            alturaLinha={36}
          />
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              paddingTop: 12,
              marginTop: 4,
              borderTop: "1px solid var(--mb-border)",
              fontSize: 12.5,
              color: "var(--mb-text-3)",
            }}
          >
            <span>{texto("tarefas.rodape", undefined, { visiveis: daPagina.length, total: visiveis.length })}</span>
            {selecionadas.length > 0 ? <span>{texto("tarefas.selecionadas", undefined, { n: selecionadas.length })}</span> : null}
            <span style={{ marginLeft: "auto", display: "inline-flex", gap: 8 }}>
              <Button
                tamanho="sm"
                variante="secundaria"
                disabled={paginaAtual === 0}
                onClick={() => setPagina((p) => Math.max(0, p - 1))}
              >
                {texto("tarefas.anterior")}
              </Button>
              <Button
                tamanho="sm"
                variante="secundaria"
                disabled={paginaAtual >= totalPaginas - 1}
                onClick={() => setPagina((p) => Math.min(totalPaginas - 1, p + 1))}
              >
                {texto("tarefas.proxima")}
              </Button>
            </span>
          </div>
          {erro ? (
            <p role="alert" style={{ margin: "8px 0 0", fontSize: 12.5, color: "var(--mb-danger)" }}>
              {erro}
            </p>
          ) : null}
        </Card>

        <CartaoPainel titulo={texto("tarefas.porProjeto")}>
          {porProjeto.length === 0 ? (
            <span style={{ fontSize: 12.5, color: "var(--mb-text-2)" }}>{texto("tarefas.vazio")}</span>
          ) : (
            <ListaComBarra itens={porProjeto} />
          )}

          {atrasadasPorPessoa.length > 0 ? (
            <div style={{ borderTop: "1px solid var(--mb-border)", marginTop: 14, paddingTop: 12 }}>
              <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 8 }}>{texto("tarefas.atrasadasPorPessoa")}</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {atrasadasPorPessoa.map((p) => (
                  <div key={p.nome} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5 }}>
                    <Avatar name={p.nome} size="xs" />
                    <span style={{ color: "var(--mb-text-2)" }}>{p.nome}</span>
                    <span style={{ marginLeft: "auto", fontVariantNumeric: "tabular-nums" }}>{p.n}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <div style={{ borderTop: "1px solid var(--mb-border)", marginTop: 14, paddingTop: 6 }}>
            <LinhaResumo rotulo={texto("tarefas.semResponsavel")} valor={semResponsavel} />
            <LinhaResumo rotulo={texto("tarefas.semPrazo")} valor={semPrazo} />
            <LinhaResumo rotulo={texto("tarefas.concluidasHoje")} valor={concluidasHoje} />
          </div>
        </CartaoPainel>
      </div>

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
