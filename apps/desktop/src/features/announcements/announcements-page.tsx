import { useMemo, useState } from "react";
import { Avatar, Badge, BarraFiltros, Button, CabecalhoFaixa, CartaoPainel, IconButton, Menu } from "@monitorboard/ui-kit";
import { texto, type ChaveSemVariaveis } from "../../i18n";

/**
 * Comunicados — a tela que antes era um cartão "em breve".
 *
 * A tela antiga só dizia "Comunicados em desenvolvimento": um ícone, um selo
 * "em breve" e nada mais. O modelo da API já existia (título, corpo, autor,
 * data, fixado, etiqueta), então a tela passa a existir de verdade: o que foi
 * publicado, o que ainda é rascunho, quanto cada comunicado foi lido e quem
 * ainda não leu.
 *
 * Os dados vêm por prop; a ligação com `fetchAnnouncements` entra na #286.
 */

export type EstadoComunicado = "publicado" | "agendado" | "rascunho";

export type Comunicado = {
  id: string;
  titulo: string;
  autor: string;
  area: string;
  etiqueta: string;
  estado: EstadoComunicado;
  quando: string;
  leitura: number;
  fixado: boolean;
};

export type EtiquetaUso = {
  id: string;
  etiqueta: string;
  comunicados: number;
};

export type LeituraArea = {
  id: string;
  area: string;
  pessoas: number;
  lidos: number;
};

export type ComunicadosProps = {
  comunicados?: Comunicado[];
  leituraPorArea?: LeituraArea[];
  etiquetas?: EtiquetaUso[];
  leituraMedia?: number;
  aoCriar?: () => void;
};

const CHAVE_ESTADO: Record<EstadoComunicado, ChaveSemVariaveis> = {
  publicado: "comunicados.estado.publicado",
  agendado: "comunicados.estado.agendado",
  rascunho: "comunicados.estado.rascunho",
};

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

export function AnnouncementsPage({
  comunicados = [],
  leituraMedia = 0,
  aoCriar,
}: ComunicadosProps) {
  const [estado, setEstado] = useState<EstadoComunicado | "todos">("todos");

  const visiveis = useMemo(
    () => (estado === "todos" ? comunicados : comunicados.filter((c) => c.estado === estado)),
    [comunicados, estado],
  );

  const publicados = comunicados.filter((c) => c.estado === "publicado").length;
  const rascunhos = comunicados.filter((c) => c.estado === "rascunho").length;
  const agendados = comunicados.filter((c) => c.estado === "agendado").length;
  const pendentes = comunicados.filter((c) => c.estado !== "publicado");
  // Leitura média só existe quando algum comunicado tem o dado; sem isso, o
  // cartão mostra "—" em vez de um 0 que parece leitura nenhuma.
  const comLeitura = comunicados.filter((c) => c.estado === "publicado" && c.leitura >= 0);
  const media = leituraMedia > 0
    ? leituraMedia
    : comLeitura.length > 0
      ? Math.round(comLeitura.reduce((soma, c) => soma + c.leitura, 0) / comLeitura.length)
      : null;

  const pilulas: { valor: EstadoComunicado | "todos"; chave: ChaveSemVariaveis }[] = [
    { valor: "todos", chave: "comunicados.filtro.todos" },
    { valor: "publicado", chave: "comunicados.estado.publicado" },
    { valor: "agendado", chave: "comunicados.estado.agendado" },
    { valor: "rascunho", chave: "comunicados.estado.rascunho" },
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
        titulo={texto("comunicados.titulo")}
        meta={texto("comunicados.resumoPublicados", undefined, { p: publicados, a: agendados })}
        acoes={
          <>
            <Button variante="primaria" icone={<IconeMais />} onClick={aoCriar}>
              {texto("comunicados.novo")}
            </Button>
            <Menu
              rotulo={texto("comunicados.acoes")}
              itens={[
                { rotulo: texto("comunicados.exportar"), onSelect: () => undefined },
                { rotulo: texto("comunicados.modelos"), onSelect: () => undefined },
              ]}
              gatilho={(props) => <IconButton {...props} rotulo={texto("comunicados.acoes")} icone={<IconeTresPontos />} />}
            />
          </>
        }
      />

      <BarraFiltros
        filtros={pilulas.map((p) => (
          <Button key={p.valor} tamanho="sm" variante={estado === p.valor ? "primaria" : "secundaria"} onClick={() => setEstado(p.valor)}>
            {texto(p.chave)}
          </Button>
        ))}
      />

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 280px", gap: 16, alignItems: "start" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {visiveis.length === 0 ? (
            <CartaoPainel>
              <div style={{ padding: "20px 0", fontSize: 13, color: "var(--mb-text-3)" }}>{texto("comunicados.vazio")}</div>
            </CartaoPainel>
          ) : (
            visiveis.map((c) => (
              <CartaoPainel key={c.id}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <Avatar name={c.autor} size="sm" />
                  <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                    <span style={{ fontSize: 13, fontWeight: 600 }}>{c.titulo}</span>
                    <span style={{ fontSize: 11.5, color: "var(--mb-text-3)" }}>
                      {c.autor} · {c.quando}
                    </span>
                  </div>
                  <span style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 8 }}>
                    {c.fixado ? (
                      <span style={{ width: 5, height: 5, borderRadius: 999, background: "var(--mb-accent)" }} aria-label={texto("comunicados.fixado")} />
                    ) : null}
                    <Badge
                      tom={c.estado === "publicado" ? "success" : c.estado === "agendado" ? "warn" : "neutral"}
                      bolinha
                      tamanho="sm"
                    >
                      {texto(CHAVE_ESTADO[c.estado])}
                    </Badge>
                  </span>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 10, fontSize: 11.5, color: "var(--mb-text-3)" }}>
                  {c.area && c.area !== "—" ? <span>{c.area}</span> : null}
                  {c.etiqueta ? <span>{c.etiqueta}</span> : null}
                  {c.estado === "publicado" && c.leitura >= 0 ? (
                    <span style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 4 }}>
                      {texto("comunicados.leituraPct", undefined, { n: c.leitura })}
                    </span>
                  ) : null}
                </div>
              </CartaoPainel>
            ))
          )}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <CartaoPainel titulo={texto("comunicados.pendentes.titulo")} meta={texto("comunicados.pendentes.nota", undefined, { n: pendentes.length })}>
            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 10 }}>
              {pendentes.length === 0 ? (
                <span style={{ fontSize: 12.5, color: "var(--mb-text-2)" }}>{texto("comunicados.vazio")}</span>
              ) : (
                pendentes.map((c) => (
                  <div key={c.id} style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 12.5 }}>
                    <span style={{ color: "var(--mb-text-2)", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {c.titulo}
                    </span>
                    <span style={{ color: "var(--mb-text-3)", whiteSpace: "nowrap" }}>
                      {c.estado === "agendado" ? `${texto("comunicados.estado.agendado")} ${c.quando}` : texto("comunicados.estado.rascunho")}
                    </span>
                  </div>
                ))
              )}
            </div>
          </CartaoPainel>

          <CartaoPainel titulo={texto("comunicados.leitura.resumo")}>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10, fontSize: 12.5 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                <span style={{ color: "var(--mb-text-2)" }}>{texto("comunicados.kpi.publicados")}</span>
                <span style={{ fontVariantNumeric: "tabular-nums" }}>{publicados}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                <span style={{ color: "var(--mb-text-2)" }}>{texto("comunicados.kpi.leitura")}</span>
                <span style={{ fontVariantNumeric: "tabular-nums" }}>{media === null ? "—" : `${media}%`}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                <span style={{ color: "var(--mb-text-2)" }}>{texto("comunicados.kpi.rascunhos")}</span>
                <span style={{ fontVariantNumeric: "tabular-nums" }}>{rascunhos}</span>
              </div>
            </div>
          </CartaoPainel>
        </div>
      </div>
    </div>
  );
}
