import { useEffect, useState } from "react";
import { Avatar, AvatarGroup, Badge, Button, Card, ColunaKanban, CartaoKanban, EmptyState, Field, IconButton, Menu, Modal, Shimmer, Skeleton, Table, Tabs, Tooltip, duration, easing } from "@monitorboard/ui-kit";
import type { Coluna } from "@monitorboard/ui-kit";
import { Painel } from "./Painel";
import { TodoPage } from "./features/todo/todo-page";
import { ProjectsPage } from "./features/projects/projects-page";
import { Relatorios } from "./Relatorios";
import type { DadosRelatorios } from "./relatorios-dados";
import { Financeiro } from "./Financeiro";
import { CATEGORIAS_DEMO, LANCAMENTOS_DEMO, MESES_DEMO, PESSOAS_DEMO } from "./financeiro-demo";
import { Calendario } from "./Calendario";
import { InboxPage } from "./features/inbox/inbox-page";
import { NotificationsPage } from "./features/notifications/notifications-page";
import { TeamPage } from "./features/team/team-page";
import { Okrs } from "./Okrs";
import { Pulse } from "./Pulse";
import { AnnouncementsPage } from "./features/announcements/announcements-page";
import { SettingsPage } from "./features/settings/settings-page";
import { Gestao } from "./Gestao";
import { Feedback } from "./Feedback";
import { Recrutamento } from "./Recrutamento";

/**
 * Catálogo do ui-kit.
 *
 * Não é tela do produto: é a página onde cada primitivo aparece em todos os
 * estados, nos dois temas e com o movimento real. Serve para revisar antes de
 * levar o componente para dentro de uma tela.
 *
 * Abre em `#/ui`.
 */

const IconeMais = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="5" cy="12" r="1.7" />
    <circle cx="12" cy="12" r="1.7" />
    <circle cx="19" cy="12" r="1.7" />
  </svg>
);

const IconeFechar = () => (
  <svg viewBox="0 0 12 12" aria-hidden="true">
    <path d="M2.7 2.7l6.6 6.6M9.3 2.7l-6.6 6.6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

const IconeMais2 = () => (
  <svg viewBox="0 0 12 12" aria-hidden="true">
    <path d="M6 2v8M2 6h8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

const IconeSeta = () => (
  <svg viewBox="0 0 14 14" aria-hidden="true">
    <path d="M2 7h9M8 4l3 3-3 3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </svg>
);

type SecaoProps = { titulo: string; nota?: string; children: React.ReactNode };

function Secao({ titulo, nota, children }: SecaoProps) {
  return (
    <section style={{ marginBottom: 40 }}>
      <h2 style={{ fontSize: 16, fontWeight: 600, margin: "0 0 4px" }}>{titulo}</h2>
      {nota ? <p style={{ fontSize: 12.5, color: "var(--mb-text-3)", margin: "0 0 14px" }}>{nota}</p> : null}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 12,
          padding: 20,
          borderRadius: 12,
          border: "1px solid var(--mb-border)",
          background: "var(--mb-surface)",
        }}
      >
        {children}
      </div>
    </section>
  );
}

type Projeto = {
  id: string;
  nome: string;
  cliente: string;
  status: "Em dia" | "Atrasado" | "Pausado";
  orcamento: number;
  atualizado: string;
};

const PROJETOS: Projeto[] = [
  { id: "p-01", nome: "Redesign do painel", cliente: "Aurora Ltda.", status: "Em dia", orcamento: 48000, atualizado: "há 2 dias" },
  { id: "p-02", nome: "Onboarding de equipe", cliente: "Vetor S.A.", status: "Atrasado", orcamento: 12500, atualizado: "há 6 dias" },
  { id: "p-03", nome: "Migração de dados", cliente: "Cais Digital", status: "Em dia", orcamento: 73200, atualizado: "hoje" },
  { id: "p-04", nome: "App de campo", cliente: "Norte Engenharia", status: "Pausado", orcamento: 20800, atualizado: "há 3 semanas" },
  { id: "p-05", nome: "Portal do cliente", cliente: "Ipê Serviços", status: "Em dia", orcamento: 35600, atualizado: "ontem" },
  { id: "p-06", nome: "Integração fiscal", cliente: "Aurora Ltda.", status: "Atrasado", orcamento: 9900, atualizado: "há 4 dias" },
  { id: "p-07", nome: "Relatórios gerenciais", cliente: "Vetor S.A.", status: "Em dia", orcamento: 27400, atualizado: "há 5 dias" },
  { id: "p-08", nome: "Catálogo interno", cliente: "Cais Digital", status: "Em dia", orcamento: 6800, atualizado: "hoje" },
];

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

const CORES_STATUS: Record<Projeto["status"], string> = {
  "Em dia": "#1f7a4d",
  Atrasado: "#b54708",
  Pausado: "#8a8a8a",
};

function StatusProjeto({ status }: { status: Projeto["status"] }) {
  const cor = CORES_STATUS[status];
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13 }}>
      <span style={{ width: 6, height: 6, borderRadius: 999, background: cor, flex: "0 0 auto" }} aria-hidden="true" />
      {status}
    </span>
  );
}

const COLUNAS_PROJETO: Coluna<Projeto>[] = [
  {
    chave: "nome",
    titulo: "Projeto",
    largura: "28%",
    comparar: (a, b) => a.nome.localeCompare(b.nome, "pt-BR"),
    render: (l) => <span style={{ fontWeight: 500 }}>{l.nome}</span>,
  },
  {
    chave: "cliente",
    titulo: "Cliente",
    largura: "20%",
    comparar: (a, b) => a.cliente.localeCompare(b.cliente, "pt-BR"),
    render: (l) => <span style={{ color: "var(--mb-text-2)" }}>{l.cliente}</span>,
  },
  {
    chave: "status",
    titulo: "Status",
    largura: 110,
    comparar: (a, b) => a.status.localeCompare(b.status, "pt-BR"),
    render: (l) => <StatusProjeto status={l.status} />,
  },
  {
    chave: "orcamento",
    titulo: "Orçamento",
    largura: 120,
    alinhar: "direita",
    comparar: (a, b) => a.orcamento - b.orcamento,
    render: (l) => <span style={{ fontVariantNumeric: "tabular-nums" }}>{brl.format(l.orcamento)}</span>,
  },
  {
    chave: "atualizado",
    titulo: "Atualizado",
    largura: 110,
    comparar: (a, b) => a.atualizado.localeCompare(b.atualizado, "pt-BR"),
    render: (l) => <span style={{ color: "var(--mb-text-3)" }}>{l.atualizado}</span>,
  },
];

// 240 linhas para exercitar a virtualização (>200): só as visíveis montam.
const MUITAS_LINHAS: Projeto[] = Array.from({ length: 240 }, (_, i) => {
  const base = PROJETOS[i % PROJETOS.length];
  return { ...base, id: `v-${i}`, nome: `${base.nome} · lote ${Math.floor(i / PROJETOS.length) + 1}` };
});

// Prévia de tela (`#/ui?painel=1`, `#/ui?tela=tarefas`): o desenho novo com
// dados de exemplo, para revisar e fotografar sem subir a API e sem login.
function Previa({ children }: { children: React.ReactNode }) {
  const escuro = window.location.hash.includes("tema=escuro");
  // O tema do kit é um atributo no <html>; a prévia não passa pelo efeito do
  // catálogo, então aplica aqui — senão ela sai sempre no tema claro.
  useEffect(() => {
    document.documentElement.dataset.mbTema = escuro ? "escuro" : "";
  }, [escuro]);
  return (
    <div
      className="mb-ui"
      style={{
        minHeight: "100vh",
        background: escuro ? "#0a0a0a" : "#f6f6f6",
        padding: "28px 32px 48px",
      }}
    >
      <div style={{ maxWidth: 1180, margin: "0 auto" }}>{children}</div>
    </div>
  );
}

/** Porta de entrada: prévia de uma tela nova ou o catálogo. */
/** Dados de vitrine para a prévia do catálogo; o produto passa dado real. */
const RELATORIOS_CATALOGO: DadosRelatorios = {
  concluidasNoMes: 42,
  semanas: Array.from({ length: 12 }, (_, i) => ({ rotulo: `S${i + 1}`, valor: 8 + ((i * 7) % 15), anterior: 6 + ((i * 5) % 12) })),
  porArea: [
    { area: "Engenharia", valor: 18 },
    { area: "Design", valor: 11 },
    { area: "Produto", valor: 9 },
  ],
  situacao: { concluidas: 38, emAndamento: 12, aFazer: 21, atrasadas: 4 },
  projetos: [
    { id: "p1", nome: "Redesign do app", dono: "Ana Ribeiro", iniciais: "AR", progresso: 82, prazo: "2026-12-28", status: "noPrazo" },
    { id: "p2", nome: "API em Rust", dono: "Diego Prado", iniciais: "DP", progresso: 46, prazo: "2026-12-30", status: "emRisco" },
  ],
  tempoMedioCiclo: null,
  horasRegistradas: null,
  projetosNoPrazo: { dentro: 1, total: 2 },
};

export function UiCatalog() {
  const hash = window.location.hash;
  if (hash.includes("painel=1")) return <Previa><Painel /></Previa>;
  if (hash.includes("tela=tarefas")) return <Previa><TodoPage /></Previa>;
  if (hash.includes("tela=projetos")) return <Previa><ProjectsPage /></Previa>;
  if (hash.includes("tela=relatorios")) return <Previa><Relatorios {...RELATORIOS_CATALOGO} /></Previa>;
  if (hash.includes("tela=financeiro")) return <Previa><Financeiro meses={MESES_DEMO} categorias={CATEGORIAS_DEMO} lancamentos={LANCAMENTOS_DEMO} pessoas={PESSOAS_DEMO} /></Previa>;
  if (hash.includes("tela=calendario")) return <Previa><Calendario /></Previa>;
  if (hash.includes("tela=inbox")) return <Previa><InboxPage /></Previa>;
  if (hash.includes("tela=notificacoes")) return <Previa><NotificationsPage /></Previa>;
  if (hash.includes("tela=equipe")) return <Previa><TeamPage /></Previa>;
  if (hash.includes("tela=okrs")) return <Previa><Okrs /></Previa>;
  if (hash.includes("tela=pulse")) return <Previa><Pulse /></Previa>;
  if (hash.includes("tela=comunicados")) return <Previa><AnnouncementsPage /></Previa>;
  if (hash.includes("tela=preferencias")) return <Previa><SettingsPage /></Previa>;
  if (hash.includes("tela=gestao")) return <Previa><Gestao /></Previa>;
  if (hash.includes("tela=feedback")) return <Previa><Feedback /></Previa>;
  if (hash.includes("tela=recrutamento")) return <Previa><Recrutamento /></Previa>;
  return <Catalogo />;
}

/** Abas controladas de fora: o exemplo guarda a aba ativa, como uma tela faria. */
function TabsExemplo() {
  const [aba, setAba] = useState("abertas");
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%" }}>
      <Tabs
        rotulo="Exemplo de abas"
        value={aba}
        onValueChange={setAba}
        tabs={[
          { value: "abertas", label: "Abertas", count: 12 },
          { value: "concluidas", label: "Concluídas", count: 148 },
          { value: "atrasadas", label: "Atrasadas", count: 3 },
          { value: "arquivadas", label: "Arquivadas", desabilitada: true },
        ]}
      />
      <Tabs
        rotulo="Exemplo de abas em pílula"
        variant="pill"
        value={aba}
        onValueChange={setAba}
        tabs={[
          { value: "abertas", label: "Abertas" },
          { value: "concluidas", label: "Concluídas" },
          { value: "atrasadas", label: "Atrasadas" },
        ]}
      />
    </div>
  );
}

function Catalogo() {

  // Tema pela URL (`#/ui?tema=escuro`) para poder mandar o link do estado que
  // quer revisar, e para o print automático sair no tema certo.
  // Estado inicial por URL, só para print e revisão: `#/ui?modal=1`.
  const [modalAberto, setModalAberto] = useState(() => window.location.hash.includes("modal=1"));
  const [tema, setTema] = useState<"claro" | "escuro">(() =>
    window.location.hash.includes("tema=escuro") ? "escuro" : "claro",
  );
  const [carregando, setCarregando] = useState(false);
  // Uma linha já marcada no catálogo: é assim que o estado selecionado aparece no print.
  const [selecionadosProjeto, setSelecionadosProjeto] = useState<string[]>(["p-03"]);
  /**
   * Cartões do quadro de exemplo: é o único lugar do produto onde mover cartão
   * não precisa salvar nada, porque o conteúdo é de vitrine. A tela de
   * Contratação só liga o arraste quando houver rota para gravar a etapa.
   */
  const [cartoesDoQuadro, setCartoesDoQuadro] = useState([
    { id: "k1", titulo: "Backend júnior (Rust)", meta: "12 candidatos · remoto", etapa: 0 },
    { id: "k2", titulo: "Design pleno (produto)", meta: "8 candidatos · híbrido", etapa: 1 },
    { id: "k3", titulo: "QA (automação)", meta: "6 candidatos · remoto", etapa: 2 },
  ]);

  const moverParaColuna = (id: string, etapa: number) =>
    setCartoesDoQuadro((anteriores) => anteriores.map((cartao) => (cartao.id === id ? { ...cartao, etapa } : cartao)));

  const moverUmaColuna = (id: string, direcao: -1 | 1) =>
    setCartoesDoQuadro((anteriores) =>
      anteriores.map((cartao) =>
        cartao.id === id ? { ...cartao, etapa: Math.max(0, Math.min(2, cartao.etapa + direcao)) } : cartao
      )
    );

  // O tema é aplicado no wrapper, não no body: assim o catálogo não depende de
  // um efeito ter rodado para o texto ficar legível.
  useEffect(() => {
    document.documentElement.dataset.mbTema = tema;
  }, [tema]);

  return (
    <div
      className="mb-ui"
      style={{
        minHeight: "100vh",
        background: tema === "claro" ? "#f6f6f6" : "#0a0a0a",
        transition: "background 180ms ease-out",
      }}
    >
    <div style={{ maxWidth: 980, margin: "0 auto", padding: "40px 24px 80px" }}>
      <header style={{ marginBottom: 32, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <h1 style={{ fontSize: 28, fontWeight: 600, letterSpacing: "-0.02em", margin: 0 }}>ui-kit</h1>
          <p style={{ fontSize: 13, color: "var(--mb-text-3)", margin: "4px 0 0" }}>
            primitivos, estados e movimento — {duration.base}ms base, {easing.spring} na mola
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <Button variante={tema === "claro" ? "primaria" : "secundaria"} tamanho="sm" onClick={() => setTema("claro")}>
            Claro
          </Button>
          <Button variante={tema === "escuro" ? "primaria" : "secundaria"} tamanho="sm" onClick={() => setTema("escuro")}>
            Escuro
          </Button>
        </div>
      </header>

      <Secao titulo="Button" nota="primária, secundária, fantasma · com ícone · carregando · desabilitado">
        <Button variante="primaria">Nova tarefa</Button>
        <Button variante="secundaria">Exportar</Button>
        <Button variante="fantasma">Cancelar</Button>
        <Button variante="secundaria" icone={<IconeSeta />}>
          Ver relatório
        </Button>
        <Button
          variante="primaria"
          carregando={carregando}
          onClick={() => {
            setCarregando(true);
            window.setTimeout(() => setCarregando(false), 1600);
          }}
        >
          Salvar alterações
        </Button>
        <Button variante="secundaria" disabled>
          Desabilitado
        </Button>
      </Secao>

      <Secao titulo="Button · pequeno" nota="26px, para barra de filtro e rodapé de cartão">
        <Button tamanho="sm" variante="primaria">
          Filtrar
        </Button>
        <Button tamanho="sm">Últimos 90 dias</Button>
        <Button tamanho="sm" variante="fantasma">
          Limpar
        </Button>
      </Secao>

      <Secao
        titulo="Field · pequeno"
        nota='26px · tamanho="sm" · para dividir a linha com as pílulas da barra de filtros; o rótulo fica oculto'
      >
        <div style={{ display: "flex", gap: 10, alignItems: "center", width: "100%" }}>
          <div style={{ width: 300 }}>
            <Field tamanho="sm" rotulo="Buscar tarefa" rotuloOculto placeholder="Buscar por título ou responsável" />
          </div>
          <Button tamanho="sm">Filtrar</Button>
          <Button tamanho="sm" variante="fantasma">
            Limpar
          </Button>
        </div>
      </Secao>

      <Secao titulo="Field" nota="34px · rótulo, dica e erro · ícone à esquerda, sufixo à direita · multilinha">
        <div style={{ display: "grid", gridTemplateColumns: "260px 260px", gap: "16px 20px", alignItems: "start", width: "100%" }}>
          <Field rotulo="Nome do projeto" placeholder="Ex.: Onboarding" defaultValue="Redesign do painel" />
          <Field rotulo="Cliente" dica="Aparece no cabeçalho do relatório." placeholder="Buscar cliente" />
          <Field rotulo="E-mail" erro="Endereço inválido — falta o @." defaultValue="ana.silva" obrigatorio />
          <Field rotulo="Orçamento" dica="Em reais, sem centavos." sufixo="BRL" defaultValue="48000" />
          <Field
            rotulo="Buscar"
            placeholder="Buscar em 16 telas"
            icone={
              <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <circle cx="7" cy="7" r="4.4" stroke="currentColor" strokeWidth="1.4" />
                <path d="M10.4 10.4L14 14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
            }
          />
          <Field rotulo="Responsável" defaultValue="Marina Prado" disabled dica="Somente leitura neste painel." />
          <div style={{ gridColumn: "1 / -1" }}>
            <Field
              multilinha
              rotulo="Descrição"
              dica="Até 280 caracteres."
              placeholder="O que este painel acompanha?"
              defaultValue="Acompanha as metas do trimestre e o andamento de cada frente."
            />
          </div>
        </div>
      </Secao>

      <Secao titulo="Table" nota="linha 40px · cabeçalho 13/600 · hover, seleção de 16px e ordenação por coluna">
        <div style={{ width: "100%" }}>
          <Table
            rotulo="Projetos em andamento"
            colunas={COLUNAS_PROJETO}
            linhas={PROJETOS}
            chave={(l) => l.id}
            selecionavel
            selecionadas={selecionadosProjeto}
            aoSelecionar={setSelecionadosProjeto}
          />
        </div>
      </Secao>

      <Secao titulo="Table · estados" nota="carregando com barras do tamanho do texto · vazio com uma linha só">
        <div style={{ display: "grid", gap: 16, width: "100%" }}>
          <Table rotulo="Projetos carregando" colunas={COLUNAS_PROJETO} linhas={[]} chave={(l) => l.id} carregando />
          <Table
            rotulo="Projetos vazios"
            colunas={COLUNAS_PROJETO}
            linhas={[]}
            chave={(l) => l.id}
            vazio="Nenhum projeto neste filtro. Limpe a busca para ver todos."
          />
        </div>
      </Secao>

      <Secao titulo="Table · virtualização" nota="240 linhas: só as visíveis existem no DOM, com espaçadores em cima e embaixo">
        <div style={{ width: "100%" }}>
          <Table rotulo="240 projetos" colunas={COLUNAS_PROJETO} linhas={MUITAS_LINHAS} chave={(l) => l.id} selecionavel />
        </div>
      </Secao>

      <Secao titulo="Card" nota="borda 1px e raio 12 sem sombra em repouso · hover levanta 1px · KPI de 86px">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16, width: "100%" }}>
          <Card variante="kpi" titulo="Receita do mês" subtitulo="fechado até ontem">
            R$ 128.400
          </Card>
          <Card variante="kpi" titulo="Projetos ativos" subtitulo="8 em andamento">
            8
          </Card>
          <Card variante="kpi" titulo="Atrasados" subtitulo="2 pedem atenção">
            2
          </Card>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16, width: "100%" }}>
          <Card
            titulo="Redesign do painel"
            subtitulo="Aurora Ltda. · entrega em 12 dias"
            acoes={<IconButton rotulo="Ações do cartão" icone={<IconeMais />} />}
          >
            62% concluído, com a fase de revisão começando na segunda.
          </Card>

          <Card
            titulo="Onboarding de equipe"
            subtitulo="Vetor S.A. · 3 dias de atraso"
            interativo
            onClick={() => undefined}
          >
            Abrir o projeto para ver as tarefas paradas.
          </Card>

          <Card titulo="Migração de dados" subtitulo="Cais Digital" carregando>
            Conteúdo que aparece quando terminar de carregar.
          </Card>

          <Card titulo="App de campo" subtitulo="pausado desde março" desabilitado>
            Este projeto está pausado e não aceita edição.
          </Card>
        </div>
      </Secao>

      <Secao titulo="Kanban · arrastar e soltar" nota="levanta 2px e inclina 2° ao arrastar · coluna de destino com borda tracejada · teclado: espaço pega, setas movem, espaço solta">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 12 }}>
          {["Triagem", "Entrevista", "Proposta"].map((etapa, indice) => (
            <ColunaKanban
              key={etapa}
              titulo={etapa}
              contagem={cartoesDoQuadro.filter((cartao) => cartao.etapa === indice).length}
              vazio="Nenhum cartão nesta etapa."
              aoReceber={(id) => moverParaColuna(id, indice)}
            >
              {cartoesDoQuadro
                .filter((cartao) => cartao.etapa === indice)
                .map((cartao) => (
                  <CartaoKanban
                    key={cartao.id}
                    id={cartao.id}
                    titulo={cartao.titulo}
                    meta={cartao.meta}
                    aoMover={moverUmaColuna}
                  />
                ))}
            </ColunaKanban>
          ))}
        </div>
      </Secao>

      <Secao titulo="IconButton" nota="32px em círculo · o ⋯ aprovado · tom de perigo no fechar">
        <IconButton rotulo="Mais opções" icone={<IconeMais />} />
        <IconButton rotulo="Adicionar" icone={<IconeMais2 />} />
        <IconButton rotulo="Fechar" icone={<IconeFechar />} tom="perigo" />
        <IconButton rotulo="Desabilitado" icone={<IconeMais />} disabled />
      </Secao>

      <Secao titulo="Badge" nota="pílula de estado · neutra e tingida · bolinha · contador">
        <Badge>Em dia</Badge>
        <Badge tom="success" bolinha>Concluída</Badge>
        <Badge tom="warn" bolinha tamanho="sm">Em risco</Badge>
        <Badge tom="danger" bolinha>Atrasada</Badge>
        <Badge variante="tingida" tom="success">No prazo</Badge>
        <Badge variante="tingida" tom="warn">Pedindo atenção</Badge>
        <Badge contagem={3} rotulo="Etiquetas, mais 3">Etiquetas</Badge>
      </Secao>

      <Secao titulo="Avatar" nota="xs a lg · iniciais quando não há foto · presença · grupo com sobra">
        <Avatar name="Ana Ribeiro" size="xs" />
        <Avatar name="Diego Prado" size="sm" />
        <Avatar name="Marina Alves" size="md" status="online" />
        <Avatar name="Bruno Salles" size="lg" status="away" />
        <AvatarGroup
          nomes={["Ana Ribeiro", "Diego Prado", "Marina Alves", "Bruno Salles", "Carla Nunes"]}
          max={3}
          size="sm"
        />
      </Secao>

      <Secao titulo="Skeleton" nota="uma linha e várias linhas de texto · anuncia o carregamento para leitor de tela">
        <Skeleton width={180} />
        <Skeleton width={220} linhas={3} />
      </Secao>

      <Secao titulo="Shimmer" nota="a forma do conteúdo enquanto carrega · cartão, avatar, gráfico · brilho desligado em movimento reduzido">
        <Shimmer width={160} height={96} rounded="lg" />
        <Shimmer width={40} height={40} rounded="full" />
        <Shimmer width={160} height={12} rounded="sm" />
        <Shimmer width={160} height={48} rounded="lg" animate={false} />
      </Secao>

      <Secao titulo="EmptyState" nota="com ação e sem ação · sm vive dentro de cartão">
        <EmptyState
          titulo="Nenhum projeto ainda"
          descricao="Crie o primeiro projeto para acompanhar tarefas, prazo e progresso."
          acao={{ rotulo: "Criar projeto", aoClicar: () => undefined }}
          tamanho="sm"
        />
        <EmptyState titulo="Nenhum resultado neste filtro" tamanho="sm" />
      </Secao>

      <Secao titulo="Tabs" nota="underline e pill · contador e aba desabilitada · setas do teclado">
        <TabsExemplo />
      </Secao>

      <Secao titulo="Tooltip" nota="abre no hover e no foco; o print mostra a dica aberta">
        {/* `side="bottom"`: aberto para cima, o balão cobria o título da seção
            no print, e o print é a documentação do componente. */}
        <Tooltip label="Tarefas que passaram para concluída desde o dia 1º" side="bottom">
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: 18,
              height: 18,
              borderRadius: 999,
              border: "1px solid var(--mb-border)",
              background: "var(--mb-surface-2)",
              fontSize: 10,
              fontWeight: 700,
              color: "var(--mb-text-3)",
              cursor: "help",
            }}
          >
            ?
          </span>
        </Tooltip>
      </Secao>

      <Secao titulo="Menu" nota="⋯ com mola, vidro, foco preso e setas do teclado">
        <Menu
          rotulo="Ações da visão geral"
          abertoInicial={window.location.hash.includes("menu=1")}
          itens={[
            { rotulo: "Exportar CSV", icone: <IconeSeta />, onSelect: () => undefined },
            { rotulo: "Histórico", icone: <IconeMais />, onSelect: () => undefined },
            { rotulo: "Atualizar automaticamente", icone: <IconeMais2 />, onSelect: () => undefined },
            { rotulo: "Excluir painel", icone: <IconeFechar />, perigo: true, onSelect: () => undefined },
          ]}
          gatilho={(props) => (
            <IconButton
              ref={props.ref}
              rotulo="Mais opções"
              icone={<IconeMais />}
              onClick={props.onClick}
              aria-haspopup="menu"
              aria-expanded={props["aria-expanded"]}
              aria-controls={props["aria-controls"]}
            />
          )}
        />
        <span style={{ fontSize: 12.5, color: "var(--mb-text-3)" }}>
          clique para abrir · Esc fecha · setas navegam
        </span>
      </Secao>

      <Secao titulo="Modal" nota="mola na entrada, blur no fundo, foco preso, Esc e clique fora fecham">
        <Button variante="primaria" onClick={() => setModalAberto(true)}>
          Abrir modal
        </Button>
        <Modal
          aberto={modalAberto}
          onFechar={() => setModalAberto(false)}
          titulo="Nova tarefa"
          descricao="O que precisa ser feito, para quem e até quando."
          acoes={
            <>
              <Button variante="fantasma" onClick={() => setModalAberto(false)}>
                Cancelar
              </Button>
              <Button variante="primaria" onClick={() => setModalAberto(false)}>
                Criar tarefa
              </Button>
            </>
          }
        >
          <div style={{ display: "grid", gap: 10 }}>
            <div style={{ fontSize: 13, color: "var(--mb-text-2)" }}>Título</div>
            <div style={{ height: 32, borderRadius: 8, border: "1px solid var(--mb-border)", background: "var(--mb-surface-2)" }} />
            <div style={{ fontSize: 13, color: "var(--mb-text-2)" }}>Responsável</div>
            <div style={{ height: 32, borderRadius: 8, border: "1px solid var(--mb-border)", background: "var(--mb-surface-2)" }} />
          </div>
        </Modal>
      </Secao>

      <Secao titulo="Vidro" nota="três níveis de blur sobre um fundo colorido, com fallback sem backdrop-filter">
        <div
          style={{
            position: "relative",
            width: "100%",
            height: 132,
            borderRadius: 12,
            overflow: "hidden",
            background: "linear-gradient(120deg,#1f7a4d 0%,#2f6fb3 45%,#b3591f 100%)",
            display: "flex",
            alignItems: "center",
            gap: 14,
            padding: 16,
          }}
        >
          {/* Textura atrás do vidro: sobre um gradiente liso o desfoque não tem
              o que desfocar e o print das três camadas sai igual. Círculos e
              texto de contraste alto deixam a diferença visível. */}
          <div aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
            {[
              { x: "6%", y: "12%", d: 74, cor: "rgba(255,255,255,0.9)" },
              { x: "22%", y: "58%", d: 46, cor: "rgba(10,10,12,0.55)" },
              { x: "34%", y: "8%", d: 30, cor: "rgba(255,214,102,0.95)" },
              { x: "46%", y: "62%", d: 58, cor: "rgba(255,255,255,0.75)" },
              { x: "58%", y: "18%", d: 36, cor: "rgba(10,10,12,0.5)" },
              { x: "70%", y: "56%", d: 66, cor: "rgba(255,255,255,0.85)" },
              { x: "84%", y: "16%", d: 42, cor: "rgba(255,214,102,0.9)" },
              { x: "92%", y: "64%", d: 34, cor: "rgba(10,10,12,0.5)" },
            ].map((c, i) => (
              <span
                key={i}
                style={{
                  position: "absolute",
                  left: c.x,
                  top: c.y,
                  width: c.d,
                  height: c.d,
                  borderRadius: 999,
                  background: c.cor,
                  filter: "blur(0.4px)",
                }}
              />
            ))}
            <span
              style={{
                position: "absolute",
                left: "3%",
                top: "3px",
                fontSize: 10.5,
                fontWeight: 600,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: "rgba(255,255,255,0.88)",
              }}
            >
              vidro sobre textura
            </span>
          </div>
          <div className="mb-glass-1" style={{ flex: 1, height: 84, borderRadius: 10, position: "relative" }} />
          <div className="mb-glass-2" style={{ flex: 1, height: 84, borderRadius: 10, position: "relative" }} />
          <div className="mb-glass-3" style={{ flex: 1, height: 84, borderRadius: 10, position: "relative" }} />
        </div>
      </Secao>

      <Secao titulo="Entrada escalonada" nota="20ms entre itens, no máximo oito">
        <div className="mb-stagger" style={{ display: "grid", gap: 8, width: "100%" }}>
          {Array.from({ length: 8 }, (_, i) => (
            <div
              key={i}
              style={{
                height: 36,
                borderRadius: 8,
                border: "1px solid var(--mb-border)",
                background: "var(--mb-surface-2)",
                display: "flex",
                alignItems: "center",
                padding: "0 12px",
                fontSize: 13,
                color: "var(--mb-text-2)",
              }}
            >
              Linha {i + 1}
            </div>
          ))}
        </div>
      </Secao>
    </div>
    </div>
  );
}
