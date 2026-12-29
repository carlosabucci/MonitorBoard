import { useMemo, useState } from "react";
import { BarraFiltros, Button, CabecalhoFaixa, CartaoPainel, IconButton, Menu } from "@monitorboard/ui-kit";
import { texto, type ChaveSemVariaveis } from "../../i18n";

/**
 * Notificações — a tela refeita com os primitivos do kit.
 *
 * Antes: seis abas, cartões com ícone colorido por tipo e um painel de
 * estatísticas no topo que repetia a contagem das próprias abas. Agora: os
 * mesmos filtros em pílulas, a lista agrupada por dia, e as preferências por
 * tipo numa segunda visão.
 *
 * Recebe as notificações por prop; quem busca é o App.
 */

export type TipoNotificacao = "sistema" | "equipe" | "tarefa";

export type Notificacao = {
  id: string;
  tipo: TipoNotificacao;
  titulo: string;
  corpo: string;
  quando: string;
  /** Hoje, ontem ou a data, como o agrupamento mostra. */
  grupo: string;
  lida?: boolean;
};

export type NotificacoesProps = {
  notificacoes?: Notificacao[];
  aoMarcarTodas?: () => void;
};



const CHAVE_TIPO: Record<TipoNotificacao, ChaveSemVariaveis> = {
  sistema: "notificacoes.tipo.sistema",
  equipe: "notificacoes.tipo.equipe",
  tarefa: "notificacoes.tipo.tarefa",
};

const COR_TIPO: Record<TipoNotificacao, string> = {
  sistema: "var(--mb-text-3)",
  equipe: "var(--mb-accent)",
  tarefa: "#b54708",
};

type Filtro = "todas" | "novas" | "sistema" | "equipe" | "tarefa" | "lidas";

const CHAVE_FILTRO: Record<Filtro, ChaveSemVariaveis> = {
  todas: "notificacoes.filtro.todas",
  novas: "notificacoes.filtro.novas",
  sistema: "notificacoes.filtro.sistema",
  equipe: "notificacoes.filtro.equipe",
  tarefa: "notificacoes.filtro.tarefa",
  lidas: "notificacoes.filtro.lidas",
};

const FILTROS: Filtro[] = ["todas", "novas", "sistema", "equipe", "tarefa", "lidas"];

const IconeTresPontos = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="5" cy="12" r="1.7" />
    <circle cx="12" cy="12" r="1.7" />
    <circle cx="19" cy="12" r="1.7" />
  </svg>
);

export function NotificationsPage({ notificacoes = [], aoMarcarTodas }: NotificacoesProps) {
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [lidasLocal, setLidasLocal] = useState<Set<string>>(
    () => new Set(notificacoes.filter((n) => n.lida).map((n) => n.id)),
  );
  const [removidas, setRemovidas] = useState<Set<string>>(new Set());
  const [configurando, setConfigurando] = useState(false);
  const [prefs, setPrefs] = useState<Record<TipoNotificacao, boolean>>({
    sistema: true,
    equipe: true,
    tarefa: true,
  });

  const visiveis = useMemo(() => {
    return notificacoes
      .filter((n) => !removidas.has(n.id))
      .filter((n) => {
        const lida = lidasLocal.has(n.id);
        if (filtro === "todas") return true;
        if (filtro === "novas") return !lida;
        if (filtro === "lidas") return lida;
        return n.tipo === filtro;
      });
  }, [notificacoes, removidas, lidasLocal, filtro]);

  const grupos = useMemo(() => {
    const ordem: string[] = [];
    const mapa = new Map<string, Notificacao[]>();
    for (const n of visiveis) {
      if (!mapa.has(n.grupo)) {
        mapa.set(n.grupo, []);
        ordem.push(n.grupo);
      }
      mapa.get(n.grupo)!.push(n);
    }
    return ordem.map((g) => ({ grupo: g, itens: mapa.get(g)! }));
  }, [visiveis]);

  const naoLidas = notificacoes.filter((n) => !removidas.has(n.id) && !lidasLocal.has(n.id)).length;

  const marcar = (id: string) => {
    setLidasLocal((atual) => {
      const proximo = new Set(atual);
      if (proximo.has(id)) proximo.delete(id);
      else proximo.add(id);
      return proximo;
    });
  };

  const porTipo = (t: TipoNotificacao) => notificacoes.filter((n) => !removidas.has(n.id) && n.tipo === t).length;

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
        titulo={texto("notificacoes.titulo")}
        meta={texto("notificacoes.resumo", undefined, { naoLidas })}
        acoes={
          <>
            <Button
              variante="primaria"
              onClick={() => {
                setLidasLocal(new Set(notificacoes.map((n) => n.id)));
                aoMarcarTodas?.();
              }}
            >
              {texto("notificacoes.marcarTodas")}
            </Button>
            <Menu
              rotulo={texto("notificacoes.acoes")}
              itens={[
                { rotulo: texto("notificacoes.limparLidas"), onSelect: () => undefined },
                { rotulo: texto("notificacoes.configurar"), onSelect: () => setConfigurando(true) },
              ]}
              gatilho={(props) => <IconButton {...props} rotulo={texto("notificacoes.acoes")} icone={<IconeTresPontos />} />}
            />
          </>
        }
      />

      <BarraFiltros
        filtros={FILTROS.map((f) => (
          <Button
            key={f}
            tamanho="sm"
            variante={!configurando && filtro === f ? "primaria" : "secundaria"}
            onClick={() => {
              setFiltro(f);
              setConfigurando(false);
            }}
          >
            {texto(CHAVE_FILTRO[f])}
          </Button>
        ))}
        acoes={
          <Button tamanho="sm" variante={configurando ? "primaria" : "secundaria"} onClick={() => setConfigurando(!configurando)}>
            {texto("notificacoes.configurar")}
          </Button>
        }
      />

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 280px", gap: 16, alignItems: "start" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {configurando ? (
            <CartaoPainel titulo={texto("notificacoes.prefs.titulo")} meta={texto("notificacoes.prefs.nota")}>
              <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 8 }}>
                {(Object.keys(prefs) as TipoNotificacao[]).map((t) => (
                  <label key={t} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, cursor: "pointer" }}>
                    <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5 }}>
                      <span style={{ width: 6, height: 6, borderRadius: 999, background: COR_TIPO[t] }} aria-hidden="true" />
                      {texto(CHAVE_TIPO[t])}
                    </span>
                    <input
                      type="checkbox"
                      checked={prefs[t]}
                      onChange={() => setPrefs((p) => ({ ...p, [t]: !p[t] }))}
                      style={{ width: 16, height: 16, accentColor: "#1f7a4d", cursor: "pointer" }}
                    />
                  </label>
                ))}
              </div>
            </CartaoPainel>
          ) : visiveis.length === 0 ? (
            <CartaoPainel>
              <div style={{ padding: "24px 0", textAlign: "center", fontSize: 13, color: "var(--mb-text-3)" }}>
                {texto("notificacoes.vazio")}
              </div>
            </CartaoPainel>
          ) : (
            grupos.map(({ grupo, itens }) => (
              <CartaoPainel key={grupo} titulo={grupo.toUpperCase()}>
                <div style={{ display: "flex", flexDirection: "column", marginTop: 4 }}>
                  {itens.map((n) => {
                    const lida = lidasLocal.has(n.id);
                    return (
                      <div
                        key={n.id}
                        style={{
                          display: "grid",
                          gridTemplateColumns: "28px minmax(0, 1fr) auto auto",
                          alignItems: "center",
                          gap: 10,
                          padding: "10px 0",
                          borderBottom: "1px solid var(--mb-border)",
                          opacity: lida ? 0.62 : 1,
                        }}
                      >
                        <span
                          style={{
                            width: 26,
                            height: 26,
                            borderRadius: 8,
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            background: "var(--p-inset, var(--mb-surface-2))",
                          }}
                          aria-hidden="true"
                        >
                          <span style={{ width: 7, height: 7, borderRadius: 999, background: COR_TIPO[n.tipo] }} />
                        </span>
                        <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                          <span style={{ fontSize: 13, fontWeight: lida ? 450 : 600 }}>{n.titulo}</span>
                          <span style={{ fontSize: 12, color: "var(--mb-text-2)", lineHeight: 1.4 }}>{n.corpo}</span>
                        </div>
                        <span style={{ fontSize: 11.5, color: "var(--mb-text-3)", whiteSpace: "nowrap" }}>{n.quando}</span>
                        <span style={{ display: "inline-flex", gap: 4 }}>
                          <Button tamanho="sm" variante="secundaria" onClick={() => marcar(n.id)}>
                            {lida ? texto("notificacoes.marcarNaoLida") : texto("notificacoes.marcarLida")}
                          </Button>
                          <Button tamanho="sm" variante="fantasma" onClick={() => setRemovidas((r) => new Set(r).add(n.id))}>
                            {texto("notificacoes.remover")}
                          </Button>
                        </span>
                      </div>
                    );
                  })}
                </div>
              </CartaoPainel>
            ))
          )}
        </div>

        <CartaoPainel titulo={texto("notificacoes.resumoTitulo")}>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10, fontSize: 12.5 }}>
            {[
              { rotulo: texto("notificacoes.filtro.novas"), valor: naoLidas },
              { rotulo: texto("notificacoes.tipo.tarefa"), valor: porTipo("tarefa") },
              { rotulo: texto("notificacoes.tipo.equipe"), valor: porTipo("equipe") },
              { rotulo: texto("notificacoes.tipo.sistema"), valor: porTipo("sistema") },
            ].map((linha) => (
              <div key={linha.rotulo} style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                <span style={{ color: "var(--mb-text-2)" }}>{linha.rotulo}</span>
                <span style={{ fontVariantNumeric: "tabular-nums" }}>{linha.valor}</span>
              </div>
            ))}
          </div>
        </CartaoPainel>
      </div>
    </div>
  );
}
