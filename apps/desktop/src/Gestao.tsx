import { useMemo, useState } from "react";
import {
  Avatar,
  Badge,
  BarraFiltros,
  Button,
  CabecalhoFaixa,
  CartaoNumero,
  CartaoPainel,
  IconButton,
  Menu,
  Table,
} from "@monitorboard/ui-kit";
import type { Coluna, MenuItem } from "@monitorboard/ui-kit";
import { texto, type ChaveSemVariaveis } from "./i18n";
import type { MembroEquipe, PapelEquipe } from "./features/team/team-page";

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
  convites?: Convite[];
  expiracaoPadraoHoras?: number;
  aoConvidar?: () => void;
  aoRevogarAtivos?: () => void;
  aoLimparExpirados?: () => void;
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

function IconeMais() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function IconeTresPontos() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="5" cy="12" r="1.6" />
      <circle cx="12" cy="12" r="1.6" />
      <circle cx="19" cy="12" r="1.6" />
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
}: GestaoProps) {
  const [papel, setPapel] = useState<PapelEquipe | "todos">("todos");

  const pessoas = useMemo(
    () => (papel === "todos" ? membros : membros.filter((m) => m.papel === papel)),
    [membros, papel],
  );

  const admins = membros.filter((m) => ehAdmin(m.papel)).length;
  const pendentes = convites.filter((c) => c.estado === "ativo");
  const ultimoAcesso = membros.find((m) => m.ultimoAcesso && m.ultimoAcesso !== "—")?.ultimoAcesso ?? "—";

  const colunas: Coluna<MembroEquipe>[] = [
    {
      chave: "nome",
      titulo: texto("gestao.coluna.pessoa"),
      largura: "24%",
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
      largura: "21%",
      comparar: (a, b) => a.cargo.localeCompare(b.cargo, "pt-BR"),
      render: (m) => <span style={{ color: "var(--mb-text-2)" }}>{m.cargo}</span>,
    },
    {
      chave: "time",
      titulo: texto("gestao.coluna.time"),
      largura: "15%",
      comparar: (a, b) => a.departamento.localeCompare(b.departamento, "pt-BR"),
      render: (m) => <span style={{ color: "var(--mb-text-2)" }}>{m.departamento}</span>,
    },
    {
      chave: "acesso",
      titulo: texto("gestao.coluna.acesso"),
      largura: "16%",
      render: (m) => <span style={{ color: "var(--mb-text-2)" }}>{texto(CHAVE_PAPEL[m.papel])}</span>,
    },
    {
      chave: "ultimoAcesso",
      titulo: texto("gestao.coluna.ultimoLogin"),
      largura: 110,
      render: (m) => <span style={{ color: "var(--mb-text-3)", whiteSpace: "nowrap" }}>{m.ultimoAcesso || "—"}</span>,
    },
    {
      chave: "status",
      titulo: texto("gestao.coluna.status"),
      largura: 104,
      render: (m) => (
        <Badge tom={m.online ? "success" : "neutral"} bolinha tamanho="sm">
          {m.online ? texto("gestao.status.ativo") : texto("gestao.status.ausente")}
        </Badge>
      ),
    },
  ];

  const acoes: MenuItem[] = [
    { rotulo: texto("gestao.revogar"), onSelect: () => aoRevogarAtivos?.() },
    { rotulo: texto("gestao.limpar"), onSelect: () => aoLimparExpirados?.() },
  ];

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
        titulo={texto("gestao.titulo")}
        meta={texto("gestao.resumoPessoas", undefined, { pessoas: membros.length, admins })}
        acoes={
          <>
            <Button variante="primaria" icone={<IconeMais />} onClick={aoConvidar}>
              {texto("gestao.convidar")}
            </Button>
            <Menu
              rotulo={texto("gestao.acoes")}
              itens={acoes}
              gatilho={(props) => <IconButton {...props} rotulo={texto("gestao.acoes")} icone={<IconeTresPontos />} />}
            />
          </>
        }
      />

      <BarraFiltros
        filtros={
          <>
            <Button tamanho="sm" variante={papel === "todos" ? "primaria" : "secundaria"} onClick={() => setPapel("todos")}>
              {texto("gestao.filtro.todos")}
            </Button>
            {(["admin", "manager", "membro", "financeiro"] as PapelEquipe[]).map((p) => (
              <Button key={p} tamanho="sm" variante={papel === p ? "primaria" : "secundaria"} onClick={() => setPapel(p)}>
                {texto(CHAVE_PAPEL[p])}
              </Button>
            ))}
          </>
        }
      />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(215px, 1fr))", gap: 16 }}>
        <CartaoNumero titulo={texto("gestao.kpi.pessoas")} valor={String(membros.length)} variacao="sem-faisca" />
        <CartaoNumero titulo={texto("gestao.kpi.admins")} valor={String(admins)} variacao="sem-faisca" />
        <CartaoNumero titulo={texto("gestao.kpi.pendentes")} valor={String(pendentes.length)} variacao="sem-faisca" />
        <CartaoNumero titulo={texto("gestao.kpi.ultimoAcesso")} valor={ultimoAcesso} variacao="sem-faisca" />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 280px", gap: 16, alignItems: "start" }}>
        <CartaoPainel titulo={texto("gestao.pessoas.titulo")} meta={texto("gestao.pessoas.nota", undefined, { n: pessoas.length })}>
          <div style={{ marginTop: 8 }}>
            <Table
              rotulo={texto("gestao.pessoas.titulo")}
              colunas={colunas}
              linhas={pessoas}
              chave={(m) => m.id}
              vazio={texto("gestao.vazioPessoas")}
              alturaLinha={40}
            />
          </div>
        </CartaoPainel>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <CartaoPainel titulo={texto("gestao.convitesPendentes")} meta={texto("gestao.convitesNota", undefined, { n: pendentes.length })}>
            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 10 }}>
              {pendentes.length === 0 ? (
                <span style={{ fontSize: 12.5, color: "var(--mb-text-2)" }}>{texto("gestao.vazio")}</span>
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
              <Button tamanho="sm" variante="secundaria" onClick={aoConvidar}>
                {texto("gestao.convidar")}
              </Button>
            </div>
          </CartaoPainel>

          <CartaoPainel titulo={texto("gestao.permissoes")} meta={texto("gestao.permissoesNota")}>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10 }}>
              {PERMISSOES.map((p) => (
                <div key={p.papel} style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 12.5 }}>
                  <span style={{ color: "var(--mb-text-2)" }}>{texto(CHAVE_PAPEL[p.papel])}</span>
                  <span style={{ color: "var(--mb-text-3)" }}>{texto(p.chave)}</span>
                </div>
              ))}
            </div>
          </CartaoPainel>
        </div>
      </div>

      {expiracaoPadraoHoras > 0 ? (
        <span style={{ fontSize: 12, color: "var(--mb-text-3)" }}>
          {texto("gestao.validadeNota", undefined, { horas: expiracaoPadraoHoras })}
        </span>
      ) : null}
    </div>
  );
}
