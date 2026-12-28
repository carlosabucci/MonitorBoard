import { useMemo, useState } from "react";
import { Button, Card, IconButton, Menu } from "@monitorboard/ui-kit";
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
};

const MENSAGENS_DEMO: MensagemInbox[] = [
  {
    id: "m1",
    remetente: "Marina Prado",
    iniciais: "MP",
    assunto: "Proposta da Aurora pronta para revisão",
    previa: "Fechei o escopo com o cliente ontem à tarde. Falta você aprovar o prazo da terceira fase antes de eu mandar.",
    corpo:
      "Fechei o escopo com o cliente ontem à tarde. São três fases, e a terceira depende do material que eles prometeram para janeiro.\n\nFalta você aprovar o prazo da terceira fase antes de eu mandar. Se aprovar hoje, sai ainda nesta semana.",
    quando: "09:12",
    pasta: "entrada",
    naoLida: true,
    favorita: true,
  },
  {
    id: "m2",
    remetente: "Rafael Nunes",
    iniciais: "RN",
    assunto: "Contrato do Cais Digital: falta a cláusula de suporte",
    previa: "Revisei o contrato inteiro. Só falta a cláusula de suporte, que ficou em aberto na última reunião.",
    corpo:
      "Revisei o contrato inteiro. Só falta a cláusula de suporte, que ficou em aberto na última reunião.\n\nSugiro dois dias úteis de resposta e um limite de horas por mês. Se concordar, eu redijo e mando para o jurídico deles.",
    quando: "08:40",
    pasta: "entrada",
    naoLida: true,
  },
  {
    id: "m3",
    remetente: "Bia Ferraz",
    iniciais: "BF",
    assunto: "Onboarding da equipe de campo: cronograma",
    previa: "Anexei o cronograma do onboarding com as duas semanas de treinamento e os responsáveis de cada bloco.",
    corpo:
      "Anexei o cronograma do onboarding com as duas semanas de treinamento e os responsáveis de cada bloco.\n\nO único ponto que ainda não fechei é quem cobre a operação enquanto o time está em treinamento. Aceito sugestão.",
    quando: "ontem",
    pasta: "entrada",
    favorita: true,
  },
  {
    id: "m4",
    remetente: "Lucas Campos",
    iniciais: "LC",
    assunto: "Relatório de outubro",
    previa: "O relatório de outubro está fechado, com os números de entrega e o tempo médio por tarefa.",
    corpo:
      "O relatório de outubro está fechado, com os números de entrega e o tempo médio por tarefa.\n\nO tempo médio caiu de 3,1 para 2,4 dias depois da mudança no fluxo de revisão.",
    quando: "ontem",
    pasta: "entrada",
  },
  {
    id: "m5",
    remetente: "Aurora Ltda.",
    iniciais: "AL",
    assunto: "Re: proposta comercial",
    previa: "Recebemos a proposta e vamos avaliar internamente nesta semana. Qualquer dúvida, avisamos.",
    corpo:
      "Recebemos a proposta e vamos avaliar internamente nesta semana.\n\nQualquer dúvida, avisamos. Obrigado pelo envio.",
    quando: "23 dez",
    pasta: "entrada",
  },
  {
    id: "m6",
    remetente: "Equipe Monitor Board",
    iniciais: "MB",
    assunto: "Fechamento de dezembro",
    previa: "Segue o fechamento de dezembro com receita, despesa e a margem do mês.",
    corpo: "Segue o fechamento de dezembro com receita, despesa e a margem do mês.",
    quando: "22 dez",
    pasta: "enviadas",
  },
  {
    id: "m7",
    remetente: "Ipê Serviços",
    iniciais: "IS",
    assunto: "Renovação do retainer",
    previa: "Podemos conversar sobre a renovação do retainer para o próximo trimestre?",
    corpo:
      "Podemos conversar sobre a renovação do retainer para o próximo trimestre?\n\nSeguimos satisfeitos com o trabalho e queremos ampliar o escopo de suporte.",
    quando: "20 dez",
    pasta: "arquivadas",
  },
  {
    id: "m8",
    remetente: "Newsletter de produto",
    iniciais: "NP",
    assunto: "Cinco padrões de tabela que funcionam",
    previa: "Uma seleção de padrões de tabela para dados densos, com exemplos de alinhamento e hierarquia.",
    corpo: "Uma seleção de padrões de tabela para dados densos, com exemplos de alinhamento e hierarquia.",
    quando: "18 dez",
    pasta: "lixeira",
  },
];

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

export function InboxPage({ mensagens = MENSAGENS_DEMO, pastaInicial = "entrada", aoEscrever, aoResponder, aoEncaminhar }: InboxProps) {
  const [pasta, setPasta] = useState<PastaInbox>(pastaInicial);

  const daPasta = useMemo(
    () => mensagens.filter((m) => (pasta === "favoritas" ? m.favorita : m.pasta === pasta)),
    [mensagens, pasta],
  );

  const [selecionadaId, setSelecionadaId] = useState<string | null>(daPasta[0]?.id ?? null);

  const selecionada = daPasta.find((m) => m.id === selecionadaId) ?? daPasta[0] ?? null;
  const naoLidas = mensagens.filter((m) => m.pasta === "entrada" && m.naoLida).length;

  const contar = (p: PastaInbox) =>
    p === "favoritas" ? mensagens.filter((m) => m.favorita).length : mensagens.filter((m) => m.pasta === p).length;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 600, letterSpacing: "-0.02em", margin: 0 }}>{texto("inbox.titulo")}</h1>
          <div style={{ marginTop: 4, fontSize: 13, color: "var(--mb-text-2)" }}>
            {texto("inbox.resumo", "pt", { naoLidas })}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Button variante="primaria" icone={<IconeEscrever />} onClick={aoEscrever}>
            {texto("inbox.escrever")}
          </Button>
          <Menu
            rotulo={texto("inbox.acoes")}
            itens={[
              { rotulo: texto("inbox.marcarTudo"), onSelect: () => undefined },
              { rotulo: texto("inbox.configurar"), onSelect: () => undefined },
            ]}
            gatilho={(props) => <IconButton {...props} rotulo={texto("inbox.acoes")} icone={<IconeTresPontos />} />}
          />
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "188px minmax(0, 1fr) 360px", gap: 16, alignItems: "start" }}>
        <Card>
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            {PASTAS.map((p) => {
              const ativa = pasta === p;
              return (
                <button
                  key={p}
                  onClick={() => {
                    setPasta(p);
                    setSelecionadaId(null);
                  }}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    padding: "7px 9px",
                    borderRadius: 8,
                    border: "none",
                    background: ativa ? "var(--mb-surface-2)" : "transparent",
                    color: ativa ? "var(--mb-text)" : "var(--mb-text-2)",
                    fontSize: 13,
                    fontWeight: ativa ? 600 : 450,
                    cursor: "pointer",
                    fontFamily: "inherit",
                    textAlign: "left",
                  }}
                >
                  <span>{texto(CHAVE_PASTA[p])}</span>
                  <span style={{ fontSize: 11.5, color: "var(--mb-text-3)", fontVariantNumeric: "tabular-nums" }}>
                    {contar(p)}
                  </span>
                </button>
              );
            })}
          </div>
        </Card>

        <Card>
          {daPasta.length === 0 ? (
            <div style={{ padding: "28px 0", textAlign: "center", fontSize: 13, color: "var(--mb-text-3)" }}>
              {texto("inbox.vazio")}
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column" }}>
              {daPasta.map((m) => {
                const ativa = selecionada?.id === m.id;
                return (
                  <button
                    key={m.id}
                    onClick={() => setSelecionadaId(m.id)}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "30px minmax(0, 1fr) auto",
                      alignItems: "start",
                      gap: 10,
                      padding: "10px 8px",
                      border: "none",
                      borderBottom: "1px solid var(--mb-border)",
                      borderRadius: 8,
                      background: ativa ? "var(--mb-surface-2)" : "transparent",
                      cursor: "pointer",
                      fontFamily: "inherit",
                      textAlign: "left",
                    }}
                  >
                    <span
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: 999,
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 10,
                        fontWeight: 600,
                        color: "#fff",
                        background: "linear-gradient(135deg, #5b5b60, #2f2f33)",
                      }}
                    >
                      {m.iniciais}
                    </span>
                    <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                      <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
                        {m.naoLida ? (
                          <span
                            style={{ width: 6, height: 6, borderRadius: 999, background: "var(--mb-accent)", flex: "0 0 auto" }}
                            aria-hidden="true"
                          />
                        ) : null}
                        <span style={{ fontWeight: m.naoLida ? 600 : 500, color: "var(--mb-text)" }}>{m.remetente}</span>
                      </span>
                      <span
                        style={{
                          fontSize: 12.5,
                          fontWeight: m.naoLida ? 600 : 450,
                          color: "var(--mb-text)",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {m.assunto}
                      </span>
                      <span
                        style={{
                          fontSize: 12,
                          color: "var(--mb-text-3)",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {m.previa}
                      </span>
                    </span>
                    <span style={{ fontSize: 11.5, color: "var(--mb-text-3)", whiteSpace: "nowrap" }}>{m.quando}</span>
                  </button>
                );
              })}
            </div>
          )}
        </Card>

        <Card>
          {selecionada ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div>
                <div style={{ fontSize: 15, fontWeight: 600, letterSpacing: "-0.01em", lineHeight: 1.3 }}>
                  {selecionada.assunto}
                </div>
                <div style={{ marginTop: 6, fontSize: 12.5, color: "var(--mb-text-2)" }}>
                  {selecionada.remetente} · {selecionada.quando}
                </div>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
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
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {selecionada.corpo.split("\n\n").map((paragrafo, i) => (
                  <p key={i} style={{ margin: 0, fontSize: 13, lineHeight: 1.55, color: "var(--mb-text-2)" }}>
                    {paragrafo}
                  </p>
                ))}
              </div>
            </div>
          ) : (
            <div style={{ padding: "28px 0", textAlign: "center", fontSize: 13, color: "var(--mb-text-3)" }}>
              {texto("inbox.selecione")}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
