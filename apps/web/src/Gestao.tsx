import { useMemo, useState } from "react";
import {
  Avatar,
  Badge,
  Button,
  CabecalhoPagina,
  CartaoNumero,
  CartaoPainel,
  IconButton,
  Menu,
  Modal,
  PilulaFiltro,
  Table, grade } from "@monitorboard/ui-kit";
import type { Coluna, MenuItem } from "@monitorboard/ui-kit";
import { useExportarCsv } from "./use-exportar";
import { idiomaEmUso, texto, type ChaveSemVariaveis } from "@monitorboard/i18n";
import type { MembroEquipe, PapelEquipe } from "./features/team/team-page";
import { mocksAtivos } from "./mocks";
import { ConteudoDaTela } from "./components/conteudo-da-tela";
import { IconeTresPontosPequeno as IconeTresPontos } from "./components/icones";

/**
 * Gestão — refeita fiel a `docs/design/mockups/gestao.html`.
 *
 * A referência é a tela de pessoas e acesso da empresa: cabeçalho com o total
 * de pessoas e administradores, quatro cartões de número, a tabela de pessoas
 * com cargo, time, acesso e último login, e, à direita, os convites pendentes e
 * a tabela de permissões por papel.
 *
 * A tela antiga era só a lista de códigos de convite. Os códigos não sumiram:
 * viraram o cartão de convites pendentes, que é onde a referência os mostra.
 */

export type EstadoConvite = "ativo" | "usado" | "expirado";

export type Convite = {
  id: string;
  codigo: string;
  estado: EstadoConvite;
  criadoPor: string;
  nota: string;
  expiraEm: string;
  usadoPor: string | null;
};

export type GestaoProps = {
  membros?: MembroEquipe[];
  /** A busca da tela falhou: o aviso entra no lugar do conteúdo (#169). */
  falha?: boolean;
  /** Refaz a busca da tela. Sem ele, o aviso aparece sem o botão. */
  aoTentarDeNovo?: () => void;
  convites?: Convite[];
  expiracaoPadraoHoras?: number;
  aoConvidar?: () => void;
  aoRevogarAtivos?: () => void;
  aoLimparExpirados?: () => void;
  /** Abre a pessoa na tela de Equipe. Sem ele, "Abrir" fica desligado. */
  aoAbrirPessoa?: (membro: MembroEquipe) => void;
  /**
   * Troca o acesso da pessoa (`PATCH /users/:id/role`). Sem ele — ou sem
   * `manage:roles` — "Acesso" fica desligado em vez de abrir um diálogo que
   * não grava nada (#877).
   */
  aoMudarAcesso?: (membro: MembroEquipe, papel: PapelEquipe) => Promise<void> | void;
  /** Remove a conta (`DELETE /users/:id`). Sem ele, "Remover" fica desligado. */
  aoRemoverPessoa?: (membro: MembroEquipe) => Promise<void> | void;
};

const CHAVE_PAPEL: Record<PapelEquipe, ChaveSemVariaveis> = {
  owner: "equipe.papel.owner",
  admin: "equipe.papel.admin",
  manager: "equipe.papel.manager",
  techLead: "equipe.papel.techLead",
  pessoas: "equipe.papel.pessoas",
  recrutamento: "equipe.papel.recrutamento",
  financeiro: "equipe.papel.financeiro",
  membro: "equipe.papel.membro",
};

/** Quem manda na empresa: owner e admin contam como administrador. */
const ehAdmin = (papel: PapelEquipe) => papel === "owner" || papel === "admin";

const PERMISSOES: { papel: PapelEquipe; chave: ChaveSemVariaveis }[] = [
  { papel: "admin", chave: "gestao.perm.tudo" },
  { papel: "manager", chave: "gestao.perm.projetos" },
  { papel: "membro", chave: "gestao.perm.tarefas" },
  { papel: "financeiro", chave: "gestao.perm.valores" },
];

function corEstado(e: EstadoConvite): string {
  if (e === "ativo") return "var(--mb-accent)";
  if (e === "expirado") return "var(--mb-danger)";
  return "var(--mb-text-3)";
}

const CONVITES_DEMO: { email: string; time: string }[] = [
  { email: "luiza.ferraz@example.com", time: "Operações" },
  { email: "pedro.mota@example.com", time: "Engenharia" },
];

function IconePessoas() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="9.7" cy="8.5" r="3.5" />
      <path d="M3.9 19.5c0-2.8 2.6-4.7 5.8-4.7s5.8 1.9 5.8 4.7" />
      <path d="M16.2 5.6a3.4 3.4 0 0 1 0 6.5" />
      <path d="M17.6 15.1c1.7.6 2.8 1.9 2.8 3.9" />
    </svg>
  );
}

function IconeAcesso() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3.1" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 0 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 0 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 0 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 0 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
    </svg>
  );
}

/** O glifo do mockup para "Convidar pessoa": pessoa com um "+" ao lado. */
function IconePessoaMais() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="10" cy="8.5" r="3.6" />
      <path d="M3.9 19.6c0-2.9 2.7-4.8 6.1-4.8 1 0 2 .2 2.9.5" />
      <path d="M18 13.6v5M15.5 16.1h5" />
    </svg>
  );
}

/** O glifo de recarregar do mockup, no botão de reenviar convites. */
function IconeRecarregar() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" fill="none" aria-hidden="true">
      <path d="M21 12a9 9 0 1 1-2.6-6.4" />
      <path d="M21 3v5h-5" />
    </svg>
  );
}



export function Gestao({
  membros = [],
  convites = [],
  expiracaoPadraoHoras = 48,
  aoConvidar,
  aoRevogarAtivos,
  aoLimparExpirados,
  aoAbrirPessoa,
  aoMudarAcesso,
  aoRemoverPessoa,
  falha = false,
  aoTentarDeNovo,
}: GestaoProps) {
  const [papel, setPapel] = useState<PapelEquipe | "todos">("todos");
  /** Pessoa com o diálogo de acesso aberto; `null` quando fechado. */
  const [acessoDe, setAcessoDe] = useState<MembroEquipe | null>(null);
  const [novoPapel, setNovoPapel] = useState<PapelEquipe>("membro");
  const [removendo, setRemovendo] = useState<MembroEquipe | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [time, setTime] = useState<string>("__todos");

  const idioma = idiomaEmUso();

  const times = useMemo(() => ["__todos", ...Array.from(new Set(membros.map((m) => m.departamento).filter(Boolean)))], [membros]);

  const pessoas = useMemo(
    () =>
      membros.filter(
        (m) => (papel === "todos" || m.papel === papel) && (time === "__todos" || m.departamento === time),
      ),
    [membros, papel, time],
  );

  const admins = membros.filter((m) => ehAdmin(m.papel)).length;
  const pendentes = convites.filter((c) => c.estado === "ativo");
  // Sem convite no sistema, o modo de demonstração mostra os dois do mockup, rotulados.
  const demoConvites = mocksAtivos() && pendentes.length === 0;
  const ultimoAcesso = membros.find((m) => m.ultimoAcesso && m.ultimoAcesso !== "—")?.ultimoAcesso ?? "—";

  // As colunas dependem só do texto traduzido: recriar o array a cada
  // render faz a Table comparar tudo de novo sem necessidade.
  const colunas: Coluna<MembroEquipe>[] = useMemo(() => [
    {
      chave: "nome",
      titulo: texto("gestao.coluna.pessoa"),
      largura: "19%",
      comparar: (a, b) => a.nome.localeCompare(b.nome, "pt-BR"),
      render: (m) => (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontWeight: 500 }}>
          <Avatar name={m.nome} initials={m.iniciais} size="xs" />
          {m.nome}
        </span>
      ),
    },
    {
      chave: "cargo",
      titulo: texto("gestao.coluna.cargo"),
      largura: "17%",
      comparar: (a, b) => a.cargo.localeCompare(b.cargo, "pt-BR"),
      render: (m) => <span style={{ color: "var(--mb-text-2)" }}>{m.cargo}</span>,
    },
    {
      chave: "time",
      titulo: texto("gestao.coluna.time"),
      largura: "13%",
      comparar: (a, b) => a.departamento.localeCompare(b.departamento, "pt-BR"),
      render: (m) => (
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            height: 22,
            padding: "0 8px",
            borderRadius: 6,
            background: "var(--p-inset, var(--mb-surface-2))",
            color: "var(--mb-text-2)",
            fontSize: 12,
          }}
        >
          {m.departamento}
        </span>
      ),
    },
    {
      chave: "acesso",
      titulo: texto("gestao.coluna.acesso"),
      largura: "14%",
      render: (m) => <span style={{ color: "var(--mb-text-2)" }}>{texto(CHAVE_PAPEL[m.papel])}</span>,
    },
    {
      chave: "ultimoAcesso",
      titulo: texto("gestao.coluna.ultimoLogin"),
      largura: 92,
      render: (m) => <span style={{ color: "var(--mb-text-3)", whiteSpace: "nowrap" }}>{m.ultimoAcesso || "—"}</span>,
    },
    {
      chave: "status",
      titulo: texto("gestao.coluna.status"),
      largura: 100,
      render: (m) => (
        <Badge tom={m.online ? "success" : "neutral"} bolinha tamanho="sm" variante="lisa">
          {m.online ? texto("gestao.status.ativo") : texto("gestao.status.ausente")}
        </Badge>
      ),
    },
    {
      chave: "acoes",
      titulo: "",
      tipo: "acoes",
      render: (m) => (
        <Menu
          rotulo={`${texto("gestao.acoes")} · ${m.nome}`}
          itens={[
            { rotulo: texto("gestao.acao.abrir"), desabilitado: !aoAbrirPessoa, onSelect: () => aoAbrirPessoa?.(m) },
            {
              rotulo: texto("gestao.acao.acesso"),
              desabilitado: !aoMudarAcesso,
              onSelect: () => {
                setNovoPapel(m.papel);
                setAcessoDe(m);
              },
            },
            {
              rotulo: texto("gestao.acao.remover"),
              desabilitado: !aoRemoverPessoa,
              onSelect: () => setRemovendo(m),
            },
          ]}
          gatilho={(props) => <IconButton {...props} rotulo={`${texto("gestao.acoes")} · ${m.nome}`} icone={<IconeTresPontos />} />}
        />
      ),
    },
    // `texto()` lê o idioma por dentro, então o linter não vê a dependência.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sem ela o título congela.
  ], [idioma, aoAbrirPessoa, aoMudarAcesso, aoRemoverPessoa]);

  const acoes: MenuItem[] = [
    { rotulo: texto("gestao.exportar"), onSelect: exportarPessoas },
    { rotulo: texto("gestao.revogar"), onSelect: () => aoRevogarAtivos?.() },
    { rotulo: texto("gestao.limpar"), onSelect: () => aoLimparExpirados?.() },
  ];

  const exportar = useExportarCsv();

  // Exporta a lista como está na tela: o filtro de time e de acesso vale aqui.
  function exportarPessoas() {
    void exportar(
      texto("gestao.titulo"),
      [
        { titulo: texto("gestao.coluna.pessoa"), valor: (m: MembroEquipe) => m.nome },
        { titulo: texto("gestao.coluna.cargo"), valor: (m: MembroEquipe) => m.cargo },
        { titulo: texto("gestao.coluna.time"), valor: (m: MembroEquipe) => m.departamento },
        { titulo: texto("gestao.coluna.acesso"), valor: (m: MembroEquipe) => texto(CHAVE_PAPEL[m.papel]) },
        { titulo: texto("gestao.coluna.ultimoLogin"), valor: (m: MembroEquipe) => m.ultimoAcesso },
        {
          titulo: texto("gestao.coluna.status"),
          valor: (m: MembroEquipe) => (m.online ? texto("gestao.status.ativo") : texto("gestao.status.ausente")),
        },
      ],
      pessoas,
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, padding: "1px 22px 12px 21px" }}>
      <CabecalhoPagina
        titulo={texto("gestao.titulo")}
        subtitulo={texto("gestao.resumoPessoas", undefined, { pessoas: membros.length, admins })}
        acoes={
          <>
            <Menu
              rotulo={texto("gestao.acoes")}
              itens={acoes}
              gatilho={(props) => <IconButton {...props} rotulo={texto("gestao.acoes")} icone={<IconeTresPontos />} />}
            />
            <Button variante="primaria" icone={<IconePessoaMais />} onClick={aoConvidar}>
              {texto("gestao.convidar")}
            </Button>
          </>
        }
        filtros={
          <>
            <Menu
              rotulo={texto("gestao.filtro.times")}
              itens={times.map((t) => ({ rotulo: t === "__todos" ? texto("gestao.filtro.times") : t, onSelect: () => setTime(t) }))}
              gatilho={(props) => (
                <PilulaFiltro {...props} icone={<IconePessoas />}>
                  {time === "__todos" ? texto("gestao.filtro.times") : time}
                </PilulaFiltro>
              )}
            />
            <Menu
              rotulo={texto("gestao.filtro.acesso")}
              itens={[
                { rotulo: texto("gestao.filtro.todos"), onSelect: () => setPapel("todos") },
                ...(["admin", "manager", "membro", "financeiro"] as PapelEquipe[]).map((p) => ({
                  rotulo: texto(CHAVE_PAPEL[p]),
                  onSelect: () => setPapel(p),
                })),
              ]}
              gatilho={(props) => (
                <PilulaFiltro {...props} icone={<IconeAcesso />}>
                  {papel === "todos" ? texto("gestao.filtro.acesso") : texto(CHAVE_PAPEL[papel])}
                </PilulaFiltro>
              )}
            />
          </>
        }
      />

      {/* Falha sem dado: o aviso entra no lugar do conteúdo e o cabeçalho fica (#169). */}
      <ConteudoDaTela falha={falha} vazio={membros.length === 0} aoTentarDeNovo={aoTentarDeNovo}>
      <div style={grade("k4")}>
        <CartaoNumero titulo={texto("gestao.kpi.pessoas")} valor={String(membros.length)} forma="equipe" variacao="compacto" />
        <CartaoNumero titulo={texto("gestao.kpi.admins")} valor={String(admins)} forma="reta" variacao="compacto" />
        <CartaoNumero titulo={texto("gestao.kpi.pendentes")} valor={String(demoConvites ? CONVITES_DEMO.length : pendentes.length)} forma="degrau" variacao="compacto" />
        <CartaoNumero titulo={texto("gestao.kpi.ultimoAcesso")} valor={ultimoAcesso} forma="reta" variacao="compacto" />
      </div>

      <div style={grade("split", "start")}>
        <CartaoPainel
          titulo={texto("gestao.pessoas.titulo")}
          acoes={
            <button
              type="button"
              onClick={() => setPapel("todos")}
              style={{ border: 0, background: "transparent", padding: 0, fontSize: 12.5, fontWeight: 500, color: "var(--mb-accent)", cursor: "pointer" }}
            >
              {texto("gestao.verTodas")}
            </button>
          }
        >
          <div style={{ marginTop: 8 }}>
            <Table
            larguraMinima={834}
              rotulo={texto("gestao.pessoas.titulo")}
              colunas={colunas}
              linhas={pessoas}
              chave={(m) => m.id}
              vazio={texto("gestao.vazioPessoas")}
              alturaLinha={40}
            />
          </div>
        </CartaoPainel>

        <aside aria-label={texto("gestao.lateral")} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <CartaoPainel
            titulo={texto("gestao.convitesPendentes")}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 10 }}>
              {pendentes.length === 0 ? (
                demoConvites ? (
                  <>
                    {/* O sistema só tem contagem de convites; os dois do mockup entram rotulados. */}
                    <span style={{ fontSize: 11.5, color: "var(--mb-text-3)" }}>{texto("gestao.convitesDemo")}</span>
                    {CONVITES_DEMO.map((c, i) => (
                      <div
                        key={c.email}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 10,
                          padding: "7px 8px",
                          borderRadius: 6,
                          background: i % 2 === 0 ? "var(--mb-surface-2)" : undefined,
                        }}
                      >
                        <span style={{ fontSize: 12.5, color: "var(--mb-text-2)" }}>{c.email}</span>
                        <span style={{ fontSize: 12.5, color: "var(--mb-text-3)" }}>{c.time}</span>
                      </div>
                    ))}
                    <Button tamanho="sm" variante="secundaria" icone={<IconeRecarregar />} onClick={aoConvidar}>
                      {texto("gestao.reenviar")}
                    </Button>
                  </>
                ) : (
                  <span style={{ fontSize: 12.5, color: "var(--mb-text-2)" }}>{texto("gestao.vazio")}</span>
                )
              ) : (
                pendentes.map((c) => (
                  <div key={c.id} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>
                      <span style={{ width: 6, height: 6, borderRadius: 999, background: corEstado(c.estado) }} aria-hidden="true" />
                      <span style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", letterSpacing: "0.02em" }}>{c.codigo}</span>
                    </span>
                    <span style={{ fontSize: 11.5, color: "var(--mb-text-3)" }}>
                      {texto("gestao.estado.ativo")} · {c.nota || texto("gestao.criadoPor", undefined, { nome: c.criadoPor })} · {c.expiraEm}
                    </span>
                  </div>
                ))
              )}
            </div>
          </CartaoPainel>

          <CartaoPainel titulo={texto("gestao.permissoes")}>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10 }}>
              {PERMISSOES.map((p, i) => (
                <div
                  key={p.papel}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 10,
                    fontSize: 12.5,
                    padding: "7px 8px",
                    borderRadius: 6,
                    // `.rl:nth-child(odd){background:var(--surface-2)}` da referência.
                    background: i % 2 === 0 ? "var(--mb-surface-2)" : undefined,
                  }}
                >
                  <span style={{ color: "var(--mb-text-2)" }}>{texto(CHAVE_PAPEL[p.papel])}</span>
                  <span style={{ color: "var(--mb-text-3)" }}>{texto(p.chave)}</span>
                </div>
              ))}
            </div>
          </CartaoPainel>
        </aside>
      </div>

      {expiracaoPadraoHoras > 0 ? (
        <span style={{ fontSize: 12, color: "var(--mb-text-3)" }}>
          {texto("gestao.validadeNota", undefined, { horas: expiracaoPadraoHoras })}
        </span>
      ) : null}

      {/* Acesso: escolhe o papel e grava. O diálogo só existe quando há quem
          grave — item desligado não abre promessa vazia. */}
      </ConteudoDaTela>

      {/* Os modais ficam fora do bloco que a falha substitui (#169). */}
      <Modal
        aberto={acessoDe !== null}
        onFechar={() => setAcessoDe(null)}
        titulo={texto("gestao.acesso.titulo", undefined, { nome: acessoDe?.nome ?? "" })}
        tamanho="sm"
        rotuloFechar={texto("comum.cancelar")}
        acoes={
          <>
            <Button variante="fantasma" onClick={() => setAcessoDe(null)}>
              {texto("comum.cancelar")}
            </Button>
            <Button
              variante="primaria"
              carregando={salvando}
              onClick={() => {
                if (!acessoDe || !aoMudarAcesso) return;
                setSalvando(true);
                Promise.resolve(aoMudarAcesso(acessoDe, novoPapel)).finally(() => {
                  setSalvando(false);
                  setAcessoDe(null);
                });
              }}
            >
              {texto("comum.salvar")}
            </Button>
          </>
        }
      >
        <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12.5, color: "var(--mb-text-2)" }}>
          {texto("gestao.acesso.campo")}
          <select
            value={novoPapel}
            onChange={(e) => setNovoPapel(e.target.value as PapelEquipe)}
            style={{
              height: 34,
              borderRadius: 8,
              border: "1px solid var(--mb-border)",
              background: "var(--mb-surface)",
              color: "var(--mb-text)",
              padding: "0 10px",
              fontSize: 13.5,
            }}
          >
            {(Object.keys(CHAVE_PAPEL) as PapelEquipe[]).map((p) => (
              <option key={p} value={p}>
                {texto(CHAVE_PAPEL[p])}
              </option>
            ))}
          </select>
        </label>
      </Modal>

      {/* Remover: confirmação explícita, com o nome da pessoa no texto. */}
      <Modal
        aberto={removendo !== null}
        onFechar={() => setRemovendo(null)}
        titulo={texto("gestao.remover.titulo")}
        tamanho="sm"
        fecharNoVeu={false}
        rotuloFechar={texto("comum.cancelar")}
        acoes={
          <>
            <Button variante="fantasma" onClick={() => setRemovendo(null)}>
              {texto("comum.cancelar")}
            </Button>
            <Button
              variante="primaria"
              carregando={salvando}
              onClick={() => {
                if (!removendo || !aoRemoverPessoa) return;
                setSalvando(true);
                Promise.resolve(aoRemoverPessoa(removendo)).finally(() => {
                  setSalvando(false);
                  setRemovendo(null);
                });
              }}
            >
              {texto("gestao.remover.confirmar")}
            </Button>
          </>
        }
      >
        <p style={{ margin: 0, fontSize: 13, color: "var(--mb-text-2)" }}>
          {texto("gestao.remover.consequencia", undefined, { nome: removendo?.nome ?? "" })}
        </p>
      </Modal>
    </div>
  );
}
