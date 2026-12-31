import { Badge, grade } from "@monitorboard/ui-kit";
import { useExportarCsv } from "./use-exportar";
import { useMemo, useState } from "react";
import { Button, Card, Field, IconButton, Menu, Shimmer, Table, CartaoNumero, CartaoPainel, CabecalhoPagina, PilulaFiltro, GraficoLinhas } from "@monitorboard/ui-kit";
import type { Coluna } from "@monitorboard/ui-kit";
import { idiomaEmUso, texto, type ChaveSemVariaveis } from "@monitorboard/i18n";
import { formatarDataDePrazo, formatarMoeda, simboloMoeda } from "./lib/format";
import { ConteudoDaTela } from "./components/conteudo-da-tela";
import { IconeTresPontos } from "./components/icones";
import { IconeMais } from "./components/icones";
/**
 * Financeiro — a tela financeira refeita com os primitivos do kit.
 *
 * Antes: quatro abas com cartões de gradiente, gráfico desenhado à mão e um
 * "Financial OS" com fonte de 25px. Agora: as mesmas quatro seções, com os
 * números do mês no topo, um gráfico de barras agrupadas e a lista de
 * lançamentos — tudo em texto do i18n e primitivo do kit.
 *
 * O gráfico é SVG puro, como na tela de relatórios: são doze barras por tela e
 * uma biblioteca custaria mais em bundle do que o desenho custa em linhas.
 *
 * Valores em real vêm prontos por prop; o componente só formata o que calcula.
 */

/**
 * A data do lançamento como a tela escreve: ISO guardado, texto no formato
 * escolhido. Meio-dia local para a data do calendário não recuar de dia no fuso.
 */
function dataDoLancamento(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00`);
  return Number.isNaN(d.getTime()) ? "—" : formatarDataDePrazo(d, undefined, false);
}

/**
 * O valor em centavos exatos.
 *
 * Somar float de dinheiro rende sobra de binário: 0.1 + 0.2 dá
 * 0.30000000000000004, e isso ia inteiro para o CSV do mês. Arredondar em
 * centavos na saída é o mínimo que um relatório financeiro precisa (#41).
 */
const emCentavos = (valor: number) => Math.round(valor * 100) / 100;

export type TipoLancamento = "entrada" | "saida";

export type Lancamento = {
  id: string;
  /**
   * A data em ISO (`2026-12-28`), como a API manda — não o texto já formatado.
   * Guardar texto aqui congelava a coluna no formato de quando o dado foi
   * montado: trocar a preferência só valia depois de recarregar (#73).
   */
  data: string;
  descricao: string;
  categoria: string;
  tipo: TipoLancamento;
  valor: number;
  /** Estado do pagamento, como a API manda: `paid` ou `pending`. */
  status?: "paid" | "pending";
};

const CHAVE_TIPO_LANCAMENTO: Record<TipoLancamento, ChaveSemVariaveis> = {
  entrada: "financeiro.tipo.entrada",
  saida: "financeiro.tipo.saida",
};

export type MesFinanceiro = { rotulo: string; receita: number; despesa: number };

export type CategoriaDespesa = { id: string; rotulo: string; valor: number };

export type PessoaCusto = {
  id: string;
  nome: string;
  cargo: string;
  score: number;
  salario: number;
  mercado: number;
};

export type FinanceiroProps = {
  receita?: number;
  despesa?: number;
  meses?: MesFinanceiro[];
  categorias?: CategoriaDespesa[];
  lancamentos?: Lancamento[];
  pessoas?: PessoaCusto[];
  metaMargem?: number;
  aoNovoLancamento?: () => void;
  /**
   * Onde a busca da tela está. O cabeçalho fica de pé em todos os estados (#169):
   * antes, falha e carregamento substituíam a tela inteira, e o usuário perdia
   * o título, os filtros e a ação primária justamente quando mais precisava
   * saber onde estava.
   */
  estado?: "carregando" | "pronto" | "falha" | "sem_acesso";
  aoTentarDeNovo?: () => void;
};

const MESES_DEMO: MesFinanceiro[] = [
  { rotulo: "Jul", receita: 62000, despesa: 40200 },
  { rotulo: "Ago", receita: 64200, despesa: 41100 },
  { rotulo: "Set", receita: 66800, despesa: 42300 },
  { rotulo: "Out", receita: 70400, despesa: 44200 },
  { rotulo: "Nov", receita: 77600, despesa: 47100 },
  { rotulo: "Dez", receita: 84200, despesa: 51480 },
];

const CATEGORIAS_DEMO: CategoriaDespesa[] = [
  { id: "c1", rotulo: "Pessoal", valor: 32700 },
  { id: "c2", rotulo: "Ferramentas", valor: 8860 },
  { id: "c3", rotulo: "Infra", valor: 4520 },
  { id: "c4", rotulo: "Marketing", valor: 3400 },
  { id: "c5", rotulo: "Impostos", valor: 2160 },
];

/**
 * O conteúdo de demonstração, com as datas em ISO como a API manda.
 *
 * Antes eram strings prontas ("28 dez"): a demo ficava fora da preferência de
 * formato de data (#73). Quem formata é a célula, no render.
 */
const LANCAMENTOS_DEMO: Lancamento[] = [
  { id: "l1", data: "2026-12-28", descricao: "Assinatura Render", categoria: "Infra", tipo: "saida", valor: 1240 },
  { id: "l2", data: "2026-12-27", descricao: "Contrato Inserth · mensal", categoria: "Receita", tipo: "entrada", valor: 42000 },
  { id: "l3", data: "2026-12-26", descricao: "Figma · 12 assentos", categoria: "Ferramentas", tipo: "saida", valor: 3480 },
  { id: "l4", data: "2026-12-24", descricao: "Consultoria de arquitetura", categoria: "Serviços", tipo: "saida", valor: 8900 },
  { id: "l5", data: "2026-12-22", descricao: "Contrato Studio Norte", categoria: "Receita", tipo: "entrada", valor: 18400 },
  { id: "l6", data: "2026-12-20", descricao: "Folha de dezembro", categoria: "Pessoal", tipo: "saida", valor: 32700 },
];

const PESSOAS_DEMO: PessoaCusto[] = [
  { id: "p1", nome: "Marina Prado", cargo: "Design lead", score: 88, salario: 12400, mercado: 13000 },
  { id: "p2", nome: "Rafael Nunes", cargo: "Eng. sênior", score: 92, salario: 15800, mercado: 15200 },
  { id: "p3", nome: "Bia Ferraz", cargo: "Produto", score: 84, salario: 11600, mercado: 10400 },
  { id: "p4", nome: "Lucas Campos", cargo: "Eng. pleno", score: 76, salario: 8900, mercado: 9600 },
];

const VERDE = "var(--mb-accent)";
const CINZA = "#8a8a8a";

const brl = (valor: number) => formatarMoeda(valor);

const IconeCalendario = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3.7" y="5.5" width="16.6" height="14.8" rx="4.4" />
    <path d="M8.3 3.5v3.2M15.7 3.5v3.2M3.7 10.6h16.6" />
    <circle cx="8.6" cy="14.7" r=".95" fill="currentColor" stroke="none" />
    <circle cx="12" cy="14.7" r=".95" fill="currentColor" stroke="none" />
    <circle cx="15.4" cy="14.7" r=".95" fill="currentColor" stroke="none" />
  </svg>
);

const IconeEmpresa = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3.6" y="6.2" width="16.8" height="13" rx="4.6" />
    <path d="M3.6 10.5h9.6c1.1 0 2 .9 2 2s-.9 2-2 2H3.6" />
    <circle cx="16.2" cy="12.5" r="1.05" fill="currentColor" stroke="none" />
  </svg>
);



/** Receita e despesa ao longo dos meses, em linhas: é o `GraficoLinhas` do kit. */
function GraficoReceitaDespesa({ meses }: { meses: MesFinanceiro[] }) {
  return (
    <GraficoLinhas
      rotulo={texto("financeiro.grafico.titulo")}
      rotulos={meses.map((m) => m.rotulo)}
      series={[
        { nome: texto("financeiro.legenda.receita"), valores: meses.map((m) => m.receita), cor: "var(--mb-accent)" },
        { nome: texto("financeiro.legenda.despesa"), valores: meses.map((m) => m.despesa), cor: CINZA, tracejada: true },
      ]}
      topo={100000}
      formatarEixo={(valor) => String(Math.round(valor / 1000))}
      legenda={false}
    />
  );
}

type Secao = "visao" | "pessoas" | "simulador" | "precos";

const CHAVE_SECAO: Record<Secao, ChaveSemVariaveis> = {
  visao: "financeiro.secao.visao",
  pessoas: "financeiro.secao.pessoas",
  simulador: "financeiro.secao.simulador",
  precos: "financeiro.secao.precos",
};

const situacao = (p: PessoaCusto) => {
  const razao = p.salario / p.mercado;
  if (razao < 0.92) return { cor: "#b54708", chave: "financeiro.situacao.abaixo" as ChaveSemVariaveis };
  if (razao > 1.08) return { cor: CINZA, chave: "financeiro.situacao.acima" as ChaveSemVariaveis };
  return { cor: VERDE, chave: "financeiro.situacao.justo" as ChaveSemVariaveis };
};

export function Financeiro({
  receita = 84200,
  despesa = 51480,
  meses = MESES_DEMO,
  categorias = CATEGORIAS_DEMO,
  lancamentos = LANCAMENTOS_DEMO,
  pessoas = PESSOAS_DEMO,
  metaMargem = 30,
  aoNovoLancamento,
  estado = "pronto",
  aoTentarDeNovo,
}: FinanceiroProps) {
  const exportar = useExportarCsv();
  const [secao, setSecao] = useState<Secao>("visao");

  // Simulador: salário médio e custos fixos em campos de texto, para aceitar digitação livre.
  const [equipe, setEquipe] = useState("12");
  const [salarioMedio, setSalarioMedio] = useState("9400");
  const [custosFixos, setCustosFixos] = useState("38000");

  // Preços: custo por hora e horas faturáveis no mês.
  const [custoHora, setCustoHora] = useState("92");
  const [horasMes, setHorasMes] = useState("1200");

  const lucro = receita - despesa;
  const maiorCategoria = Math.max(...categorias.map((c) => c.valor), 1);

  const simulado = useMemo(() => {
    const n = Math.max(0, Number(equipe) || 0);
    const salario = Math.max(0, Number(salarioMedio) || 0);
    const fixos = Math.max(0, Number(custosFixos) || 0);
    const custoTime = n * salario;
    const custoTotal = custoTime + fixos;
    return { custoTime, custoTotal, resultado: receita - custoTotal };
  }, [equipe, salarioMedio, custosFixos, receita]);

  const preco = useMemo(() => {
    const custo = Math.max(0, Number(custoHora) || 0);
    const horas = Math.max(1, Number(horasMes) || 1);
    const alvo = Math.min(95, Math.max(1, metaMargem)) / 100;
    const porHora = custo / (1 - alvo);
    return { porHora, porDia: porHora * 8, mes: porHora * horas };
  }, [custoHora, horasMes, metaMargem]);

  // As colunas dependem só do texto traduzido: recriar o array a cada
  // render faz a Table comparar tudo de novo sem necessidade.
  const idioma = idiomaEmUso();

  const colunasLancamentos: Coluna<Lancamento>[] = useMemo(() => [
    {
      chave: "data",
      titulo: texto("financeiro.coluna.data"),
      largura: 88,
      // A célula formata, e não o dado: assim a coluna acompanha a troca de
      // formato na hora, sem recarregar (#73).
      render: (l) => <span style={{ color: "var(--mb-text-2)" }}>{dataDoLancamento(l.data)}</span>,
    },
    {
      chave: "descricao",
      titulo: texto("financeiro.coluna.descricao"),
      largura: "40%",
      comparar: (a, b) => a.descricao.localeCompare(b.descricao, "pt-BR"),
      render: (l) => <span style={{ fontWeight: 500 }}>{l.descricao}</span>,
    },
    {
      chave: "categoria",
      titulo: texto("financeiro.coluna.categoria"),
      largura: 130,
      render: (l) => <span style={{ color: "var(--mb-text-2)" }}>{l.categoria}</span>,
    },
    {
      chave: "valor",
      titulo: texto("financeiro.coluna.valor"),
      largura: 132,
      alinhar: "direita",
      comparar: (a, b) => a.valor - b.valor,
      render: (l) => (
        <span
          style={{
            fontVariantNumeric: "tabular-nums",
            fontWeight: 500,
            color: l.tipo === "entrada" ? VERDE : "var(--mb-text)",
          }}
        >
          {/* O sinal já está no prefixo; o valor entra em módulo. A API manda
              despesa negativa, e a linha saía "− -R$ 1.240,00". */}
          {l.tipo === "entrada" ? "+" : "−"} {brl(Math.abs(l.valor))}
        </span>
      ),
    },
    {
      chave: "status",
      titulo: texto("financeiro.coluna.status"),
      largura: 116,
      render: (l) => {
        // A referência usa palavras diferentes para a mesma ideia: despesa paga
        // é "Pago", receita recebida é "Recebido", e o que ainda vai acontecer é
        // "Agendado". Sem estado definido, a célula mostra "—".
        if (!l.status) return <span style={{ color: "var(--mb-text-3)" }}>—</span>;
        if (l.status === "pending") {
          return <Badge tamanho="sm" tom="warn" bolinha>{texto("financeiro.status.agendado")}</Badge>;
        }
        return (
          // A referência tinge o "Recebido" (`.pill.acc`); "Pago" é neutro.
          <Badge tamanho="sm" tom="success" variante={l.tipo === "entrada" ? "tingida" : "neutra"} bolinha>
            {l.tipo === "entrada" ? texto("financeiro.status.recebido") : texto("financeiro.status.pago")}
          </Badge>
        );
      },
    },
    // `texto()` lê o idioma por dentro, então o linter não vê a dependência.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sem ela o título congela.
  ], [idioma]);

  // As colunas dependem só do texto traduzido: recriar o array a cada
  // render faz a Table comparar tudo de novo sem necessidade.
  const colunasPessoas: Coluna<PessoaCusto>[] = useMemo(() => [
    {
      chave: "nome",
      titulo: texto("financeiro.coluna.pessoa"),
      largura: "38%",
      comparar: (a, b) => a.nome.localeCompare(b.nome, "pt-BR"),
      render: (l) => (
        <span style={{ display: "flex", flexDirection: "column", lineHeight: 1.3 }}>
          <span style={{ fontWeight: 500 }}>{l.nome}</span>
          <span style={{ fontSize: 12, color: "var(--mb-text-3)" }}>{l.cargo}</span>
        </span>
      ),
    },
    {
      chave: "score",
      titulo: texto("financeiro.coluna.score"),
      largura: 84,
      alinhar: "direita",
      comparar: (a, b) => a.score - b.score,
      render: (l) => (
        <span style={{ fontVariantNumeric: "tabular-nums", color: l.score >= 85 ? VERDE : "var(--mb-text-2)" }}>
          {l.score}
        </span>
      ),
    },
    {
      chave: "salario",
      titulo: texto("financeiro.coluna.salario"),
      largura: 116,
      alinhar: "direita",
      comparar: (a, b) => a.salario - b.salario,
      render: (l) => <span style={{ fontVariantNumeric: "tabular-nums" }}>{brl(l.salario)}</span>,
    },
    {
      chave: "mercado",
      titulo: texto("financeiro.coluna.mercado"),
      largura: 116,
      alinhar: "direita",
      comparar: (a, b) => a.mercado - b.mercado,
      render: (l) => (
        <span style={{ fontVariantNumeric: "tabular-nums", color: "var(--mb-text-2)" }}>{brl(l.mercado)}</span>
      ),
    },
    {
      chave: "situacao",
      titulo: texto("financeiro.coluna.situacao"),
      largura: 120,
      render: (l) => {
        const s = situacao(l);
        return (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>
            <span style={{ width: 6, height: 6, borderRadius: 999, background: s.cor }} aria-hidden="true" />
            {texto(s.chave)}
          </span>
        );
      },
    },
    // `texto()` lê o idioma por dentro, então o linter não vê a dependência.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sem ela o título congela.
  ], [idioma]);


  // O arquivo leva os lançamentos como estão na tela, com tipo e status.
  function exportarLancamentos() {
    void exportar(
      texto("financeiro.titulo"),
      [
        { titulo: texto("financeiro.coluna.data"), valor: (l: Lancamento) => dataDoLancamento(l.data) },
        { titulo: texto("financeiro.coluna.descricao"), valor: (l: Lancamento) => l.descricao },
        { titulo: texto("financeiro.coluna.categoria"), valor: (l: Lancamento) => l.categoria },
        { titulo: texto("financeiro.coluna.tipo"), valor: (l: Lancamento) => texto(CHAVE_TIPO_LANCAMENTO[l.tipo]) },
        { titulo: texto("financeiro.coluna.valor"), valor: (l: Lancamento) => l.valor },
        { titulo: texto("financeiro.coluna.status"), valor: (l: Lancamento) => (l.status ? texto(l.status === "paid" ? "financeiro.status.pago" : "financeiro.status.agendado") : "") },
      ],
      lancamentos,
    );
  }

  /**
   * A planilha do mês (#877): o mesmo livro de lançamentos, com o saldo do mês
   * na última linha e o período no nome do arquivo.
   *
   * Sem biblioteca de XLSX: o arquivo é CSV, que Excel e Sheets abrem, e sai do
   * que já está carregado na tela — nada de rota nova nem de peso no bundle.
   */
  function exportarPlanilha() {
    const agora = new Date();
    const periodo = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, "0")}`;
    const linhas: { data: string; descricao: string; categoria: string; tipo: string; valor: number; status: string }[] = [
      ...lancamentos.map((l) => ({
        data: dataDoLancamento(l.data),
        descricao: l.descricao,
        categoria: l.categoria,
        tipo: texto(CHAVE_TIPO_LANCAMENTO[l.tipo]),
        valor: emCentavos(l.valor),
        status: l.status ? texto(l.status === "paid" ? "financeiro.status.pago" : "financeiro.status.agendado") : "",
      })),
      {
        data: "",
        descricao: texto("financeiro.totalDoMes"),
        categoria: "",
        tipo: "",
        // O total é o dos lançamentos do arquivo, não o do cartão do mês: numa
        // planilha, a linha de total tem de fechar com as linhas acima dela.
        valor: emCentavos(lancamentos.reduce((soma, l) => soma + (l.tipo === "entrada" ? l.valor : -l.valor), 0)),
        status: "",
      },
    ];
    void exportar(
      texto("financeiro.titulo"),
      [
        // A linha já vem com a data escrita: aplicar `dataDoLancamento` de novo
        // aqui pegava "28 dez" como se fosse ISO, dava data inválida e a coluna
        // saía com "—" em todas as linhas do arquivo (#41).
        { titulo: texto("financeiro.coluna.data"), valor: (l) => l.data },
        { titulo: texto("financeiro.coluna.descricao"), valor: (l) => l.descricao },
        { titulo: texto("financeiro.coluna.categoria"), valor: (l) => l.categoria },
        { titulo: texto("financeiro.coluna.tipo"), valor: (l) => l.tipo },
        { titulo: texto("financeiro.coluna.valor"), valor: (l) => l.valor },
        { titulo: texto("financeiro.coluna.status"), valor: (l) => l.status },
      ],
      linhas,
      { nome: `financeiro-${periodo}.csv` },
    );
  }

  const cabecalho = (
    <CabecalhoPagina
      titulo={texto("financeiro.titulo")}
      subtitulo={`${texto("financeiro.periodo")} · ${texto("financeiro.demo")}`}
      acoes={
        <>
          <Menu
            rotulo={texto("financeiro.acoes")}
            itens={[
              { rotulo: texto("financeiro.exportarCsv"), onSelect: exportarLancamentos },
              { rotulo: texto("financeiro.exportarXlsx"), onSelect: exportarPlanilha },
              { rotulo: texto("financeiro.fecharMes"), onSelect: () => undefined },
              { rotulo: texto(CHAVE_SECAO.pessoas), onSelect: () => setSecao("pessoas") },
              { rotulo: texto(CHAVE_SECAO.simulador), onSelect: () => setSecao("simulador") },
              { rotulo: texto(CHAVE_SECAO.precos), onSelect: () => setSecao("precos") },
            ]}
            gatilho={(props) => <IconButton {...props} rotulo={texto("financeiro.acoes")} icone={<IconeTresPontos />} />}
          />
          <Button
            tamanho="sm"
            variante="primaria"
            icone={<IconeMais />}
            onClick={aoNovoLancamento}
            disabled={!aoNovoLancamento}
            title={aoNovoLancamento ? undefined : texto("financeiro.novoLancamentoIndisponivel")}
          >
            {texto("financeiro.novoLancamento")}
          </Button>
        </>
      }
      filtros={
        <>
          <PilulaFiltro icone={<IconeCalendario />}>{texto("financeiro.periodo")}</PilulaFiltro>
          <PilulaFiltro icone={<IconeEmpresa />}>{texto("financeiro.filtro.empresa")}</PilulaFiltro>
        </>
      }
    />
  );

  if (estado !== "pronto") {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 16, padding: "0 22px 12px 21px" }}>
        {cabecalho}
        {estado === "sem_acesso" ? (
          <p role="status" style={{ margin: 0, fontSize: 13, color: "var(--mb-text-2)" }}>
            {texto("financeiro.semAcesso")}
          </p>
        ) : estado === "falha" ? (
          <ConteudoDaTela falha vazio aoTentarDeNovo={aoTentarDeNovo} />
        ) : (
          <div role="status" aria-busy="true" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <span className="mb-oculto">{texto("comum.carregando")}</span>
            <div style={{ display: "flex", gap: 8, alignItems: "center", height: 34 }}>
              <Shimmer width={168} height={34} rounded="md" decorativo />
              <Shimmer width={148} height={34} rounded="md" decorativo />
              <span style={{ flex: 1 }} />
              <Shimmer width={132} height={34} rounded="md" decorativo />
            </div>
            <div style={grade("k4")}>
              {[0, 1, 2, 3].map((i) => (
                <Shimmer key={i} height={102} rounded="lg" decorativo />
              ))}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.35fr) minmax(0, 1fr)", gap: 16, alignItems: "start" }}>
              <Shimmer height={300} rounded="lg" decorativo />
              <Shimmer height={300} rounded="lg" decorativo />
            </div>
            <Shimmer height={280} rounded="lg" decorativo />
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, padding: "0 22px 12px 21px" }}>
      <style>{`
        .mb-fin-alerta { color: #b54708; }
        [data-mb-tema="escuro"] .mb-fin-alerta { color: #e8913a; }
      `}</style>

      {cabecalho}

      {secao === "visao" ? null : (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <Button tamanho="sm" variante="secundaria" onClick={() => setSecao("visao")}>
            {texto("financeiro.voltarVisao")}
          </Button>
        </div>
      )}

      {secao === "visao" ? (
        <>
          <div style={grade("k4")}>
            <CartaoNumero titulo={texto("financeiro.kpi.receita")} valor={brl(receita)} forma="abertas" />
            <CartaoNumero titulo={texto("financeiro.kpi.despesa")} valor={brl(despesa)} forma="concluidas" />
            <CartaoNumero titulo={texto("financeiro.kpi.saldo")} valor={brl(lucro)} forma="abertas" />
            {/* "A receber" não tem fonte no sistema: o número é o do mockup, rotulado. */}
            <CartaoNumero titulo={texto("financeiro.kpi.aReceber")} valor={brl(9400)} nota={texto("financeiro.aReceber.demo")} forma="horas" />
          </div>

          <div style={grade("split", "start")}>
            <CartaoPainel
              titulo={texto("financeiro.grafico.titulo")}
              subtitulo={texto("financeiro.grafico.nota")}
              acoes={
                <button
                  type="button"
                  onClick={() => setSecao("pessoas")}
                  style={{ border: 0, background: "transparent", padding: 0, fontSize: 12.5, fontWeight: 500, color: "var(--mb-accent)", cursor: "pointer" }}
                >
                  {texto("financeiro.grafico.verRelatorio")}
                </button>
              }
            >
              <div style={{ marginTop: 8 }}>
                <div style={{ fontSize: 28, fontWeight: 600, letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums", color: "var(--mb-text)" }}>{brl(receita)}</div>
                <div style={{ fontSize: 12.5, color: "var(--mb-text-3)", marginTop: -2, marginBottom: 6 }}>{texto("financeiro.grafico.destaque")}</div>
              </div>
              <GraficoReceitaDespesa meses={meses} />
              <div style={{ display: "flex", justifyContent: "center", gap: 16, marginTop: 8, fontSize: 12.5, color: "var(--mb-text-2)" }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <i style={{ width: 8, height: 8, borderRadius: 999, background: "var(--mb-accent)" }} aria-hidden="true" />
                  {texto("financeiro.legenda.receita")}
                </span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <i style={{ width: 8, height: 8, borderRadius: 999, background: CINZA }} aria-hidden="true" />
                  {texto("financeiro.legenda.despesa")}
                </span>
              </div>
            </CartaoPainel>

            <CartaoPainel titulo={texto("financeiro.categorias.titulo")} subtitulo={texto("financeiro.categorias.nota")}>
              <div style={{ display: "flex", flexDirection: "column", gap: 13, marginTop: 6 }}>
                {categorias.map((c, indice) => (
                  <div key={c.id} style={{ display: "flex", flexDirection: "column" }}>
                    <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10, marginBottom: 6 }}>
                      <span style={{ fontSize: 13.5, fontWeight: 500 }}>{c.rotulo}</span>
                      <span style={{ fontSize: 12.5, color: "var(--mb-text-3)", fontVariantNumeric: "tabular-nums" }}>{brl(c.valor)}</span>
                    </div>
                    <div style={{ height: 6, borderRadius: 99, background: "rgba(128,128,128,0.16)", overflow: "hidden" }}>
                      <div
                        style={{
                          width: `${Math.round((c.valor / maiorCategoria) * 100)}%`,
                          height: "100%",
                          borderRadius: 999,
                          /* As duas maiores em verde, o resto em cinza: é o mockup. */
                          background: indice < 2 ? "var(--mb-accent)" : "var(--mb-text-3)",
                        }}
                      />
                    </div>
                  </div>
                ))}
                {/* Total do mês, como a referência fecha o card. */}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 10,
                    marginTop: 4,
                    paddingTop: 10,
                    borderTop: "1px solid var(--mb-border)",
                    fontSize: 13,
                    fontWeight: 600,
                  }}
                >
                  <span>{texto("financeiro.categorias.total")}</span>
                  <span style={{ fontVariantNumeric: "tabular-nums" }}>{brl(despesa)}</span>
                </div>
              </div>
            </CartaoPainel>
          </div>

          <CartaoPainel
            titulo={texto("financeiro.lancamentos.titulo")}
            acoes={
              <button
                type="button"
                onClick={() => setSecao("pessoas")}
                style={{ border: 0, background: "transparent", padding: 0, fontSize: 12.5, fontWeight: 500, color: "var(--mb-accent)", cursor: "pointer" }}
              >
                {texto("financeiro.lancamentos.verTodos")}
              </button>
            }
          >
            <Table larguraMinima={1273} rotulo={texto("financeiro.lancamentos.titulo")} colunas={colunasLancamentos} linhas={lancamentos} chave={(l) => l.id} />
          </CartaoPainel>
        </>
      ) : null}

      {secao === "pessoas" ? (
        <Card titulo={texto("financeiro.pessoas.titulo")} subtitulo={texto("financeiro.pessoas.nota")}>
          <Table rotulo={texto("financeiro.pessoas.titulo")} colunas={colunasPessoas} linhas={pessoas} chave={(l) => l.id} />
        </Card>
      ) : null}

      {secao === "simulador" ? (
        <div style={grade("split2", "start")}>
          <Card titulo={texto("financeiro.simulador.titulo")} subtitulo={texto("financeiro.simulador.nota")}>
            <div style={{ display: "grid", gap: 12 }}>
              <Field
                rotulo={texto("financeiro.simulador.equipe")}
                value={equipe}
                onChange={(e) => setEquipe(e.target.value)}
                inputMode="numeric"
                sufixo={texto("financeiro.simulador.pessoas")}
              />
              <Field
                rotulo={texto("financeiro.simulador.salario")}
                value={salarioMedio}
                onChange={(e) => setSalarioMedio(e.target.value)}
                inputMode="numeric"
                icone={<span style={{ fontSize: 12, color: "var(--mb-text-3)" }}>{simboloMoeda()}</span>}
              />
              <Field
                rotulo={texto("financeiro.simulador.fixos")}
                value={custosFixos}
                onChange={(e) => setCustosFixos(e.target.value)}
                inputMode="numeric"
                icone={<span style={{ fontSize: 12, color: "var(--mb-text-3)" }}>{simboloMoeda()}</span>}
                dica={texto("financeiro.simulador.fixosDica")}
              />
            </div>
          </Card>

          <Card titulo={texto("financeiro.simulador.resultado")} subtitulo={texto("financeiro.simulador.resultadoNota")}>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {[
                { rotulo: texto("financeiro.simulador.custoTime"), valor: brl(simulado.custoTime), cor: undefined, classe: undefined },
                { rotulo: texto("financeiro.simulador.custoTotal"), valor: brl(simulado.custoTotal), cor: undefined, classe: undefined },
                {
                  rotulo: texto("financeiro.simulador.resultadoMes"),
                  valor: brl(simulado.resultado),
                  cor: simulado.resultado >= 0 ? VERDE : undefined,
                  classe: simulado.resultado >= 0 ? undefined : "mb-fin-alerta",
                },
              ].map((linha) => (
                <div
                  key={linha.rotulo}
                  style={{
                    display: "flex",
                    alignItems: "baseline",
                    justifyContent: "space-between",
                    gap: 12,
                    paddingBottom: 10,
                    borderBottom: "1px solid var(--mb-border)",
                  }}
                >
                  <span style={{ fontSize: 13, color: "var(--mb-text-2)" }}>{linha.rotulo}</span>
                  <span
                    className={linha.classe}
                    style={{
                      fontSize: 17,
                      fontWeight: 600,
                      letterSpacing: "-0.02em",
                      fontVariantNumeric: "tabular-nums",
                      color: linha.cor ?? "var(--mb-text)",
                    }}
                  >
                    {linha.valor}
                  </span>
                </div>
              ))}
              <div style={{ fontSize: 12.5, color: "var(--mb-text-3)" }}>
                {texto("financeiro.simulador.comReceita", undefined, { receita: brl(receita) })}
              </div>
            </div>
          </Card>
        </div>
      ) : null}

      {secao === "precos" ? (
        <div style={grade("split2", "start")}>
          <Card titulo={texto("financeiro.precos.titulo")} subtitulo={texto("financeiro.precos.nota")}>
            <div style={{ display: "grid", gap: 12 }}>
              <Field
                rotulo={texto("financeiro.precos.custoHora")}
                value={custoHora}
                onChange={(e) => setCustoHora(e.target.value)}
                inputMode="numeric"
                icone={<span style={{ fontSize: 12, color: "var(--mb-text-3)" }}>{simboloMoeda()}</span>}
                sufixo={texto("financeiro.precos.porHora")}
              />
              <Field
                rotulo={texto("financeiro.precos.horas")}
                value={horasMes}
                onChange={(e) => setHorasMes(e.target.value)}
                inputMode="numeric"
                sufixo={texto("financeiro.precos.porMes")}
                dica={texto("financeiro.precos.horasDica")}
              />
              <Field
                rotulo={texto("financeiro.precos.margem")}
                value={String(metaMargem)}
                readOnly
                sufixo="%"
                dica={texto("financeiro.precos.margemDica")}
              />
            </div>
          </Card>

          <Card titulo={texto("financeiro.precos.resultado")} subtitulo={texto("financeiro.precos.resultadoNota")}>
            <div style={grade("split2")}>
              {[
                { rotulo: texto("financeiro.precos.precoHora"), valor: brl(preco.porHora), cor: undefined, classe: undefined },
                { rotulo: texto("financeiro.precos.precoDia"), valor: brl(preco.porDia), cor: undefined, classe: undefined },
                { rotulo: texto("financeiro.precos.receitaMes"), valor: brl(preco.mes), cor: undefined, classe: undefined },
                {
                  rotulo: texto("financeiro.precos.folga"),
                  valor: brl(preco.mes - despesa),
                  cor: preco.mes - despesa >= 0 ? VERDE : undefined,
                  classe: preco.mes - despesa >= 0 ? undefined : "mb-fin-alerta",
                },
              ].map((item) => (
                <div key={item.rotulo} style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                  <span style={{ fontSize: 12, color: "var(--mb-text-3)" }}>{item.rotulo}</span>
                  <span
                    className={item.classe}
                    style={{
                      fontSize: 20,
                      fontWeight: 600,
                      letterSpacing: "-0.02em",
                      fontVariantNumeric: "tabular-nums",
                      color: item.cor ?? "var(--mb-text)",
                    }}
                  >
                    {item.valor}
                  </span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
