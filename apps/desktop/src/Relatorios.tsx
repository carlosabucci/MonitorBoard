import { useState } from "react";
import { BarraProgresso, Badge, Button, IconButton, Menu, Table, CartaoNumero, CartaoPainel, CabecalhoFaixa, BarraFiltros, PilulaFiltro, Rosca, GraficoLinhas } from "@monitorboard/ui-kit";

import type { Coluna } from "@monitorboard/ui-kit";
import { texto } from "./i18n";
import type { DadosRelatorios, ProjetoRelatorio } from "./relatorios-dados";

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

const IconeTresPontos = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="5" cy="12" r="1.7" />
    <circle cx="12" cy="12" r="1.7" />
    <circle cx="19" cy="12" r="1.7" />
  </svg>
);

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
      serie={serie}
    />
  );
}

export function Relatorios({
  concluidasNoMes,
  semanas,
  porArea,
  situacao,
  projetos,
  tempoMedioCiclo,
  horasRegistradas,
  projetosNoPrazo,
}: DadosRelatorios) {
  const [comparar, setComparar] = useState(true);

  const totalTrimestre = semanas.reduce((soma, s) => soma + s.valor, 0);
  const melhor = semanas.reduce((melhor, s) => (s.valor > melhor.valor ? s : melhor), semanas[0] ?? { rotulo: "—", valor: 0, anterior: 0 });
  const totalArea = porArea.reduce((soma, a) => soma + a.valor, 0);
  const totalSituacao = situacao.concluidas + situacao.emAndamento + situacao.aFazer + situacao.atrasadas;

  const colunasAreas: Coluna<{ area: string; valor: number }>[] = [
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
  ];

  const colunasProjetos: Coluna<ProjetoRelatorio>[] = [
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
          <span style={{ fontSize: 12, fontVariantNumeric: "tabular-nums" }}>{l.progresso}%</span>
          <BarraProgresso pct={l.progresso} altura={5} mt={0} />
        </span>
      ),
    },
    {
      chave: "prazo",
      titulo: texto("relatorios.coluna.prazo"),
      largura: 110,
      comparar: (a, b) => a.prazo.localeCompare(b.prazo),
      render: (l) => <span style={{ color: "var(--mb-text-2)" }}>{l.prazo}</span>,
    },
    {
      chave: "status",
      titulo: texto("relatorios.coluna.status"),
      largura: 120,
      comparar: (a, b) => a.status.localeCompare(b.status),
      render: (l) => (
        <Badge bolinha tom={/risco|atras/i.test(l.status) ? "warn" : "success"}>
          {l.status}
        </Badge>
      ),
    },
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
        titulo={texto("relatorios.titulo")}
        meta={`${texto("relatorios.subtitulo")} · ${semanas[0]?.rotulo} – ${semanas[semanas.length - 1]?.rotulo}`}
        acoes={
          <>
            <Button variante="primaria" icone={<IconeDownload />}>
              {texto("relatorios.exportarCsv")}
            </Button>
            <Menu
              rotulo={texto("relatorios.acoes")}
              itens={[
                { rotulo: texto("relatorios.historico"), onSelect: () => undefined },
                { rotulo: texto("relatorios.auto"), onSelect: () => undefined },
              ]}
              gatilho={(props) => <IconButton {...props} rotulo={texto("relatorios.acoes")} icone={<IconeTresPontos />} />}
            />
          </>
        }
      />

      <BarraFiltros
        filtros={
          <>
            <PilulaFiltro>{texto("relatorios.filtro.periodo")}</PilulaFiltro>
            <PilulaFiltro>{texto("relatorios.filtro.empresa")}</PilulaFiltro>
            <PilulaFiltro>{texto("relatorios.filtro.projetos")}</PilulaFiltro>
          </>
        }
        acoes={
          <Button tamanho="sm" variante="secundaria">
            {texto("relatorios.atualizar")}
          </Button>
        }
      />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(215px, 1fr))", gap: 16 }}>
        <CartaoKpi
          titulo={texto("relatorios.kpi.concluidasMes")}
          valor={String(concluidasNoMes)}
        />
        <CartaoKpi titulo={texto("relatorios.kpi.ciclo")} valor="" indisponivel={tempoMedioCiclo === null} />
        <CartaoKpi
          titulo={texto("relatorios.kpi.prazos")}
          valor={`${projetosNoPrazo.dentro} de ${projetosNoPrazo.total}`}
        />
        <CartaoKpi titulo={texto("relatorios.kpi.horas")} valor="" indisponivel={horasRegistradas === null} />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 2.05fr) minmax(0, 1fr)", gap: 16, alignItems: "start" }}>
        <CartaoPainel
          titulo={texto("relatorios.grafico.titulo")}
          meta={texto("relatorios.grafico.nota12")}
          acoes={
            <Button tamanho="sm" variante={comparar ? "primaria" : "secundaria"} onClick={() => setComparar((v) => !v)}>
              {texto("relatorios.grafico.comparar")}
            </Button>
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
            style={{ marginTop: 6 }}
          />
        </CartaoPainel>

        <CartaoPainel titulo={texto("relatorios.area.titulo")} meta={texto("relatorios.grafico.nota12")}>
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 4 }}>
            {porArea.length === 0 ? (
              <span style={{ fontSize: 12.5, color: "var(--mb-text-2)" }}>{texto("relatorios.indisponivel")}</span>
            ) : (
              <>
                <Table
                  rotulo={texto("relatorios.area.titulo")}
                  colunas={colunasAreas}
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
                    { rotulo: texto("relatorios.situacao.emAndamento"), valor: situacao.emAndamento, cor: "var(--mb-text-3)" },
                    { rotulo: texto("relatorios.situacao.aFazer"), valor: situacao.aFazer, cor: "var(--mb-surface-3)" },
                    { rotulo: texto("relatorios.situacao.atrasadas"), valor: situacao.atrasadas, cor: "var(--p-aviso, #b45309)" },
                  ]}
                />
                <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12.5 }}>
                  {[
                    { rotulo: texto("relatorios.situacao.concluidas"), valor: situacao.concluidas, cor: "var(--mb-accent)" },
                    { rotulo: texto("relatorios.situacao.emAndamento"), valor: situacao.emAndamento, cor: "var(--mb-text-3)" },
                    { rotulo: texto("relatorios.situacao.aFazer"), valor: situacao.aFazer, cor: "var(--mb-surface-3)" },
                    { rotulo: texto("relatorios.situacao.atrasadas"), valor: situacao.atrasadas, cor: "var(--p-aviso, #b45309)" },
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
      </div>

      <CartaoPainel titulo={texto("relatorios.projetos.titulo")} meta={texto("relatorios.projetos.nota")}>
        {projetos.length === 0 ? (
          <span style={{ fontSize: 12.5, color: "var(--mb-text-2)" }}>{texto("relatorios.indisponivel")}</span>
        ) : (
          <Table rotulo={texto("relatorios.projetos.titulo")} colunas={colunasProjetos} linhas={projetos} chave={(l) => l.id} />
        )}
      </CartaoPainel>
    </div>
  );
}
