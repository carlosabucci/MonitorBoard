import { useMemo, useState } from "react";
import { BarraProgresso, Badge, Button, IconButton, Menu, Table, CartaoNumero, CartaoPainel, CabecalhoPagina, PilulaFiltro, Rosca, GraficoLinhas, grade } from "@monitorboard/ui-kit";
import { useExportarCsv } from "./use-exportar";
import { ConteudoDaTela } from "./components/conteudo-da-tela";

import type { Coluna } from "@monitorboard/ui-kit";
import { idiomaEmUso, texto, type ChaveSemVariaveis } from "@monitorboard/i18n";
import { formatarDataDePrazo, formatarNumero } from "./lib/format";
import type { DadosRelatorios, ProjetoRelatorio, StatusProjetoRelatorio } from "./relatorios-dados";
import { mocksAtivos } from "./mocks";
import { IconeTresPontos } from "./components/icones";
import { IconeCalendario } from "./components/icones";

/**
 * Relatórios — refeita fiel a `docs/design/mockups/reports.html`.
 *
 * O que a referência mostra, e de onde vem cada número:
 *
 * - **Concluídas no mês**, **semanas**, **por área** e **projetos** saem das
 *   tabelas que existem (tarefas, equipe, projetos).
 * - **Tempo médio de ciclo** e **horas registradas** não têm fonte no sistema:
 *   a tela mostra "—" com "indisponível" e a nota de que falta fonte. Nenhum
 *   número é inventado para preencher cartão.
 */

const IconeDownload = () => (
  <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M8 2v8m0 0 3-3m-3 3L5 7M3 13h10" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

function CartaoKpi({
  titulo,
  valor,
  serie,
  indisponivel,
}: {
  titulo: string;
  valor: string;
  serie?: number[];
  indisponivel?: boolean;
}) {
  // O cartão de número é o mesmo da Visão geral; sem série de verdade, sem faísca.
  // Indisponível sai como "—" no lugar do valor e a legenda embaixo, na mesma
  // linha de base dos outros cartões.
  return (
    <CartaoNumero
      titulo={titulo}
      valor={indisponivel ? "—" : valor}
      nota={indisponivel ? texto("relatorios.indisponivel") : undefined}
      // `CartaoNumero` só desenha faísca com `variacao="serie"`: passar `serie`
      // sozinho não faz nada. Sem série, o cartão fica só com título e valor.
      variacao={serie && serie.length > 1 ? "serie" : "padrao"}
      serie={serie}
      // `.kpi .spark{color:var(--text-3);opacity:.85}` no mockup: faísca cinza.
      corFaisca="var(--p-faisca, #8a8a8a)"
    />
  );
}


/**
 * O conjunto do mockup, usado enquanto não há tarefa no sistema.
 *
 * A tela nasceu lendo as tarefas reais; sem tarefa nenhuma ela mostrava zero em
 * tudo. Aqui ficam os números da referência, e a faixa diz que é demonstração:
 * número de exemplo nunca aparece sem rótulo.
 */
const DEMO: DadosRelatorios = {
  concluidasNoMes: 214,
  semanas: [
    { rotulo: "S1", valor: 40, anterior: 33 },
    { rotulo: "S2", valor: 33, anterior: 30 },
    { rotulo: "S3", valor: 35, anterior: 31 },
    { rotulo: "S4", valor: 38, anterior: 34 },
    { rotulo: "S5", valor: 52, anterior: 40 },
    { rotulo: "S6", valor: 44, anterior: 38 },
    { rotulo: "S7", valor: 47, anterior: 42 },
    { rotulo: "S8", valor: 58, anterior: 46 },
    { rotulo: "S9", valor: 52, anterior: 44 },
    { rotulo: "S10", valor: 62, anterior: 48 },
    { rotulo: "S11", valor: 58, anterior: 50 },
    { rotulo: "S12", valor: 66, anterior: 52 },
  ],
  porArea: [
    { area: "Produto", valor: 68 },
    { area: "Engenharia", valor: 54 },
    { area: "Design", valor: 41 },
    { area: "Marketing", valor: 29 },
    { area: "Financeiro", valor: 22 },
  ],
  situacao: { concluidas: 62, emAndamento: 32, aFazer: 58, atrasadas: 9 },
  projetos: [
    { id: "p-001", nome: "Redesign do app", dono: "Ana Ribeiro", iniciais: "AR", progresso: 82, prazo: "2026-12-28", status: "noPrazo" },
    { id: "p-002", nome: "API em Rust", dono: "Diego Prado", iniciais: "DP", progresso: 46, prazo: "2026-12-30", status: "emRisco" },
    { id: "p-003", nome: "Onboarding", dono: "Marina Alves", iniciais: "MA", progresso: 91, prazo: "2026-12-22", status: "noPrazo" },
    { id: "p-004", nome: "Financeiro 2.0", dono: "Carla Nunes", iniciais: "CN", progresso: 34, prazo: "2027-01-15", status: "atrasado" },
    { id: "p-005", nome: "Contratação", dono: "Rafael Lima", iniciais: "RL", progresso: 58, prazo: "2027-01-20", status: "emAndamento" },
  ],
  tempoMedioCiclo: 2.4,
  horasRegistradas: 1284,
  projetosNoPrazo: { dentro: 9, total: 12 },
};

// Faíscas do mockup (`reports.html`), só no modo de demonstração: os cartões da
// tela real mostram faísca quando a série vem do dado, nunca uma inventada.
const SERIE_CONCLUIDAS = [1, 1.2, 1.1, 1.5, 1.5, 1.7, 1.9, 2.1, 2.4];
const SERIE_CICLO = [2.6, 2.6, 2.4, 2.4, 2.2, 2.2, 2.0, 2.0, 1.8];
const SERIE_PRAZOS = [1, 1.1, 1.1, 1.3, 1.3, 1.5, 1.5, 1.7, 1.9];
const SERIE_HORAS = [1.2, 1.4, 1.3, 1.7, 1.9, 1.8, 2.2, 2.4, 2.6];



const IconePessoas = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="9.7" cy="8.5" r="3.5" />
    <path d="M3.9 19.5c0-2.8 2.6-4.7 5.8-4.7s5.8 1.9 5.8 4.7" />
    <path d="M16.2 5.6a3.4 3.4 0 0 1 0 6.5" />
    <path d="M17.6 15.1c1.7.6 2.8 1.9 2.8 3.9" />
  </svg>
);

const IconePasta = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3.6 8.4a3 3 0 0 1 3-3h2.6l1.8 2.2h6.4a3 3 0 0 1 3 3v6.4a3 3 0 0 1-3 3H6.6a3 3 0 0 1-3-3Z" />
  </svg>
);

export type RelatoriosProps = DadosRelatorios & {
  /** O `Abrir quadro` do cartão de Projetos leva para a tela de Projetos. */
  onAbrirQuadro?: () => void;
  /** A busca que alimenta os números falhou (#169). */
  falha?: boolean;
  /** Quem refaz a busca da tela. */
  aoTentarDeNovo?: () => void;
};

const CHAVE_STATUS_RELATORIO: Record<StatusProjetoRelatorio, ChaveSemVariaveis> = {
  noPrazo: "relatorios.status.noPrazo",
  emRisco: "relatorios.status.emRisco",
  atrasado: "relatorios.status.atrasado",
  emAndamento: "relatorios.status.emAndamento",
};

export function Relatorios({ onAbrirQuadro, falha = false, aoTentarDeNovo, ...propriedades }: RelatoriosProps) {
  const exportar = useExportarCsv();
  // No modo de demonstração a tela mostra o conjunto do mockup, rotulado: é o
  // mesmo caminho que a Caixa de entrada usa para o conteúdo de exemplo.
  const demonstracao = mocksAtivos();
  const {
    concluidasNoMes,
    semanas,
    porArea,
    situacao,
    projetos,
    tempoMedioCiclo,
    horasRegistradas,
    projetosNoPrazo,
  } = demonstracao ? DEMO : propriedades;

  const [comparar, setComparar] = useState(true);

  const totalTrimestre = semanas.reduce((soma, s) => soma + s.valor, 0);
  const melhor = semanas.reduce((melhor, s) => (s.valor > melhor.valor ? s : melhor), semanas[0] ?? { rotulo: "—", valor: 0, anterior: 0 });
  const totalArea = porArea.reduce((soma, a) => soma + a.valor, 0);
  const totalSituacao = situacao.concluidas + situacao.emAndamento + situacao.aFazer + situacao.atrasadas;

  // As colunas dependem só do texto traduzido: recriar o array a cada
  // render faz a Table comparar tudo de novo sem necessidade.
  const idioma = idiomaEmUso();

  const colunasAreas: Coluna<{ area: string; valor: number }>[] = useMemo(() => [
    {
      chave: "area",
      titulo: texto("relatorios.coluna.area"),
      comparar: (a, b) => a.valor - b.valor,
      render: (l) => <span>{l.area}</span>,
    },
    {
      chave: "valor",
      titulo: texto("relatorios.coluna.tarefas"),
      largura: 90,
      alinhar: "direita",
      comparar: (a, b) => a.valor - b.valor,
      render: (l) => <span style={{ fontVariantNumeric: "tabular-nums" }}>{l.valor}</span>,
    },
    // `texto()` lê o idioma por dentro, então o linter não vê a dependência.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sem ela o título congela.
  ], [idioma]);

  // As colunas dependem só do texto traduzido: recriar o array a cada
  // render faz a Table comparar tudo de novo sem necessidade.
  const colunasProjetos: Coluna<ProjetoRelatorio>[] = useMemo(() => [
    {
      chave: "nome",
      titulo: texto("relatorios.coluna.projeto"),
      largura: "34%",
      comparar: (a, b) => a.nome.localeCompare(b.nome, "pt-BR"),
      render: (l) => <span style={{ fontWeight: 500 }}>{l.nome}</span>,
    },
    {
      chave: "dono",
      titulo: texto("relatorios.coluna.dono"),
      largura: "26%",
      comparar: (a, b) => a.dono.localeCompare(b.dono, "pt-BR"),
      render: (l) => (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <span
            aria-hidden="true"
            style={{
              width: 22,
              height: 22,
              borderRadius: 999,
              background: "var(--mb-surface-3)",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 10,
              fontWeight: 600,
              color: "var(--mb-text-2)",
            }}
          >
            {l.iniciais}
          </span>
          {l.dono}
        </span>
      ),
    },
    {
      chave: "progresso",
      titulo: texto("relatorios.coluna.progresso"),
      largura: 140,
      comparar: (a, b) => a.progresso - b.progresso,
      render: (l) => (
        <span style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 110 }}>
          {/* No mockup a barra vem primeiro e a porcentagem embaixo dela. */}
          <BarraProgresso pct={l.progresso} altura={5} mt={0} />
          <span style={{ fontSize: 12, fontVariantNumeric: "tabular-nums" }}>{l.progresso}%</span>
        </span>
      ),
    },
    {
      chave: "prazo",
      titulo: texto("relatorios.coluna.prazo"),
      largura: 110,
      comparar: (a, b) => a.prazo.localeCompare(b.prazo),
      // O mockup escreve "28 dez", não a data ISO: a coluna é curta de propósito.
      render: (l) => (
        <span style={{ color: "var(--mb-text-2)" }}>
          {formatarDataDePrazo(new Date(`${l.prazo}T12:00:00`), undefined, false)}
        </span>
      ),
    },
    {
      chave: "status",
      titulo: texto("relatorios.coluna.status"),
      largura: 120,
      comparar: (a, b) => texto(`relatorios.status.${a.status}`).localeCompare(texto(`relatorios.status.${b.status}`)),
      // O tom vem do código do estado, e o texto da tradução: nada de regex em
      // palavra portuguesa, que quebrava em inglês e espanhol.
      render: (l) => (
        <Badge bolinha tom={l.status === "emRisco" || l.status === "atrasado" ? "warn" : "success"}>
          {texto(`relatorios.status.${l.status}`)}
        </Badge>
      ),
    },
    // `texto()` lê o idioma por dentro, então o linter não vê a dependência.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sem ela o título congela.
  ], [idioma]);

  // O arquivo leva a tabela de projetos do relatório, com o status traduzido.
  function exportarProjetos() {
    void exportar(
      texto("relatorios.titulo"),
      [
        { titulo: texto("relatorios.coluna.projeto"), valor: (p: ProjetoRelatorio) => p.nome },
        { titulo: texto("relatorios.coluna.dono"), valor: (p: ProjetoRelatorio) => p.dono },
        { titulo: texto("relatorios.coluna.progresso"), valor: (p: ProjetoRelatorio) => `${p.progresso}%` },
        { titulo: texto("relatorios.coluna.prazo"), valor: (p: ProjetoRelatorio) => p.prazo },
        { titulo: texto("relatorios.coluna.status"), valor: (p: ProjetoRelatorio) => texto(CHAVE_STATUS_RELATORIO[p.status]) },
      ],
      projetos,
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, padding: "0 22px 12px 21px" }}>
      <CabecalhoPagina
        titulo={texto("relatorios.titulo")}
        subtitulo={`${texto("relatorios.subtitulo")} · ${texto("relatorios.trimestre")}${demonstracao ? ` · ${texto("relatorios.demo")}` : ""}`}
        acoes={
          <>
            <Menu
                rotulo={texto("relatorios.acoes")}
                itens={[
                  { rotulo: texto("relatorios.exportarCsv"), icone: <IconeDownload />, onSelect: exportarProjetos },
                  { rotulo: texto("relatorios.historico"), onSelect: () => undefined },
                  { rotulo: texto("relatorios.auto"), onSelect: () => undefined },
                ]}
                gatilho={(props) => <IconButton {...props} rotulo={texto("relatorios.acoes")} icone={<IconeTresPontos />} />}
              />
            {/* O mockup não tem botão na faixa: as ações moram no ⋯, inclusive a exportação, que continua existindo aqui. */}
            <Button tamanho="sm" variante="secundaria">
              {texto("relatorios.atualizar")}
            </Button>
          </>
        }
        filtros={
          <>
            <PilulaFiltro icone={<IconeCalendario />}>{texto("relatorios.filtro.periodo")}</PilulaFiltro>
            <PilulaFiltro icone={<IconePessoas />}>{texto("relatorios.filtro.empresa")}</PilulaFiltro>
            <PilulaFiltro icone={<IconePasta />}>{texto("relatorios.filtro.projetos")}</PilulaFiltro>
          </>
        }
      />

      {/* A falha da busca entra no lugar do conteúdo, e não da tela: título,
          pílulas e o ⋯ continuam de pé (#169). */}
      <ConteudoDaTela falha={falha} vazio aoTentarDeNovo={aoTentarDeNovo}>
        <div style={grade("k4")}>
        <CartaoKpi
          titulo={texto("relatorios.kpi.concluidasMes")}
          valor={String(concluidasNoMes)}
          serie={demonstracao ? SERIE_CONCLUIDAS : undefined}
        />
        <CartaoKpi
          titulo={texto("relatorios.kpi.ciclo")}
          valor={tempoMedioCiclo === null ? "" : `${tempoMedioCiclo.toFixed(1).replace(".", ",")} d`}
          indisponivel={tempoMedioCiclo === null}
          serie={demonstracao ? SERIE_CICLO : undefined}
        />
        <CartaoKpi
          titulo={texto("relatorios.kpi.prazos")}
          valor={`${projetosNoPrazo.dentro} de ${projetosNoPrazo.total}`}
          serie={demonstracao ? SERIE_PRAZOS : undefined}
        />
        <CartaoKpi
          titulo={texto("relatorios.kpi.horas")}
          valor={horasRegistradas === null ? "" : `${formatarNumero(horasRegistradas)} h`}
          indisponivel={horasRegistradas === null}
          serie={demonstracao ? SERIE_HORAS : undefined}
        />
      </div>

      <div style={grade("split", "start")}>
        <CartaoPainel
          titulo={texto("relatorios.grafico.titulo")}
          subtitulo={texto("relatorios.grafico.nota12")}
          acoes={
            <button
              type="button"
              onClick={() => setComparar((v) => !v)}
              style={{ border: 0, background: "transparent", padding: 0, fontSize: 12.5, fontWeight: 500, color: "var(--mb-accent)", cursor: "pointer" }}
            >
              {texto("relatorios.grafico.comparar")}
            </button>
          }
        >
          <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginTop: 6 }}>
            <span style={{ fontSize: 30, fontWeight: 600, letterSpacing: "-0.03em" }}>{totalTrimestre}</span>
            <span style={{ fontSize: 12.5, color: "var(--mb-text-2)" }}>
              {texto("relatorios.grafico.resumo", undefined, { valor: melhor.valor, semana: melhor.rotulo })}
            </span>
          </div>
          <GraficoLinhas
            rotulo={texto("relatorios.grafico.titulo")}
            rotulos={semanas.map((s) => s.rotulo)}
            series={[
              { nome: texto("relatorios.grafico.serieAtual"), valores: semanas.map((s) => s.valor), cor: "var(--mb-accent)" },
              ...(comparar
                ? [{ nome: texto("relatorios.grafico.serieAnterior"), valores: semanas.map((s) => s.anterior), cor: "var(--mb-border-strong, #c7c7cc)", tracejada: true }]
                : []),
            ]}
            altura={215}
            // A referência desenha quatro marcas aqui (60 · 40 · 20 · 0).
            marcas={4}
            style={{ marginTop: 6 }}
          />
        </CartaoPainel>

        <aside aria-label={texto("relatorios.area.titulo")} style={{ minWidth: 0 }}>
        <CartaoPainel titulo={texto("relatorios.area.titulo")} subtitulo={texto("relatorios.grafico.nota12")}>
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 4 }}>
            {porArea.length === 0 ? (
              <span style={{ fontSize: 12.5, color: "var(--mb-text-2)" }}>{texto("relatorios.indisponivel")}</span>
            ) : (
              <>
                <Table
                  rotulo={texto("relatorios.area.titulo")}
                  colunas={colunasAreas}
                  semCabecalho
                  linhas={porArea}
                  chave={(a) => a.area}
                />
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 10,
                    paddingTop: 8,
                    fontSize: 12.5,
                    fontWeight: 600,
                  }}
                >
                  <span>{texto("relatorios.area.total")}</span>
                  <span style={{ fontVariantNumeric: "tabular-nums" }}>{totalArea}</span>
                </div>
              </>
            )}
            {/* A referência fecha o card com a rosca do total e a legenda das
                quatro situações; os números são os mesmos da lista abaixo. */}
            {totalSituacao > 0 ? (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 16,
                  marginTop: 6,
                  paddingTop: 12,
                  borderTop: "1px solid var(--mb-border)",
                }}
              >
                <Rosca
                  rotulo={texto("relatorios.situacao.titulo")}
                  centro={String(totalSituacao)}
                  centroNota={texto("relatorios.situacao.tarefas")}
                  fatias={[
                    { rotulo: texto("relatorios.situacao.concluidas"), valor: situacao.concluidas, cor: "var(--mb-accent)" },
                    { rotulo: texto("relatorios.situacao.emAndamento"), valor: situacao.emAndamento, cor: "#3f3f46" },
                    { rotulo: texto("relatorios.situacao.aFazer"), valor: situacao.aFazer, cor: "#a1a1aa" },
                    { rotulo: texto("relatorios.situacao.atrasadas"), valor: situacao.atrasadas, cor: "#d4d4d8" },
                  ]}
                />
                <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12.5 }}>
                  {[
                    { rotulo: texto("relatorios.situacao.concluidas"), valor: situacao.concluidas, cor: "var(--mb-accent)" },
                    { rotulo: texto("relatorios.situacao.emAndamento"), valor: situacao.emAndamento, cor: "#3f3f46" },
                    { rotulo: texto("relatorios.situacao.aFazer"), valor: situacao.aFazer, cor: "#a1a1aa" },
                    { rotulo: texto("relatorios.situacao.atrasadas"), valor: situacao.atrasadas, cor: "#d4d4d8" },
                  ].map((linha) => (
                    <span key={linha.rotulo} style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                      <span style={{ width: 8, height: 8, borderRadius: 2, background: linha.cor }} aria-hidden="true" />
                      <span style={{ color: "var(--mb-text-2)" }}>{linha.rotulo}</span>
                      <span style={{ marginLeft: "auto", fontVariantNumeric: "tabular-nums" }}>{linha.valor}</span>
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </CartaoPainel>
        </aside>
      </div>

      <CartaoPainel
        titulo={texto("relatorios.projetos.titulo")}
        subtitulo={texto("relatorios.projetos.nota")}
        acoes={
          <button
            type="button"
            onClick={onAbrirQuadro}
            style={{ border: 0, background: "transparent", padding: 0, fontSize: 12.5, fontWeight: 500, color: "var(--mb-accent)", cursor: "pointer" }}
          >
            {texto("relatorios.projetos.abrir")}
          </button>
        }
      >
        {projetos.length === 0 ? (
          <span style={{ fontSize: 12.5, color: "var(--mb-text-2)" }}>{texto("relatorios.indisponivel")}</span>
        ) : (
          <Table larguraMinima={1273} rotulo={texto("relatorios.projetos.titulo")} colunas={colunasProjetos} linhas={projetos} chave={(l) => l.id} />
        )}
      </CartaoPainel>
      </ConteudoDaTela>
    </div>
  );
}
