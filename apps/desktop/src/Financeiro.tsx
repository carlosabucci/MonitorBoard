import { useMemo, useState } from "react";
import { Button, Card, Field, IconButton, Menu, Table, CartaoNumero, CartaoPainel, CabecalhoPagina, BarraFiltros, PilulaFiltro } from "@monitorboard/ui-kit";
import type { Coluna } from "@monitorboard/ui-kit";
import { texto, type ChaveSemVariaveis } from "./i18n";
import { formatarMoeda } from "./formato";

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

export type TipoLancamento = "entrada" | "saida";

export type Lancamento = {
  id: string;
  data: string;
  descricao: string;
  categoria: string;
  tipo: TipoLancamento;
  valor: number;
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
};

const MESES_DEMO: MesFinanceiro[] = [
  { rotulo: "Ago", receita: 96400, despesa: 68200 },
  { rotulo: "Set", receita: 104900, despesa: 72400 },
  { rotulo: "Out", receita: 112600, despesa: 78400 },
  { rotulo: "Nov", receita: 118200, despesa: 79900 },
  { rotulo: "Dez", receita: 124800, despesa: 80600 },
  { rotulo: "Jan", receita: 128400, despesa: 82150 },
];

const CATEGORIAS_DEMO: CategoriaDespesa[] = [
  { id: "c1", rotulo: "Folha de pagamento", valor: 41200 },
  { id: "c2", rotulo: "Infra e ferramentas", valor: 12480 },
  { id: "c3", rotulo: "Impostos", valor: 9340 },
  { id: "c4", rotulo: "Marketing", valor: 8600 },
  { id: "c5", rotulo: "Escritório", valor: 6100 },
  { id: "c6", rotulo: "Outros", valor: 4430 },
];

const LANCAMENTOS_DEMO: Lancamento[] = [
  { id: "l1", data: "27 jan", descricao: "Aurora Ltda. — parcela 3", categoria: "Projeto", tipo: "entrada", valor: 24000 },
  { id: "l2", data: "26 jan", descricao: "Folha de janeiro", categoria: "Folha", tipo: "saida", valor: 41200 },
  { id: "l3", data: "24 jan", descricao: "Cais Digital — mensalidade", categoria: "Contrato", tipo: "entrada", valor: 18500 },
  { id: "l4", data: "22 jan", descricao: "Hospedagem e banco de dados", categoria: "Infra", tipo: "saida", valor: 1240 },
  { id: "l5", data: "20 jan", descricao: "Norte Engenharia — sinal", categoria: "Projeto", tipo: "entrada", valor: 12000 },
  { id: "l6", data: "18 jan", descricao: "Impostos do mês", categoria: "Impostos", tipo: "saida", valor: 9340 },
  { id: "l7", data: "15 jan", descricao: "Anúncios patrocinados", categoria: "Marketing", tipo: "saida", valor: 3800 },
  { id: "l8", data: "12 jan", descricao: "Ipê Serviços — retainer", categoria: "Contrato", tipo: "entrada", valor: 7400 },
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

/**
 * Receita e despesa ao longo dos meses, em linhas, como a referência: receita
 * em linha cheia com ponto em cada mês, despesa em linha tracejada. O eixo
 * mostra cinco marcas e o mês embaixo, para o card não virar tabela.
 */
function GraficoReceitaDespesa({ meses }: { meses: MesFinanceiro[] }) {
  const altura = 170;
  const largura = 720;
  const margemEsq = 44;
  const margemDir = 18;
  const topoPlot = 8;
  const larguraPlot = largura - margemEsq - margemDir;
  const maximo = Math.max(...meses.map((m) => Math.max(m.receita, m.despesa)), 1);
  const topo = Math.ceil(maximo / 20000) * 20000;
  const x = (i: number) => margemEsq + (meses.length === 1 ? larguraPlot / 2 : (i / (meses.length - 1)) * larguraPlot);
  const y = (valor: number) => altura - (valor / topo) * (altura - topoPlot);
  const caminho = (campo: "receita" | "despesa") =>
    meses.map((m, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(m[campo]).toFixed(1)}`).join(" ");
  const marcas = [0, 0.25, 0.5, 0.75, 1].map((fracao) => Math.round(topo * (1 - fracao)));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", gap: 14, fontSize: 12, color: "var(--mb-text-2)" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <span style={{ width: 9, height: 9, borderRadius: 2, background: "var(--mb-accent)" }} aria-hidden="true" />
          {texto("financeiro.legenda.receita")}
        </span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <span style={{ width: 9, height: 9, borderRadius: 2, background: CINZA }} aria-hidden="true" />
          {texto("financeiro.legenda.despesa")}
        </span>
      </div>

      <svg
        width="100%"
        viewBox={`0 0 ${largura} ${altura + 24}`}
        role="img"
        aria-label={texto("financeiro.grafico.titulo")}
        style={{ maxWidth: "100%" }}
      >
        {marcas.map((valor, i) => {
          const linhaY = topoPlot + ((altura - topoPlot) / 4) * i;
          return (
            <g key={valor}>
              <line x1={margemEsq} x2={largura} y1={linhaY} y2={linhaY} stroke="var(--mb-border)" strokeWidth={1} />
              <text x={margemEsq - 10} y={linhaY + 4} textAnchor="end" fontSize={11} fill="var(--mb-text-3)">
                {Math.round(valor / 1000)}k
              </text>
            </g>
          );
        })}

        <path d={caminho("despesa")} fill="none" stroke={CINZA} strokeWidth={1.8} strokeDasharray="4 4" />
        <path d={caminho("receita")} fill="none" stroke="var(--mb-accent)" strokeWidth={2} />

        {meses.map((m, i) => (
          <g key={m.rotulo}>
            <circle cx={x(i)} cy={y(m.receita)} r={3.2} fill="var(--mb-surface)" stroke="var(--mb-accent)" strokeWidth={2} />
            <text x={x(i)} y={altura + 16} textAnchor="middle" fontSize={11} fill="var(--mb-text-3)">
              {m.rotulo}
            </text>
          </g>
        ))}
      </svg>
    </div>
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
  receita = 128400,
  despesa = 82150,
  meses = MESES_DEMO,
  categorias = CATEGORIAS_DEMO,
  lancamentos = LANCAMENTOS_DEMO,
  pessoas = PESSOAS_DEMO,
  metaMargem = 30,
  aoNovoLancamento,
}: FinanceiroProps) {
  const [secao, setSecao] = useState<Secao>("visao");

  // Simulador: salário médio e custos fixos em campos de texto, para aceitar digitação livre.
  const [equipe, setEquipe] = useState("12");
  const [salarioMedio, setSalarioMedio] = useState("9400");
  const [custosFixos, setCustosFixos] = useState("38000");

  // Preços: custo por hora e horas faturáveis no mês.
  const [custoHora, setCustoHora] = useState("92");
  const [horasMes, setHorasMes] = useState("1200");

  const lucro = receita - despesa;
  const margem = receita > 0 ? Math.round((lucro / receita) * 100) : 0;
  const maiorCategoria = Math.max(...categorias.map((c) => c.valor), 1);
  const totalCategorias = categorias.reduce((soma, c) => soma + c.valor, 0);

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

  const colunasLancamentos: Coluna<Lancamento>[] = [
    {
      chave: "data",
      titulo: texto("financeiro.coluna.data"),
      largura: 88,
      render: (l) => <span style={{ color: "var(--mb-text-2)" }}>{l.data}</span>,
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
          {l.tipo === "entrada" ? "+" : "−"} {brl(l.valor)}
        </span>
      ),
    },
  ];

  const colunasPessoas: Coluna<PessoaCusto>[] = [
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
  ];


  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <style>{`
        .mb-fin-alerta { color: #b54708; }
        [data-mb-tema="escuro"] .mb-fin-alerta { color: #e8913a; }
      `}</style>

      <CabecalhoPagina
        titulo={texto("financeiro.titulo")}
        subtitulo={`${texto("financeiro.periodo")} · ${texto("financeiro.resumo", "pt", { margem, meta: metaMargem })}`}
        acoes={
          <Menu
            rotulo={texto("financeiro.acoes")}
            itens={[
              { rotulo: texto("financeiro.exportarCsv"), onSelect: () => undefined },
              { rotulo: texto("financeiro.exportarXlsx"), onSelect: () => undefined },
              { rotulo: texto("financeiro.fecharMes"), onSelect: () => undefined },
              { rotulo: texto(CHAVE_SECAO.pessoas), onSelect: () => setSecao("pessoas") },
              { rotulo: texto(CHAVE_SECAO.simulador), onSelect: () => setSecao("simulador") },
              { rotulo: texto(CHAVE_SECAO.precos), onSelect: () => setSecao("precos") },
            ]}
            gatilho={(props) => <IconButton {...props} rotulo={texto("financeiro.acoes")} icone={<IconeTresPontos />} />}
          />
        }
      />

      <BarraFiltros
        filtros={
          <>
            <PilulaFiltro>{texto("financeiro.periodo")}</PilulaFiltro>
            <PilulaFiltro>{texto("financeiro.filtro.empresa")}</PilulaFiltro>
          </>
        }
        acoes={
          <Button
            variante="primaria"
            icone={<IconeMais />}
            onClick={aoNovoLancamento}
            disabled={!aoNovoLancamento}
            title={aoNovoLancamento ? undefined : "O formulário de lançamento ainda não existe nesta tela."}
          >
            {texto("financeiro.novoLancamento")}
          </Button>
        }
      />

      {secao === "visao" ? null : (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <Button tamanho="sm" variante="secundaria" onClick={() => setSecao("visao")}>
            {texto("financeiro.voltarVisao")}
          </Button>
        </div>
      )}

      {secao === "visao" ? (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(215px, 1fr))", gap: 16 }}>
            <CartaoNumero titulo={texto("financeiro.kpi.receita")} valor={brl(receita)} />
            <CartaoNumero titulo={texto("financeiro.kpi.despesa")} valor={brl(despesa)} />
            <CartaoNumero titulo={texto("financeiro.kpi.saldo")} valor={brl(lucro)} />
            {/* "A receber" não tem fonte no sistema: cartão indisponível, sem número inventado. */}
            <CartaoNumero titulo={texto("financeiro.kpi.aReceber")} valor="—" nota={texto("financeiro.indisponivel")} />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.35fr) minmax(0, 1fr)", gap: 16, alignItems: "start" }}>
            <CartaoPainel titulo={texto("financeiro.grafico.titulo")} subtitulo={texto("financeiro.grafico.nota")}>
              <GraficoReceitaDespesa meses={meses} />
            </CartaoPainel>

            <CartaoPainel titulo={texto("financeiro.categorias.titulo")} subtitulo={texto("financeiro.categorias.nota")}>
              <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 6 }}>
                {categorias.map((c) => (
                  <div key={c.id} style={{ display: "flex", flexDirection: "column", gap: 7 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 12.5 }}>
                      <span style={{ color: "var(--mb-text-2)" }}>{c.rotulo}</span>
                      <span style={{ fontVariantNumeric: "tabular-nums", fontWeight: 500 }}>{brl(c.valor)}</span>
                    </div>
                    <div style={{ height: 5, borderRadius: 999, background: "rgba(128,128,128,0.16)", overflow: "hidden" }}>
                      <div
                        style={{
                          width: `${Math.round((c.valor / maiorCategoria) * 100)}%`,
                          height: "100%",
                          borderRadius: 999,
                          background: "var(--mb-text-3)",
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
                  <span style={{ fontVariantNumeric: "tabular-nums" }}>{brl(totalCategorias)}</span>
                </div>
              </div>
            </CartaoPainel>
          </div>

          <CartaoPainel titulo={texto("financeiro.lancamentos.titulo")} subtitulo={texto("financeiro.lancamentos.nota")}>
            <Table rotulo={texto("financeiro.lancamentos.titulo")} colunas={colunasLancamentos} linhas={lancamentos} chave={(l) => l.id} />
          </CartaoPainel>
        </>
      ) : null}

      {secao === "pessoas" ? (
        <Card titulo={texto("financeiro.pessoas.titulo")} subtitulo={texto("financeiro.pessoas.nota")}>
          <Table rotulo={texto("financeiro.pessoas.titulo")} colunas={colunasPessoas} linhas={pessoas} chave={(l) => l.id} />
        </Card>
      ) : null}

      {secao === "simulador" ? (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 16, alignItems: "start" }}>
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
                icone={<span style={{ fontSize: 12, color: "var(--mb-text-3)" }}>R$</span>}
              />
              <Field
                rotulo={texto("financeiro.simulador.fixos")}
                value={custosFixos}
                onChange={(e) => setCustosFixos(e.target.value)}
                inputMode="numeric"
                icone={<span style={{ fontSize: 12, color: "var(--mb-text-3)" }}>R$</span>}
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
                {texto("financeiro.simulador.comReceita", "pt", { receita: brl(receita) })}
              </div>
            </div>
          </Card>
        </div>
      ) : null}

      {secao === "precos" ? (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 16, alignItems: "start" }}>
          <Card titulo={texto("financeiro.precos.titulo")} subtitulo={texto("financeiro.precos.nota")}>
            <div style={{ display: "grid", gap: 12 }}>
              <Field
                rotulo={texto("financeiro.precos.custoHora")}
                value={custoHora}
                onChange={(e) => setCustoHora(e.target.value)}
                inputMode="numeric"
                icone={<span style={{ fontSize: 12, color: "var(--mb-text-3)" }}>R$</span>}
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
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 16 }}>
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
