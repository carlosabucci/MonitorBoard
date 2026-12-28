import { useMemo, useState } from "react";
import { Button, Card, IconButton, Menu, Table } from "@monitorboard/ui-kit";
import type { Coluna } from "@monitorboard/ui-kit";
import { texto, type ChaveSemVariaveis } from "./i18n";

/**
 * Gestão — a tela de convites refeita com os primitivos do kit.
 *
 * A tela antiga era "Gestão de Convites": cartões de estatística, uma fileira
 * de filtros que dizia "Filtrado ↑" em cada um, e uma lista de códigos. O que
 * ela fazia era simples e continua aqui: gerar código, ver quem entrou com
 * qual, revogar os ativos e limpar os expirados.
 *
 * Os dados vêm por prop; a ligação com a API de convites entra na #286.
 */

export type EstadoConvite = "ativo" | "usado" | "expirado";

export type Convite = {
  id: string;
  codigo: string;
  estado: EstadoConvite;
  criadoPor: string;
  nota: string;
  expiraEm: string;
  usadoPor: string | null;
};

export type GestaoProps = {
  convites?: Convite[];
  expiracaoPadraoHoras?: number;
  aoGerar?: () => void;
  aoRevogarAtivos?: () => void;
  aoLimparExpirados?: () => void;
};

const CONVITES_DEMO: Convite[] = [
  { id: "v1", codigo: "KQ7M-2481", estado: "ativo", criadoPor: "Ana Ribeiro", nota: "Designer contratada", expiraEm: "em 2 dias", usadoPor: null },
  { id: "v2", codigo: "RB3X-9057", estado: "ativo", criadoPor: "Bruno Costa", nota: "Engenheiro pleno", expiraEm: "em 6 dias", usadoPor: null },
  { id: "v3", codigo: "TX9D-1140", estado: "ativo", criadoPor: "Ana Ribeiro", nota: "", expiraEm: "em 7 dias", usadoPor: null },
  { id: "v4", codigo: "HN2P-6632", estado: "usado", criadoPor: "Ana Ribeiro", nota: "Analista de pessoas", expiraEm: "usado há 3 dias", usadoPor: "Carla Nogueira" },
  { id: "v5", codigo: "WM8L-3371", estado: "usado", criadoPor: "Bruno Costa", nota: "", expiraEm: "usado há 1 semana", usadoPor: "Lucas Prado" },
  { id: "v6", codigo: "PD4R-7729", estado: "expirado", criadoPor: "Ana Ribeiro", nota: "Convite antigo", expiraEm: "expirou há 2 dias", usadoPor: null },
];

const CHAVE_ESTADO: Record<EstadoConvite, ChaveSemVariaveis> = {
  ativo: "gestao.estado.ativo",
  usado: "gestao.estado.usado",
  expirado: "gestao.estado.expirado",
};

function corEstado(e: EstadoConvite): string {
  if (e === "ativo") return "var(--mb-accent)";
  if (e === "expirado") return "var(--mb-danger)";
  return "var(--mb-text-3)";
}

function IconeMais() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function IconeTresPontos() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="5" cy="12" r="1.6" />
      <circle cx="12" cy="12" r="1.6" />
      <circle cx="19" cy="12" r="1.6" />
    </svg>
  );
}

export function Gestao({
  convites = CONVITES_DEMO,
  expiracaoPadraoHoras = 48,
  aoGerar,
  aoRevogarAtivos,
  aoLimparExpirados,
}: GestaoProps) {
  const [estado, setEstado] = useState<EstadoConvite | "todos">("todos");

  const visiveis = useMemo(
    () => (estado === "todos" ? convites : convites.filter((c) => c.estado === estado)),
    [convites, estado],
  );

  const ativos = convites.filter((c) => c.estado === "ativo").length;
  const usados = convites.filter((c) => c.estado === "usado").length;
  const expirados = convites.filter((c) => c.estado === "expirado").length;

  const colunas: Coluna<Convite>[] = [
    {
      chave: "codigo",
      titulo: texto("gestao.coluna.codigo"),
      largura: "18%",
      render: (c) => (
        <span style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 12.5, letterSpacing: "0.02em" }}>
          {c.codigo}
        </span>
      ),
    },
    {
      chave: "estado",
      titulo: texto("gestao.coluna.estado"),
      largura: "14%",
      render: (c) => (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>
          <span style={{ width: 6, height: 6, borderRadius: 999, background: corEstado(c.estado), flex: "0 0 auto" }} aria-hidden="true" />
          {texto(CHAVE_ESTADO[c.estado])}
        </span>
      ),
    },
    {
      chave: "nota",
      titulo: texto("gestao.coluna.nota"),
      largura: "30%",
      render: (c) => (
        <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={{ color: c.nota ? "var(--mb-text)" : "var(--mb-text-3)" }}>{c.nota || "—"}</span>
          <span style={{ fontSize: 11.5, color: "var(--mb-text-3)" }}>
            {c.usadoPor ? texto("gestao.usadoPor", "pt", { nome: c.usadoPor }) : texto("gestao.criadoPor", "pt", { nome: c.criadoPor })}
          </span>
        </span>
      ),
    },
    {
      chave: "expiraEm",
      titulo: texto("gestao.coluna.expira"),
      alinhar: "direita",
      render: (c) => <span style={{ color: "var(--mb-text-2)", fontVariantNumeric: "tabular-nums" }}>{c.expiraEm}</span>,
    },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 600, letterSpacing: "-0.02em", margin: 0 }}>{texto("gestao.titulo")}</h1>
          <div style={{ marginTop: 4, fontSize: 13, color: "var(--mb-text-2)" }}>
            {texto("gestao.resumo", "pt", { a: ativos, u: usados, e: expirados })}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Button variante="primaria" icone={<IconeMais />} onClick={aoGerar ?? (() => undefined)}>
            {texto("gestao.novo")}
          </Button>
          <Menu
            rotulo={texto("gestao.acoes")}
            itens={[
              { rotulo: texto("gestao.revogar"), onSelect: aoRevogarAtivos ?? (() => undefined) },
              { rotulo: texto("gestao.limpar"), onSelect: aoLimparExpirados ?? (() => undefined) },
            ]}
            gatilho={(props) => <IconButton {...props} rotulo={texto("gestao.acoes")} icone={<IconeTresPontos />} />}
          />
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 16 }}>
        <Card variante="kpi" titulo={texto("gestao.kpi.ativos")} subtitulo={texto("gestao.kpi.ativosNota")}>
          <span style={{ fontSize: 26, fontWeight: 600, letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums" }}>{ativos}</span>
        </Card>
        <Card variante="kpi" titulo={texto("gestao.kpi.usados")} subtitulo={texto("gestao.kpi.usadosNota")}>
          <span style={{ fontSize: 26, fontWeight: 600, letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums" }}>{usados}</span>
        </Card>
        <Card variante="kpi" titulo={texto("gestao.kpi.expirados")} subtitulo={texto("gestao.kpi.expiradosNota")}>
          <span style={{ fontSize: 26, fontWeight: 600, letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums" }}>{expirados}</span>
        </Card>
        <Card variante="kpi" titulo={texto("gestao.kpi.validade")} subtitulo={texto("gestao.kpi.validadeNota")}>
          <span style={{ fontSize: 26, fontWeight: 600, letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums" }}>
            {expiracaoPadraoHoras}
            <span style={{ fontSize: 15, fontWeight: 400, color: "var(--mb-text-3)" }}> h</span>
          </span>
        </Card>
      </div>

      <div style={{ display: "flex", justifyContent: "flex-end", gap: 6, flexWrap: "wrap" }}>
        <Button tamanho="sm" variante={estado === "todos" ? "primaria" : "secundaria"} onClick={() => setEstado("todos")}>
          {texto("gestao.filtro.todos")}
        </Button>
        {(["ativo", "usado", "expirado"] as EstadoConvite[]).map((e) => (
          <Button key={e} tamanho="sm" variante={estado === e ? "primaria" : "secundaria"} onClick={() => setEstado(e)}>
            {texto(CHAVE_ESTADO[e])}
          </Button>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.6fr) minmax(0, 1fr)", gap: 16, alignItems: "start" }}>
        <Card titulo={texto("gestao.lista.titulo")} subtitulo={texto("gestao.lista.nota", "pt", { n: visiveis.length })}>
          {visiveis.length === 0 ? (
            <div style={{ padding: "24px 0", textAlign: "center", fontSize: 13, color: "var(--mb-text-3)" }}>
              {texto("gestao.vazio")}
            </div>
          ) : (
            <Table rotulo={texto("gestao.lista.titulo")} colunas={colunas} linhas={visiveis} chave={(c) => c.id} />
          )}
        </Card>

        <Card titulo={texto("gestao.como.titulo")} subtitulo={texto("gestao.como.nota")}>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {[1, 2, 3].map((n) => (
              <div key={n} style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                <span
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: 999,
                    background: "rgba(128,128,128,0.16)",
                    color: "var(--mb-text-2)",
                    fontSize: 11,
                    fontWeight: 600,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flex: "0 0 auto",
                  }}
                  aria-hidden="true"
                >
                  {n}
                </span>
                <span style={{ fontSize: 12.5, color: "var(--mb-text-2)", lineHeight: 1.5 }}>
                  {texto(`gestao.como.passo${n}` as ChaveSemVariaveis)}
                </span>
              </div>
            ))}
            <div style={{ paddingTop: 4, fontSize: 12, color: "var(--mb-text-3)", lineHeight: 1.5 }}>
              {texto("gestao.como.aviso")}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
