import { useMemo, useState } from "react";
import { Button, Card, IconButton, Menu, Modal } from "@monitorboard/ui-kit";
import { texto, type ChaveSemVariaveis } from "../../i18n";

/**
 * Projetos — a tela de projetos refeita com os primitivos do kit.
 *
 * Antes: lista de cartões com barra de progresso em gradiente, etiqueta de
 * status em cor solta e prazo no rodapé do cartão. Agora: uma grade de cartões
 * do kit, cada um com progresso, time e prazo na mesma hierarquia, filtro por
 * situação e contagem no rodapé.
 *
 * Texto todo pelo i18n, então a tela nasce em pt/en/es.
 */

export type StatusProjeto = "emDia" | "emRisco" | "pausado" | "concluido";

export type ProjetoItem = {
  id: string;
  nome: string;
  cliente: string;
  progresso: number;
  status: StatusProjeto;
  prazo: string;
  equipe: string[];
};

export type ProjetosProps = {
  projetos?: ProjetoItem[];
  aoCriar?: () => void;
  /** Excluir projeto. Sem isso, o menu do cartão não oferece a ação. */
  aoExcluir?: (projeto: ProjetoItem) => void | Promise<void>;
};

const PROJETOS_DEMO: ProjetoItem[] = [
  { id: "p1", nome: "Redesign do painel", cliente: "Aurora Ltda.", progresso: 62, status: "emDia", prazo: "12 jan", equipe: ["MP", "RN", "BF"] },
  { id: "p2", nome: "Migração de dados", cliente: "Cais Digital", progresso: 78, status: "emDia", prazo: "20 jan", equipe: ["RN", "MP"] },
  { id: "p3", nome: "Onboarding de equipe", cliente: "Vetor S.A.", progresso: 34, status: "emRisco", prazo: "05 jan", equipe: ["BF", "MP", "RN", "LC"] },
  { id: "p4", nome: "App de campo", cliente: "Norte Engenharia", progresso: 41, status: "pausado", prazo: "—", equipe: ["MP", "LC"] },
  { id: "p5", nome: "Portal do cliente", cliente: "Ipê Serviços", progresso: 90, status: "emDia", prazo: "28 jan", equipe: ["RN", "BF"] },
  { id: "p6", nome: "Integração fiscal", cliente: "Aurora Ltda.", progresso: 100, status: "concluido", prazo: "—", equipe: ["MP", "RN"] },
];

const COR_STATUS: Record<StatusProjeto, string> = {
  emDia: "#1f7a4d",
  emRisco: "#b54708",
  pausado: "#8a8a8a",
  concluido: "#616161",
};

const CHAVE_STATUS: Record<StatusProjeto, ChaveSemVariaveis> = {
  emDia: "statusProjeto.emDia",
  emRisco: "statusProjeto.emRisco",
  pausado: "statusProjeto.pausado",
  concluido: "statusProjeto.concluido",
};

const IconeTresPontos = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="5" cy="12" r="1.7" />
    <circle cx="12" cy="12" r="1.7" />
    <circle cx="19" cy="12" r="1.7" />
  </svg>
);

const IconeMais = () => (
  <svg viewBox="0 0 12 12" aria-hidden="true">
    <path d="M6 2v8M2 6h8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

type Filtro = "todos" | StatusProjeto;

export function ProjectsPage({ projetos = PROJETOS_DEMO, aoCriar, aoExcluir }: ProjetosProps) {
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [confirmando, setConfirmando] = useState<ProjetoItem | null>(null);
  const [excluindo, setExcluindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function excluirConfirmado() {
    if (!confirmando || !aoExcluir) return;
    const alvo = confirmando;
    setExcluindo(true);
    setErro(null);
    try {
      await aoExcluir(alvo);
      setConfirmando(null);
    } catch (e) {
      setErro(e instanceof Error && e.message ? e.message : "Não foi possível excluir o projeto.");
    } finally {
      setExcluindo(false);
    }
  }

  const visiveis = useMemo(
    () => (filtro === "todos" ? projetos : projetos.filter((p) => p.status === filtro)),
    [projetos, filtro],
  );

  const ativos = projetos.filter((p) => p.status !== "concluido" && p.status !== "pausado").length;
  const emRisco = projetos.filter((p) => p.status === "emRisco").length;

  const pilulas: { valor: Filtro; chave: ChaveSemVariaveis }[] = [
    { valor: "todos", chave: "projetos.filtro.todos" },
    { valor: "emDia", chave: "projetos.filtro.emDia" },
    { valor: "emRisco", chave: "projetos.filtro.emRisco" },
    { valor: "pausado", chave: "projetos.filtro.pausado" },
    { valor: "concluido", chave: "projetos.filtro.concluido" },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 600, letterSpacing: "-0.02em", margin: 0 }}>
            {texto("projetos.titulo")}
          </h1>
          <div style={{ marginTop: 4, fontSize: 13, color: "var(--mb-text-2)" }}>
            {texto("projetos.resumo", "pt", { ativos, risco: emRisco })}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Button variante="primaria" icone={<IconeMais />} onClick={aoCriar}>
            {texto("projetos.novo")}
          </Button>
          <Menu
            rotulo={texto("projetos.acoes")}
            itens={[
              { rotulo: texto("projetos.exportarCsv"), onSelect: () => undefined },
              { rotulo: texto("projetos.arquivar"), onSelect: () => undefined },
            ]}
            gatilho={(props) => <IconButton {...props} rotulo={texto("projetos.acoes")} icone={<IconeTresPontos />} />}
          />
        </div>
      </div>

      <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
        {pilulas.map((p) => (
          <Button
            key={p.valor}
            tamanho="sm"
            variante={filtro === p.valor ? "primaria" : "secundaria"}
            onClick={() => setFiltro(p.valor)}
          >
            {texto(p.chave)}
          </Button>
        ))}
      </div>

      {visiveis.length === 0 ? (
        <Card>
          <div style={{ padding: "28px 0", textAlign: "center", color: "var(--mb-text-3)", fontSize: 13.5 }}>
            {texto("projetos.vazio")}
          </div>
        </Card>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 16 }}>
          {visiveis.map((p) => (
            <Card
              key={p.id}
              interativo
              onClick={() => undefined}
              titulo={p.nome}
              subtitulo={p.cliente}
              acoes={
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>
                  <span
                    style={{ width: 6, height: 6, borderRadius: 999, background: COR_STATUS[p.status], flex: "0 0 auto" }}
                    aria-hidden="true"
                  />
                  {texto(CHAVE_STATUS[p.status])}
                  {aoExcluir ? (
                    <Menu
                      rotulo={`Ações do projeto ${p.nome}`}
                      itens={[{ rotulo: "Excluir projeto", onSelect: () => setConfirmando(p) }]}
                      gatilho={(props) => (
                        <IconButton {...props} rotulo={`Ações do projeto ${p.nome}`} icone={<IconeTresPontos />} />
                      )}
                    />
                  ) : null}
                </span>
              }
            >
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div>
                  <div style={{ height: 6, borderRadius: 999, background: "rgba(128,128,128,0.18)", overflow: "hidden" }}>
                    <div
                      style={{
                        width: `${p.progresso}%`,
                        height: "100%",
                        borderRadius: 999,
                        background: COR_STATUS[p.status],
                      }}
                    />
                  </div>
                  <div style={{ marginTop: 6, fontSize: 12, color: "var(--mb-text-3)" }}>
                    {texto("projetos.progresso", "pt", { n: p.progresso })}
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <div style={{ display: "flex" }} aria-label={texto("projetos.equipe", "pt", { n: p.equipe.length })}>
                    {p.equipe.slice(0, 3).map((iniciais, i) => (
                      <span
                        key={iniciais}
                        style={{
                          width: 26,
                          height: 26,
                          marginLeft: i === 0 ? 0 : -7,
                          borderRadius: 999,
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 10,
                          fontWeight: 600,
                          letterSpacing: "0.01em",
                          color: "#fff",
                          background: "linear-gradient(135deg, #5b5b60, #2f2f33)",
                          border: "2px solid var(--mb-surface)",
                          zIndex: 10 - i,
                        }}
                      >
                        {iniciais}
                      </span>
                    ))}
                    {p.equipe.length > 3 ? (
                      <span
                        style={{
                          width: 26,
                          height: 26,
                          marginLeft: -7,
                          borderRadius: 999,
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 10,
                          fontWeight: 600,
                          color: "var(--mb-text-2)",
                          background: "var(--mb-surface-3)",
                          border: "2px solid var(--mb-surface)",
                        }}
                      >
                        +{p.equipe.length - 3}
                      </span>
                    ) : null}
                  </div>
                  <span style={{ fontSize: 12, color: "var(--mb-text-3)" }}>
                    {texto("projetos.prazo", "pt", { data: p.prazo })}
                  </span>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <div style={{ fontSize: 12.5, color: "var(--mb-text-3)" }}>
        {texto("projetos.total", "pt", { visiveis: visiveis.length, total: projetos.length })}
      </div>

      {erro ? (
        <p role="alert" style={{ margin: 0, fontSize: 12.5, color: "var(--mb-danger)" }}>
          {erro}
        </p>
      ) : null}

      <Modal
        aberto={confirmando !== null}
        onFechar={() => setConfirmando(null)}
        titulo="Excluir projeto"
        descricao={confirmando ? `"${confirmando.nome}" sai da lista para todo mundo.` : undefined}
        tamanho="sm"
        acoes={
          <>
            <Button variante="fantasma" onClick={() => setConfirmando(null)}>
              Cancelar
            </Button>
            <Button variante="primaria" carregando={excluindo} onClick={() => void excluirConfirmado()}>
              Excluir
            </Button>
          </>
        }
      >
        <p style={{ margin: 0, fontSize: 13, color: "var(--mb-text-2)" }}>As tarefas do projeto ficam sem projeto.</p>
      </Modal>
    </div>
  );
}
