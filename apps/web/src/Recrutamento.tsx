import { Button, IconButton, Menu, CartaoNumero, CabecalhoPagina, PilulaFiltro, ColunaKanban, CartaoKanban, grade } from "@monitorboard/ui-kit";
import { useExportarCsv } from "./use-exportar";
import { ConteudoDaTela } from "./components/conteudo-da-tela";
import { texto, type ChaveSemVariaveis } from "@monitorboard/i18n";
import { mocksAtivos } from "./mocks";
import { useState } from "react";
import { NovaVagaModal } from "./features/recruiting/nova-vaga-modal";
import type { NovaVaga } from "./api";


/**
 * Contratação — refeita fiel à referência (`docs/design/mockups/contratacao.html`
 * e a imagem que o dono do produto mandou): cabeçalho com resumo e "Convidar
 * recrutador", barra de filtros com "Exportar" e "Nova vaga", quatro cartões de
 * número no estilo da Visão geral e o quadro por etapa.
 *
 * **Sem backend, sem número.** O sistema não tem módulo de contratação (é a
 * #419), então em produção a tela nasce vazia: cada coluna diz que não há
 * candidato, os cartões mostram 0 ou "—" e o tempo médio de fechamento fica
 * indisponível. O conteúdo da referência só aparece no modo de demonstração do
 * dev server (`VITE_MOCKS=1`), com o rótulo na faixa, igual às outras telas.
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
  /** Anúncio da vaga, quando a vaga tem link (#952). */
  link?: { href: string; rotulo: string };
};

export type RecrutamentoProps = {
  candidatos?: Candidato[];
  /** Vagas abertas hoje. Sem backend, 0. */
  vagasAbertas?: number;
  /** Tempo médio de fechamento em dias; `null` quando não há fonte. */
  tempoFechamentoDias?: number | null;
  /**
   * Grava a mudança de etapa da vaga (#472). Sem esta função o quadro não é
   * zona de destino: arrastar mostraria um estado que o produto não tem.
   */
  aoMover?: (id: string, etapa: Etapa) => void;
  /**
   * Muda quando a última gravação falhou. Remonta o quadro a partir do estado,
   * porque o arrastar mexe no DOM fora do React (#890).
   */
  chaveDoQuadro?: number;
  /** Vagas com a etapa em gravação: o cartão aparece apagado até o servidor responder (#890). */
  vagasSalvando?: string[];
  /**
   * Cria a vaga (#800). Sem esta função o botão "Nova vaga" não é desenhado:
   * botão que abre formulário sem para onde gravar é o defeito que a #800
   * fechou, e ele não volta por omissão de prop.
   */
  aoCriarVaga?: (dados: NovaVaga) => Promise<void>;
  /** Abre o convite de recrutador (o mesmo `invitesApi` da Equipe). */
  aoConvidarRecrutador?: () => void;
  /**
   * Abre a vaga (#963): o cartão vira o caminho para o pipeline de candidatos.
   * Sem esta função o título do cartão é texto, e o quadro continua só
   * arrastável.
   */
  aoAbrirVaga?: (id: string) => void;
  /**
   * Em que ponto a busca do quadro está (#169). Com a API fora do ar a tela
   * não pode sumir: o cabeçalho é o que diz onde a pessoa está.
   */
  estado?: EstadoDoQuadro;
  /** Quem refaz a busca do quadro. */
  aoTentarDeNovo?: () => void;
};

export type EstadoDoQuadro = "carregando" | "pronto" | "falha" | "sem_acesso";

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

/** Faísca cinza do mockup (`.spark.mute`): as três primeiras não são destaque. */
const CINZA = "var(--p-faisca, #8a8a8a)";
// Séries de demonstração, como o resto do conteúdo desta tela enquanto não há API.
// Valores que desenham o mesmo traço do mockup em cada cartão.
const SERIE_CANDIDATOS = [1, 1, 1.6, 1.4, 2.2, 2.0, 2.8, 2.6, 3];
const SERIE_ENTREVISTA = [0, 0, 1, 1, 1, 1, 1, 1, 1];
const SERIE_PROPOSTA = [0, 0, 1, 1, 1, 1, 1, 1, 1];
const SERIE_TEMPO = [3, 2.7, 2.4, 2.1, 1.7, 1.3, 0.9, 0.5, 0.1];

const IconeVaga = () => (
  <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" width="14" height="14">
    <rect x="2" y="5" width="12" height="8.5" rx="2.6" stroke="currentColor" strokeWidth="1.3" />
    <path d="M6 5V4.2c0-.9.7-1.6 1.6-1.6h.8c.9 0 1.6.7 1.6 1.6V5M2 9.1h12" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
  </svg>
);

const IconePessoas = () => (
  <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" width="14" height="14">
    <circle cx="6.4" cy="5.6" r="2.4" stroke="currentColor" strokeWidth="1.3" />
    <path d="M2 13c0-1.9 1.7-3.2 4.4-3.2s4.4 1.3 4.4 3.2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    <path d="M11 3.8a2.2 2.2 0 0 1 0 4.3M11.6 9.8c1.2.4 1.9 1.3 1.9 2.7" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
  </svg>
);

/** Selo da etapa no desenho do `.pill` do mockup: 20px, 13px/500, bolinha de 6px. */
function SeloEtapa({ texto: rotulo, etapa }: { texto: string; etapa: Etapa }) {
  const cor = etapa === "contratado" ? "var(--mb-accent)" : etapa === "proposta" ? "var(--mb-warn, #d97706)" : etapa === "entrevista" ? "#a1a1aa" : "#8a8a8a";
  // A referência tinge só o "Contratado" (`.pill.acc`); as outras etapas ficam
  // neutras, com a cor na bolinha.
  const tingido = etapa === "contratado";
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        height: 20,
        padding: "0 8px",
        borderRadius: 8,
        background: tingido ? "var(--mb-accent-tint)" : "var(--mb-surface-2)",
        color: tingido ? "var(--mb-accent-ink)" : "var(--mb-text)",
        fontSize: 13,
        fontWeight: 500,
        whiteSpace: "nowrap",
      }}
    >
      <span style={{ width: 6, height: 6, borderRadius: 999, background: cor }} aria-hidden="true" />
      {rotulo}
    </span>
  );
}

const CHAVE_ETAPA: Record<Etapa, ChaveSemVariaveis> = {
  triagem: "contratacao.etapa.triagem",
  entrevista: "contratacao.etapa.entrevista",
  proposta: "contratacao.etapa.proposta",
  contratado: "contratacao.etapa.contratado",
};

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
  aoMover,
  chaveDoQuadro = 0,
  aoAbrirVaga,
  vagasSalvando = [],
  aoCriarVaga,
  aoConvidarRecrutador,
  estado = "pronto",
  aoTentarDeNovo,
}: RecrutamentoProps) {
  // Só com a busca respondida os números do cabeçalho existem: nos outros
  // estados o resumo e as pílulas contariam zero, que é diferente de "não sei".
  const pronto = estado === "pronto";
  const exportar = useExportarCsv();
  const [novaVagaAberta, setNovaVagaAberta] = useState(false);
  // Demonstração só no modo de demonstração do dev server: sem API e sem
  // `VITE_MOCKS`, a tela nasce vazia. Produção não abre com candidato de exemplo.
  const demonstracao = candidatos === undefined && mocksAtivos();
  const lista = candidatos ?? (demonstracao ? DEMO_CANDIDATOS : []);
  const vagas = vagasAbertas ?? (demonstracao ? 3 : 0);
  const tempo = tempoFechamentoDias === undefined ? (demonstracao ? 18 : null) : tempoFechamentoDias;

  // O mockup mostra "6 em processo" no cabeçalho e "26" no cartão de candidatos
  // ativos: são números diferentes (em processo exclui contratado).
  // Dois números diferentes, como no mockup: o cabeçalho conta quem está em
  // processo (sem os contratados) e o cartão conta todos os candidatos ativos.
  const emProcesso = lista.filter((c) => c.etapa !== "contratado").length;
  const candidatosAtivos = demonstracao ? 26 : lista.length;
  const emEntrevista = demonstracao ? 2 : lista.filter((c) => c.etapa === "entrevista").length;
  const propostas = demonstracao ? 1 : lista.filter((c) => c.etapa === "proposta").length;

  /**
   * Teclado: o cartão vai para a coluna vizinha, e quem sabe a ordem das colunas
   * é esta tela. É o mesmo caminho do arrastar, só que sem mouse.
   */
  function moverPorTeclado(id: string, direcao: -1 | 1) {
    if (!aoMover) return;
    const candidato = lista.find((item) => item.id === id);
    if (!candidato) return;
    const indice = ETAPAS.findIndex((etapa) => etapa.chave === candidato.etapa);
    const destino = ETAPAS[indice + direcao];
    if (!destino) return;
    aoMover(id, destino.chave);
  }

  // O arquivo leva o recorte da tela: o filtro de etapa e a busca valem aqui.
  function exportarCandidatos() {
    void exportar(
      texto("contratacao.titulo"),
      [
        { titulo: texto("contratacao.coluna.vaga"), valor: (c: Candidato) => c.vaga },
        { titulo: texto("contratacao.coluna.etapa"), valor: (c: Candidato) => texto(CHAVE_ETAPA[c.etapa]) },
        { titulo: texto("contratacao.coluna.dono"), valor: (c: Candidato) => c.donoNome },
        { titulo: texto("contratacao.coluna.status"), valor: (c: Candidato) => c.status },
        { titulo: texto("contratacao.coluna.contexto"), valor: (c: Candidato) => c.meta },
      ],
      lista,
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, padding: "0 22px 12px 21px" }}>
      <CabecalhoPagina
        titulo={texto("contratacao.titulo")}
        subtitulo={
          pronto ? (
            <>
              {texto("contratacao.resumo", undefined, { processo: emProcesso, vagas })}
              {demonstracao ? " · dados de demonstração" : ""}
            </>
          ) : undefined
        }
        acoes={
          <>
            <Menu
              rotulo={texto("contratacao.titulo")}
              itens={[
                {
                  rotulo: texto("contratacao.convidar"),
                  icone: <IconePessoaMais />,
                  desabilitado: !aoConvidarRecrutador,
                  onSelect: () => aoConvidarRecrutador?.(),
                },
                { rotulo: texto("contratacao.exportarCandidatos"), icone: <IconeDownload />, onSelect: exportarCandidatos },
              ]}
              gatilho={(props) => <IconButton {...props} rotulo={texto("contratacao.maisOpcoes")} icone={<IconeTresPontos />} />}
            />
            {/* O mockup não tem botão visível na faixa: as duas ações moram no ⋯. */}
            {aoCriarVaga ? (
              <Button tamanho="sm" variante="primaria" icone={<IconeMais />} onClick={() => setNovaVagaAberta(true)}>
                {texto("contratacao.novaVaga")}
              </Button>
            ) : null}
          </>
        }
        filtros={
          pronto ? (
            <>
              <PilulaFiltro icone={<IconeVaga />}>{texto("contratacao.vagas", undefined, { n: vagas })}</PilulaFiltro>
              <PilulaFiltro icone={<IconePessoas />}>{texto("contratacao.recrutadores")}</PilulaFiltro>
            </>
          ) : undefined
        }
      />

      {estado === "sem_acesso" ? (
        <p role="status" style={{ margin: 0, fontSize: 13, color: "var(--mb-text-2)" }}>
          {texto("contratacao.semAcesso")}
        </p>
      ) : estado === "carregando" ? (
        <p role="status" aria-busy="true" style={{ margin: 0, fontSize: 13, color: "var(--mb-text-3)" }}>
          {texto("comum.carregando")}
        </p>
      ) : estado === "falha" ? (
        <ConteudoDaTela falha vazio aoTentarDeNovo={aoTentarDeNovo}>
          <span />
        </ConteudoDaTela>
      ) : (
        <>
      <div style={grade("k4")}>
        <CartaoNumero titulo={texto("contratacao.candidatosAtivos")} valor={String(candidatosAtivos)} variacao={demonstracao ? "serie" : "padrao"} serie={demonstracao ? SERIE_CANDIDATOS : undefined} corFaisca={CINZA} />
        <CartaoNumero titulo={texto("contratacao.emEntrevista")} valor={String(emEntrevista)} variacao={demonstracao ? "serie" : "padrao"} serie={demonstracao ? SERIE_ENTREVISTA : undefined} corFaisca={CINZA} />
        <CartaoNumero titulo={texto("contratacao.propostasAbertas")} valor={String(propostas)} variacao={demonstracao ? "serie" : "padrao"} serie={demonstracao ? SERIE_PROPOSTA : undefined} corFaisca={CINZA} />
        <CartaoNumero
          titulo={texto("contratacao.tempoFechamento")}
          valor={tempo === null ? "—" : `${tempo} dias`}
          nota={tempo === null ? texto("relatorios.indisponivel") : undefined}
          variacao={demonstracao ? "serie" : "padrao"} serie={demonstracao ? SERIE_TEMPO : undefined} corFaisca={CINZA}
        />
      </div>

      <div key={chaveDoQuadro} style={grade("k4", "start")}>
        {ETAPAS.map((etapa) => {
          const daEtapa = lista.filter((c) => c.etapa === etapa.chave);
          return (
            <ColunaKanban
              key={etapa.chave}
              titulo={texto(`contratacao.etapa.${etapa.chave}`)}
              cor={etapa.tom}
              contagem={daEtapa.length}
              vazio={texto("contratacao.colunaVazia")}
              aoReceber={aoMover ? (id) => aoMover(id, etapa.chave) : undefined}
              /* A referência deixa cada coluna do tamanho do conteúdo; o kit
                 põe min-height 420 para o quadro de Projetos, onde a coluna
                 vazia ainda é alvo de arraste. */
              style={{ minHeight: 0 }}
            >
              {daEtapa.map((candidato) => (
                <CartaoKanban
                  key={candidato.id}
                  // Sem `aoMover` o cartão não arrasta: não há para onde ir.
                  id={aoMover ? candidato.id : undefined}
                  titulo={candidato.vaga}
                  meta={candidato.meta}
                  tags={candidato.tags}
                  dono={candidato.donoNome ? { nome: candidato.donoNome, iniciais: candidato.donoIniciais } : undefined}
                  selo={<SeloEtapa texto={candidato.status || texto(CHAVE_ETAPA[candidato.etapa])} etapa={candidato.etapa} />}
                  aoMover={aoMover ? moverPorTeclado : undefined}
                  aoAbrir={aoAbrirVaga ? () => aoAbrirVaga(candidato.id) : undefined}
                  salvando={vagasSalvando.includes(candidato.id)}
                  link={candidato.link}
                />
              ))}
            </ColunaKanban>
          );
        })}
      </div>
        </>
      )}

      {aoCriarVaga ? (
        <NovaVagaModal aberto={novaVagaAberta} aoFechar={() => setNovaVagaAberta(false)} aoCriar={aoCriarVaga} />
      ) : null}
    </div>
  );
}
