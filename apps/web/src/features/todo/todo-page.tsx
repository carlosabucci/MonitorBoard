import { useMemo, useState } from "react";
import {
  Avatar,
  Badge,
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
  Segmentado,
  Table, grade } from "@monitorboard/ui-kit";
import type { Coluna, MenuItem } from "@monitorboard/ui-kit";
import { texto, type ChaveSemVariaveis } from "@monitorboard/i18n";
import { useExportarCsv } from "../../use-exportar";
import { EstadoIndisponivel } from "../../components/estado-indisponivel";
import { IconeTresPontos } from "../../components/icones";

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
  /**
   * A tarefa não tem prazo. Vem do campo de verdade (`dueDate` ausente), e não
   * do texto: prazo vazio aparece como "—" ou "Sem prazo", e adivinhar pelo
   * texto deixava o filtro "Sem prazo" mostrando nada (#41).
   */
  semPrazo?: boolean;
  /** Quando foi concluída, em ISO. É o que separa "na semana" de "hoje". */
  concluidaEm?: string | null;
};

export type TarefasProps = {
  tarefas?: TarefaItem[];
  aoCriar?: () => void;
  /** Importação de CSV (#871): abre o modal de importação de tarefas. */
  aoImportar?: () => void;
  /** Nome de quem está logado: alimenta o filtro "Minhas". */
  nomeDoUsuario?: string;
  /** Concluir / reabrir / excluir. Sem eles, a coluna de ações não aparece. */
  aoConcluir?: (tarefa: TarefaItem) => void | Promise<void>;
  aoReabrir?: (tarefa: TarefaItem) => void | Promise<void>;
  aoExcluir?: (tarefa: TarefaItem) => void | Promise<void>;
  /**
   * A busca das tarefas falhou (#781). Sem isto a tela desenhava o vazio e
   * dizia "nenhuma tarefa" quando o certo era "não deu para carregar".
   */
  falha?: boolean;
  /** Refaz a busca. Sem ele, o aviso de falha aparece sem o botão. */
  aoTentarDeNovo?: () => void;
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

const TOM_STATUS: Record<StatusTarefa, "neutral" | "success" | "warn" | "danger"> = {
  todo: "neutral",
  emAndamento: "neutral",
  emAnalise: "warn",
  concluida: "success",
};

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

type Filtro = "todas" | "minhas" | "atrasadas" | "semPrazo" | StatusTarefa;

/** Linha "rótulo … número" do rodapé do cartão da direita. */
function LinhaResumo({ rotulo, valor }: { rotulo: string; valor: number }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "5px 0", fontSize: 12.5 }}>
      <span style={{ color: "var(--p-suave, var(--mb-text-2))" }}>{rotulo}</span>
      <span style={{ fontVariantNumeric: "tabular-nums" }}>{valor}</span>
    </div>
  );
}

const estaAtrasada = (t: TarefaItem) => t.status !== "concluida" && (t.atrasada ?? t.prazo === "ontem");

/**
 * Sem prazo é ausência de prazo, não texto vazio.
 *
 * O filtro olhava `prazo.trim() !== ""`, e como a tela escreve "—" (ou "Sem
 * prazo") quando não há data, **toda** tarefa era considerada com prazo: a
 * pílula "Sem prazo" não mostrava nada. O campo `semPrazo` vem do dado real;
 * o texto fica só como reserva para quem monta a lista à mão.
 */
const naoTemPrazo = (t: TarefaItem) =>
  t.semPrazo ?? (!t.prazo || t.prazo.trim() === "" || t.prazo === "—" || t.prazo === "Sem prazo");

/**
 * "Minhas" compara o primeiro nome inteiro.
 *
 * Era `includes`: para a Ana, "Mariana" também casava, porque "ana" está
 * dentro de "mariana" — o filtro dela trazia tarefa de outra pessoa.
 */
const ehMinha = (t: TarefaItem, nomeDoUsuario: string | undefined) => {
  const meu = (nomeDoUsuario ?? "").trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  // Sem saber quem é a pessoa, o filtro devolve vazio: pílula acesa com a lista
  // inteira parece certa e está errada. A pílula também fica desligada, para o
  // filtro não ser sequer oferecido sem o dado que ele precisa.
  if (!meu) return false;
  const dono = t.responsavel.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  return dono === meu;
};

export function TodoPage({ tarefas = [], aoCriar, aoImportar, aoConcluir, aoReabrir, aoExcluir, nomeDoUsuario, falha = false, aoTentarDeNovo }: TarefasProps) {
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [busca, setBusca] = useState("");
  // A página guarda junto a chave do filtro: quando o filtro ou a busca mudam, a
  // página lida é a primeira, sem efeito e sem render extra. E a lista encolher
  // (excluir o último item da última página) já é coberta pelo limite em
  // `paginaAtual`, que deriva da lista de agora.
  const chaveDoFiltro = `${filtro}|${busca}`;
  const [paginaGuardada, setPaginaGuardada] = useState({ chave: chaveDoFiltro, pagina: 0 });
  const pagina = paginaGuardada.chave === chaveDoFiltro ? paginaGuardada.pagina : 0;
  const irParaPagina = (destino: number) => setPaginaGuardada({ chave: chaveDoFiltro, pagina: destino });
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
      if (filtro === "minhas" && !ehMinha(t, nomeDoUsuario)) return false;
      if (filtro === "atrasadas" && !estaAtrasada(t)) return false;
      if (filtro === "semPrazo" && !naoTemPrazo(t)) return false;
      if (filtro !== "todas" && filtro !== "minhas" && filtro !== "atrasadas" && filtro !== "semPrazo" && t.status !== filtro) return false;
      if (!termo) return true;
      return (
        t.titulo.toLowerCase().includes(termo) ||
        t.responsavel.toLowerCase().includes(termo) ||
        t.projeto.toLowerCase().includes(termo)
      );
    });
  }, [tarefas, filtro, busca, nomeDoUsuario]);

  // A referência fecha o cartão com "Mostrando 10 de 148 tarefas" e os botões
  // Anterior/Próxima: dez por página, e a página é presa ao resultado do filtro
  // para uma busca curta não deixar a tela numa página que não existe mais.
  const POR_PAGINA = 10;
  const totalPaginas = Math.max(1, Math.ceil(visiveis.length / POR_PAGINA));
  const paginaAtual = Math.min(pagina, totalPaginas - 1);
  const inicioPagina = paginaAtual * POR_PAGINA;
  const daPagina = visiveis.slice(inicioPagina, inicioPagina + POR_PAGINA);

  const contar = (status: StatusTarefa) => tarefas.filter((t) => t.status === status).length;
  const abertas = tarefas.filter((t) => t.status !== "concluida").length;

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
  const semPrazo = tarefas.filter(naoTemPrazo).length;

  const colunas: Coluna<TarefaItem>[] = [
    {
      chave: "titulo",
      titulo: texto("tarefas.coluna.tarefa"),
      largura: 158,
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
      // A referência mostra o projeto como `.tag`: retângulo de 6px de raio com
      // borda, e não a pílula do kit.
      render: (l) => (
        <span
          style={{
            display: "inline-block",
            maxWidth: "100%",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            fontSize: 12.5,
            color: "var(--mb-text-2)",
            background: "var(--mb-surface-2)",
            border: "1px solid var(--mb-border)",
            borderRadius: 6,
            padding: "1px 6px",
          }}
        >
          {l.projeto}
        </span>
      ),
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
        <span style={{ color: "var(--p-fraco, var(--mb-text-3))", whiteSpace: "nowrap" }}>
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
      largura: 93,
      comparar: (a, b) => a.prioridade.localeCompare(b.prioridade),
      // O mockup não tem coluna de ações. As ações da linha vivem aqui, num ⋯
      // que só aparece no hover ou no foco: o desenho parado é o do mockup e o
      // "Excluir" continua alcançável.
      render: (l) => {
        const itens: MenuItem[] = [];
        if (l.status === "concluida" && aoReabrir) itens.push({ rotulo: "Reabrir", onSelect: () => void executar(l, aoReabrir) });
        if (l.status !== "concluida" && aoConcluir) itens.push({ rotulo: "Concluir", onSelect: () => void executar(l, aoConcluir) });
        if (aoExcluir) itens.push({ rotulo: "Excluir", onSelect: () => setConfirmando(l) });
        return (
          <span style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
            <span style={{ color: "var(--mb-text-2)", whiteSpace: "nowrap" }}>{texto(CHAVE_PRIORIDADE[l.prioridade])}</span>
            {aoConcluir || aoReabrir || aoExcluir ? (
              <span className="mb-tabela-acoes" style={{ marginLeft: "auto" }}>
                <Menu
                  rotulo={`Ações da tarefa ${l.titulo}`}
                  itens={itens}
                  gatilho={(props) => (
                    <IconButton {...props} rotulo={`Ações da tarefa ${l.titulo}`} icone={<IconeTresPontos />} disabled={ocupada === l.id} />
                  )}
                />
              </span>
            ) : null}
          </span>
        );
      },
    },
  ];



  // Pílulas do mockup: Todas · Minhas · Atrasadas · Sem prazo.
  const pilulas: { valor: Filtro; chave: ChaveSemVariaveis }[] = [
    { valor: "todas", chave: "tarefas.filtro.todas" },
    { valor: "minhas", chave: "tarefas.filtro.minhas" },
    { valor: "atrasadas", chave: "tarefas.filtro.atrasadas" },
    { valor: "semPrazo", chave: "tarefas.filtro.semPrazo" },
  ];

  // O filtro por situação vive dentro do menu Filtros, não em pílula.
  const filtrosDeStatus: { valor: Filtro; chave: ChaveSemVariaveis }[] = [
    { valor: "todo", chave: "tarefas.filtro.todo" },
    { valor: "emAndamento", chave: "tarefas.filtro.emAndamento" },
    { valor: "emAnalise", chave: "tarefas.filtro.emAnalise" },
    { valor: "concluida", chave: "tarefas.filtro.concluidas" },
  ];

  const exportar = useExportarCsv();

  // Exporta o que está na tela: o filtro e a busca valem para o arquivo também.
  function exportarTarefas() {
    void exportar(
      texto("tarefas.titulo"),
      [
        { titulo: texto("tarefas.coluna.tarefa"), valor: (t: TarefaItem) => t.titulo },
        { titulo: texto("tarefas.coluna.projeto"), valor: (t: TarefaItem) => t.projeto },
        { titulo: texto("tarefas.coluna.responsavel"), valor: (t: TarefaItem) => t.responsavel },
        { titulo: texto("tarefas.coluna.prazo"), valor: (t: TarefaItem) => t.prazo },
        { titulo: texto("tarefas.coluna.status"), valor: (t: TarefaItem) => texto(CHAVE_STATUS[t.status]) },
        { titulo: texto("tarefas.coluna.prioridade"), valor: (t: TarefaItem) => texto(CHAVE_PRIORIDADE[t.prioridade]) },
      ],
      visiveis,
    );
  }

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
        meta={texto("tarefas.resumo", undefined, { abertas, concluidas: concluidasSemana })}
        acoes={
          <>
          <Menu
            rotulo={texto("tarefas.acoes")}
            itens={[
              { rotulo: texto("tarefas.exportarCsv"), onSelect: exportarTarefas },
              { rotulo: texto("importar.abrir"), onSelect: () => aoImportar?.() },
              { rotulo: texto("tarefas.arquivarConcluidas"), onSelect: () => undefined },
            ]}
            gatilho={(props) => <IconButton {...props} rotulo={texto("tarefas.acoes")} icone={<IconeTresPontos />} />}
          />
          </>
        }
        filtros={
          <>
            {/* A referência usa o segmentado do kit (`.seg` em tasks.html), não
                botões soltos: é o mesmo controle de Projetos e da caixa de
                entrada, com trilho cinza e ativa clara. */}
            <Segmentado
              rotulo={texto("tarefas.filtros")}
              valor={filtro}
              aoMudar={(valor) => setFiltro(valor as Filtro)}
              opcoes={pilulas.map((p) => ({
                valor: p.valor as string,
                rotulo: texto(p.chave),
                desabilitada: p.valor === "minhas" && (nomeDoUsuario ?? "").trim() === "",
                titulo:
                  p.valor === "minhas" && (nomeDoUsuario ?? "").trim() === ""
                    ? texto("tarefas.filtro.minhasSemUsuario")
                    : undefined,
              }))}
            />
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
                }}
              />
            </div>
            <div style={{ marginLeft: "auto" }}>
            <Menu
              rotulo={texto("tarefas.filtros")}
              itens={filtrosDeStatus.map((p) => ({ rotulo: texto(p.chave), onSelect: () => setFiltro(p.valor) }))}
              gatilho={(props) => (
                <button
                  {...props}
                  type="button"
                  style={{
                    display: "inline-flex", alignItems: "center", gap: 7, height: 32, padding: "0 14px",
                    borderRadius: 999, border: 0, background: "var(--p-chip-barra, #ebebeb)",
                    color: "var(--p-texto, var(--mb-text))", fontSize: 14, fontFamily: "inherit", cursor: "pointer",
                  }}
                >
                  {texto("tarefas.filtros")}
                </button>
              )}
            />
            </div>
            {/* Na referência a ação primária fecha a linha de filtros, depois
                de "Filtros" (tasks.html). */}
            <Button variante="primaria" icone={<IconeMais />} onClick={aoCriar}>
              {texto("tarefas.nova")}
            </Button>
          </>
        }
      />

      {falha && tarefas.length === 0 ? (
        // Falha sem dado em cache: a tela diz o que aconteceu e oferece refazer,
        // em vez de afirmar que não há tarefa nenhuma (#781).
        <Card>
          <div style={{ padding: "32px 0", display: "flex", justifyContent: "center", fontSize: 13, color: "var(--mb-text-2)" }}>
            <EstadoIndisponivel
              mensagem={texto("tarefas.naoCarregou")}
              aoTentarDeNovo={aoTentarDeNovo ?? (() => undefined)}
            />
          </div>
        </Card>
      ) : (
        <>
      <div style={grade("k4")}>
        <CartaoNumero titulo={texto("tarefas.filtro.todo")} valor={String(contar("todo"))} forma="tarefasAFazer" />
        <CartaoNumero titulo={texto("tarefas.filtro.emAndamento")} valor={String(contar("emAndamento"))} forma="tarefasEmAndamento" />
        <CartaoNumero titulo={texto("tarefas.filtro.emAnalise")} valor={String(contar("emAnalise"))} forma="tarefasEmRevisao" />
        <CartaoNumero titulo={texto("tarefas.kpi.concluidasSemana")} valor={String(concluidasSemana)} forma="concluidas" />
      </div>

      <div style={grade("split3", "start")}>
        <Card>
          <Table
            larguraMinima={831}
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
              gap: 8,
              margin: "12px -16px -16px",
              padding: "10px 16px",
              borderTop: "1px solid var(--mb-border)",
              fontSize: 12.5,
              color: "var(--mb-text-3)",
            }}
          >
            <span>{texto("tarefas.mostrando", undefined, { mostrando: daPagina.length, total: visiveis.length })}</span>
            <span style={{ flex: 1 }} />
            <Button
              tamanho="sm"
              variante="secundaria"
              disabled={paginaAtual === 0}
              onClick={() => irParaPagina(Math.max(0, paginaAtual - 1))}
            >
              {texto("tarefas.pagina.anterior")}
            </Button>
            <Button
              tamanho="sm"
              variante="secundaria"
              disabled={inicioPagina + daPagina.length >= visiveis.length}
              onClick={() => irParaPagina(Math.min(totalPaginas - 1, paginaAtual + 1))}
            >
              {texto("tarefas.pagina.proxima")}
            </Button>
          </div>
          {erro ? (
            <p role="alert" style={{ margin: "8px 0 0", fontSize: 12.5, color: "var(--mb-danger)" }}>
              {erro}
            </p>
          ) : null}
        </Card>

        <aside aria-label={texto("tarefas.porProjeto")}>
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
        </aside>
      </div>

      <Modal
        aberto={confirmando !== null}
        onFechar={() => setConfirmando(null)}
        titulo={texto("tarefas.excluir.titulo")}
        descricao={confirmando ? texto("tarefas.excluir.descricao", undefined, { titulo: confirmando.titulo }) : undefined}
        tamanho="sm"
        acoes={
          <>
            <Button variante="fantasma" onClick={() => setConfirmando(null)}>
              {texto("comum.cancelar")}
            </Button>
            <Button variante="primaria" onClick={() => void excluirConfirmado()}>
              {texto("comum.excluir")}
            </Button>
          </>
        }
      >
        <p style={{ margin: 0, fontSize: 13, color: "var(--mb-text-2)" }}>{texto("tarefas.excluir.consequencia")}</p>
      </Modal>
        </>
      )}
    </div>
  );
}
