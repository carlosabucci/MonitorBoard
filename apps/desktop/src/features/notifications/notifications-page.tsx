import { useMemo, useState } from "react";
import { Button, Card, IconButton, Menu } from "@monitorboard/ui-kit";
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

const NOTIFICACOES_DEMO: Notificacao[] = [
  {
    id: "n1",
    tipo: "tarefa",
    titulo: "Tarefa atribuída a você",
    corpo: "Revisar proposta da Aurora — prazo hoje às 18h.",
    quando: "há 12 min",
    grupo: "Hoje",
  },
  {
    id: "n2",
    tipo: "equipe",
    titulo: "Bia Ferraz comentou no onboarding",
    corpo: "Anexou o cronograma das duas semanas de treinamento e pediu revisão.",
    quando: "há 1 h",
    grupo: "Hoje",
  },
  {
    id: "n3",
    tipo: "sistema",
    titulo: "Relatório mensal disponível",
    corpo: "O fechamento de dezembro já pode ser exportado em PDF.",
    quando: "há 3 h",
    grupo: "Hoje",
    lida: true,
  },
  {
    id: "n4",
    tipo: "tarefa",
    titulo: "Prazo do contrato do Cais Digital",
    corpo: "A cláusula de suporte vence amanhã e ainda está em aberto.",
    quando: "ontem, 17:20",
    grupo: "Ontem",
  },
  {
    id: "n5",
    tipo: "equipe",
    titulo: "Rafael Nunes concluiu uma tarefa",
    corpo: "Fechamento do mês foi movido para concluída.",
    quando: "ontem, 15:04",
    grupo: "Ontem",
    lida: true,
  },
  {
    id: "n6",
    tipo: "sistema",
    titulo: "Novo acesso ao workspace",
    corpo: "Um dispositivo desconhecido entrou na conta. Se não foi você, troque a senha.",
    quando: "ontem, 08:11",
    grupo: "Ontem",
  },
  {
    id: "n7",
    tipo: "equipe",
    titulo: "Lucas Campos entrou no time",
    corpo: "Engenheiro pleno, começou hoje no projeto do app de campo.",
    quando: "23 dez",
    grupo: "Esta semana",
    lida: true,
  },
  {
    id: "n8",
    tipo: "tarefa",
    titulo: "Três tarefas atrasadas",
    corpo: "O relatório de outubro e mais duas passaram do prazo.",
    quando: "22 dez",
    grupo: "Esta semana",
  },
];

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

export function NotificationsPage({ notificacoes = NOTIFICACOES_DEMO, aoMarcarTodas }: NotificacoesProps) {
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

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 600, letterSpacing: "-0.02em", margin: 0 }}>
            {texto("notificacoes.titulo")}
          </h1>
          <div style={{ marginTop: 4, fontSize: 13, color: "var(--mb-text-2)" }}>
            {texto("notificacoes.resumo", "pt", { naoLidas })}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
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
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {FILTROS.map((f) => (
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
        </div>
        <Button tamanho="sm" variante={configurando ? "primaria" : "secundaria"} onClick={() => setConfigurando(!configurando)}>
          {texto("notificacoes.configurar")}
        </Button>
      </div>

      {configurando ? (
        <Card titulo={texto("notificacoes.prefs.titulo")} subtitulo={texto("notificacoes.prefs.nota")}>
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {(Object.keys(prefs) as TipoNotificacao[]).map((t) => (
              <label
                key={t}
                style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, cursor: "pointer" }}
              >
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
        </Card>
      ) : visiveis.length === 0 ? (
        <Card>
          <div style={{ padding: "28px 0", textAlign: "center", fontSize: 13, color: "var(--mb-text-3)" }}>
            {texto("notificacoes.vazio")}
          </div>
        </Card>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {grupos.map(({ grupo, itens }) => (
            <Card key={grupo} titulo={grupo} subtitulo={texto("notificacoes.grupoNota", "pt", { n: itens.length })}>
              <div style={{ display: "flex", flexDirection: "column" }}>
                {itens.map((n) => {
                  const lida = lidasLocal.has(n.id);
                  return (
                    <div
                      key={n.id}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "8px minmax(0, 1fr) auto",
                        alignItems: "start",
                        gap: 10,
                        padding: "11px 0",
                        borderBottom: "1px solid var(--mb-border)",
                        opacity: lida ? 0.6 : 1,
                      }}
                    >
                      <span
                        style={{
                          width: 6,
                          height: 6,
                          borderRadius: 999,
                          marginTop: 6,
                          background: lida ? "transparent" : COR_TIPO[n.tipo],
                          border: lida ? "1px solid var(--mb-border-strong, var(--mb-border))" : "none",
                        }}
                        aria-hidden="true"
                      />
                      <div style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
                        <span style={{ fontSize: 13.5, fontWeight: lida ? 450 : 600 }}>{n.titulo}</span>
                        <span style={{ fontSize: 12.5, color: "var(--mb-text-2)", lineHeight: 1.45 }}>{n.corpo}</span>
                        <span style={{ fontSize: 11.5, color: "var(--mb-text-3)" }}>
                          {texto(CHAVE_TIPO[n.tipo])} · {n.quando}
                        </span>
                      </div>
                      <div style={{ display: "flex", gap: 4 }}>
                        <Button tamanho="sm" variante="secundaria" onClick={() => marcar(n.id)}>
                          {lida ? texto("notificacoes.marcarNaoLida") : texto("notificacoes.marcarLida")}
                        </Button>
                        <Button
                          tamanho="sm"
                          variante="secundaria"
                          onClick={() => setRemovidas((r) => new Set(r).add(n.id))}
                        >
                          {texto("notificacoes.remover")}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
