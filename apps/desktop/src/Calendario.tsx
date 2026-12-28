import { useMemo, useState } from "react";
import { Button, Card, IconButton, Menu } from "@monitorboard/ui-kit";
import { texto, type ChaveSemVariaveis } from "./i18n";

/**
 * Calendário — a tela de calendário refeita com os primitivos do kit.
 *
 * Antes: três visões empilhadas com cartões de vidro, cor solta por tipo e um
 * modal de evento com 14 campos. Agora: uma grade de mês limpa, o dia
 * selecionado ao lado com os eventos em ordem de hora, e as visões de semana e
 * agenda com a mesma linguagem.
 *
 * O calendário não conhece a API: recebe os eventos por prop. Quem busca é o
 * App, e é por isso que a tela abre sem login e sem servidor.
 */

export type TipoEvento = "reuniao" | "tarefa" | "prazo" | "evento";

export type EventoCalendario = {
  id: string;
  titulo: string;
  /** Data no formato AAAA-MM-DD. */
  data: string;
  hora?: string;
  tipo: TipoEvento;
  pessoas?: string[];
};

export type CalendarioProps = {
  /** Mês exibido, no formato AAAA-MM. */
  mes?: string;
  eventos?: EventoCalendario[];
  hoje?: string;
  aoCriar?: () => void;
};

const EVENTOS_DEMO: EventoCalendario[] = [
  { id: "e0a", titulo: "Planejamento da semana", data: "2026-12-01", hora: "09:00", tipo: "reuniao", pessoas: ["MP", "RN"] },
  { id: "e0b", titulo: "Revisão do site do cliente", data: "2026-12-02", hora: "14:00", tipo: "tarefa", pessoas: ["BF"] },
  { id: "e1", titulo: "Workshop de design", data: "2026-12-03", hora: "10:00", tipo: "evento", pessoas: ["MP", "BF"] },
  { id: "e0c", titulo: "Enviar proposta do Ipê", data: "2026-12-07", tipo: "prazo" },
  { id: "e0d", titulo: "Retrospectiva da sprint", data: "2026-12-10", hora: "16:00", tipo: "reuniao", pessoas: ["MP", "RN", "BF", "LC"] },
  { id: "e0e", titulo: "Revisar contrato do Norte", data: "2026-12-11", hora: "11:00", tipo: "tarefa", pessoas: ["RN"] },
  { id: "e2", titulo: "Reunião com Ipê Serviços", data: "2026-12-09", hora: "15:30", tipo: "reuniao", pessoas: ["MP", "RN"] },
  { id: "e3", titulo: "Almoço de fim de ano", data: "2026-12-16", hora: "12:30", tipo: "evento", pessoas: ["MP", "RN", "BF", "LC"] },
  { id: "e0f", titulo: "Fechar escopo da Aurora", data: "2026-12-18", hora: "15:00", tipo: "tarefa", pessoas: ["MP"] },
  { id: "e0g", titulo: "Reunião de planejamento", data: "2026-12-22", hora: "10:00", tipo: "reuniao", pessoas: ["MP", "RN"] },
  { id: "e4", titulo: "Revisar proposta da Aurora", data: "2026-12-28", hora: "09:00", tipo: "tarefa", pessoas: ["MP"] },
  { id: "e5", titulo: "Daily do time", data: "2026-12-28", hora: "09:30", tipo: "reuniao", pessoas: ["MP", "RN", "BF"] },
  { id: "e6", titulo: "Fechar contrato do Cais Digital", data: "2026-12-28", hora: "14:00", tipo: "tarefa", pessoas: ["RN"] },
  { id: "e7", titulo: "Onboarding da equipe de campo", data: "2026-12-29", hora: "10:00", tipo: "evento", pessoas: ["BF", "MP"] },
  { id: "e8", titulo: "Subir relatório de outubro", data: "2026-12-30", hora: "11:00", tipo: "tarefa", pessoas: ["MP"] },
  { id: "e9", titulo: "Reunião de sócios", data: "2026-12-30", hora: "16:00", tipo: "reuniao", pessoas: ["MP", "RN"] },
  { id: "e10", titulo: "Fechamento do mês", data: "2026-12-31", tipo: "prazo" },
  { id: "e11", titulo: "Retrospectiva do trimestre", data: "2027-01-02", hora: "10:00", tipo: "reuniao", pessoas: ["MP", "RN", "BF", "LC"] },
  { id: "e12", titulo: "Entrega do app de campo", data: "2027-01-05", tipo: "prazo" },
  { id: "e13", titulo: "Planejamento do ano", data: "2027-01-08", hora: "09:00", tipo: "evento", pessoas: ["MP", "RN"] },
  { id: "e14", titulo: "Revisão salarial", data: "2027-01-15", hora: "14:00", tipo: "reuniao", pessoas: ["MP"] },
  { id: "e15", titulo: "Kickoff Norte Engenharia", data: "2027-01-22", hora: "11:00", tipo: "evento", pessoas: ["RN", "LC"] },
];

// Cores do tema, não soltas: no escuro o ponto do evento sumiria no fundo.
const COR_TIPO: Record<TipoEvento, string> = {
  reuniao: "var(--mb-text-3)",
  tarefa: "var(--mb-accent)",
  prazo: "#b54708",
  evento: "var(--mb-text)",
};

const CHAVE_TIPO: Record<TipoEvento, ChaveSemVariaveis> = {
  reuniao: "calendario.tipo.reuniao",
  tarefa: "calendario.tipo.tarefa",
  prazo: "calendario.tipo.prazo",
  evento: "calendario.tipo.evento",
};

const MESES = [
  "calendario.mes.1",
  "calendario.mes.2",
  "calendario.mes.3",
  "calendario.mes.4",
  "calendario.mes.5",
  "calendario.mes.6",
  "calendario.mes.7",
  "calendario.mes.8",
  "calendario.mes.9",
  "calendario.mes.10",
  "calendario.mes.11",
  "calendario.mes.12",
] as const;

const DIAS = [
  "calendario.dia.seg",
  "calendario.dia.ter",
  "calendario.dia.qua",
  "calendario.dia.qui",
  "calendario.dia.sex",
  "calendario.dia.sab",
  "calendario.dia.dom",
] as const;

const DIAS_LONGOS = [
  "calendario.diaLongo.seg",
  "calendario.diaLongo.ter",
  "calendario.diaLongo.qua",
  "calendario.diaLongo.qui",
  "calendario.diaLongo.sex",
  "calendario.diaLongo.sab",
  "calendario.diaLongo.dom",
] as const;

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

/** AAAA-MM-DD a partir de uma data local, sem passar por UTC. */
const chaveDia = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Segunda-feira da semana que contém a data. */
const segundaDa = (d: Date) => {
  const copia = new Date(d);
  const diaSemana = (copia.getDay() + 6) % 7;
  copia.setDate(copia.getDate() - diaSemana);
  return copia;
};

const somarDias = (d: Date, n: number) => {
  const copia = new Date(d);
  copia.setDate(copia.getDate() + n);
  return copia;
};

type Visao = "mes" | "semana" | "agenda";

const CHAVE_VISAO: Record<Visao, ChaveSemVariaveis> = {
  mes: "calendario.visao.mes",
  semana: "calendario.visao.semana",
  agenda: "calendario.visao.agenda",
};

export function Calendario({
  mes = "2026-12",
  eventos = EVENTOS_DEMO,
  hoje = "2026-12-28",
  aoCriar,
}: CalendarioProps) {
  const [visao, setVisao] = useState<Visao>("mes");
  const [diaSelecionado, setDiaSelecionado] = useState(hoje);

  const porDia = useMemo(() => {
    const mapa = new Map<string, EventoCalendario[]>();
    for (const e of eventos) {
      const lista = mapa.get(e.data) ?? [];
      lista.push(e);
      mapa.set(e.data, lista);
    }
    for (const lista of mapa.values()) {
      lista.sort((a, b) => (a.hora ?? "99:99").localeCompare(b.hora ?? "99:99"));
    }
    return mapa;
  }, [eventos]);

  const primeiroDia = useMemo(() => new Date(`${mes}-01T12:00:00`), [mes]);
  const inicioGrade = useMemo(() => segundaDa(primeiroDia), [primeiroDia]);
  const diasDaGrade = useMemo(
    () => Array.from({ length: 42 }, (_, i) => somarDias(inicioGrade, i)),
    [inicioGrade],
  );

  const doDia = porDia.get(diaSelecionado) ?? [];
  const eventosDoMes = eventos.filter((e) => e.data.startsWith(mes));
  const semanaSelecionada = useMemo(() => {
    const inicio = segundaDa(new Date(`${diaSelecionado}T12:00:00`));
    return Array.from({ length: 7 }, (_, i) => somarDias(inicio, i));
  }, [diaSelecionado]);

  const agenda = useMemo(
    () => [...eventos].sort((a, b) => (a.data + (a.hora ?? "")).localeCompare(b.data + (b.hora ?? ""))).slice(0, 12),
    [eventos],
  );

  const rotuloDia = (d: Date) => {
    const indice = (d.getDay() + 6) % 7;
    return texto(DIAS_LONGOS[indice] as ChaveSemVariaveis);
  };

  const rotuloMes = texto(MESES[primeiroDia.getMonth()] as ChaveSemVariaveis);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 600, letterSpacing: "-0.02em", margin: 0 }}>
            {texto("calendario.titulo")}
          </h1>
          <div style={{ marginTop: 4, fontSize: 13, color: "var(--mb-text-2)" }}>
            {texto("calendario.resumo", "pt", { mes: rotuloMes, n: eventosDoMes.length })}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Button variante="primaria" icone={<IconeMais />} onClick={aoCriar}>
            {texto("calendario.novoEvento")}
          </Button>
          <Menu
            rotulo={texto("calendario.acoes")}
            itens={[
              { rotulo: texto("calendario.exportar"), onSelect: () => undefined },
              { rotulo: texto("calendario.assinar"), onSelect: () => undefined },
            ]}
            gatilho={(props) => <IconButton {...props} rotulo={texto("calendario.acoes")} icone={<IconeTresPontos />} />}
          />
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: 6 }}>
          {(["mes", "semana", "agenda"] as Visao[]).map((v) => (
            <Button key={v} tamanho="sm" variante={visao === v ? "primaria" : "secundaria"} onClick={() => setVisao(v)}>
              {texto(CHAVE_VISAO[v])}
            </Button>
          ))}
        </div>
        <div style={{ fontSize: 13, color: "var(--mb-text-2)", fontWeight: 500 }}>{rotuloMes} 2026</div>
      </div>

      {visao === "mes" ? (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 320px", gap: 16, alignItems: "start" }}>
          <Card>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 1 }}>
              {DIAS.map((d) => (
                <div
                  key={d}
                  style={{
                    padding: "0 0 8px",
                    fontSize: 11,
                    fontWeight: 600,
                    letterSpacing: "0.05em",
                    textTransform: "uppercase",
                    color: "var(--mb-text-3)",
                  }}
                >
                  {texto(d as ChaveSemVariaveis)}
                </div>
              ))}

              {diasDaGrade.map((d) => {
                const chave = chaveDia(d);
                const doMes = chave.startsWith(mes);
                const ehHoje = chave === hoje;
                const selecionado = chave === diaSelecionado;
                const lista = porDia.get(chave) ?? [];

                return (
                  <div
                    key={chave}
                    onClick={() => setDiaSelecionado(chave)}
                    style={{
                      minHeight: 82,
                      padding: "6px 7px",
                      borderRadius: 8,
                      border: "1px solid var(--mb-border)",
                      background: selecionado ? "var(--mb-surface-2)" : "transparent",
                      cursor: "pointer",
                      display: "flex",
                      flexDirection: "column",
                      gap: 4,
                      overflow: "hidden",
                      opacity: doMes ? 1 : 0.45,
                    }}
                  >
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: ehHoje ? 600 : 500,
                        color: ehHoje ? "#fff" : "var(--mb-text-2)",
                        background: ehHoje ? "var(--mb-accent)" : "transparent",
                        width: 20,
                        height: 20,
                        borderRadius: 999,
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      {d.getDate()}
                    </span>

                    {lista.slice(0, 2).map((e) => (
                      <span
                        key={e.id}
                        title={e.hora ? `${e.hora} ${e.titulo}` : e.titulo}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 5,
                          minWidth: 0,
                          fontSize: 11.5,
                          color: "var(--mb-text)",
                          lineHeight: 1.25,
                        }}
                      >
                        <span
                          style={{ width: 5, height: 5, borderRadius: 999, background: COR_TIPO[e.tipo], flex: "0 0 auto" }}
                          aria-hidden="true"
                        />
                        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {e.titulo}
                        </span>
                      </span>
                    ))}
                    {lista.length > 2 ? (
                      <span style={{ fontSize: 11, color: "var(--mb-text-3)" }}>
                        {texto("calendario.maisEventos", "pt", { n: lista.length - 2 })}
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </Card>

          <Card
            titulo={rotuloDia(new Date(`${diaSelecionado}T12:00:00`))}
            subtitulo={texto("calendario.diaNota", "pt", { n: doDia.length })}
          >
            {doDia.length === 0 ? (
              <div style={{ padding: "18px 0", textAlign: "center", fontSize: 13, color: "var(--mb-text-3)" }}>
                {texto("calendario.diaVazio")}
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {doDia.map((e) => (
                  <div key={e.id} style={{ display: "flex", gap: 10 }}>
                    <div style={{ fontSize: 12, color: "var(--mb-text-3)", width: 40, flex: "0 0 auto", paddingTop: 1 }}>
                      {e.hora ?? "—"}
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
                      <span style={{ fontSize: 13, fontWeight: 500, lineHeight: 1.3 }}>{e.titulo}</span>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--mb-text-3)" }}>
                        <span
                          style={{ width: 6, height: 6, borderRadius: 999, background: COR_TIPO[e.tipo] }}
                          aria-hidden="true"
                        />
                        {texto(CHAVE_TIPO[e.tipo])}
                        {e.pessoas?.length ? ` · ${e.pessoas.join(", ")}` : ""}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      ) : null}

      {visao === "semana" ? (
        <Card titulo={texto("calendario.visao.semana")} subtitulo={texto("calendario.semanaNota")}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 8 }}>
            {semanaSelecionada.map((d) => {
              const chave = chaveDia(d);
              const lista = porDia.get(chave) ?? [];
              const ehHoje = chave === hoje;
              return (
                <div key={chave} style={{ display: "flex", flexDirection: "column", gap: 6, minHeight: 180 }}>
                  <div
                    style={{
                      fontSize: 11,
                      fontWeight: 600,
                      textTransform: "uppercase",
                      letterSpacing: "0.05em",
                      color: ehHoje ? "var(--mb-accent)" : "var(--mb-text-3)",
                      paddingBottom: 4,
                      borderBottom: "1px solid var(--mb-border)",
                    }}
                  >
                    {texto(DIAS[(d.getDay() + 6) % 7] as ChaveSemVariaveis)} {d.getDate()}
                  </div>
                  {lista.length === 0 ? (
                    <span style={{ fontSize: 11.5, color: "var(--mb-text-3)" }}>—</span>
                  ) : (
                    lista.map((e) => (
                      <div
                        key={e.id}
                        style={{
                          borderLeft: `2px solid ${COR_TIPO[e.tipo]}`,
                          paddingLeft: 6,
                          fontSize: 11.5,
                          lineHeight: 1.3,
                        }}
                      >
                        <div style={{ color: "var(--mb-text-3)", fontSize: 11 }}>{e.hora ?? "—"}</div>
                        <div>{e.titulo}</div>
                      </div>
                    ))
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      ) : null}

      {visao === "agenda" ? (
        <Card titulo={texto("calendario.visao.agenda")} subtitulo={texto("calendario.agendaNota")}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            {agenda.map((e) => (
              <div
                key={e.id}
                style={{
                  display: "grid",
                  gridTemplateColumns: "96px 1fr auto",
                  alignItems: "center",
                  gap: 12,
                  padding: "10px 0",
                  borderBottom: "1px solid var(--mb-border)",
                }}
              >
                <span style={{ fontSize: 12.5, color: "var(--mb-text-2)", fontVariantNumeric: "tabular-nums" }}>
                  {e.data.slice(8)}/{e.data.slice(5, 7)} · {e.hora ?? "—"}
                </span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13.5, fontWeight: 500 }}>
                  <span
                    style={{ width: 6, height: 6, borderRadius: 999, background: COR_TIPO[e.tipo], flex: "0 0 auto" }}
                    aria-hidden="true"
                  />
                  {e.titulo}
                </span>
                <span style={{ fontSize: 12, color: "var(--mb-text-3)" }}>{texto(CHAVE_TIPO[e.tipo])}</span>
              </div>
            ))}
          </div>
        </Card>
      ) : null}
    </div>
  );
}
