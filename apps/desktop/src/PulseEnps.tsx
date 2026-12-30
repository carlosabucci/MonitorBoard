import { Avatar, BarraFiltros, Button, CabecalhoPagina, CartaoNumero, CartaoPainel, IconButton, Menu, PilulaFiltro } from "@monitorboard/ui-kit";
import { useExportarCsv } from "./use-exportar";
import { texto } from "@monitorboard/i18n";

/**
 * Pulse — o ciclo de pesquisa, fiel a `docs/design/mockups/pulse.html`.
 *
 * A referência é a tela do ciclo: eNPS, respostas, energia e comentários nos
 * quatro cartões de número, a média por pergunta com as barras, a divisão entre
 * promotores, neutros e detratores, e os comentários recentes ao lado.
 *
 * O sistema ainda não tem pesquisa de clima respondida (a API entrega kudos, não
 * ciclo). Enquanto não tiver, a tela mostra o ciclo do mockup e diz na faixa que
 * o conteúdo é de demonstração: número de exemplo nunca aparece sem rótulo.
 */

type Pergunta = { id: string; rotulo: string; nota: number; max: number };
type Comentario = { id: string; autor: string; iniciais: string; quando: string; texto: string };

const PERGUNTAS_DEMO: Pergunta[] = [
  { id: "q1", rotulo: "Reconhecimento", nota: 4.6, max: 5 },
  { id: "q2", rotulo: "Clareza de prioridades", nota: 3.9, max: 5 },
  { id: "q3", rotulo: "Carga de trabalho", nota: 3.4, max: 5 },
  { id: "q4", rotulo: "Relação com a liderança", nota: 4.4, max: 5 },
  { id: "q5", rotulo: "Ferramentas para trabalhar", nota: 4.1, max: 5 },
];

const COMENTARIOS_DEMO: Comentario[] = [
  { id: "c1", autor: "Ana Ribeiro", iniciais: "AR", quando: "2 h", texto: "O trimestre foi pesado, mas o time fechou o redesign dentro do prazo." },
  { id: "c2", autor: "Diego Prado", iniciais: "DP", quando: "5 h", texto: "Sinto falta de mais contexto nas decisões de arquitetura." },
  { id: "c3", autor: "Carla Nunes", iniciais: "CN", quando: "ontem", texto: "O fechamento ficou mais leve depois da automação do financeiro." },
  { id: "c4", autor: "Marina Alves", iniciais: "MA", quando: "ontem", texto: "Onboarding do time novo foi o melhor até agora." },
];

const CICLO_DEMO = {
  ciclo: "dezembro",
  respostas: 18,
  convidados: 21,
  enps: 62,
  energia: 4.2,
  comentarios: 7,
  promotores: 14,
  neutros: 3,
  detratores: 1,
};

const IconeCalendario = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3.7" y="5.5" width="16.6" height="14.8" rx="4.4" />
    <path d="M8.3 3.5v3.2M15.7 3.5v3.2M3.7 10.6h16.6" />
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

const IconeMais = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M12 5v14M5 12h14" />
  </svg>
);

const IconeTresPontos = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="5" cy="12" r="1.6" />
    <circle cx="12" cy="12" r="1.6" />
    <circle cx="19" cy="12" r="1.6" />
  </svg>
);

export type PulseProps = {
  /** `true` quando o conteúdo é o do mockup, sem pesquisa real por trás. */
  demonstracao?: boolean;
};

/** Linha "rótulo … valor" da referência (`.rl`): fundo `--surface-2` nas ímpares. */
function LinhaZebrada({
  rotulo,
  valor,
  indice,
  total = false,
}: {
  rotulo: string;
  valor: string | number;
  indice: number;
  /** `.rl.total` da referência: fundo sempre, rótulo em peso 600. */
  total?: boolean;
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
      <span style={{ color: total ? "var(--mb-text)" : "var(--mb-text-2)", fontWeight: total ? 600 : 400 }}>{rotulo}</span>
      <span style={{ marginLeft: "auto", fontVariantNumeric: "tabular-nums", fontWeight: total ? 600 : 500 }}>{valor}</span>
    </div>
  );
}

export function Pulse({ demonstracao = true }: PulseProps) {
  const exportar = useExportarCsv();
  const ciclo = CICLO_DEMO;
  const perguntas = PERGUNTAS_DEMO;
  const comentarios = COMENTARIOS_DEMO;

  // O arquivo leva a média por pergunta do ciclo que está na tela.
  function exportarPerguntas() {
    void exportar(
      // Conteúdo de demonstração sai rotulado no nome do arquivo: número de
      // exemplo nunca vira planilha sem dizer que é exemplo.
      demonstracao ? `${texto("pulse.titulo")} ${texto("pulse.demo")}` : texto("pulse.titulo"),
      [
        { titulo: texto("pulse.coluna.pergunta"), valor: (p: Pergunta) => p.rotulo },
        { titulo: texto("pulse.coluna.nota"), valor: (p: Pergunta) => p.nota },
        { titulo: texto("pulse.coluna.maximo"), valor: (p: Pergunta) => p.max },
      ],
      perguntas,
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, padding: "0 22px 12px 21px" }}>
      <CabecalhoPagina
        titulo={texto("pulse.titulo")}
        subtitulo={`${texto("pulse.cicloDe", undefined, { ciclo: ciclo.ciclo })} · ${texto("pulse.respostasDe", undefined, { n: ciclo.respostas, total: ciclo.convidados })}${demonstracao ? ` · ${texto("pulse.demo")}` : ""}`}
        acoes={
          <Menu
            rotulo={texto("pulse.acoes")}
            itens={[
              { rotulo: texto("pulse.exportar"), onSelect: exportarPerguntas },
              { rotulo: texto("pulse.historico"), onSelect: () => undefined },
            ]}
            gatilho={(props) => <IconButton {...props} rotulo={texto("pulse.acoes")} icone={<IconeTresPontos />} />}
          />
        }
      />

      <BarraFiltros
        filtros={
          <>
            <PilulaFiltro icone={<IconeCalendario />}>{texto("pulse.cicloDe", undefined, { ciclo: ciclo.ciclo })}</PilulaFiltro>
            <PilulaFiltro icone={<IconePessoas />}>{texto("pulse.filtro.empresa")}</PilulaFiltro>
          </>
        }
        acoes={
          <Button variante="primaria" icone={<IconeMais />} onClick={() => undefined}>
            {texto("pulse.novoCiclo")}
          </Button>
        }
      />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(215px, 1fr))", gap: 16 }}>
        <CartaoNumero titulo={texto("pulse.kpi.enps")} valor={String(ciclo.enps)} forma="abertas" />
        <CartaoNumero titulo={texto("pulse.kpi.respostas")} valor={`${ciclo.respostas} ${texto("pulse.de")} ${ciclo.convidados}`} forma="concluidas" />
        <CartaoNumero titulo={texto("pulse.kpi.energia")} valor={`${ciclo.energia.toFixed(1).replace(".", ",")} / 5`} forma="projetos" />
        <CartaoNumero titulo={texto("pulse.kpi.comentarios")} valor={String(ciclo.comentarios)} forma="horas" />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 320px", gap: 16, alignItems: "start" }}>
        <CartaoPainel
          titulo={texto("pulse.perguntas.titulo")}
          subtitulo={texto("pulse.perguntas.nota", undefined, { n: ciclo.respostas })}
          acoes={
            <button
              type="button"
              onClick={() => undefined}
              style={{ border: 0, background: "transparent", padding: 0, fontSize: 12.5, fontWeight: 500, color: "var(--mb-accent)", cursor: "pointer" }}
            >
              {texto("pulse.comparar")}
            </button>
          }
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 12 }}>
            {perguntas.map((p) => (
              <div key={p.id} style={{ display: "flex", flexDirection: "column" }}>
                <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10, marginBottom: 6 }}>
                  <span style={{ fontSize: 13.5, fontWeight: 500 }}>{p.rotulo}</span>
                  <span style={{ fontSize: 12.5, color: "var(--mb-text-3)", fontVariantNumeric: "tabular-nums" }}>
                    {p.nota.toFixed(1).replace(".", ",")} / {p.max}
                  </span>
                </div>
                <div style={{ height: 6, borderRadius: 99, background: "rgba(128,128,128,0.16)", overflow: "hidden" }}>
                  <div
                    style={{
                      width: `${Math.round((p.nota / p.max) * 100)}%`,
                      height: "100%",
                      borderRadius: 99,
                      background: "var(--mb-accent)",
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div style={{ display: "flex", flexDirection: "column", marginTop: 16, borderTop: "1px solid var(--mb-border)" }}>
            {[
              { rotulo: texto("pulse.promotores"), valor: ciclo.promotores },
              { rotulo: texto("pulse.neutros"), valor: ciclo.neutros },
              { rotulo: texto("pulse.detratores"), valor: ciclo.detratores },
              { rotulo: texto("pulse.kpi.enps"), valor: ciclo.enps },
            ].map((linha, i, todas) => (
              <LinhaZebrada
                key={linha.rotulo}
                rotulo={linha.rotulo}
                valor={linha.valor}
                indice={i}
                total={i === todas.length - 1}
              />
            ))}
          </div>
        </CartaoPainel>

        <CartaoPainel
          titulo={
            // A referência escreve a contagem na mesma linha do título.
            <span style={{ display: "inline-flex", alignItems: "baseline", gap: 8 }}>
              {texto("pulse.comentarios.titulo")}
              <span style={{ fontSize: 12.5, fontWeight: 400, color: "var(--mb-text-3)" }}>
                {texto("pulse.comentarios.nota", undefined, { n: ciclo.comentarios })}
              </span>
            </span>
          }
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 12 }}>
            {comentarios.map((c) => (
              <div key={c.id} style={{ display: "flex", gap: 9 }}>
                <Avatar name={c.autor} initials={c.iniciais} size="md" />
                <div style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
                  <span style={{ fontSize: 12.5, lineHeight: 1.45, color: "var(--mb-text)" }}>{c.texto}</span>
                  <span style={{ fontSize: 11.5, color: "var(--mb-text-3)" }}>
                    {c.autor} · {c.quando}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </CartaoPainel>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.2fr)", gap: 16, alignItems: "start" }}>
        <CartaoPainel titulo={texto("pulse.participacao.titulo")}>
          <div style={{ display: "flex", flexDirection: "column", marginTop: 10 }}>
            {[
              { time: "Produto", pct: 100 },
              { time: "Engenharia", pct: 88 },
              { time: "Design", pct: 80 },
              { time: "Financeiro", pct: 50 },
            ].map((t) => (
              <div key={t.time} style={{ display: "flex", flexDirection: "column", padding: "7px 0" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 6, fontSize: 13 }}>
                  <span style={{ color: "var(--mb-text-2)" }}>{t.time}</span>
                  <span style={{ fontVariantNumeric: "tabular-nums", fontWeight: 500 }}>{t.pct}%</span>
                </div>
                <div style={{ height: 6, borderRadius: 99, background: "rgba(128,128,128,0.16)", overflow: "hidden" }}>
                  <div style={{ width: `${t.pct}%`, height: "100%", borderRadius: 99, background: "var(--mb-accent)" }} />
                </div>
              </div>
            ))}
          </div>
        </CartaoPainel>

        <CartaoPainel titulo={texto("pulse.proximo.titulo")}>
          <div style={{ display: "flex", flexDirection: "column", marginTop: 10 }}>
            {[
              { rotulo: texto("pulse.proximo.abre"), valor: "05 jan 2027" },
              { rotulo: texto("pulse.proximo.perguntas"), valor: texto("pulse.proximo.perguntasValor") },
              { rotulo: texto("pulse.proximo.anonimo"), valor: texto("pulse.sim") },
            ].map((l, i) => (
              <LinhaZebrada key={l.rotulo} rotulo={l.rotulo} valor={l.valor} indice={i} />
            ))}
          </div>
        </CartaoPainel>

        <CartaoPainel titulo={texto("pulse.acoesSugeridas.titulo")}>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10 }}>
            {[
              { rotulo: texto("pulse.acao.carga"), pedidos: 3 },
              { rotulo: texto("pulse.acao.retro"), pedidos: 1 },
              { rotulo: texto("pulse.acao.prioridades"), pedidos: 2 },
            ].map((a, i) => (
              <LinhaZebrada
                key={a.rotulo}
                rotulo={a.rotulo}
                valor={texto("pulse.pedidos", undefined, { n: a.pedidos })}
                indice={i}
              />
            ))}
          </div>
        </CartaoPainel>
      </div>
    </div>
  );
}
