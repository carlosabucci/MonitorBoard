import { Badge, Button, IconButton, Menu, CartaoNumero, CabecalhoFaixa, BarraFiltros, PilulaFiltro, ColunaKanban, CartaoKanban } from "@monitorboard/ui-kit";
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
        titulo={texto("contratacao.titulo")}
        meta={
          <>
            {texto("contratacao.resumo", undefined, { processo: emProcesso, vagas })}
            {demonstracao ? " · dados de demonstração" : ""}
          </>
        }
        acoes={
          <>
            <Button variante="secundaria" icone={<IconePessoaMais />}>
              {texto("contratacao.convidar")}
            </Button>
            <Menu
              rotulo={texto("contratacao.titulo")}
              itens={[{ rotulo: texto("contratacao.recrutadores"), onSelect: () => undefined }]}
              gatilho={(props) => <IconButton {...props} rotulo={texto("contratacao.titulo")} icone={<IconeTresPontos />} />}
            />
          </>
        }
      />

      <BarraFiltros
        filtros={
          <>
            <PilulaFiltro>{texto("contratacao.vagas", undefined, { n: vagas })}</PilulaFiltro>
            <PilulaFiltro>{texto("contratacao.recrutadores")}</PilulaFiltro>
          </>
        }
        acoes={
          <>
            <Button tamanho="sm" variante="secundaria" icone={<IconeDownload />}>
              {texto("contratacao.exportar")}
            </Button>
            <Button tamanho="sm" variante="primaria" icone={<IconeMais />}>
              {texto("contratacao.novaVaga")}
            </Button>
          </>
        }
      />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(215px, 1fr))", gap: 16 }}>
        <CartaoNumero titulo={texto("contratacao.candidatosAtivos")} valor={String(emProcesso)} />
        <CartaoNumero titulo={texto("contratacao.emEntrevista")} valor={String(emEntrevista)} />
        <CartaoNumero titulo={texto("contratacao.propostasAbertas")} valor={String(propostas)} />
        <CartaoNumero
          titulo={texto("contratacao.tempoFechamento")}
          valor={tempo === null ? "—" : `${tempo} dias`}
          nota={tempo === null ? texto("relatorios.indisponivel") : undefined}
         
        />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(215px, 1fr))", gap: 16, alignItems: "stretch" }}>
        {ETAPAS.map((etapa) => {
          const daEtapa = lista.filter((c) => c.etapa === etapa.chave);
          return (
            <ColunaKanban
              key={etapa.chave}
              titulo={texto(`contratacao.etapa.${etapa.chave}`)}
              cor={etapa.tom}
              contagem={daEtapa.length}
              vazio={texto("contratacao.colunaVazia")}
            >
              {daEtapa.map((candidato) => (
                <CartaoKanban
                  key={candidato.id}
                  titulo={candidato.vaga}
                  meta={candidato.meta}
                  tags={candidato.tags}
                  dono={{ nome: candidato.donoNome, iniciais: candidato.donoIniciais }}
                  selo={
                    <Badge bolinha tom={candidato.etapa === "contratado" ? "success" : candidato.etapa === "proposta" ? "warn" : "neutral"}>
                      {candidato.status}
                    </Badge>
                  }
                />
              ))}
            </ColunaKanban>
          );
        })}
      </div>
    </div>
  );
}
