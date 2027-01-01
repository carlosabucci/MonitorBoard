import { useEffect, useMemo, useState } from "react";
import { ConteudoDaTela } from "../../components/conteudo-da-tela";
import { EstadoIndisponivel } from "../../components/estado-indisponivel";
import { Avatar, Button, CabecalhoFaixa, CartaoPainel, Field, IconButton, Menu, Modal, PilulaFiltro, Segmentado } from "@monitorboard/ui-kit";
import { useExportarCsv } from "../../use-exportar";
import { texto, type ChaveSemVariaveis } from "@monitorboard/i18n";
import { mocksAtivos } from "../../mocks";
import { IconeTresPontos } from "../../components/icones";

/**
 * Inbox — a caixa de entrada refeita com os primitivos do kit.
 *
 * Antes: lista e leitura na mesma coluna, com o detalhe abrindo por cima e um
 * compositor de 14 campos. Agora: pastas à esquerda, lista no meio e a
 * mensagem aberta à direita, como um cliente de correio — as três coisas que a
 * tela faz ficam visíveis ao mesmo tempo.
 *
 * A tela recebe as mensagens por prop; quem busca é o App.
 */

export type PastaInbox = "entrada" | "favoritas" | "enviadas" | "arquivadas" | "lixeira";

export type MensagemInbox = {
  id: string;
  remetente: string;
  /** Id de quem mandou: é o que o "Responder" usa para escolher o destinatário. */
  remetenteId?: string;
  iniciais: string;
  assunto: string;
  previa: string;
  corpo: string;
  quando: string;
  /** Linha de contexto do cabeçalho da conversa (o mockup mostra "API em Rust · conversa com 2 pessoas"). */
  contexto?: string;
  pasta: PastaInbox;
  naoLida?: boolean;
  favorita?: boolean;
};

export type InboxProps = {
  mensagens?: MensagemInbox[];
  pastaInicial?: PastaInbox;
  /**
   * A lista ainda não chegou: a caixa fica em branco em vez de dizer que não
   * há conversa nenhuma (#1206).
   */
  carregando?: boolean;
  /**
   * Busca o corpo da conversa quando a lista não trouxe. A lista carrega só a
   * prévia; o texto inteiro vem por aqui, ao abrir (#1253).
   */
  aoAbrirConversa?: (id: string) => Promise<string | null>;
  /** A busca da tela falhou: o aviso entra no lugar da caixa (#169). */
  falha?: boolean;
  /** Refaz a busca da tela. Sem ele, o aviso aparece sem o botão. */
  aoTentarDeNovo?: () => void;
  aoEscrever?: () => void;
  /** Responder abre o compositor já endereçado a quem mandou. */
  aoResponder?: (mensagem: MensagemInbox) => void;
  /** Encaminhar ainda não existe: o botão fica desligado e diz por quê. */
  aoEncaminhar?: (mensagem: MensagemInbox) => void;
  /**
   * Abre as preferências de notificação (#877). Sem ele o item do menu aparece
   * desligado — controle sem comportamento não volta.
   */
  aoConfigurar?: () => void;
  /** `POST /messages/read-all`; sem ele o botão fica desligado. */
  aoMarcarTodasLidas?: () => void;
  /** Nome de quem está logado: é o que a aba "Menções" procura no corpo. */
  nomeDoUsuario?: string;
};



/**
 * Negrito simples do mockup: no texto da conversa, `**palavra**` sai em
 * `<strong>`. O mockup usa `<b>` em "health" e "version"; assim o conteúdo de
 * demonstração pode trazer a mesma marcação sem injetar HTML.
 */
function negrito(texto: string) {
  const partes = texto.split(/(\*\*[^*]+\*\*)/g);
  return partes.map((parte, i) =>
    parte.startsWith("**") && parte.endsWith("**") ? <strong key={i}>{parte.slice(2, -2)}</strong> : parte,
  );
}

const CHAVE_PASTA: Record<PastaInbox, ChaveSemVariaveis> = {
  entrada: "inbox.pasta.entrada",
  favoritas: "inbox.pasta.favoritas",
  enviadas: "inbox.pasta.enviadas",
  arquivadas: "inbox.pasta.arquivadas",
  lixeira: "inbox.pasta.lixeira",
};

const PASTAS: PastaInbox[] = ["entrada", "favoritas", "enviadas", "arquivadas", "lixeira"];

/** "+" do Nova mensagem, como no mockup (traço, não lápis). */
const IconeEscrever = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Marcar todas como lidas: o check do mockup. */
const IconeMarcarLidas = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect x="3.7" y="3.7" width="16.6" height="16.6" rx="5.2" stroke="currentColor" strokeWidth="1.9" />
    <path d="m8.5 12.1 2.4 2.4 4.6-5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/**
 * O nome aparece na mensagem como palavra, não como pedaço de outra.
 *
 * `includes` cru casava "ana" dentro de "Mariana", "banana" e "análise" — a aba
 * de menções trazia conversa em que ninguém mencionou a pessoa (#41). A
 * comparação é por palavra inteira, sem acento e sem caixa.
 */
function menciona(corpo: string, primeiroNome: string): boolean {
  const alvo = semAcento(primeiroNome);
  return corpo
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .some((palavra) => semAcento(palavra) === alvo);
}

/** Minúsculas e sem acento, para "Ana" casar com "aná" e "ANA". */
function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export function InboxPage({
  mensagens = [],
  pastaInicial = "entrada",
  aoEscrever,
  aoResponder,
  aoEncaminhar,
  aoMarcarTodasLidas,
  aoConfigurar,
  nomeDoUsuario,
  aoAbrirConversa,
  carregando = false,
  falha = false,
  aoTentarDeNovo,
}: InboxProps) {
  const exportar = useExportarCsv();
  const [pasta, setPasta] = useState<PastaInbox>(pastaInicial);
  const [aba, setAba] = useState<"todas" | "naoLidas" | "mencoes">("todas");
  const [resposta, setResposta] = useState("");
  const [tarefaDemoAberta, setTarefaDemoAberta] = useState(false);

  const daPasta = useMemo(() => {
    const daPastaAtual = mensagens.filter((m) => (pasta === "favoritas" ? m.favorita : m.pasta === pasta));
    if (aba === "naoLidas") return daPastaAtual.filter((m) => m.naoLida);
    if (aba === "mencoes") {
      // Menção é o nome de quem está logado aparecendo no corpo da mensagem: é
      // o que a API permite hoje, sem um campo próprio de menção.
      const primeiro = (nomeDoUsuario ?? "").trim().split(/\s+/)[0]?.toLowerCase();
      if (!primeiro) return [];
      // Nome inteiro, não pedaço: `includes("ana")` casava com "Mariana" e com
      // "banana" e enchia a aba de menção que ninguém fez (#41).
      // Sem o corpo na lista (só a prévia), a menção só pode ser procurada no
      // que veio: a aba continua funcionando, e a menção além da prévia espera
      // um campo próprio no servidor (#1253).
      return daPastaAtual.filter((m) => menciona(m.corpo || m.previa, primeiro));
    }
    return daPastaAtual;
  }, [mensagens, pasta, aba, nomeDoUsuario]);

  const [selecionadaId, setSelecionadaId] = useState<string | null>(daPasta[0]?.id ?? null);

  const selecionada = daPasta.find((m) => m.id === selecionadaId) ?? daPasta[0] ?? null;

  /**
   * O corpo da conversa aberta. A lista traz a prévia; quem tem o texto inteiro
   * é a rota da mensagem, buscada quando a conversa abre (#1253). O corpo que
   * vier na lista continua valendo — a tela funciona com os dois.
   */
  const [corpos, setCorpos] = useState<Record<string, string>>({});
  const [corpoCarregando, setCorpoCarregando] = useState(false);
  const [corpoFalhou, setCorpoFalhou] = useState(false);
  const corpoDaLista = selecionada?.corpo ?? "";
  const corpoDaConversa = corpoDaLista || (selecionada ? corpos[selecionada.id] ?? "" : "");

  useEffect(() => {
    const id = selecionada?.id;
    if (!id || corpoDaLista || !aoAbrirConversa) return;
    if (corpos[id] !== undefined) return;

    let vivo = true;
    setCorpoCarregando(true);
    setCorpoFalhou(false);
    aoAbrirConversa(id)
      .then((corpo) => {
        if (!vivo) return;
        if (corpo === null) setCorpoFalhou(true);
        else setCorpos((atual) => ({ ...atual, [id]: corpo }));
      })
      .catch(() => { if (vivo) setCorpoFalhou(true); })
      .finally(() => { if (vivo) setCorpoCarregando(false); });

    return () => { vivo = false; };
  }, [selecionada?.id, corpoDaLista, aoAbrirConversa, corpos]);

  /**
   * A API guarda mensagem avulsa: não existe thread. O mockup mostra a conversa
   * com os dois lados, então as respostas abaixo são de demonstração e a tela
   * diz isso ao pé da conversa.
   */
  const conversaDemo = mocksAtivos();
  const conversa = useMemo(() => {
    if (!selecionada) return [];
    const dele = corpoDaConversa.split("\n\n").filter(Boolean).map((p) => ({ eu: false, texto: p, quando: selecionada.quando }));
    if (!conversaDemo) return dele;
    return [
      ...dele,
      { eu: true, texto: "Boa. Já tem ADR pra escolha do axum?", quando: "08:52" },
      { eu: false, texto: "Tenho, deixei em docs/adr/0007-rust-web-framework.md. Quer que eu abra o PR separado?", quando: "08:55" },
      { eu: true, texto: "Abre separado, mais fácil de revisar. Coloca o benchmark do p99 no corpo do PR.", quando: "09:02" },
    ];
  }, [selecionada, conversaDemo, corpoDaConversa]);
  const naoLidas = mensagens.filter((m) => m.pasta === "entrada" && m.naoLida).length;

  const contar = (p: PastaInbox) =>
    p === "favoritas" ? mensagens.filter((m) => m.favorita).length : mensagens.filter((m) => m.pasta === p).length;

  const abas: { valor: "todas" | "naoLidas" | "mencoes"; chave: ChaveSemVariaveis }[] = [
    { valor: "todas", chave: "inbox.aba.todas" },
    { valor: "naoLidas", chave: "inbox.aba.naoLidas" },
    { valor: "mencoes", chave: "inbox.aba.mencoes" },
  ];

  // O arquivo leva a pasta e a aba que estão na tela, não a caixa inteira.
  function exportarConversas() {
    void exportar(texto("inbox.titulo"), [
      { titulo: texto("inbox.coluna.remetente"), valor: (m: MensagemInbox) => m.remetente },
      { titulo: texto("inbox.coluna.assunto"), valor: (m: MensagemInbox) => m.assunto },
      { titulo: texto("inbox.coluna.previa"), valor: (m: MensagemInbox) => m.previa },
      { titulo: texto("inbox.coluna.quando"), valor: (m: MensagemInbox) => m.quando },
      { titulo: texto("inbox.coluna.pasta"), valor: (m: MensagemInbox) => texto(CHAVE_PASTA[m.pasta]) },
    ], daPasta);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, padding: "0 22px 12px 21px", flex: 1, minHeight: 0 }}>
      <CabecalhoFaixa
        icone={
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <rect x="1" y="1" width="5.6" height="5.6" rx="1.4" stroke="currentColor" strokeWidth="1.2" />
            <rect x="9.4" y="1" width="5.6" height="5.6" rx="1.4" stroke="currentColor" strokeWidth="1.2" />
            <rect x="1" y="9.4" width="5.6" height="5.6" rx="1.4" stroke="currentColor" strokeWidth="1.2" />
            <rect x="9.4" y="9.4" width="5.6" height="5.6" rx="1.4" stroke="currentColor" strokeWidth="1.2" />
          </svg>
        }
        titulo={texto("inbox.titulo")}
        // Com a lista a caminho, a contagem de agora seria zero — e zero aqui é
        // uma afirmação, não uma espera (#1206).
        meta={carregando ? undefined : texto("inbox.resumoConversas", undefined, { naoLidas, conversas: mensagens.length })}
        acoes={
          <>
            <Menu
              rotulo={texto("inbox.acoes")}
              itens={[
                { rotulo: texto("inbox.exportarConversas"), onSelect: exportarConversas },
                // Mesmo caminho do botão ao lado: o item existia sem comportamento
                // e o handler já estava na tela (#877).
                { rotulo: texto("inbox.marcarTudo"), desabilitado: !aoMarcarTodasLidas, onSelect: () => aoMarcarTodasLidas?.() },
                { rotulo: texto("inbox.configurar"), desabilitado: !aoConfigurar, onSelect: () => aoConfigurar?.() },
              ]}
              gatilho={(props) => <IconButton {...props} rotulo={texto("inbox.acoes")} icone={<IconeTresPontos />} />}
            />
            <Button
              variante="secundaria"
              icone={<IconeMarcarLidas />}
              disabled={!aoMarcarTodasLidas}
              onClick={aoMarcarTodasLidas}
              title={aoMarcarTodasLidas ? undefined : "Ainda sem rota ligada para marcar todas como lidas."}
            >
              {texto("inbox.marcarTodasComoLidas")}
            </Button>
            <Button variante="primaria" icone={<IconeEscrever />} onClick={aoEscrever}>
              {texto("inbox.novaMensagem")}
            </Button>
          </>
        }
        filtros={
          <>
            <Menu
              rotulo={texto("inbox.todasAsCaixas")}
              itens={PASTAS.map((p) => ({
                rotulo: `${texto(CHAVE_PASTA[p])} (${contar(p)})`,
                onSelect: () => {
                  setPasta(p);
                  setSelecionadaId(null);
                },
              }))}
              gatilho={(props) => (
                <PilulaFiltro {...props}>
                  {pasta === "entrada" ? texto("inbox.todasAsCaixas") : texto(CHAVE_PASTA[pasta])}
                </PilulaFiltro>
              )}
            />
            {/* Na referência este chip é um funil sem seta: ele não abre menu,
                alterna o filtro. */}
            <PilulaFiltro
              seta={false}
              /**
               * O funil alterna "todas" e "não lidas": sem `aria-pressed` e sem
               * rótulo que diga o que ele faz, quem usa leitor de tela ouve só
               * "Filtros" e não sabe se o filtro está ligado (#734).
               */
              aria-pressed={aba === "naoLidas"}
              /* O nome acessível tem de conter o texto visível ("Filtros"),
                 senão o axe acusa label-content-name-mismatch (#734). */
              aria-label={`${texto("inbox.filtros")}: ${texto("inbox.filtros.rotulo")}`}
              icone={
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M22 3H2l8 9.5V19l4 2v-8.5L22 3Z" />
                </svg>
              }
              onClick={() => {
                setPasta("entrada");
                setAba(aba === "todas" ? "naoLidas" : "todas");
              }}
            >
              {texto("inbox.filtros")}
            </PilulaFiltro>
          </>
        }
      />

      {/* Falha sem dado: o aviso entra no lugar da caixa e o cabeçalho fica (#169). */}
      <ConteudoDaTela falha={falha} vazio={mensagens.length === 0} aoTentarDeNovo={aoTentarDeNovo}>
      <CartaoPainel style={{ flex: 1, minHeight: 560 }}>
        {/* A grade recebe a altura que sobra da tela: sem isso a coluna da
            lista cresce com as 48 conversas (60px cada), estica o painel de
            leitura junto e empurra o compositor de resposta para ~2.000px
            abaixo da dobra. Com altura limitada, cada coluna rola por dentro,
            como no mockup, e o compositor fica no rodapé do painel. */}
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 331px) minmax(0, 1fr)", gap: 0, margin: "-18px", flex: 1, minHeight: 0, overflow: "hidden" }}>
          <div style={{ borderRight: "1px solid var(--mb-border)", display: "flex", flexDirection: "column", minHeight: 0 }}>
            <div style={{ padding: "11px 12px", borderBottom: "1px solid var(--mb-border)" }}>
              <Segmentado
                larguraCheia
                rotulo={texto("inbox.abas")}
                valor={aba}
                aoMudar={setAba}
                opcoes={abas.map((a) => ({ valor: a.valor, rotulo: texto(a.chave) }))}
              />
            </div>
            <div style={{ display: "flex", flexDirection: "column", overflowY: "auto", minHeight: 0 }}>
              {daPasta.length === 0 ? (
                carregando ? null : (
                  <div style={{ padding: "24px 0", textAlign: "center", fontSize: 13, color: "var(--mb-text-3)" }}>
                    {texto("inbox.vazio")}
                  </div>
                )
              ) : (
                daPasta.map((m) => {
                  const ativa = selecionada?.id === m.id;
                  return (
                    <button
                      key={m.id}
                      onClick={() => setSelecionadaId(m.id)}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "26px minmax(0, 1fr) auto",
                        alignItems: "start",
                        gap: 9,
                        padding: "10px 13px",
                        border: "none",
                        borderBottom: "1px solid var(--mb-border)",
                        minHeight: 60,
                        background: ativa ? "var(--p-inset, var(--mb-surface-2))" : "transparent",
                        cursor: "pointer",
                        fontFamily: "inherit",
                        textAlign: "left",
                        // Sem isto o item herda a cor do <button> e, no tema
                        // escuro, o assunto e o remetente saíam pretos sobre o
                        // fundo escuro (#166: 15 nós com contraste 1,15).
                        color: "var(--mb-text)",
                      }}
                    >
                      <Avatar name={m.remetente} initials={m.iniciais} size="md" />
                      <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                        <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13.5, fontWeight: m.naoLida ? 600 : 500 }}>
                          {m.assunto}
                          {m.naoLida ? (
                            <span style={{ width: 6, height: 6, borderRadius: 999, background: "var(--mb-accent)", flex: "0 0 auto" }} aria-hidden="true" />
                          ) : null}
                        </span>
                        <span style={{ fontSize: 12.5, color: "var(--mb-text-3)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", marginTop: 1 }}>
                          {m.previa}
                        </span>
                      </span>
                      <span style={{ fontSize: 12, color: "var(--mb-text-3)", whiteSpace: "nowrap" }}>{m.quando}</span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", minWidth: 0, minHeight: 0 }}>
            {selecionada ? (
              <>
                <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", borderBottom: "1px solid var(--mb-border)" }}>
                  <Avatar name={selecionada.remetente} initials={selecionada.iniciais} size="md" />
                  <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                    <span style={{ fontSize: 13.5, fontWeight: 500 }}>{selecionada.remetente}</span>
                    <span style={{ fontSize: 12.5, color: "var(--p-fraco, var(--mb-text-3))" }}>{selecionada.contexto ?? selecionada.assunto}</span>
                  </div>
                  <span style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <Button
                      tamanho="sm"
                      variante="fantasma"
                      icone={
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <rect x="3.5" y="7.6" width="17" height="12.4" rx="4" />
                          <path d="M9.1 7.6V6.5c0-1.2 1-2.1 2.1-2.1h1.6c1.2 0 2.1.9 2.1 2.1v1.1" />
                          <path d="M3.5 12.9h17" />
                        </svg>
                      }
                      onClick={() => setTarefaDemoAberta(true)}
                    >
                      {texto("inbox.verTarefa")}
                    </Button>
                    <Menu
                      rotulo={texto("inbox.acoesDaConversa")}
                      itens={[
                        {
                          rotulo: texto("inbox.responder"),
                          desabilitado: !aoResponder || !selecionada.remetenteId,
                          onSelect: () => aoResponder?.(selecionada),
                        },
                        { rotulo: texto("inbox.encaminhar"), desabilitado: !aoEncaminhar, onSelect: () => aoEncaminhar?.(selecionada) },
                        { rotulo: texto("inbox.marcarTudo"), desabilitado: !aoMarcarTodasLidas, onSelect: () => aoMarcarTodasLidas?.() },
                      ]}
                      gatilho={(props) => (
                        <IconButton {...props} rotulo={texto("inbox.acoesDaConversa")} icone={<IconeTresPontos />} />
                      )}
                    />
                  </span>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 13, padding: "16px 18px", overflowY: "auto", flex: 1, minHeight: 0 }}>
                  {corpoCarregando ? (
                    // O corpo vem da rota ao abrir: enquanto não chega, a conversa
                    // diz que está carregando em vez de aparecer vazia (#1253).
                    <span role="status" style={{ fontSize: 13, color: "var(--mb-text-3)" }}>{texto("comum.carregando")}</span>
                  ) : corpoFalhou && !corpoDaConversa ? (
                    <EstadoIndisponivel
                      arranjo="linha"
                      mensagem={texto("comum.apiIndisponivel")}
                      aoTentarDeNovo={() => {
                        setCorpoFalhou(false);
                        setCorpos((atual) => {
                          const copia = { ...atual };
                          if (selecionada) delete copia[selecionada.id];
                          return copia;
                        });
                      }}
                    />
                  ) : conversa.map((b, i) => (
                    <div key={i} style={{ display: "flex", gap: 9, alignItems: "flex-end", flexDirection: b.eu ? "row-reverse" : "row" }}>
                      {!b.eu && <Avatar name={selecionada.remetente} initials={selecionada.iniciais} size="md" />}
                      <div style={{ display: "flex", flexDirection: "column", maxWidth: "72%" }}>
                        <span
                          style={{
                            background: b.eu ? "var(--p-verde-claro, var(--mb-accent-tint))" : "var(--p-inset, var(--mb-surface-2))",
                            color: b.eu ? "var(--p-verde-tinta, var(--mb-accent))" : "var(--p-texto, var(--mb-text))",
                            borderRadius: 10,
                            padding: "9px 12px",
                            fontSize: 13.5,
                            lineHeight: 1.5,
                          }}
                        >
                          {negrito(b.texto)}
                        </span>
                        <span style={{ fontSize: 11.5, color: "var(--p-fraco, var(--mb-text-3))", margin: "3px 4px 0", textAlign: b.eu ? "right" : "left" }}>
                          {b.quando}
                        </span>
                      </div>
                    </div>
                  ))}
                  {conversaDemo && (
                    <span style={{ fontSize: 11.5, color: "var(--p-fraco, var(--mb-text-3))", alignSelf: "center" }}>
                      {texto("inbox.conversaDemo")}
                    </span>
                  )}
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 16px", borderTop: "1px solid var(--mb-border)" }}>
                  {/* A referência põe o avatar de quem responde à esquerda do campo. */}
                  {nomeDoUsuario ? <Avatar name={nomeDoUsuario} size="sm" /> : null}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <Field
                      rotulo={texto("inbox.responderPara", undefined, { nome: selecionada.remetente })}
                      rotuloOculto
                      placeholder={texto("inbox.responderPara", undefined, { nome: selecionada.remetente })}
                      value={resposta}
                      onChange={(e) => setResposta(e.target.value)}
                    />
                  </div>
                  {/*
                    O microfone é da referência (`inbox.html`, no compositor) e
                    fica como controle visual: não existe gravação de voz na
                    API de mensagens, e um botão que finge gravar seria pior do
                    que um botão que diz o que falta. O `title` explica.
                  */}
                  <IconButton
                    rotulo={texto("inbox.microfone")}
                    title={texto("inbox.microfoneIndisponivel")}
                    icone={
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <circle cx="12" cy="12" r="3.4" />
                        <path d="M15.4 8.6v4.2a2.4 2.4 0 0 0 4.8 0V12a8.2 8.2 0 1 0-3.2 6.6" />
                      </svg>
                    }
                  />
                  <Button
                    variante="primaria"
                    disabled={!aoResponder || !selecionada.remetenteId}
                    onClick={() => {
                      if (!aoResponder) return;
                      aoResponder(selecionada);
                      setResposta("");
                    }}
                  >
                    {texto("inbox.enviar")}
                  </Button>
                </div>
              </>
            ) : (
              <div style={{ padding: "28px 0", textAlign: "center", fontSize: 13, color: "var(--mb-text-3)" }}>
                {texto("inbox.selecione")}
              </div>
            )}
          </div>
        </div>
      </CartaoPainel>
      </ConteudoDaTela>

      {/* Modal não é conteúdo: fica fora do bloco que a falha substitui (#169). */}
      <Modal
        aberto={tarefaDemoAberta}
        onFechar={() => setTarefaDemoAberta(false)}
        titulo={texto("inbox.tarefaVinculada")}
        descricao={texto("inbox.tarefaDemo")}
        acoes={<Button variante="secundaria" onClick={() => setTarefaDemoAberta(false)}>{texto("inbox.fechar")}</Button>}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 13.5 }}>
          <span style={{ fontWeight: 600 }}>Migrar o serviço de tarefas para Rust</span>
          <span style={{ color: "var(--p-suave, var(--mb-text-3))" }}>API em Rust · responsável Diego Prado · prazo 30 dez</span>
          <span style={{ color: "var(--p-suave, var(--mb-text-3))" }}>Em andamento · prioridade alta</span>
        </div>
      </Modal>
    </div>
  );
}
