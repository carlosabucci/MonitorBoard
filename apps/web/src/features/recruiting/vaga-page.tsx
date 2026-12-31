import { useCallback, useEffect, useMemo, useState } from "react";
import { Button, CartaoPainel, ConteudoDaPagina, Menu } from "@monitorboard/ui-kit";
import { LinkPublicoDaVaga } from "./link-publico-da-vaga";
import { NovoCandidatoModal } from "./novo-candidato-modal";
import { MarcarEntrevistaModal, type DadosDaEntrevista } from "./marcar-entrevista-modal";
import { AvaliarEntrevistaModal, type DadosDoFeedback } from "./avaliar-entrevista-modal";
import { texto, type ChaveSemVariaveis } from "@monitorboard/i18n";
import { ConteudoDaTela } from "../../components/conteudo-da-tela";
import { formatarData, formatarDataHora } from "../../lib/format";
import { formatarRemuneracao, rotuloDoContrato, rotuloDoModelo, rotuloDaSenioridade } from "../../contratacao-dados";
import {
  candidatosApi,
  type CandidatoDaVaga,
  type EntrevistaDaVaga,
  type EtapaVaga,
  type EventoDeEtapa,
  type VagaContratacao,
} from "../../api";

/**
 * A vaga de recrutamento, aberta a partir do cartão (#963).
 *
 * Não existe referência desenhada para esta tela: o `contratacao.html` mostra a
 * vaga como cartão e o candidato só como contagem. Por isso a linguagem é a da
 * página da pessoa (Equipe) — botão redondo de voltar, migalha, cartões com
 * título e o mesmo espaçamento —, que é o detalhe já aprovado do produto.
 *
 * O que a tela mostra: o pipeline por etapa (quem está em cada uma), o
 * candidato escolhido com os dados dele, a mudança de etapa e as entrevistas
 * marcadas. Cada escrita chama a API e usa a resposta, sem inventar estado.
 */

/** As etapas do funil, na ordem em que o processo anda, com o rótulo que a tela já usa. */
const ETAPAS: EtapaVaga[] = ["screening", "technical", "interview", "offer", "hired", "rejected"];

const CHAVE_DA_ETAPA: Record<EtapaVaga, ChaveSemVariaveis> = {
  screening: "contratacao.etapa.triagem",
  technical: "vaga.etapa.tecnica",
  interview: "contratacao.etapa.entrevista",
  offer: "contratacao.etapa.proposta",
  hired: "contratacao.etapa.contratado",
  rejected: "vaga.etapa.recusado",
};

const FRACA = { fontSize: 12.5, color: "var(--mb-text-3)" } as const;

const rotuloDaEtapa = (etapa: EtapaVaga): string => texto(CHAVE_DA_ETAPA[etapa] ?? "vaga.etapa.tecnica");

/** A recomendação do feedback em texto, como a API guarda. */
const CHAVE_DA_RECOMENDACAO: Record<
  "seguir" | "nao_seguir" | "talvez",
  "entrevista.recomendacao.seguir" | "entrevista.recomendacao.nao_seguir" | "entrevista.recomendacao.talvez"
> = {
  seguir: "entrevista.recomendacao.seguir",
  nao_seguir: "entrevista.recomendacao.nao_seguir",
  talvez: "entrevista.recomendacao.talvez",
};

export type VagaPageProps = {
  /** A vaga escolhida no quadro. */
  vaga: VagaContratacao;
  /** Volta para o quadro de contratação. */
  aoVoltar: () => void;
  /** Quem pode entrevistar: o time, com id e nome. */
  pessoas?: { id: string; nome: string }[];
};

export function VagaPage({ vaga, aoVoltar, pessoas = [] }: VagaPageProps) {
  const [candidatos, setCandidatos] = useState<CandidatoDaVaga[]>([]);
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [entrevistas, setEntrevistas] = useState<EntrevistaDaVaga[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [falha, setFalha] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [novoAberto, setNovoAberto] = useState(false);
  const [entrevistaAberta, setEntrevistaAberta] = useState(false);
  const [eventos, setEventos] = useState<EventoDeEtapa[]>([]);
  /** Entrevista que está sendo avaliada; `null` com o formulário fechado. */
  const [avaliando, setAvaliando] = useState<EntrevistaDaVaga | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setFalha(false);
    try {
      const lista = await candidatosApi.listar(vaga.id);
      setCandidatos(lista);
      setEscolhido((atual) => atual ?? lista[0]?.id ?? null);
    } catch {
      setFalha(true);
      setCandidatos([]);
    } finally {
      setCarregando(false);
    }
  }, [vaga.id]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const candidato = useMemo(
    () => candidatos.find((c) => c.id === escolhido) ?? null,
    [candidatos, escolhido],
  );

  // Histórico de etapa do candidato escolhido (#963). Vem junto com a lista e é
  // relido depois de cada mudança, porque a resposta do PATCH é o candidato
  // atualizado e não a linha do tempo inteira.
  useEffect(() => {
    if (!candidato) {
      setEventos([]);
      return;
    }
    setEventos(candidato.stageEvents ?? []);
    let atual = true;
    candidatosApi
      .eventosDeEtapa(candidato.id)
      .then((lista) => {
        if (atual) setEventos(lista);
      })
      .catch(() => {
        // Falha aqui não apaga o que já veio na lista: a linha do tempo é
        // secundária e a ficha continua útil sem ela.
      });
    return () => {
      atual = false;
    };
  }, [candidato]);

  useEffect(() => {
    if (!candidato) {
      setEntrevistas([]);
      return;
    }
    let atual = true;
    candidatosApi
      .entrevistas(candidato.id)
      .then((lista) => {
        if (atual) setEntrevistas(lista);
      })
      .catch(() => {
        if (atual) setEntrevistas([]);
      });
    return () => {
      atual = false;
    };
  }, [candidato]);

  /**
   * Move o candidato de etapa. A resposta da API é o estado novo: a lista é
   * atualizada com ela, sem reordenar por conta própria nem inventar posição.
   */
  const mover = async (destino: EtapaVaga) => {
    if (!candidato) return;
    setErro(null);
    try {
      const atualizado = await candidatosApi.mover(candidato.id, destino);
      setCandidatos((lista) => lista.map((c) => (c.id === atualizado.id ? atualizado : c)));
    } catch {
      setErro(texto("vaga.erro.mover"));
    }
  };

  const porEtapa = (etapa: EtapaVaga) => candidatos.filter((c) => c.stage === etapa);

  return (
    <ConteudoDaPagina detalhe gap={0}>
      {/* Cabeçalho do `detalhe.html`, o mesmo da página da pessoa: botão redondo
          de voltar (34x34), a migalha "Contratação" ao lado e a ação à direita. */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
        <button
          type="button"
          onClick={aoVoltar}
          aria-label={texto("vaga.voltar")}
          style={{
            width: 34,
            height: 34,
            borderRadius: "50%",
            border: "1px solid var(--mb-border)",
            background: "var(--mb-surface)",
            color: "var(--mb-text)",
            display: "grid",
            placeItems: "center",
            cursor: "pointer",
            padding: 0,
          }}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m15 18-6-6 6-6" />
          </svg>
        </button>
        <span style={{ fontSize: 14, color: "var(--mb-text-2)" }}>{texto("nav.contratacao")}</span>
        <span style={{ marginLeft: "auto" }}>
          <Button variante="primaria" onClick={() => setNovoAberto(true)}>
            {texto("candidato.novo.titulo")}
          </Button>
        </span>
      </div>

      {/* `.det-title` da referência é um `h1` de 28px/600. */}
      <h1 style={{ fontSize: 28, fontWeight: 600, letterSpacing: "-0.022em", margin: "0 0 18px" }}>{vaga.title}</h1>

      <div style={{ fontSize: 13.5, color: "var(--mb-text-2)", marginBottom: 26 }}>
        {vaga.dept} · {rotuloDaEtapa(vaga.stage)} ·{" "}
        {texto("vaga.candidatos", undefined, { n: candidatos.length })}
      </div>

      <ConteudoDaTela falha={falha} vazio={!carregando && candidatos.length === 0} aoTentarDeNovo={() => void carregar()}>
        {/* O anúncio da vaga (#952): o que o cartão do quadro só mostra em
            etiqueta, aqui aparece por extenso. Campo sem valor não é desenhado —
            vaga antiga não tem país nem contrato, e "—" em seis linhas não ajuda. */}
        {(() => {
          const linhas: { rotulo: string; valor: string }[] = [];
          if (vaga.senioridade) {
            linhas.push({ rotulo: texto("vaga.sobre.senioridade"), valor: rotuloDaSenioridade(vaga.senioridade) });
          }
          if (vaga.modeloTrabalho) {
            linhas.push({
              rotulo: texto("vaga.sobre.modelo"),
              valor: vaga.cidade
                ? `${rotuloDoModelo(vaga.modeloTrabalho)} · ${vaga.cidade}`
                : rotuloDoModelo(vaga.modeloTrabalho),
            });
          }
          if (vaga.pais) {
            linhas.push({
              rotulo: texto("vaga.sobre.local"),
              valor: vaga.regiao ? `${vaga.regiao} · ${vaga.pais}` : vaga.pais,
            });
          }
          if (vaga.tipoContrato) {
            linhas.push({ rotulo: texto("vaga.sobre.contrato"), valor: rotuloDoContrato(vaga.tipoContrato) });
          }
          // O mesmo formatador do cartão: faixa, moeda e período saem iguais aqui
          // e no quadro, sem duas regras para o mesmo número.
          const remuneracao = formatarRemuneracao(vaga);
          if (remuneracao) linhas.push({ rotulo: texto("vaga.sobre.remuneracao"), valor: remuneracao });
          if (vaga.deadline) linhas.push({ rotulo: texto("vaga.sobre.prazo"), valor: formatarData(vaga.deadline) });
          const requisitos = (vaga.requisitos ?? []).filter(Boolean);
          if (linhas.length === 0 && requisitos.length === 0 && !vaga.linkVaga) return null;
          return (
            <CartaoPainel titulo={texto("vaga.sobre.titulo")}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "6px 18px", marginTop: 8 }}>
                {linhas.map((l) => (
                  <div key={l.rotulo} style={{ display: "flex", gap: 8, fontSize: 13 }}>
                    <span style={{ color: "var(--mb-text-3)" }}>{l.rotulo}</span>
                    <span>{l.valor}</span>
                  </div>
                ))}
              </div>
              {requisitos.length > 0 ? (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
                  {requisitos.map((r) => (
                    <span
                      key={r}
                      style={{ fontSize: 12, padding: "2px 8px", borderRadius: 999, border: "1px solid var(--mb-border)", color: "var(--mb-text-2)" }}
                    >
                      {r}
                    </span>
                  ))}
                </div>
              ) : null}
              {vaga.linkVaga ? (
                <a
                  href={vaga.linkVaga}
                  target="_blank"
                  rel="noreferrer noopener"
                  style={{ display: "inline-block", marginTop: 10, fontSize: 12.5, color: "var(--mb-accent)" }}
                >
                  {texto("vaga.sobre.anuncio")}
                </a>
              ) : null}
            </CartaoPainel>
          );
        })()}

        {/* Link público (#966): a configuração mora dentro da vaga, onde quem
            divulga já está. Sem login, quem tem o endereço se candidata. */}
        <CartaoPainel titulo={texto("vaga.link.titulo")}>
          <LinkPublicoDaVaga vagaId={vaga.id} />
        </CartaoPainel>

        {/* Pipeline: uma coluna por etapa, na ordem do processo. */}
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${ETAPAS.length}, minmax(0, 1fr))`, gap: 12, marginTop: 4 }}>
          {ETAPAS.map((etapa) => {
            const lista = porEtapa(etapa);
            return (
              <div key={etapa} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", fontSize: 12.5, color: "var(--mb-text-3)" }}>
                  <span style={{ fontWeight: 600, color: "var(--mb-text-2)" }}>{rotuloDaEtapa(etapa)}</span>
                  <span>{lista.length}</span>
                </div>
                {lista.length === 0 ? (
                  <div style={{ fontSize: 12.5, color: "var(--mb-text-3)", padding: "10px 0" }}>{texto("contratacao.colunaVazia")}</div>
                ) : (
                  lista.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setEscolhido(c.id)}
                      aria-pressed={c.id === escolhido}
                      style={{
                        textAlign: "left",
                        padding: "9px 10px",
                        borderRadius: 10,
                        border: `1px solid ${c.id === escolhido ? "var(--mb-accent)" : "var(--mb-border)"}`,
                        background: "var(--mb-surface)",
                        color: "var(--mb-text)",
                        cursor: "pointer",
                        display: "flex",
                        flexDirection: "column",
                        gap: 3,
                      }}
                    >
                      <span style={{ fontSize: 13.5, fontWeight: 500 }}>{c.name}</span>
                      <span style={{ fontSize: 12, color: "var(--mb-text-3)" }}>{c.email}</span>
                    </button>
                  ))
                )}
              </div>
            );
          })}
        </div>

        {candidato ? (
          <div style={{ marginTop: 18 }}>
            <CartaoPainel titulo={candidato.name} subtitulo={candidato.email}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 10 }}>
                <span style={FRACA}>{texto("vaga.candidato.etapa")}</span>
                <Menu
                  rotulo={texto("vaga.candidato.mover")}
                  itens={ETAPAS.map((e) => ({
                    rotulo: rotuloDaEtapa(e),
                    selecionado: e === candidato.stage,
                    onSelect: () => void mover(e),
                  }))}
                  gatilho={(props) => (
                    <Button {...props} variante="secundaria" tamanho="sm">
                      {rotuloDaEtapa(candidato.stage)}
                    </Button>
                  )}
                />
                {candidato.source ? (
                  <span style={FRACA}>{texto("vaga.candidato.origem", undefined, { origem: candidato.source })}</span>
                ) : null}
              </div>
              {erro ? (
                <p role="alert" style={{ margin: "10px 0 0", fontSize: 12.5, color: "var(--mb-danger)" }}>{erro}</p>
              ) : null}

              {/* Linha do tempo da etapa (#963): o histórico já era gravado a cada
                  mudança; aqui ele aparece, do mais recente para o mais antigo. */}
              <div style={{ marginTop: 16 }}>
                <span style={{ fontSize: 13.5, fontWeight: 600 }}>{texto("vaga.historico.titulo")}</span>
                {eventos.length === 0 ? (
                  <div style={{ ...FRACA, marginTop: 6 }}>{texto("vaga.historico.vazio")}</div>
                ) : (
                  <ol style={{ margin: "8px 0 0", padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 6 }}>
                    {eventos.map((evento) => (
                      <li key={evento.id} style={{ display: "flex", alignItems: "baseline", gap: 8, fontSize: 13 }}>
                        <span style={{ color: "var(--mb-text-3)", fontVariantNumeric: "tabular-nums", minWidth: 84 }}>
                          {formatarData(evento.at)}
                        </span>
                        <span>
                          {evento.from
                            ? texto("vaga.historico.moveu", undefined, {
                                de: rotuloDaEtapa(evento.from),
                                para: rotuloDaEtapa(evento.to),
                              })
                            : texto("vaga.historico.entrou", undefined, { etapa: rotuloDaEtapa(evento.to) })}
                        </span>
                        <span style={{ color: "var(--mb-text-3)" }}>
                          {texto("vaga.historico.por", undefined, { quem: evento.by.name })}
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>

              <div style={{ marginTop: 16 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 8 }}>
                  <span style={{ fontSize: 13.5, fontWeight: 600 }}>{texto("vaga.entrevistas.titulo")}</span>
                  <Button variante="secundaria" tamanho="sm" onClick={() => setEntrevistaAberta(true)}>
                    {texto("entrevista.nova.titulo")}
                  </Button>
                </div>
                {entrevistas.length === 0 ? (
                  <div style={FRACA}>{texto("vaga.entrevistas.vazio")}</div>
                ) : (
                  entrevistas.map((e) => (
                    <div key={e.id} style={{ padding: "6px 0", borderBottom: "1px solid var(--mb-border)" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 13 }}>
                        <span>{formatarDataHora(e.scheduledAt)}</span>
                        <span style={{ color: "var(--mb-text-3)" }}>
                          {e.interviewers.map((p) => p.name).join(", ") || "—"}
                        </span>
                        <Button variante="fantasma" tamanho="sm" onClick={() => setAvaliando(e)}>
                          {texto("entrevista.avaliar")}
                        </Button>
                      </div>
                      {/* O que saiu da entrevista (#963): um registro por
                          entrevistador, com nota e recomendação. */}
                      {(e.feedback ?? []).map((f) => (
                        <div key={f.id} style={{ display: "flex", flexWrap: "wrap", gap: 8, fontSize: 12.5, color: "var(--mb-text-2)", padding: "2px 0 0 0" }}>
                          <span style={{ fontVariantNumeric: "tabular-nums" }}>
                            {texto("entrevista.feedback.nota", undefined, { nota: f.score })}
                          </span>
                          <span>{texto(CHAVE_DA_RECOMENDACAO[f.recommendation])}</span>
                          <span style={{ color: "var(--mb-text-3)" }}>
                            {texto("entrevista.feedback.por", undefined, { quem: f.author.name })}
                          </span>
                        </div>
                      ))}
                    </div>
                  ))
                )}
              </div>
            </CartaoPainel>
          </div>
        ) : null}
      </ConteudoDaTela>

      <MarcarEntrevistaModal
        aberto={entrevistaAberta}
        onFechar={() => setEntrevistaAberta(false)}
        pessoas={pessoas}
        aoSalvar={async (dados: DadosDaEntrevista) => {
          if (!candidato) return;
          const marcada = await candidatosApi.marcarEntrevista(candidato.id, dados);
          setEntrevistas((lista) => [...lista, marcada].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt)));
        }}
      />

      <AvaliarEntrevistaModal
        aberto={avaliando !== null}
        onFechar={() => setAvaliando(null)}
        quando={avaliando ? formatarDataHora(avaliando.scheduledAt) : ""}
        aoSalvar={async (dados: DadosDoFeedback) => {
          if (!avaliando) return;
          const salvo = await candidatosApi.avaliarEntrevista(avaliando.id, dados);
          setEntrevistas((lista) =>
            lista.map((e) =>
              e.id !== avaliando.id
                ? e
                : {
                    ...e,
                    feedback: [...(e.feedback ?? []).filter((f) => f.id !== salvo.id), salvo],
                  },
            ),
          );
        }}
      />

      <NovoCandidatoModal
        aberto={novoAberto}
        onFechar={() => setNovoAberto(false)}
        aoSalvar={async (dados) => {
          const criado = await candidatosApi.criar(vaga.id, dados);
          setCandidatos((lista) => [criado, ...lista]);
          setEscolhido(criado.id);
        }}
      />
    </ConteudoDaPagina>
  );
}
