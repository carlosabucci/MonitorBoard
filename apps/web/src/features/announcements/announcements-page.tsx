import { useMemo, useState, type ReactNode } from "react";
import { Avatar, Badge, Button, CabecalhoPagina, CartaoPainel, IconButton, Menu, PilulaFiltro, grade } from "@monitorboard/ui-kit";
import { useExportarCsv } from "../../use-exportar";
import { ConteudoDaTela } from "../../components/conteudo-da-tela";
import { texto, type ChaveSemVariaveis } from "@monitorboard/i18n";
import { atrasoDaCascata } from "../../lib/movimento";
import "./comunicados.css";
import { mocksAtivos } from "../../mocks";
import { IconeTresPontosPequeno as IconeTresPontos } from "../../components/icones";
import { ModelosDeComunicado } from "./modelos-de-comunicado";
import { NovoComunicadoModal } from "./novo-comunicado-modal";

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
  /** Texto do comunicado. */
  corpo?: string;
  /** Quantas pessoas leram e quantos comentários, como no rodapé do mockup. */
  leituras?: number;
  comentarios?: number;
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
  /** Quem recebe o clique de "Novo comunicado". Sem ele, a tela abre o próprio formulário. */
  aoCriar?: () => void;
  comunicados?: Comunicado[];
  leituraPorArea?: LeituraArea[];
  etiquetas?: EtiquetaUso[];
  leituraMedia?: number;
  /** A busca da tela falhou: o aviso entra no lugar do conteúdo (#169). */
  falha?: boolean;
  aoTentarDeNovo?: () => void;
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



const IconeEtiqueta = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4.2 11.3V6.4a2.2 2.2 0 0 1 2.2-2.2h4.9c.6 0 1.1.2 1.5.6l7.4 7.4a2.1 2.1 0 0 1 0 3l-4.9 4.9a2.1 2.1 0 0 1-3 0L4.8 12.8a2.2 2.2 0 0 1-.6-1.5Z" />
    <circle cx="8.9" cy="8.9" r="1.2" />
  </svg>
);

const IconePessoas = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="9.7" cy="8.5" r="3.5" />
    <path d="M3.9 19.5c0-2.8 2.6-4.7 5.8-4.7s5.8 1.9 5.8 4.7" />
    <path d="M16.2 5.6a3.4 3.4 0 0 1 0 6.5" />
    <path d="M17.6 15.1c1.7.6 2.8 1.9 2.8 3.9" />
  </svg>
);

/** Linha de resumo do painel lateral: o `.rl` do mockup (7px/8px, 13.5px, total com fundo). */
function LinhaResumo({
  rotulo,
  valor,
  total = false,
  indice = 0,
}: {
  rotulo: string;
  valor: ReactNode;
  total?: boolean;
  /** Posição na lista: a referência pinta as linhas ímpares (`.rl:nth-child(odd)`). */
  indice?: number;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "7px 8px",
        borderRadius: 6,
        fontSize: 13.5,
        background: total || indice % 2 === 0 ? "var(--mb-surface-2)" : undefined,
      }}
    >
      <span style={{ color: "var(--mb-text-2)", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{rotulo}</span>
      <span style={{ marginLeft: "auto", fontVariantNumeric: "tabular-nums", fontWeight: total ? 600 : 400 }}>{valor}</span>
    </div>
  );
}

export function AnnouncementsPage({
  comunicados = [],
  leituraMedia = 0,
  falha = false,
  aoTentarDeNovo,
  aoCriar,
}: ComunicadosProps) {
  // O mockup abre na lista de publicados: os outros estados ficam no menu da pílula.
  const [estado, setEstado] = useState<EstadoComunicado | "todos">("publicado");
  /** O item "Modelos" do ⋯ abre a lista de modelos (#1083). */
  const [modelosAberto, setModelosAberto] = useState(false);
  /** O formulário de comunicado novo (#1083). */
  const [novoAberto, setNovoAberto] = useState(false);

  const visiveis = useMemo(
    () => (estado === "todos" ? comunicados : comunicados.filter((c) => c.estado === estado)),
    [comunicados, estado],
  );

  const publicados = comunicados.filter((c) => c.estado === "publicado").length;
  const totalLeituras = comunicados.reduce((soma, c) => soma + (c.leituras ?? 0), 0);
  const totalComentarios = comunicados.reduce((soma, c) => soma + (c.comentarios ?? 0), 0);
  const agendados = comunicados.filter((c) => c.estado === "agendado").length;
  const pendentes = comunicados.filter((c) => c.estado !== "publicado");
  // Leitura média só existe quando algum comunicado tem o dado; sem isso, o
  // cartão mostra "—" em vez de um 0 que parece leitura nenhuma.
  const comLeitura = comunicados.filter((c) => c.estado === "publicado" && c.leitura >= 0);
  // Sem taxa vinda da API, o modo de demonstração mostra a taxa do mockup.
  const media = leituraMedia > 0
    ? leituraMedia
    : comLeitura.length > 0
      ? Math.round(comLeitura.reduce((soma, c) => soma + c.leitura, 0) / comLeitura.length)
      : publicados > 0 && mocksAtivos()
        ? 90
        : null;

  const pilulas: { valor: EstadoComunicado | "todos"; chave: ChaveSemVariaveis }[] = [
    { valor: "todos", chave: "comunicados.filtro.todos" },
    { valor: "publicado", chave: "comunicados.estado.publicado" },
    { valor: "agendado", chave: "comunicados.estado.agendado" },
    { valor: "rascunho", chave: "comunicados.estado.rascunho" },
  ];

  const exportar = useExportarCsv();

  // O arquivo leva o recorte da tela: o filtro de estado vale aqui também.
  function exportarComunicados() {
    void exportar(
      texto("comunicados.titulo"),
      [
        { titulo: texto("comunicados.coluna.comunicado"), valor: (c: Comunicado) => c.titulo },
        { titulo: texto("comunicados.coluna.autor"), valor: (c: Comunicado) => c.autor },
        { titulo: texto("comunicados.coluna.area"), valor: (c: Comunicado) => c.area },
        { titulo: texto("comunicados.coluna.estado"), valor: (c: Comunicado) => texto(CHAVE_ESTADO[c.estado]) },
        { titulo: texto("comunicados.coluna.quando"), valor: (c: Comunicado) => c.quando },
        { titulo: texto("comunicados.coluna.leitura"), valor: (c: Comunicado) => `${c.leitura}%` },
      ],
      visiveis,
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, padding: "0 22px 12px 21px" }}>
      <CabecalhoPagina
        titulo={texto("comunicados.titulo")}
        subtitulo={`${publicados} ${texto(
          publicados === 1 ? "comunicados.contagem.publicado" : "comunicados.contagem.publicados",
        )} · ${agendados} ${texto(
          agendados === 1 ? "comunicados.contagem.agendado" : "comunicados.contagem.agendados",
        )}`}
        acoes={
          <>
            <Menu
              rotulo={texto("comunicados.acoes")}
              itens={[
                { rotulo: texto("comunicados.exportar"), onSelect: exportarComunicados },
                { rotulo: texto("comunicados.modelos"), onSelect: () => setModelosAberto(true) },
              ]}
              gatilho={(props) => <IconButton {...props} rotulo={texto("comunicados.acoes")} icone={<IconeTresPontos />} />}
            />
            {/* A referência põe o botão na faixa de filtros, à direita, e não no
                cabeçalho da página. */}
            <Button variante="primaria" icone={<IconeMais />} onClick={() => (aoCriar ? aoCriar() : setNovoAberto(true))}>
              {texto("comunicados.novo")}
            </Button>
          </>
        }
        filtros={
          <>
            <Menu
              rotulo={texto("comunicados.filtro.canais")}
              itens={pilulas.map((p) => ({ rotulo: texto(p.chave), onSelect: () => setEstado(p.valor) }))}
              gatilho={(props) => (
                <PilulaFiltro {...props} icone={<IconeEtiqueta />}>
                  {texto("comunicados.filtro.canais")}
                </PilulaFiltro>
              )}
            />
            <PilulaFiltro icone={<IconePessoas />}>{texto("comunicados.filtro.empresa")}</PilulaFiltro>
          </>
        }
      />

      <ConteudoDaTela falha={falha} vazio={comunicados.length === 0} aoTentarDeNovo={aoTentarDeNovo}>

      <div style={grade("split", "start")}>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {visiveis.length === 0 ? (
            <CartaoPainel>
              <div style={{ padding: "20px 0", fontSize: 13, color: "var(--mb-text-3)" }}>{texto("comunicados.vazio")}</div>
            </CartaoPainel>
          ) : (
            visiveis.map((c, indice) => (
              // A cascata é de 40ms por cartão, limitada a cinco passos: o
              // último entra em 200ms e a tela fecha em 440ms, dentro do
              // orçamento de 700ms mesmo com a lista cheia.
              <div key={c.id} className="mb-comunicado-card" style={{ animationDelay: `${atrasoDaCascata(indice)}ms` }}>
              <CartaoPainel>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <Avatar name={c.autor} size="sm" />
                  <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                    <span style={{ fontSize: 14, fontWeight: 600 }}>{c.titulo}</span>
                    <span style={{ fontSize: 12.5, color: "var(--mb-text-3)", marginTop: 2 }}>
                      {c.autor} · {c.quando}
                    </span>
                  </div>
                  <span style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 8 }}>
                    {c.fixado ? (
                      <span className="mb-comunicado-selo" style={{ width: 5, height: 5, borderRadius: 999, background: "var(--mb-accent)" }} aria-label={texto("comunicados.fixado")} />
                    ) : null}
                    <Badge
                      tom={c.estado === "publicado" ? "success" : c.estado === "agendado" ? "warn" : "neutral"}
                      variante={c.estado === "publicado" ? "tingida" : "neutra"}
                      bolinha
                      tamanho="sm"
                    >
                      {texto(CHAVE_ESTADO[c.estado])}
                    </Badge>
                  </span>
                </div>

                {c.corpo ? (
                  <p style={{ margin: "10px 0 0", fontSize: 13.5, lineHeight: 1.6, color: "var(--mb-text-2)" }}>{c.corpo}</p>
                ) : null}

                <div style={{ display: "flex", alignItems: "center", gap: 16, marginTop: 11, fontSize: 12.5, color: "var(--mb-text-3)" }}>
                  {c.area && c.area !== "—" ? <span>{c.area}</span> : null}
                  {c.etiqueta ? <span>{c.etiqueta}</span> : null}
                  {c.leituras !== undefined ? (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M2.8 12s3.3-5.4 9.2-5.4S21.2 12 21.2 12s-3.3 5.4-9.2 5.4S2.8 12 2.8 12Z" />
                        <circle cx="12" cy="12" r="2.4" />
                      </svg>
                      {texto("comunicados.leituras", undefined, { n: c.leituras })}
                    </span>
                  ) : null}
                  {c.comentarios !== undefined ? (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M20.4 12.4c0 3.8-3.8 6.9-8.4 6.9-1 0-2-.1-2.9-.4L4.4 20.4l1.2-3.6c-1.2-1.2-1.9-2.7-1.9-4.4 0-3.8 3.8-6.9 8.4-6.9s8.3 3.1 8.3 6.9Z" />
                      </svg>
                      {texto("comunicados.comentarios", undefined, { n: c.comentarios })}
                    </span>
                  ) : null}
                  {c.estado === "publicado" && c.leitura >= 0 ? (
                    <span style={{ marginLeft: "auto" }}>{texto("comunicados.leituraPct", undefined, { n: c.leitura })}</span>
                  ) : null}
                </div>
              </CartaoPainel>
              </div>
            ))
          )}
        </div>

        <aside aria-label={texto("comunicados.lateral")} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <CartaoPainel titulo={texto("comunicados.pendentes.titulo")}>
            <div style={{ display: "flex", flexDirection: "column", gap: 1, marginTop: 10 }}>
              {pendentes.length === 0 ? (
                <span style={{ fontSize: 12.5, color: "var(--mb-text-2)" }}>{texto("comunicados.vazio")}</span>
              ) : (
                pendentes.map((c, indice) => (
                  <LinhaResumo
                    key={c.id}
                    indice={indice}
                    rotulo={c.titulo}
                    valor={c.estado === "agendado" ? `${texto("comunicados.agendadoEm")} ${c.quando.split(" · ")[0]}` : texto("comunicados.rascunho")}
                  />
                ))
              )}
            </div>
          </CartaoPainel>

          <CartaoPainel titulo={texto("comunicados.leitura.resumo")}>
            <div style={{ display: "flex", flexDirection: "column", gap: 1, marginTop: 10 }}>
              <LinhaResumo indice={0} rotulo={texto("comunicados.kpi.publicados")} valor={publicados} />
              <LinhaResumo indice={1} rotulo={texto("comunicados.kpi.leituras")} valor={totalLeituras} />
              <LinhaResumo indice={2} rotulo={texto("comunicados.kpi.comentarios")} valor={totalComentarios} />
              <LinhaResumo rotulo={texto("comunicados.kpi.taxa")} valor={media === null ? "—" : `${media}%`} total />
            </div>
          </CartaoPainel>
        </aside>
      </div>
      </ConteudoDaTela>
      <ModelosDeComunicado aberto={modelosAberto} onFechar={() => setModelosAberto(false)} />
      <NovoComunicadoModal aberto={novoAberto} onFechar={() => setNovoAberto(false)} aoCriar={aoTentarDeNovo} />
    </div>
  );
}
