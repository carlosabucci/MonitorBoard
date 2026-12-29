import { useMemo, useState } from "react";
import { Avatar, BarraFiltros, Button, CabecalhoPagina, CartaoPainel, Field, IconButton, Menu, PilulaFiltro, Segmentado } from "@monitorboard/ui-kit";
import { texto, type ChaveSemVariaveis } from "../../i18n";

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
  pasta: PastaInbox;
  naoLida?: boolean;
  favorita?: boolean;
};

export type InboxProps = {
  mensagens?: MensagemInbox[];
  pastaInicial?: PastaInbox;
  aoEscrever?: () => void;
  /** Responder abre o compositor já endereçado a quem mandou. */
  aoResponder?: (mensagem: MensagemInbox) => void;
  /** Encaminhar ainda não existe: o botão fica desligado e diz por quê. */
  aoEncaminhar?: (mensagem: MensagemInbox) => void;
  /** `POST /messages/read-all`; sem ele o botão fica desligado. */
  aoMarcarTodasLidas?: () => void;
};



const CHAVE_PASTA: Record<PastaInbox, ChaveSemVariaveis> = {
  entrada: "inbox.pasta.entrada",
  favoritas: "inbox.pasta.favoritas",
  enviadas: "inbox.pasta.enviadas",
  arquivadas: "inbox.pasta.arquivadas",
  lixeira: "inbox.pasta.lixeira",
};

const PASTAS: PastaInbox[] = ["entrada", "favoritas", "enviadas", "arquivadas", "lixeira"];

const IconeTresPontos = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="5" cy="12" r="1.7" />
    <circle cx="12" cy="12" r="1.7" />
    <circle cx="19" cy="12" r="1.7" />
  </svg>
);

const IconeEscrever = () => (
  <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="M2.5 13.5h11M11 2.8l2.2 2.2-7 7L3.8 13l1-2.4 6.2-7.8Z"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export function InboxPage({ mensagens = [], pastaInicial = "entrada", aoEscrever, aoResponder, aoEncaminhar, aoMarcarTodasLidas }: InboxProps) {
  const [pasta, setPasta] = useState<PastaInbox>(pastaInicial);
  const [aba, setAba] = useState<"todas" | "naoLidas" | "favoritas">("todas");
  const [resposta, setResposta] = useState("");

  const daPasta = useMemo(() => {
    const daPastaAtual = mensagens.filter((m) => (pasta === "favoritas" ? m.favorita : m.pasta === pasta));
    if (aba === "naoLidas") return daPastaAtual.filter((m) => m.naoLida);
    if (aba === "favoritas") return daPastaAtual.filter((m) => m.favorita);
    return daPastaAtual;
  }, [mensagens, pasta, aba]);

  const [selecionadaId, setSelecionadaId] = useState<string | null>(daPasta[0]?.id ?? null);

  const selecionada = daPasta.find((m) => m.id === selecionadaId) ?? daPasta[0] ?? null;
  const naoLidas = mensagens.filter((m) => m.pasta === "entrada" && m.naoLida).length;

  const contar = (p: PastaInbox) =>
    p === "favoritas" ? mensagens.filter((m) => m.favorita).length : mensagens.filter((m) => m.pasta === p).length;

  const abas: { valor: "todas" | "naoLidas" | "favoritas"; chave: ChaveSemVariaveis }[] = [
    { valor: "todas", chave: "inbox.aba.todas" },
    { valor: "naoLidas", chave: "inbox.aba.naoLidas" },
    { valor: "favoritas", chave: "inbox.pasta.favoritas" },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <CabecalhoPagina
        titulo={texto("inbox.titulo")}
        subtitulo={texto("inbox.resumoConversas", undefined, { naoLidas, conversas: mensagens.length })}
        acoes={
          <>
            <Menu
              rotulo={texto("inbox.acoes")}
              itens={[
                { rotulo: texto("inbox.marcarTudo"), onSelect: () => undefined },
                { rotulo: texto("inbox.configurar"), onSelect: () => undefined },
              ]}
              gatilho={(props) => <IconButton {...props} rotulo={texto("inbox.acoes")} icone={<IconeTresPontos />} />}
            />
          </>
        }
      />

      <BarraFiltros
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
                <span {...props} style={{ display: "inline-flex" }}>
                  <PilulaFiltro>
                    {pasta === "entrada" ? texto("inbox.todasAsCaixas") : texto(CHAVE_PASTA[pasta])}
                  </PilulaFiltro>
                </span>
              )}
            />
            <PilulaFiltro
              onClick={() => {
                setPasta("entrada");
                setAba(aba === "todas" ? "naoLidas" : "todas");
              }}
            >
              {texto("inbox.filtros")}
            </PilulaFiltro>
          </>
        }
        acoes={
          <>
            <Button
              variante="secundaria"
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
      />

      <CartaoPainel>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 340px) minmax(0, 1fr)", gap: 0, margin: "-18px", minHeight: 560 }}>
          <div style={{ borderRight: "1px solid var(--mb-border)", display: "flex", flexDirection: "column" }}>
            <div style={{ padding: "11px 12px", borderBottom: "1px solid var(--mb-border)" }}>
              <Segmentado
                larguraCheia
                rotulo={texto("inbox.abas")}
                valor={aba}
                aoMudar={setAba}
                opcoes={abas.map((a) => ({ valor: a.valor, rotulo: texto(a.chave) }))}
              />
            </div>
            <div style={{ display: "flex", flexDirection: "column", overflowY: "auto" }}>
              {daPasta.length === 0 ? (
                <div style={{ padding: "24px 0", textAlign: "center", fontSize: 13, color: "var(--mb-text-3)" }}>
                  {texto("inbox.vazio")}
                </div>
              ) : (
                daPasta.map((m) => {
                  const ativa = selecionada?.id === m.id;
                  return (
                    <button
                      key={m.id}
                      onClick={() => setSelecionadaId(m.id)}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "28px minmax(0, 1fr) auto",
                        alignItems: "start",
                        gap: 10,
                        padding: "10px 13px",
                        border: "none",
                        borderBottom: "1px solid var(--mb-border)",
                        background: ativa ? "var(--p-inset, var(--mb-surface-2))" : "transparent",
                        cursor: "pointer",
                        fontFamily: "inherit",
                        textAlign: "left",
                      }}
                    >
                      <Avatar name={m.remetente} initials={m.iniciais} size="xs" />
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

          <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
            {selecionada ? (
              <>
                <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", borderBottom: "1px solid var(--mb-border)" }}>
                  <Avatar name={selecionada.remetente} initials={selecionada.iniciais} size="sm" />
                  <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                    <span style={{ fontSize: 13, fontWeight: 600 }}>{selecionada.remetente}</span>
                    <span style={{ fontSize: 11.5, color: "var(--mb-text-3)" }}>{selecionada.assunto}</span>
                  </div>
                  <span style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <Button
                      tamanho="sm"
                      variante="secundaria"
                      disabled={!aoResponder || !selecionada.remetenteId}
                      onClick={aoResponder ? () => aoResponder(selecionada) : undefined}
                      title={aoResponder && selecionada.remetenteId ? undefined : "Sem o id de quem mandou não dá para responder."}
                    >
                      {texto("inbox.responder")}
                    </Button>
                    <Button
                      tamanho="sm"
                      variante="secundaria"
                      disabled={!aoEncaminhar}
                      onClick={aoEncaminhar ? () => aoEncaminhar(selecionada) : undefined}
                      title={aoEncaminhar ? undefined : "Encaminhar chega no próximo PR: falta escolher destinatário."}
                    >
                      {texto("inbox.encaminhar")}
                    </Button>
                  </span>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 10, padding: "16px", overflowY: "auto", flex: 1 }}>
                  {selecionada.corpo.split("\n\n").map((paragrafo, i) => (
                    <div key={i} style={{ display: "flex", flexDirection: "column", gap: 4, maxWidth: "78%" }}>
                      <span
                        style={{
                          background: "var(--p-inset, var(--mb-surface-2))",
                          borderRadius: 10,
                          padding: "10px 12px",
                          fontSize: 12.5,
                          lineHeight: 1.5,
                          color: "var(--mb-text)",
                        }}
                      >
                        {paragrafo}
                      </span>
                      <span style={{ fontSize: 11, color: "var(--mb-text-3)" }}>
                        {selecionada.remetente.split(" ")[0]} · {selecionada.quando}
                      </span>
                    </div>
                  ))}
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 16px", borderTop: "1px solid var(--mb-border)" }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <Field
                      rotulo={texto("inbox.responderPara", undefined, { nome: selecionada.remetente })}
                      rotuloOculto
                      placeholder={texto("inbox.responderPara", undefined, { nome: selecionada.remetente })}
                      value={resposta}
                      onChange={(e) => setResposta(e.target.value)}
                    />
                  </div>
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
    </div>
  );
}
