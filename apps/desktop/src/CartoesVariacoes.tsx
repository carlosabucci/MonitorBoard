import { CartaoNumero } from "@monitorboard/ui-kit";

/**
 * Vitrine das variações do cartão de número, para escolher qual fica no produto.
 * Vive em `#/variacoes-cartao`, fora do fluxo do app.
 */
const SERIE = [14, 17, 16, 20, 19, 23, 22, 26];

const VARIACOES: { nome: string; descricao: string; props: Parameters<typeof CartaoNumero>[0] }[] = [
  { nome: "Padrão (Visão geral)", descricao: "título + valor + faísca decorativa", props: { titulo: "Candidatos ativos", valor: "26", forma: "abertas" } },
  { nome: "Sem gráfico", descricao: "título + valor, nada mais", props: { titulo: "Candidatos ativos", valor: "26", variacao: "sem-faisca" } },
  { nome: "Com série real", descricao: "faísca desenhada do dado", props: { titulo: "Candidatos ativos", valor: "26", variacao: "serie", serie: SERIE } },
  { nome: "Com variação", descricao: "valor + % contra o período anterior", props: { titulo: "Candidatos ativos", valor: "26", variacao: "delta", delta: 12 } },
  { nome: "Com legenda", descricao: "valor + nota de rodapé", props: { titulo: "Candidatos ativos", valor: "26", nota: "vs. 23 na semana passada", variacao: "nota" } },
  { nome: "Com barra", descricao: "valor + progresso da meta", props: { titulo: "Candidatos ativos", valor: "26", variacao: "barra", delta: 68 } },
];

export function CartoesVariacoes() {
  return (
    <div style={{ padding: 24, display: "flex", flexDirection: "column", gap: 18, background: "var(--p-conteudo, #f9f9f9)", minHeight: "100vh" }}>
      <div>
        <h1 style={{ fontSize: 22, fontWeight: 600, margin: 0, color: "var(--p-texto, #1d1d1f)" }}>Variações do cartão de número</h1>
        <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--p-suave, #6e6e73)" }}>
          Todas com a mesma altura, o mesmo título e o mesmo corpo de texto do cartão da Visão geral.
        </p>
      </div>

      {VARIACOES.map((v) => (
        <div key={v.nome} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--p-texto, #1d1d1f)" }}>
            {v.nome} <span style={{ fontWeight: 400, color: "var(--p-suave, #6e6e73)" }}>· {v.descricao}</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 16 }}>
            <CartaoNumero {...v.props} />
            <CartaoNumero {...v.props} titulo="Tempo médio de fechamento" valor="18 dias" />
            <CartaoNumero {...v.props} titulo="Em entrevista" valor="2" />
            <CartaoNumero {...v.props} titulo="Propostas abertas" valor="1" />
          </div>
        </div>
      ))}
    </div>
  );
}
