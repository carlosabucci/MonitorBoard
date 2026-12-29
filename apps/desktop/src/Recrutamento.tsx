import { Badge, Button, IconButton, Menu, CartaoNumero, CartaoPainel } from "@monitorboard/ui-kit";
import { texto } from "./i18n";


/**
 * Contratação — refeita fiel à referência (`docs/design/mockups/contratacao.html`
 * e a imagem que o dono do produto mandou): cabeçalho com resumo e "Convidar
 * recrutador", barra de filtros com "Exportar" e "Nova vaga", quatro cartões de
 * número no estilo da Visão geral e o quadro por etapa.
 *
 * **Sem backend, sem número.** O sistema não tem módulo de contratação (é a
 * #419), então a tela nasce vazia: cada coluna diz que não há candidato, os
 * cartões mostram 0 ou "—" e o tempo médio de fechamento fica indisponível.
 * Nenhum candidato de exemplo entra aqui.
 */

export type Etapa = "triagem" | "entrevista" | "proposta" | "contratado";

export type Candidato = {
  id: string;
  vaga: string;
  etapa: Etapa;
  /** Linha de contexto do cartão: "12 candidatos · remoto", "Entrevista técnica · 28 dez". */
  meta: string;
  tags: string[];
  donoNome: string;
  donoIniciais: string;
  status: string;
};

export type RecrutamentoProps = {
  candidatos?: Candidato[];
  /** Vagas abertas hoje. Sem backend, 0. */
  vagasAbertas?: number;
  /** Tempo médio de fechamento em dias; `null` quando não há fonte. */
  tempoFechamentoDias?: number | null;
};

/**
 * Conteúdo de demonstração, copiado da referência (`contratacao.html`), igual ao
 * que a Visão geral faz: enquanto o módulo não existe, a tela mostra o desenho
 * cheio e diz "dados de demonstração". Com API real, nada disso entra: ou vem
 * dado de verdade, ou a coluna fica vazia.
 */
const DEMO_CANDIDATOS: Candidato[] = [
  { id: "d1", vaga: "Backend júnior (Rust)", etapa: "triagem", meta: "12 candidatos · remoto", tags: ["Rust", "júnior"], donoNome: "Diego Prado", donoIniciais: "DP", status: "Triagem" },
  { id: "d2", vaga: "Design pleno (produto)", etapa: "triagem", meta: "8 candidatos · híbrido", tags: ["Figma", "pleno"], donoNome: "Ana Ribeiro", donoIniciais: "AR", status: "Triagem" },
  { id: "d3", vaga: "QA (automação)", etapa: "triagem", meta: "6 candidatos · remoto", tags: ["Playwright", "pleno"], donoNome: "Bruno Salles", donoIniciais: "BS", status: "Triagem" },
  { id: "d4", vaga: "Backend júnior (Rust)", etapa: "entrevista", meta: "Entrevista técnica · 28 dez, 14:30", tags: ["Rust", "live code"], donoNome: "Diego Prado", donoIniciais: "DP", status: "Entrevista" },
  { id: "d5", vaga: "Design pleno (produto)", etapa: "entrevista", meta: "Portfólio · 29 dez, 10:00", tags: ["Case", "portfólio"], donoNome: "Marina Alves", donoIniciais: "MA", status: "Entrevista" },
  { id: "d6", vaga: "QA (automação)", etapa: "proposta", meta: "Proposta enviada · 26 dez", tags: ["Proposta", "R$ 9.800"], donoNome: "Rafael Lima", donoIniciais: "RL", status: "Aguardando" },
  { id: "d7", vaga: "Frontend pleno", etapa: "contratado", meta: "Começa em 05 jan 2027", tags: ["Contratado", "efetivo"], donoNome: "Rafael Lima", donoIniciais: "RL", status: "Contratado" },
];

const ETAPAS: { chave: Etapa; tom: string }[] = [
  { chave: "triagem", tom: "var(--p-suave, #6e6e73)" },
  { chave: "entrevista", tom: "var(--p-suave, #6e6e73)" },
  { chave: "proposta", tom: "#b25e09" },
  { chave: "contratado", tom: "var(--p-verde, #0f7a4f)" },
];

const IconeTresPontos = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="5" cy="12" r="1.7" />
    <circle cx="12" cy="12" r="1.7" />
    <circle cx="19" cy="12" r="1.7" />
  </svg>
);

const IconePessoaMais = () => (
  <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" width="14" height="14">
    <circle cx="6" cy="5.5" r="2.5" stroke="currentColor" strokeWidth="1.3" />
    <path d="M1.5 13.5c0-2.2 2-3.5 4.5-3.5s4.5 1.3 4.5 3.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    <path d="M12.5 5v4M10.5 7h4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
  </svg>
);

const IconeDownload = () => (
  <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" width="14" height="14">
    <path d="M8 2v8m0 0 3-3m-3 3L5 7M3 13h10" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconeMais = () => (
  <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" width="14" height="14">
    <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

/** Etiqueta de filtro: pílula clara com a seta, como na referência. */
function Filtro({ children }: { children: React.ReactNode }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 7,
        height: 34,
        padding: "0 12px",
        borderRadius: 9,
        fontSize: 13,
        color: "var(--p-texto, #1d1d1f)",
        background: "var(--p-inset, #f4f4f5)",
      }}
    >
      {children}
      <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
        <path d="M2.2 4l2.8 2.8L7.8 4" stroke="var(--p-seta, #8b8b90)" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

function CartaoCandidato({ candidato }: { candidato: Candidato }) {
  return (
    <div
      style={{
        background: "var(--p-painel, #fff)",
        border: "1px solid var(--p-linha, #ececef)",
        borderRadius: 12,
        padding: "14px 14px 12px",
        display: "flex",
        flexDirection: "column",
        gap: 8,
      }}
    >
      <div style={{ fontSize: 14.5, fontWeight: 600, color: "var(--p-texto, #1d1d1f)" }}>{candidato.vaga}</div>
      <div style={{ fontSize: 12.5, color: "var(--p-suave, #6e6e73)" }}>{candidato.meta}</div>

      {candidato.tags.length > 0 && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {candidato.tags.map((tag) => (
            <span
              key={tag}
              style={{
                fontSize: 11.5,
                color: "var(--p-chip-texto, var(--p-texto, #4b4b53))",
                background: "var(--p-chip-fundo, var(--p-chip, #f7f7f7))",
                border: "1px solid var(--p-chip-borda, #8a8a8f)",
                borderRadius: 6,
                padding: "2px 8px",
                lineHeight: 1.35,
              }}
            >
              {tag}
            </span>
          ))}
        </div>
      )}

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 2 }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 12.5, color: "var(--p-dono-texto, #333338)" }}>
          <span
            aria-hidden="true"
            style={{
              width: 22,
              height: 22,
              borderRadius: 999,
              background: "var(--p-avatar, rgba(255,255,255,0.10))",
              color: "var(--p-avatar-texto, var(--p-texto, #55555b))",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 10,
              fontWeight: 600,
            }}
          >
            {candidato.donoIniciais}
          </span>
          {candidato.donoNome}
        </span>
        <Badge bolinha tom={candidato.etapa === "contratado" ? "success" : candidato.etapa === "proposta" ? "warn" : "neutral"}>
          {candidato.status}
        </Badge>
      </div>
    </div>
  );
}

export function Recrutamento({
  candidatos,
  vagasAbertas,
  tempoFechamentoDias,
}: RecrutamentoProps) {
  // Sem lista da API, a tela roda em demonstração: conteúdo da referência e o
  // rótulo na linha de resumo, como a Visão geral faz.
  const demonstracao = candidatos === undefined;
  const lista = candidatos ?? DEMO_CANDIDATOS;
  const vagas = vagasAbertas ?? (demonstracao ? 3 : 0);
  const tempo = tempoFechamentoDias === undefined ? (demonstracao ? 18 : null) : tempoFechamentoDias;

  const emProcesso = demonstracao ? 26 : lista.length;
  const emEntrevista = demonstracao ? 2 : lista.filter((c) => c.etapa === "entrevista").length;
  const propostas = demonstracao ? 1 : lista.filter((c) => c.etapa === "proposta").length;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 600, letterSpacing: "-0.02em", margin: 0 }}>{texto("contratacao.titulo")}</h1>
          <div style={{ marginTop: 4, fontSize: 13, color: "var(--p-suave, #6e6e73)" }}>
            {texto("contratacao.resumo", undefined, { processo: emProcesso, vagas })}
            {demonstracao ? " · dados de demonstração" : ""}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Button variante="secundaria" icone={<IconePessoaMais />}>
            {texto("contratacao.convidar")}
          </Button>
          <Menu
            rotulo={texto("contratacao.titulo")}
            itens={[{ rotulo: texto("contratacao.recrutadores"), onSelect: () => undefined }]}
            gatilho={(props) => <IconButton {...props} rotulo={texto("contratacao.titulo")} icone={<IconeTresPontos />} />}
          />
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <Filtro>{texto("contratacao.vagas", undefined, { n: vagas })}</Filtro>
        <Filtro>{texto("contratacao.recrutadores")}</Filtro>
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8 }}>
          <Button variante="secundaria" icone={<IconeDownload />}>
            {texto("contratacao.exportar")}
          </Button>
          <Button variante="primaria" icone={<IconeMais />}>
            {texto("contratacao.novaVaga")}
          </Button>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 16 }}>
        <CartaoNumero titulo={texto("contratacao.candidatosAtivos")} valor={String(emProcesso)} serie={demonstracao ? [14, 17, 16, 20, 19, 23, 22, 26] : undefined} />
        <CartaoNumero titulo={texto("contratacao.emEntrevista")} valor={String(emEntrevista)} serie={demonstracao ? [1, 2, 1, 3, 2, 2, 3, 2] : undefined} />
        <CartaoNumero titulo={texto("contratacao.propostasAbertas")} valor={String(propostas)} serie={demonstracao ? [0, 1, 1, 2, 1, 1, 2, 1] : undefined} />
        <CartaoNumero
          titulo={texto("contratacao.tempoFechamento")}
          valor={tempo === null ? "—" : `${tempo} dias`}
          nota={tempo === null ? texto("relatorios.indisponivel") : undefined}
          serie={demonstracao ? [24, 22, 23, 20, 21, 19, 18, 18] : undefined}
        />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 16, alignItems: "stretch" }}>
        {ETAPAS.map((etapa) => {
          const daEtapa = lista.filter((c) => c.etapa === etapa.chave);
          return (
            <CartaoPainel
              key={etapa.chave}
              titulo={
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  <span style={{ width: 7, height: 7, borderRadius: 999, background: etapa.tom }} aria-hidden="true" />
                  {texto(`contratacao.etapa.${etapa.chave}`)}
                  <span
                    style={{
                      fontSize: 11.5,
                      fontWeight: 600,
                      color: "var(--p-chip-texto, #4b4b53)",
                      background: "var(--p-chip-fundo, #f7f7f7)",
                      borderRadius: 6,
                      padding: "1px 7px",
                    }}
                  >
                    {daEtapa.length}
                  </span>
                </span>
              }
              style={{ padding: "14px 14px 16px", gap: 10, minHeight: 420 }}
            >
              {daEtapa.length === 0 ? (
                <div style={{ fontSize: 12.5, color: "var(--p-suave, #6e6e73)", padding: "10px 2px" }}>
                  {texto("contratacao.colunaVazia")}
                </div>
              ) : (
                daEtapa.map((candidato) => <CartaoCandidato key={candidato.id} candidato={candidato} />)
              )}
            </CartaoPainel>
          );
        })}
      </div>
    </div>
  );
}
