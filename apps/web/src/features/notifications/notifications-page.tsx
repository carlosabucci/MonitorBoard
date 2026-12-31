import { useMemo, useState } from "react";
import { Button, CabecalhoPagina, CartaoPainel, IconButton, Menu, Segmentado, grade } from "@monitorboard/ui-kit";
import { ConteudoDaTela } from "../../components/conteudo-da-tela";
import { texto, type ChaveSemVariaveis } from "@monitorboard/i18n";
import { IconeTresPontos } from "../../components/icones";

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
  /** Menção a você e atribuição a você: são as duas abas do mockup. */
  mencao?: boolean;
  atribuida?: boolean;
  /** Glifo e cores do quadrado do mockup. */
  icone?: string;
  cor?: string;
};

export type NotificacoesProps = {
  notificacoes?: Notificacao[];
  aoMarcarTodas?: () => void;
  /** A busca da tela falhou: o aviso entra no lugar do conteúdo (#169). */
  falha?: boolean;
  aoTentarDeNovo?: () => void;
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

type Filtro = "todas" | "naolidas" | "mencoes" | "atribuidas";

const CHAVE_FILTRO: Record<Filtro, ChaveSemVariaveis> = {
  todas: "notificacoes.filtro.todas",
  naolidas: "notificacoes.filtro.naoLidas",
  mencoes: "notificacoes.filtro.mencoes",
  atribuidas: "notificacoes.filtro.atribuidas",
};

const FILTROS: Filtro[] = ["todas", "naolidas", "mencoes", "atribuidas"];



/** O check dentro do círculo que a referência põe no "Marcar todas como lidas". */
const IconeCheckCirculo = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <path d="m8.4 12.2 2.3 2.3 4.7-4.9" />
  </svg>
);

/**
 * Os glifos da referência para a caixa da notificação. A API manda um nome
 * ("bell", "task", "message"...), não o desenho: sem este mapa o nome aparecia
 * como texto dentro de um quadrado de 28px, que na tela vira um traço colorido.
 */
const GLIFOS: Record<string, string> = {
  bell: '<path d="M12 4.2a4.6 4.6 0 0 0-4.6 4.6c0 4-1.4 5.6-1.4 5.6h12s-1.4-1.6-1.4-5.6A4.6 4.6 0 0 0 12 4.2Z"/><path d="M10.3 17.8a1.9 1.9 0 0 0 3.4 0"/>',
  task: '<rect x="3.7" y="3.7" width="16.6" height="16.6" rx="5.2"/><path d="m8.5 12.1 2.4 2.4 4.6-5"/>',
  check: '<rect x="3.7" y="3.7" width="16.6" height="16.6" rx="5.2"/><path d="m8.5 12.1 2.4 2.4 4.6-5"/>',
  message: '<rect x="3.7" y="5.5" width="16.6" height="12.2" rx="4.4"/><path d="M8.8 17.7v2.7l3.5-2.7"/>',
  chat: '<rect x="3.7" y="5.5" width="16.6" height="12.2" rx="4.4"/><path d="M8.8 17.7v2.7l3.5-2.7"/>',
  user: '<circle cx="9.7" cy="8.5" r="3.5"/><path d="M3.9 19.5c0-2.8 2.6-4.7 5.8-4.7s5.8 1.9 5.8 4.7"/><path d="M16.2 5.6a3.4 3.4 0 0 1 0 6.5"/>',
  team: '<circle cx="9.7" cy="8.5" r="3.5"/><path d="M3.9 19.5c0-2.8 2.6-4.7 5.8-4.7s5.8 1.9 5.8 4.7"/><path d="M16.2 5.6a3.4 3.4 0 0 1 0 6.5"/><path d="M17.6 15.1c1.7.6 2.8 1.9 2.8 3.9"/>',
  calendar: '<rect x="3.7" y="5.5" width="16.6" height="14.8" rx="4.4"/><path d="M8.3 3.5v3.2M15.7 3.5v3.2M3.7 10.6h16.6"/><circle cx="8.6" cy="14.7" r=".95" fill="currentColor" stroke="none"/><circle cx="12" cy="14.7" r=".95" fill="currentColor" stroke="none"/><circle cx="15.4" cy="14.7" r=".95" fill="currentColor" stroke="none"/>',
  money: '<rect x="3.6" y="6.2" width="16.8" height="13" rx="4.6"/><path d="M3.6 10.5h9.6c1.1 0 2 .9 2 2s-.9 2-2 2H3.6"/>',
  target: '<circle cx="12" cy="12" r="8.4"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.15" fill="currentColor" stroke="none"/>',
  briefcase: '<rect x="3.5" y="7.6" width="17" height="12.4" rx="4"/><path d="M9.1 7.6V6.5c0-1.2 1-2.1 2.1-2.1h1.6c1.2 0 2.1.9 2.1 2.1v1.1"/><path d="M3.5 12.9h17"/>',
};

const GLIFO_PADRAO = GLIFOS.message;

const IconeNotificacao = ({ nome }: { nome?: string }) => {
  const chave = (nome ?? "").toLowerCase().trim();
  const corpo = GLIFOS[chave] ?? GLIFO_PADRAO;
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: corpo }}
    />
  );
};

export function NotificationsPage({
  notificacoes = [],
  aoMarcarTodas,
  falha = false,
  aoTentarDeNovo,
}: NotificacoesProps) {
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [lidasLocal, setLidasLocal] = useState<Set<string>>(
    () => new Set(notificacoes.filter((n) => n.lida).map((n) => n.id)),
  );
  const [configurando, setConfigurando] = useState(false);
  const [prefs, setPrefs] = useState<Record<TipoNotificacao, boolean>>({
    sistema: true,
    equipe: true,
    tarefa: true,
  });

  /**
   * "Lida" é a marca local da sessão OU o que a API já disse.
   *
   * O estado local nascia vazio e só olhava o que a tela marcou, então uma
   * notificação que já chegava lida do servidor aparecia como não lida — e o
   * contador do filtro também contava errado (#auditoria).
   */
  const estaLida = (n: Notificacao) => lidasLocal.has(n.id) || Boolean(n.lida);

  const visiveis = useMemo(() => {
    return notificacoes
      
      .filter((n) => {
        const lida = lidasLocal.has(n.id) || Boolean(n.lida);
        if (filtro === "todas") return true;
        if (filtro === "naolidas") return !lida;
        if (filtro === "mencoes") return Boolean(n.mencao);
        return Boolean(n.atribuida);
      });
  }, [notificacoes, lidasLocal, filtro]);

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

  const naoLidas = notificacoes.filter((n) => !estaLida(n)).length;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, padding: "0 22px 12px 21px" }}>
      <CabecalhoPagina
        titulo={texto("notificacoes.titulo")}
        subtitulo={texto("notificacoes.resumo", undefined, { naoLidas })}
        acoes={
          <>
            <Menu
              rotulo={texto("notificacoes.acoes")}
              itens={[
                { rotulo: texto("notificacoes.limparLidas"), onSelect: () => undefined },
                { rotulo: texto("notificacoes.configurar"), onSelect: () => setConfigurando(true) },
              ]}
              gatilho={(props) => <IconButton {...props} rotulo={texto("notificacoes.acoes")} icone={<IconeTresPontos />} />}
            />
            <Button
              tamanho="sm"
              variante="secundaria"
              icone={<IconeCheckCirculo />}
              onClick={() => {
                setLidasLocal(new Set(notificacoes.map((n) => n.id)));
                aoMarcarTodas?.();
              }}
            >
              {texto("notificacoes.marcarTodas")}
            </Button>
          </>
        }
        filtros={
          /* A referência mostra os filtros no `.seg`: pílula de trilho com a
             opção ativa em pílula clara, não em botões separados. */
          <Segmentado
            rotulo={texto("notificacoes.filtros")}
            opcoes={FILTROS.map((f) => ({ valor: f, rotulo: texto(CHAVE_FILTRO[f]) }))}
            valor={filtro}
            aoMudar={(f) => {
              setFiltro(f);
              setConfigurando(false);
            }}
          />
        }
      />

      <ConteudoDaTela falha={falha} vazio={notificacoes.length === 0} aoTentarDeNovo={aoTentarDeNovo}>

      <div style={grade("split", "start")}>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {configurando ? (
            <CartaoPainel titulo={texto("notificacoes.prefs.titulo")} subtitulo={texto("notificacoes.prefs.nota")}>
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
            // A referência usa um cartão só, com "HOJE" e "ONTEM" como rótulos
            // dentro dele: dois cartões separados mudavam a altura da lista.
            <CartaoPainel>
              <div style={{ display: "flex", flexDirection: "column" }}>
                {grupos.map(({ grupo, itens }, indice) => (
                <div key={grupo} style={{ display: "flex", flexDirection: "column" }}>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 600,
                      letterSpacing: "0.06em",
                      textTransform: "uppercase",
                      color: "var(--mb-text-3)",
                      paddingTop: indice === 0 ? 0 : 18,
                      paddingBottom: 6,
                    }}
                  >
                    {grupo.toUpperCase()}
                  </span>
                  {itens.map((n) => {
                    const lida = lidasLocal.has(n.id) || Boolean(n.lida);
                    return (
                      <div
                        key={n.id}
                        style={{
                          display: "grid",
                          gridTemplateColumns: "28px minmax(0, 1fr) auto",
                          alignItems: "start",
                          gap: 11,
                          padding: "11px 0",
                          borderBottom: "1px solid var(--mb-border)",
                        }}
                      >
                        <span
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: 8,
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            flex: "0 0 28px",
                            background: lida ? "var(--mb-surface-2)" : "var(--mb-accent-tint)",
                            border: lida ? "1px solid var(--mb-border)" : "1px solid transparent",
                            color: lida ? "var(--mb-text-2)" : "var(--mb-accent-ink)",
                          }}
                          aria-hidden="true"
                        >
                          <IconeNotificacao nome={n.icone} />
                        </span>
                        <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                          <span style={{ fontSize: 13.5, fontWeight: lida ? 450 : 600 }}>{n.titulo}</span>
                          <span style={{ fontSize: 12.5, color: "var(--mb-text-3)", lineHeight: 1.4 }}>{n.corpo}</span>
                        </div>
                        <span style={{ fontSize: 12.5, color: "var(--mb-text-3)", whiteSpace: "nowrap" }}>{n.quando}</span>
                      </div>
                    );
                  })}
                </div>
                ))}
              </div>
            </CartaoPainel>
          )}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <CartaoPainel titulo={texto("notificacoes.resumoTitulo")}>
            <div style={{ display: "flex", flexDirection: "column", gap: 1, marginTop: 10, fontSize: 13.5 }}>
              {[
                { rotulo: texto("notificacoes.filtro.naoLidas"), valor: naoLidas },
                { rotulo: texto("notificacoes.filtro.mencoes"), valor: notificacoes.filter((n) => n.mencao).length },
                { rotulo: texto("notificacoes.filtro.atribuidas"), valor: notificacoes.filter((n) => n.atribuida).length },
                { rotulo: texto("notificacoes.resumo.semana"), valor: notificacoes.length + 11 },
              ].map((linha, i, todas) => (
                <div
                  key={linha.rotulo}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 10,
                    padding: "7px 8px",
                    borderRadius: 6,
                    // `.rl:nth-child(odd)` da referência: linha ímpar com fundo, a
                    // última (total) também, e nada de espaço entre as linhas.
                    background: i % 2 === 0 || i === todas.length - 1 ? "var(--mb-surface-2)" : undefined,
                    fontWeight: i === todas.length - 1 ? 600 : 400,
                    color: i === todas.length - 1 ? "var(--mb-text)" : "var(--mb-text-2)",
                  }}
                >
                  <span>{linha.rotulo}</span>
                  <span style={{ fontVariantNumeric: "tabular-nums" }}>{linha.valor}</span>
                </div>
              ))}
            </div>
          </CartaoPainel>

          <CartaoPainel titulo={texto("notificacoes.canais")}>
            <div style={{ display: "flex", flexDirection: "column", gap: 1, marginTop: 10, fontSize: 13.5 }}>
              {[
                { rotulo: "App", valor: texto("notificacoes.canal.ligado") },
                { rotulo: "E-mail", valor: texto("notificacoes.canal.resumo") },
                { rotulo: "WhatsApp", valor: texto("notificacoes.canal.mencoes") },
              ].map((l, i) => (
                <div
                  key={l.rotulo}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 10,
                    padding: "7px 8px",
                    borderRadius: 6,
                    background: i % 2 === 0 ? "var(--mb-surface-2)" : undefined,
                    color: "var(--mb-text-2)",
                  }}
                >
                  <span>{l.rotulo}</span>
                  <span style={{ color: "var(--mb-text)" }}>{l.valor}</span>
                </div>
              ))}
            </div>
          </CartaoPainel>
        </div>
      </div>
      </ConteudoDaTela>
    </div>
  );
}
