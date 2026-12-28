import { useMemo, useState } from "react";
import { Button, Card, IconButton, Menu } from "@monitorboard/ui-kit";
import { texto, type ChaveSemVariaveis } from "./i18n";

/**
 * OKRs — a tela de metas refeita com os primitivos do kit.
 *
 * Antes: uma lista de cartões com barra em gradiente e a cor vindo de um campo
 * `colorClass` do banco. Agora: um cartão por objetivo, com o progresso como
 * número grande, a barra sóbria e os resultados-chave abaixo — que é o que
 * transforma uma meta em algo verificável.
 *
 * O modelo da API ainda não devolve resultados-chave (só título, descrição e
 * progresso). A tela já os recebe por prop, e a ligação com os dados entra na
 * issue #286.
 */

export type EstadoOkr = "andamento" | "risco" | "concluido";

export type ResultadoChave = {
  id: string;
  rotulo: string;
  atual: number;
  alvo: number;
};

export type ObjetivoOkr = {
  id: string;
  titulo: string;
  descricao: string;
  trimestre: string;
  dono: string;
  progresso: number;
  estado: EstadoOkr;
  resultados?: ResultadoChave[];
};

export type OkrsProps = {
  objetivos?: ObjetivoOkr[];
  trimestreAtual?: string;
  aoCriar?: () => void;
};

const OBJETIVOS_DEMO: ObjetivoOkr[] = [
  {
    id: "o1",
    titulo: "Entregar o app de campo em produção",
    descricao: "Primeira operação rodando no aplicativo, sem planilha paralela.",
    trimestre: "Q4 2026",
    dono: "Rafael Nunes",
    progresso: 72,
    estado: "andamento",
    resultados: [
      { id: "k1", rotulo: "Equipes usando o app por semana", atual: 6, alvo: 10 },
      { id: "k2", rotulo: "Sincronizações sem erro", atual: 94, alvo: 98 },
      { id: "k3", rotulo: "Equipes treinadas", atual: 3, alvo: 4 },
    ],
  },
  {
    id: "o2",
    titulo: "Fechar o ano com margem acima de 30%",
    descricao: "Receita crescente sem aumentar o time na mesma proporção.",
    trimestre: "Q4 2026",
    dono: "Marina Prado",
    progresso: 88,
    estado: "andamento",
    resultados: [
      { id: "k4", rotulo: "Margem do trimestre", atual: 36, alvo: 34 },
      { id: "k5", rotulo: "Contratos renovados", atual: 7, alvo: 8 },
    ],
  },
  {
    id: "o3",
    titulo: "Reduzir o tempo de resposta ao cliente",
    descricao: "Primeira resposta em até quatro horas úteis, em todos os canais.",
    trimestre: "Q4 2026",
    dono: "Bia Ferraz",
    progresso: 41,
    estado: "risco",
    resultados: [
      { id: "k6", rotulo: "Primeira resposta em 4 h", atual: 58, alvo: 90 },
      { id: "k7", rotulo: "Chamados respondidos no mesmo dia", atual: 78, alvo: 95 },
    ],
  },
  {
    id: "o4",
    titulo: "Publicar o novo painel de gestão",
    descricao: "Substituir as planilhas de acompanhamento pelo painel do produto.",
    trimestre: "Q1 2027",
    dono: "Lucas Campos",
    progresso: 100,
    estado: "concluido",
    resultados: [
      { id: "k8", rotulo: "Telas migradas", atual: 16, alvo: 16 },
      { id: "k9", rotulo: "Planilhas desativadas", atual: 5, alvo: 5 },
    ],
  },
];

const CHAVE_ESTADO: Record<EstadoOkr, ChaveSemVariaveis> = {
  andamento: "okrs.estado.andamento",
  risco: "okrs.estado.risco",
  concluido: "okrs.estado.concluido",
};

const COR_ESTADO: Record<EstadoOkr, string> = {
  andamento: "var(--mb-accent)",
  risco: "#b54708",
  concluido: "var(--mb-text-3)",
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

export function Okrs({ objetivos = OBJETIVOS_DEMO, trimestreAtual = "Q4 2026", aoCriar }: OkrsProps) {
  const [trimestre, setTrimestre] = useState<string>("todos");

  const trimestres = useMemo(() => {
    const vistos: string[] = [];
    for (const o of objetivos) if (!vistos.includes(o.trimestre)) vistos.push(o.trimestre);
    return vistos;
  }, [objetivos]);

  const visiveis = useMemo(
    () => (trimestre === "todos" ? objetivos : objetivos.filter((o) => o.trimestre === trimestre)),
    [objetivos, trimestre],
  );

  const media = visiveis.length
    ? Math.round(visiveis.reduce((soma, o) => soma + o.progresso, 0) / visiveis.length)
    : 0;
  const emRisco = objetivos.filter((o) => o.estado === "risco").length;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 600, letterSpacing: "-0.02em", margin: 0 }}>{texto("okrs.titulo")}</h1>
          <div style={{ marginTop: 4, fontSize: 13, color: "var(--mb-text-2)" }}>
            {texto("okrs.resumo", "pt", { n: visiveis.length, media, risco: emRisco })}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Button variante="primaria" icone={<IconeMais />} onClick={aoCriar}>
            {texto("okrs.novo")}
          </Button>
          <Menu
            rotulo={texto("okrs.acoes")}
            itens={[
              { rotulo: texto("okrs.exportar"), onSelect: () => undefined },
              { rotulo: texto("okrs.historico"), onSelect: () => undefined },
            ]}
            gatilho={(props) => <IconButton {...props} rotulo={texto("okrs.acoes")} icone={<IconeTresPontos />} />}
          />
        </div>
      </div>

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        <Button tamanho="sm" variante={trimestre === "todos" ? "primaria" : "secundaria"} onClick={() => setTrimestre("todos")}>
          {texto("okrs.filtro.todos")}
        </Button>
        {trimestres.map((t) => (
          <Button
            key={t}
            tamanho="sm"
            variante={trimestre === t ? "primaria" : "secundaria"}
            onClick={() => setTrimestre(t)}
          >
            {t}
            {t === trimestreAtual ? ` · ${texto("okrs.atual")}` : ""}
          </Button>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 16, alignItems: "start" }}>
        {visiveis.length === 0 ? (
          <div style={{ padding: "24px 0", fontSize: 13, color: "var(--mb-text-3)" }}>
            {texto("okrs.vazio")}
          </div>
        ) : null}
        {visiveis.map((o) => (
          <Card
            key={o.id}
            titulo={o.titulo}
            subtitulo={o.descricao}
            acoes={
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--mb-text-3)" }}>
                {o.trimestre}
              </span>
            }
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10 }}>
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    fontSize: 12.5,
                    color: "var(--mb-text-2)",
                  }}
                >
                  <span style={{ width: 6, height: 6, borderRadius: 999, background: COR_ESTADO[o.estado] }} aria-hidden="true" />
                  {texto(CHAVE_ESTADO[o.estado])} · {o.dono}
                </span>
                <span style={{ fontSize: 22, fontWeight: 600, letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums" }}>
                  {o.progresso}%
                </span>
              </div>

              <div style={{ height: 6, borderRadius: 999, background: "rgba(128,128,128,0.18)", overflow: "hidden" }}>
                <div
                  style={{
                    width: `${o.progresso}%`,
                    height: "100%",
                    borderRadius: 999,
                    background: COR_ESTADO[o.estado],
                  }}
                />
              </div>

              {o.resultados?.length ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 9, marginTop: 2 }}>
                  {o.resultados.map((r) => {
                    const pct = Math.min(100, Math.round((r.atual / Math.max(1, r.alvo)) * 100));
                    return (
                      <div key={r.id} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 12.5 }}>
                          <span style={{ color: "var(--mb-text-2)", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {r.rotulo}
                          </span>
                          <span style={{ fontVariantNumeric: "tabular-nums", color: "var(--mb-text-3)", whiteSpace: "nowrap" }}>
                            {r.atual}/{r.alvo}
                          </span>
                        </div>
                        <div style={{ height: 3, borderRadius: 999, background: "rgba(128,128,128,0.16)", overflow: "hidden" }}>
                          <div style={{ width: `${pct}%`, height: "100%", borderRadius: 999, background: "var(--mb-text-3)" }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
