import { useMemo, useState } from "react";
import { BarraFiltros, Button, CabecalhoFaixa, CartaoNumero, CartaoPainel, IconButton, Menu, Table } from "@monitorboard/ui-kit";
import type { Coluna } from "@monitorboard/ui-kit";
import { texto, type ChaveSemVariaveis } from "./i18n";

/**
 * Feedback — a tela de bugs e sugestões refeita com os primitivos do kit.
 *
 * A tela antiga tinha duas abas (bugs, sugestões), uma lista de cartões e dois
 * modais: um para enviar o relato e outro para decidir quem enxerga o módulo.
 * A lógica continua igual; o que muda é que tipo vira filtro, o relato novo sai
 * do modal para o botão do topo, e o acesso fica visível num cartão em vez de
 * escondido atrás de um botão.
 *
 * Os dados vêm por prop; a ligação com a API entra na #286.
 */

export type TipoRelato = "bug" | "sugestao";
export type EstadoRelato = "aberto" | "analise" | "resolvido";
export type Prioridade = "alta" | "media" | "baixa";

export type Relato = {
  id: string;
  titulo: string;
  tipo: TipoRelato;
  estado: EstadoRelato;
  prioridade: Prioridade;
  autor: string;
  quando: string;
};

export type AcessoFeedback = {
  id: string;
  nome: string;
  temAcesso: boolean;
};

export type FeedbackProps = {
  relatos?: Relato[];
  acessos?: AcessoFeedback[];
  resolvidosNoMes?: number;
  aoNovoRelato?: () => void;
  aoGerenciarAcesso?: () => void;
};





const CHAVE_TIPO: Record<TipoRelato, ChaveSemVariaveis> = {
  bug: "feedback.tipo.bug",
  sugestao: "feedback.tipo.sugestao",
};

const CHAVE_ESTADO: Record<EstadoRelato, ChaveSemVariaveis> = {
  aberto: "feedback.estado.aberto",
  analise: "feedback.estado.analise",
  resolvido: "feedback.estado.resolvido",
};

const CHAVE_PRIORIDADE: Record<Prioridade, ChaveSemVariaveis> = {
  alta: "feedback.prioridade.alta",
  media: "feedback.prioridade.media",
  baixa: "feedback.prioridade.baixa",
};

function corEstado(e: EstadoRelato): string {
  if (e === "aberto") return "var(--mb-danger)";
  if (e === "analise") return "var(--mb-accent)";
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

export function Feedback({
  relatos = [],
  acessos = [],
  resolvidosNoMes = 0,
  aoNovoRelato,
  aoGerenciarAcesso,
}: FeedbackProps) {
  const [tipo, setTipo] = useState<TipoRelato | "todos">("todos");
  const [aba, setAba] = useState<"abertos" | "todos" | "resolvidos">("abertos");

  const visiveis = useMemo(() => {
    return relatos
      .filter((r) => (tipo === "todos" ? true : r.tipo === tipo))
      .filter((r) => {
        if (aba === "abertos") return r.estado !== "resolvido";
        if (aba === "resolvidos") return r.estado === "resolvido";
        return true;
      });
  }, [relatos, tipo, aba]);

  const bugs = relatos.filter((r) => r.tipo === "bug").length;
  const sugestoes = relatos.filter((r) => r.tipo === "sugestao").length;
  const abertos = relatos.filter((r) => r.estado !== "resolvido").length;

  const colunas: Coluna<Relato>[] = [
    {
      chave: "titulo",
      titulo: texto("feedback.coluna.relato"),
      largura: "44%",
      render: (r) => (
        <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={{ fontWeight: 500 }}>{r.titulo}</span>
          <span style={{ fontSize: 11.5, color: "var(--mb-text-3)" }}>
            {texto(CHAVE_TIPO[r.tipo])} · {r.autor} · {r.quando}
          </span>
        </span>
      ),
    },
    {
      chave: "prioridade",
      titulo: texto("feedback.coluna.prioridade"),
      largura: "16%",
      render: (r) => (
        <span style={{ fontSize: 12.5, color: r.prioridade === "alta" ? "var(--mb-text)" : "var(--mb-text-2)" }}>
          {texto(CHAVE_PRIORIDADE[r.prioridade])}
        </span>
      ),
    },
    {
      chave: "estado",
      titulo: texto("feedback.coluna.estado"),
      render: (r) => (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>
          <span style={{ width: 6, height: 6, borderRadius: 999, background: corEstado(r.estado), flex: "0 0 auto" }} aria-hidden="true" />
          {texto(CHAVE_ESTADO[r.estado])}
        </span>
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
        titulo={texto("feedback.titulo")}
        meta={texto("feedback.resumoMes", undefined, { abertos, resolvidos: resolvidosNoMes })}
        acoes={
          <>
            <Button variante="primaria" icone={<IconeMais />} onClick={aoNovoRelato ?? (() => undefined)}>
              {texto("feedback.novoItem")}
            </Button>
            <Menu
              rotulo={texto("feedback.acoes")}
              itens={[
                { rotulo: texto("feedback.acesso"), onSelect: aoGerenciarAcesso ?? (() => undefined) },
                { rotulo: texto("feedback.exportar"), onSelect: () => undefined },
              ]}
              gatilho={(props) => <IconButton {...props} rotulo={texto("feedback.acoes")} icone={<IconeTresPontos />} />}
            />
          </>
        }
      />

      <BarraFiltros
        filtros={
          <>
            {([
              { valor: "abertos" as const, chave: "feedback.aba.abertos" as ChaveSemVariaveis },
              { valor: "todos" as const, chave: "feedback.filtro.todos" as ChaveSemVariaveis },
              { valor: "resolvidos" as const, chave: "feedback.aba.resolvidos" as ChaveSemVariaveis },
            ]).map((a) => (
              <Button key={a.valor} tamanho="sm" variante={aba === a.valor ? "primaria" : "secundaria"} onClick={() => setAba(a.valor)}>
                {texto(a.chave)}
              </Button>
            ))}
            <span style={{ width: 1, height: 20, background: "var(--mb-border)", margin: "0 4px" }} aria-hidden="true" />
            {(["bug", "sugestao"] as TipoRelato[]).map((t) => (
              <Button key={t} tamanho="sm" variante={tipo === t ? "primaria" : "secundaria"} onClick={() => setTipo(tipo === t ? "todos" : t)}>
                {texto(CHAVE_TIPO[t])}
              </Button>
            ))}
          </>
        }
      />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(215px, 1fr))", gap: 16 }}>
        <CartaoNumero titulo={texto("feedback.kpi.abertos")} valor={String(abertos)} variacao="sem-faisca" />
        <CartaoNumero titulo={texto("feedback.kpi.resolvidos")} valor={String(resolvidosNoMes)} variacao="sem-faisca" />
        <CartaoNumero titulo={texto("feedback.kpi.resposta")} valor="—" nota={texto("feedback.indisponivel")} variacao="sem-faisca" />
        <CartaoNumero titulo={texto("feedback.kpi.votos")} valor="—" nota={texto("feedback.indisponivel")} variacao="sem-faisca" />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 300px", gap: 16, alignItems: "start" }}>
        <CartaoPainel titulo={texto("feedback.lista.titulo")} meta={texto("feedback.lista.nota", undefined, { n: visiveis.length })}>
          <div style={{ marginTop: 8 }}>
            {visiveis.length === 0 ? (
              <div style={{ padding: "24px 0", textAlign: "center", fontSize: 13, color: "var(--mb-text-3)" }}>
                {texto("feedback.vazio")}
              </div>
            ) : (
              <Table rotulo={texto("feedback.lista.titulo")} colunas={colunas} linhas={visiveis} chave={(r) => r.id} alturaLinha={40} />
            )}
          </div>
        </CartaoPainel>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <CartaoPainel titulo={texto("feedback.tipo.titulo")}>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10, fontSize: 12.5 }}>
              {[
                { rotulo: texto("feedback.tipo.bug"), valor: bugs },
                { rotulo: texto("feedback.tipo.sugestao"), valor: sugestoes },
              ].map((linha) => (
                <div key={linha.rotulo} style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <span style={{ color: "var(--mb-text-2)" }}>{linha.rotulo}</span>
                  <span style={{ fontVariantNumeric: "tabular-nums" }}>{linha.valor}</span>
                </div>
              ))}
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, paddingTop: 8, borderTop: "1px solid var(--mb-border)", fontWeight: 600 }}>
                <span>{texto("feedback.tipo.total")}</span>
                <span style={{ fontVariantNumeric: "tabular-nums" }}>{relatos.length}</span>
              </div>
            </div>
          </CartaoPainel>

          <CartaoPainel titulo={texto("feedback.acesso.titulo")} meta={texto("feedback.acesso.nota")}>
            <div style={{ display: "flex", flexDirection: "column", marginTop: 6 }}>
              {acessos.map((a, i) => (
                <div
                  key={a.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    padding: "9px 0",
                    borderTop: i === 0 ? "none" : "1px solid var(--mb-border)",
                    fontSize: 12.5,
                  }}
                >
                  <span>{a.nome}</span>
                  <span style={{ color: a.temAcesso ? "var(--mb-text-2)" : "var(--mb-text-3)" }}>
                    {a.temAcesso ? texto("feedback.acesso.tem") : texto("feedback.acesso.sem")}
                  </span>
                </div>
              ))}
            </div>
            <div style={{ paddingTop: 10 }}>
              <Button tamanho="sm" variante="secundaria" onClick={aoGerenciarAcesso ?? (() => undefined)}>
                {texto("feedback.acesso.gerenciar")}
              </Button>
            </div>
          </CartaoPainel>
        </div>
      </div>
    </div>
  );
}
