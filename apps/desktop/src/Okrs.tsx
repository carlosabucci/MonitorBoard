import { useMemo, useState } from "react";
import {
  Avatar,
  Badge,
  BarraFiltros,
  BarraProgresso,
  Button,
  CabecalhoPagina,
  CartaoNumero,
  CartaoPainel,
  IconButton,
  Menu,
  PilulaFiltro,
  useToast,
} from "@monitorboard/ui-kit";
import { downloadConfiavel, exportarCsv } from "./csv";
import { formatarPeriodoDoTrimestre } from "./format";
import { texto, type ChaveSemVariaveis } from "./i18n";

/**
 * OKR — refeita fiel a `docs/design/mockups/okr.html`.
 *
 * A referência mostra os filtros do trimestre no topo, quatro cartões de número
 * (objetivos ativos, resultados-chave, progresso médio, em risco), a lista de
 * objetivos com os resultados-chave dentro e, à direita, o progresso do
 * trimestre por objetivo.
 *
 * Os cartões de número não têm faísca: o usuário decidiu cartão sem gráfico nas
 * telas novas (variação 2 da Visão geral).
 *
 * O modelo da API ainda não devolve resultados-chave (só título, descrição e
 * progresso). A tela já os recebe por prop, e a ligação com os dados entra na
 * issue #286 — sem eles, o objetivo mostra só o progresso.
 */

export type EstadoOkr = "andamento" | "risco" | "concluido";

export type ResultadoChave = {
  id: string;
  rotulo: string;
  atual: number;
  alvo: number;
  /**
   * Progresso do resultado-chave, de 0 a 100. Vem pronto quando o dado existe:
   * meta que diminui (tempo de ciclo, por exemplo) não dá para medir com
   * `atual / alvo` — 2,4 contra meta 2,0 daria 120% em vez de 64%.
   */
  progresso?: number;
  /** Linha de apoio: "meta 2,0 dias · hoje 2,4". */
  nota?: string;
};

export type ObjetivoOkr = {
  id: string;
  titulo: string;
  descricao: string;
  trimestre: string;
  dono: string;
  progresso: number;
  estado: EstadoOkr;
  /** Escopo do objetivo, como a API manda: `company` ou `team`. Sem valor = não definido. */
  escopo?: "company" | "team";
  resultados?: ResultadoChave[];
};

/** O check-in da semana, como o cartão da referência mostra. */
export type CheckinSemana = {
  /** Data do check-in no formato curto do mockup: "27 dez". */
  data: string;
  atualizados: number;
  total: number;
  /** Quem ainda não fez o check-in. */
  pendentes: string[];
};

export type OkrsProps = {
  objetivos?: ObjetivoOkr[];
  trimestreAtual?: string;
  aoCriar?: () => void;
  /** Sem este dado, o cartão de check-in não aparece: a tela não inventa número. */
  checkin?: CheckinSemana;
  aoFazerCheckin?: () => void;
};



const CHAVE_ESTADO_OKR: Record<EstadoOkr, ChaveSemVariaveis> = {
  andamento: "okrs.estado.andamento",
  risco: "okrs.estado.risco",
  concluido: "okrs.estado.concluido",
};

const COR_ESTADO: Record<EstadoOkr, string> = {
  andamento: "var(--mb-accent)",
  risco: "#b54708",
  concluido: "var(--mb-text-3)",
};

/** Alvo do chip de trimestre, o mesmo traço do mockup. */
const IconeAlvo = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="8.4" />
    <circle cx="12" cy="12" r="4.5" />
    <circle cx="12" cy="12" r="1.15" fill="currentColor" stroke="none" />
  </svg>
);

const IconeEmpresa = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="9.7" cy="8.5" r="3.5" />
    <path d="M3.9 19.5c0-2.8 2.6-4.7 5.8-4.7s5.8 1.9 5.8 4.7" />
    <path d="M16.2 5.6a3.4 3.4 0 0 1 0 6.5" />
    <path d="M17.6 15.1c1.7.6 2.8 1.9 2.8 3.9" />
  </svg>
);

const IconeTresPontos = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="5" cy="12" r="1.7" />
    <circle cx="12" cy="12" r="1.7" />
    <circle cx="19" cy="12" r="1.7" />
  </svg>
);

const IconeCheck = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3.7" y="3.7" width="16.6" height="16.6" rx="5.2" />
    <path d="m8.5 12.1 2.4 2.4 4.6-5" />
  </svg>
);

const IconeMais = () => (
  <svg viewBox="0 0 12 12" aria-hidden="true">
    <path d="M6 2v8M2 6h8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

export function Okrs({ objetivos = [], trimestreAtual, aoCriar, checkin, aoFazerCheckin }: OkrsProps) {
  // Sem escolha do usuário, o filtro abre no trimestre atual, como a
  // referência ("Q4 2026 · out – dez" no chip).
  const [trimestre, setTrimestre] = useState<string | null>(null);
  const trimestreEfetivo = trimestre ?? trimestreAtual ?? "todos";
  const [escopo, setEscopo] = useState<"empresa" | "time">("empresa");

  const trimestres = useMemo(() => {
    const vistos: string[] = [];
    for (const o of objetivos) if (!vistos.includes(o.trimestre)) vistos.push(o.trimestre);
    return vistos;
  }, [objetivos]);

  /**
   * O chip mostra o trimestre com o intervalo de meses, como a referência
   * ("Q4 2026 · out – dez"). Valor fora do formato `Qn AAAA` aparece como veio.
   */
  /** `Q4 2026` → `Q4 2026 · out – dez`, como o chip da referência. */
  function rotuloDoTrimestre(valor: string): string {
    const base = valor.trim();
    const periodo = formatarPeriodoDoTrimestre(base, undefined, { comAno: false });
    if (periodo === base || base.includes("·")) return base;
    return `${base} · ${periodo}`;
  }

  const visiveis = useMemo(() => {
    const porEscopo = escopo === "time" ? objetivos.filter((o) => o.escopo === "team") : objetivos.filter((o) => o.escopo !== "team");
    return trimestreEfetivo === "todos" ? porEscopo : porEscopo.filter((o) => o.trimestre === trimestreEfetivo);
  }, [objetivos, trimestreEfetivo, escopo]);

  const media = visiveis.length
    ? Math.round(visiveis.reduce((soma, o) => soma + o.progresso, 0) / visiveis.length)
    : 0;
  const emRisco = objetivos.filter((o) => o.estado === "risco").length;

  const totalResultados = visiveis.reduce((soma, o) => soma + (o.resultados?.length ?? 0), 0);

  const { show } = useToast();

  // O arquivo leva o recorte da tela: trimestre e escopo valem aqui também.
  function exportarOkrs() {
    if (!downloadConfiavel()) {
      show({ title: texto("exportar.indisponivel") });
      return;
    }
    const arquivo = exportarCsv(
      texto("okrs.titulo"),
      [
        { titulo: texto("okrs.coluna.objetivo"), valor: (o: ObjetivoOkr) => o.titulo },
        { titulo: texto("okrs.coluna.dono"), valor: (o: ObjetivoOkr) => o.dono },
        { titulo: texto("okrs.coluna.trimestre"), valor: (o: ObjetivoOkr) => o.trimestre },
        { titulo: texto("okrs.coluna.progresso"), valor: (o: ObjetivoOkr) => `${o.progresso}%` },
        { titulo: texto("okrs.coluna.estado"), valor: (o: ObjetivoOkr) => texto(CHAVE_ESTADO_OKR[o.estado]) },
      ],
      visiveis,
    );
    show({ title: texto("exportar.feito", undefined, { arquivo }) });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, padding: "0 22px 12px 21px" }}>
      <CabecalhoPagina
        titulo={texto("okrs.titulo")}
        subtitulo={
          trimestreAtual
            ? texto("okrs.trimestreAtual", undefined, { trimestre: formatarPeriodoDoTrimestre(trimestreAtual) })
            : texto("okrs.todos")
        }
        acoes={
          <>
            <Menu
              rotulo={texto("okrs.acoes")}
              itens={[
                { rotulo: texto("okrs.exportar"), onSelect: exportarOkrs },
                { rotulo: texto("okrs.historico"), onSelect: () => undefined },
              ]}
              gatilho={(props) => <IconButton {...props} rotulo={texto("okrs.acoes")} icone={<IconeTresPontos />} />}
            />
          </>
        }
      />

      <BarraFiltros
        filtros={
          <>
            {/* A referência tem um menu de escopo ("Toda a empresa"); a API
                passou a devolver o campo, então o filtro existe de verdade. */}
            {/* A referência tem dois menus na barra, nesta ordem: trimestre e
                escopo. O trimestre era uma fileira de botões. */}
            <Menu
              rotulo={texto("okrs.trimestre")}
              itens={[
                { rotulo: texto("okrs.filtro.todos"), selecionado: trimestreEfetivo === "todos", onSelect: () => setTrimestre("todos") },
                ...trimestres.map((t) => ({ rotulo: rotuloDoTrimestre(t), selecionado: trimestreEfetivo === t, onSelect: () => setTrimestre(t) })),
              ]}
              gatilho={(props) => (
                <PilulaFiltro {...props} icone={<IconeAlvo />}>
                  {trimestreEfetivo === "todos" ? texto("okrs.filtro.todos") : rotuloDoTrimestre(trimestreEfetivo)}
                </PilulaFiltro>
              )}
            />
            <Menu
              rotulo={texto("okrs.escopo")}
              itens={[
                { rotulo: texto("okrs.escopo.empresa"), selecionado: escopo === "empresa", onSelect: () => setEscopo("empresa") },
                { rotulo: texto("okrs.escopo.time"), selecionado: escopo === "time", onSelect: () => setEscopo("time") },
              ]}
              gatilho={(props) => (
                <PilulaFiltro {...props} icone={<IconeEmpresa />}>
                  {escopo === "empresa" ? texto("okrs.escopo.empresa") : texto("okrs.escopo.time")}
                </PilulaFiltro>
              )}
            />
          </>
        }
        acoes={
          <Button variante="primaria" icone={<IconeMais />} onClick={aoCriar}>
            {texto("okrs.novo")}
          </Button>
        }
      />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(215px, 1fr))", gap: 16 }}>
        <CartaoNumero titulo={texto("okrs.kpi.objetivos")} valor={String(visiveis.length)} forma="abertas" />
        <CartaoNumero titulo={texto("okrs.kpi.resultados")} valor={String(totalResultados)} forma="concluidas" />
        <CartaoNumero titulo={texto("okrs.kpi.media")} valor={`${media}%`} forma="projetos" />
        <CartaoNumero titulo={texto("okrs.kpi.risco")} valor={String(emRisco)} forma="horas" />
      </div>

      {visiveis.length === 0 ? (
        <CartaoPainel>
          <div style={{ padding: "20px 0", fontSize: 13, color: "var(--mb-text-3)" }}>{texto("okrs.vazio")}</div>
        </CartaoPainel>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 300px", gap: 16, alignItems: "start" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {visiveis.map((o) => (
              <CartaoPainel
                key={o.id}
                titulo={o.titulo}
                subtitulo={o.descricao}
                acoes={
                  <Badge
                    tom={o.estado === "risco" ? "warn" : o.estado === "concluido" ? "neutral" : "success"}
                    variante="tingida"
                    bolinha
                    tamanho="sm"
                  >
                    {`${o.progresso}%`}
                  </Badge>
                }
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 6 }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12.5, color: "var(--p-suave, var(--mb-text-2))" }}>
                    {o.dono && o.dono !== "—" ? <Avatar name={o.dono} size="xs" /> : null}
                    {o.dono && o.dono !== "—" ? o.dono : texto("okrs.semDono")}
                  </span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 10, fontSize: 12, color: "var(--mb-text-3)" }}>
                    {texto("okrs.resultadosChave", undefined, { n: o.resultados?.length ?? 0 })}
                  </span>
                </div>

                <BarraProgresso pct={o.progresso} altura={6} mt={10} cor={COR_ESTADO[o.estado]} />

                {o.resultados?.length ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 14 }}>
                    {o.resultados.map((r) => {
                      const pct = r.progresso ?? Math.min(100, Math.round((r.atual / Math.max(1, r.alvo)) * 100));
                      return (
                        <div key={r.id} style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 12.5 }}>
                            <span style={{ color: "var(--mb-text-2)", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              {r.rotulo}
                            </span>
                            <span style={{ fontVariantNumeric: "tabular-nums", color: "var(--mb-text-3)", whiteSpace: "nowrap" }}>{pct}%</span>
                          </div>
                          {/* Na referência a linha de apoio vem antes da barra. */}
                          <span style={{ fontSize: 11.5, color: "var(--mb-text-3)" }}>
                            {r.nota ?? texto("okrs.meta", undefined, { alvo: r.alvo, atual: r.atual })}
                          </span>
                          <BarraProgresso pct={pct} altura={4} mt={2} cor="var(--p-verde, var(--mb-accent))" />
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </CartaoPainel>
            ))}
          </div>

          {/* A coluna da direita empilha progresso e check-in: sem este contêiner
              o cartão de check-in virava a terceira célula do grid, numa linha
              nova abaixo dos objetivos. */}
          <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
          <CartaoPainel titulo={texto("okrs.progressoTrimestre")}>
            {/* A referência pinta as linhas ímpares (`.rl:nth-child(odd)`) e a
                linha de média, que fecha o bloco em negrito. */}
            <div style={{ display: "flex", flexDirection: "column", gap: 1, marginTop: 10 }}>
              {visiveis.map((o, indice) => (
                <div
                  key={o.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "7px 8px",
                    borderRadius: 6,
                    fontSize: 13.5,
                    background: indice % 2 === 0 ? "var(--mb-surface-2)" : "transparent",
                  }}
                >
                  <span style={{ color: "var(--mb-text-2)", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {o.titulo}
                  </span>
                  <span style={{ marginLeft: "auto", fontVariantNumeric: "tabular-nums", fontWeight: 500 }}>{o.progresso}%</span>
                </div>
              ))}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "7px 8px",
                  borderRadius: 6,
                  fontSize: 13.5,
                  fontWeight: 600,
                  background: "var(--mb-surface-2)",
                }}
              >
                <span>{texto("okrs.kpi.media")}</span>
                <span style={{ marginLeft: "auto", fontVariantNumeric: "tabular-nums" }}>{media}%</span>
              </div>
            </div>
          </CartaoPainel>

          {checkin ? (
            <CartaoPainel
              titulo={
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  {texto("okrs.checkin.titulo")}
                  <span style={{ fontSize: 12, fontWeight: 400, color: "var(--p-suave, var(--mb-text-3))" }}>{checkin.data}</span>
                </span>
              }
            >
              <p style={{ margin: "10px 0 12px", fontSize: 12.5, lineHeight: 1.5, color: "var(--mb-text-2)" }}>
                {texto("okrs.checkin.resumo", undefined, {
                  atualizados: checkin.atualizados,
                  total: checkin.total,
                  pendentes: checkin.pendentes.join(" e "),
                })}
              </p>
              <Button variante="primaria" icone={<IconeCheck />} onClick={aoFazerCheckin} style={{ width: "100%", justifyContent: "center" }}>
                {texto("okrs.checkin.fazer")}
              </Button>
            </CartaoPainel>
          ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
