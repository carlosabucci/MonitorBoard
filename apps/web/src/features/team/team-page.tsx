import { useEffect, useMemo, useState } from "react";
import { Button, CabecalhoPagina, CartaoPainel, Field, IconButton, Menu, Table, Tabs } from "@monitorboard/ui-kit";
import { ConteudoDaTela } from "../../components/conteudo-da-tela";
import { useExportarCsv } from "../../use-exportar";
import type { Coluna } from "@monitorboard/ui-kit";
import { texto, type ChaveSemVariaveis } from "@monitorboard/i18n";
import type { Task } from "../../api";
import { CHAVE_PAPEL, CHAVE_SITUACAO } from "./papeis";
import { PersonPage } from "./person-page";
import { AusenciasTab } from "./ausencias-tab";
import type { AtividadeDaPessoa, ProjetoDaPessoa } from "./person-page";
import { IconeTresPontos } from "../../components/icones";

/**
 * Equipe — a tela de equipe refeita com os primitivos do kit.
 *
 * Antes: cartões de membro com gradiente no avatar, etiqueta de papel em cor
 * solta e uma gaveta que abria por cima da lista para qualquer detalhe. Agora:
 * uma tabela com busca e ordenação, o papel como etiqueta sóbria e a situação
 * da conta na última coluna.
 *
 * Recebe os membros por prop; quem busca é o App.
 */

export type PapelEquipe = "owner" | "admin" | "manager" | "techLead" | "pessoas" | "recrutamento" | "financeiro" | "membro";

export type SituacaoConta = "ativo" | "suspenso" | "pendente";

export type MembroEquipe = {
  id: string;
  nome: string;
  iniciais: string;
  cargo: string;
  departamento: string;
  papel: PapelEquipe;
  email: string;
  ultimoAcesso: string;
  online?: boolean;
  situacao: SituacaoConta;
  /** "mar 2025": o "no time desde" da página da pessoa. */
  desde?: string;
  /** Horas apontadas na semana. Hoje só a demonstração fornece. */
  horasSemana?: number;
  /** Carga atual em %. Hoje só a demonstração fornece. */
  carga?: number;
};

export type EquipeProps = {
  membros?: MembroEquipe[];
  /** A busca da tela falhou: o aviso entra no lugar da lista (#169). */
  falha?: boolean;
  /** Refaz a busca da tela. Sem ele, o aviso aparece sem o botão. */
  aoTentarDeNovo?: () => void;
  /** Tarefas do sistema, para a página da pessoa mostrar as dela. */
  tarefas?: Task[];
  /** Projetos do sistema, para o cartão "Projeto atual" da página da pessoa. */
  projetos?: ProjetoDaPessoa[];
  /** Feed de atividade do sistema, para a linha do tempo da pessoa. */
  atividades?: AtividadeDaPessoa[];
  aoConvidar?: () => void;
  /** Importação de CSV (#871): abre o modal de importação de pessoas. */
  aoImportar?: () => void;
  /** Leva para a tela de Projetos a partir do cartão "Projeto atual". */
  aoVerProjeto?: (id: string) => void;
  /** Quem gerencia a equipe edita a função da pessoa pela página dela. */
  podeEditarFuncao?: boolean;
  /**
   * Id de quem a tela abre ao montar — é o "Abrir" do menu da Gestão (#877).
   * Quando o id muda, a pessoa aberta muda junto.
   */
  pessoaInicialId?: string;
  /**
   * Quem gerencia a equipe decide pedidos de ausência e enxerga o tipo sensível
   * (#957). A API confere de novo: sem permissão ela responde 403.
   */
  podeGerirAusencias?: boolean;
  /** Quem está logado, para a aba de ausências saber qual pedido é o próprio. */
  euId?: string;
};

const MEMBROS_DEMO: MembroEquipe[] = [
  {
    id: "u1",
    nome: "Marina Prado",
    iniciais: "MP",
    cargo: "Design lead",
    departamento: "Produto",
    papel: "owner",
    email: "marina@exemplo.com",
    ultimoAcesso: "agora",
    online: true,
    situacao: "ativo",
  },
  {
    id: "u2",
    nome: "Rafael Nunes",
    iniciais: "RN",
    cargo: "Engenheiro sênior",
    departamento: "Engenharia",
    papel: "admin",
    email: "rafael@exemplo.com",
    ultimoAcesso: "há 5 min",
    online: true,
    situacao: "ativo",
  },
  {
    id: "u3",
    nome: "Bia Ferraz",
    iniciais: "BF",
    cargo: "Product manager",
    departamento: "Produto",
    papel: "manager",
    email: "bia@exemplo.com",
    ultimoAcesso: "há 40 min",
    online: true,
    situacao: "ativo",
  },
  {
    id: "u4",
    nome: "Lucas Campos",
    iniciais: "LC",
    cargo: "Engenheiro pleno",
    departamento: "Engenharia",
    papel: "membro",
    email: "lucas@exemplo.com",
    ultimoAcesso: "ontem, 18:22",
    situacao: "ativo",
  },
  {
    id: "u5",
    nome: "Clara Vasques",
    iniciais: "CV",
    cargo: "Analista de pessoas",
    departamento: "Pessoas",
    papel: "pessoas",
    email: "clara@exemplo.com",
    ultimoAcesso: "ontem, 16:10",
    situacao: "ativo",
  },
  {
    id: "u6",
    nome: "Diego Sato",
    iniciais: "DS",
    cargo: "Tech lead",
    departamento: "Engenharia",
    papel: "techLead",
    email: "diego@exemplo.com",
    ultimoAcesso: "23 dez",
    situacao: "ativo",
  },
  {
    id: "u7",
    nome: "Helena Rocha",
    iniciais: "HR",
    cargo: "Analista financeiro",
    departamento: "Financeiro",
    papel: "financeiro",
    email: "helena@exemplo.com",
    ultimoAcesso: "22 dez",
    situacao: "suspenso",
  },
  {
    id: "u8",
    nome: "Tiago Melo",
    iniciais: "TM",
    cargo: "—",
    departamento: "Engenharia",
    papel: "membro",
    email: "tiago@exemplo.com",
    ultimoAcesso: "convite enviado",
    situacao: "pendente",
  },
];



const COR_SITUACAO: Record<SituacaoConta, string> = {
  ativo: "var(--mb-accent)",
  suspenso: "#b54708",
  pendente: "var(--mb-text-3)",
};

type Filtro = "todos" | "admins" | "suspensos" | "pendentes";

const CHAVE_FILTRO: Record<Filtro, ChaveSemVariaveis> = {
  todos: "equipe.filtro.todos",
  admins: "equipe.filtro.admins",
  suspensos: "equipe.filtro.suspensos",
  pendentes: "equipe.filtro.pendentes",
};

const FILTROS: Filtro[] = ["todos", "admins", "suspensos", "pendentes"];

const IconeConvite = () => (
  <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <circle cx="6" cy="5.5" r="2.5" stroke="currentColor" strokeWidth="1.3" />
    <path d="M2 13c0-2.2 1.8-3.5 4-3.5s4 1.3 4 3.5M12.5 6v4M10.5 8h4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
  </svg>
);

const IconeBusca = () => (
  <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <circle cx="7" cy="7" r="4.2" stroke="currentColor" strokeWidth="1.3" />
    <path d="m10.2 10.2 3 3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
  </svg>
);

export function TeamPage({ membros = MEMBROS_DEMO, tarefas = [], projetos = [], atividades = [], aoConvidar, aoImportar, aoVerProjeto, podeEditarFuncao, pessoaInicialId, podeGerirAusencias = false, euId, falha = false, aoTentarDeNovo }: EquipeProps) {
  /** Aba da tela: a lista de pessoas ou as ausências (#957). */
  const [aba, setAba] = useState<"pessoas" | "ausencias">("pessoas");
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [busca, setBusca] = useState("");
  /** Pessoa aberta na página de perfil; `null` mostra a lista. */
  const [pessoaAberta, setPessoaAberta] = useState<MembroEquipe | null>(null);
  // "Abrir" na Gestão manda o id; a lista é a fonte do membro inteiro, que é o
  // que a página da pessoa precisa.
  useEffect(() => {
    if (!pessoaInicialId) return;
    const alvo = membros.find((m) => m.id === pessoaInicialId);
    if (alvo) setPessoaAberta(alvo);
  }, [pessoaInicialId, membros]);
  // O hook vem antes do `return` da página da pessoa: chamada depois dele seria condicional.
  const exportar = useExportarCsv();

  const visiveis = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return membros
      .filter((m) => {
        if (filtro === "admins") return m.papel === "admin" || m.papel === "owner";
        if (filtro === "suspensos") return m.situacao === "suspenso";
        if (filtro === "pendentes") return m.situacao === "pendente";
        return true;
      })
      .filter((m) =>
        termo
          ? m.nome.toLowerCase().includes(termo) ||
            m.email.toLowerCase().includes(termo) ||
            m.departamento.toLowerCase().includes(termo) ||
            m.cargo.toLowerCase().includes(termo)
          : true,
      );
  }, [membros, filtro, busca]);

  const online = membros.filter((m) => m.online && m.situacao === "ativo").length;
  const pendentes = membros.filter((m) => m.situacao === "pendente").length;

  const colunas: Coluna<MembroEquipe>[] = [
    {
      chave: "nome",
      titulo: texto("equipe.coluna.pessoa"),
      largura: "34%",
      comparar: (a, b) => a.nome.localeCompare(b.nome, "pt-BR"),
      render: (m) => (
        <span style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
          <span
            style={{
              width: 26,
              height: 26,
              borderRadius: 999,
              flex: "0 0 auto",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 10,
              fontWeight: 600,
              color: "#fff",
              background: "linear-gradient(135deg, #5b5b60, #2f2f33)",
            }}
          >
            {m.iniciais}
          </span>
          <span style={{ display: "flex", flexDirection: "column", lineHeight: 1.3, minWidth: 0 }}>
            <span style={{ fontWeight: 500 }}>{m.nome}</span>
            <span style={{ fontSize: 12, color: "var(--mb-text-3)" }}>{m.cargo}</span>
          </span>
        </span>
      ),
    },
    {
      chave: "papel",
      titulo: texto("equipe.coluna.papel"),
      largura: 120,
      comparar: (a, b) => texto(CHAVE_PAPEL[a.papel]).localeCompare(texto(CHAVE_PAPEL[b.papel]), "pt-BR"),
      render: (m) => (
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            fontSize: 12.5,
            color: m.papel === "owner" || m.papel === "admin" ? "var(--mb-text)" : "var(--mb-text-2)",
            fontWeight: m.papel === "owner" || m.papel === "admin" ? 500 : 400,
          }}
        >
          {texto(CHAVE_PAPEL[m.papel])}
        </span>
      ),
    },
    {
      chave: "departamento",
      titulo: texto("equipe.coluna.departamento"),
      largura: 120,
      comparar: (a, b) => a.departamento.localeCompare(b.departamento, "pt-BR"),
      render: (m) => <span style={{ color: "var(--mb-text-2)" }}>{m.departamento}</span>,
    },
    {
      chave: "acesso",
      titulo: texto("equipe.coluna.acesso"),
      largura: 120,
      render: (m) => <span style={{ color: "var(--mb-text-3)" }}>{m.ultimoAcesso}</span>,
    },
    {
      chave: "situacao",
      titulo: texto("equipe.coluna.situacao"),
      largura: 100,
      render: (m) => (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>
          <span
            style={{ width: 6, height: 6, borderRadius: 999, background: COR_SITUACAO[m.situacao], flex: "0 0 auto" }}
            aria-hidden="true"
          />
          {texto(CHAVE_SITUACAO[m.situacao])}
        </span>
      ),
    },
  ];

  if (pessoaAberta) {
    const indice = visiveis.findIndex((m) => m.id === pessoaAberta.id);
    const doMembro = tarefas.filter(
      (t) => t.assigneeId === pessoaAberta.id || t.assignees?.some((a) => a.id === pessoaAberta.id),
    );
    // A linha do tempo é a atividade do sistema filtrada pela pessoa: o feed já
    // vem com o autor de cada item.
    const daPessoa = atividades.filter((a) => a.pessoaId === pessoaAberta.id);
    const vizinho = (passo: number) => {
      const alvo = visiveis[indice + passo];
      if (alvo) setPessoaAberta(alvo);
    };
    return (
      <PersonPage
        membro={pessoaAberta}
        tarefas={doMembro}
        projetos={projetos}
        atividades={daPessoa}
        aoVoltar={() => setPessoaAberta(null)}
        aoAnterior={indice > 0 ? () => vizinho(-1) : undefined}
        aoProximo={indice >= 0 && indice < visiveis.length - 1 ? () => vizinho(1) : undefined}
        aoVerProjeto={aoVerProjeto}
        podeEditarFuncao={podeEditarFuncao}
      />
    );
  }

  // O arquivo leva o recorte da tela: a busca e o filtro valem aqui também.
  function exportarEquipe() {
    void exportar(
      texto("equipe.titulo"),
      [
        { titulo: texto("equipe.coluna.pessoa"), valor: (m: MembroEquipe) => m.nome },
        { titulo: texto("equipe.coluna.papel"), valor: (m: MembroEquipe) => texto(CHAVE_PAPEL[m.papel]) },
        { titulo: texto("equipe.coluna.departamento"), valor: (m: MembroEquipe) => m.departamento },
        { titulo: texto("equipe.coluna.acesso"), valor: (m: MembroEquipe) => m.ultimoAcesso },
        { titulo: texto("equipe.coluna.situacao"), valor: (m: MembroEquipe) => texto(CHAVE_SITUACAO[m.situacao]) },
      ],
      visiveis,
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, padding: "0 22px 12px 21px" }}>
      <CabecalhoPagina
        titulo={texto("equipe.titulo")}
        subtitulo={texto("equipe.resumo", undefined, { total: membros.length, online, pendentes })}
        acoes={
          <>
            <Button variante="primaria" icone={<IconeConvite />} onClick={aoConvidar}>
              {texto("equipe.convidar")}
            </Button>
            <Menu
              rotulo={texto("equipe.acoes")}
              itens={[
                { rotulo: texto("equipe.exportar"), onSelect: exportarEquipe },
                { rotulo: texto("importar.abrir"), onSelect: () => aoImportar?.() },
                { rotulo: texto("equipe.permissoes"), onSelect: () => undefined },
              ]}
              gatilho={(props) => <IconButton {...props} rotulo={texto("equipe.acoes")} icone={<IconeTresPontos />} />}
            />
          </>
        }
        filtros={
          aba !== "pessoas" ? undefined : (
          <>
            {FILTROS.map((f) => (
              <Button key={f} tamanho="sm" variante={filtro === f ? "primaria" : "secundaria"} onClick={() => setFiltro(f)}>
                {texto(CHAVE_FILTRO[f])}
              </Button>
            ))}
            <div style={{ width: 260, marginLeft: "auto" }}>
              <Field
                tamanho="sm"
                rotulo={texto("equipe.buscar")}
                rotuloOculto
                placeholder={texto("equipe.buscarDica")}
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                icone={<IconeBusca />}
              />
            </div>
          </>
          )
        }
      />

      <Tabs
        value={aba}
        onValueChange={(v) => setAba(v === "ausencias" ? "ausencias" : "pessoas")}
        rotulo={texto("equipe.abas")}
        tabs={[
          { value: "pessoas", label: texto("equipe.aba.pessoas"), count: membros.length },
          { value: "ausencias", label: texto("equipe.aba.ausencias") },
        ]}
      />

      {aba === "ausencias" ? (
        <AusenciasTab
          membros={membros.map((m) => ({ id: m.id, nome: m.nome }))}
          podeGerir={podeGerirAusencias}
          euId={euId}
        />
      ) : (
      <>
      {/* Falha sem dado: o aviso entra no lugar da lista e o cabeçalho fica (#169). */}
      <ConteudoDaTela falha={falha} vazio={membros.length === 0} aoTentarDeNovo={aoTentarDeNovo}>
      {/* Sem título no cartão: a aba já nomeia a seção, e "Pessoas" escrito
          duas vezes seguidas (aba e título) é ruído para quem lê e para quem
          ouve. O contador da aba faz o papel do subtítulo. */}
      <CartaoPainel>
        {visiveis.length === 0 ? (
          <div style={{ padding: "28px 0", textAlign: "center", fontSize: 13, color: "var(--mb-text-3)" }}>
            {texto("equipe.vazio")}
          </div>
        ) : (
          <Table
            // A lista cabe no container: as colunas fixas somam 460px e a de
            // pessoa fica com o resto. Antes o mínimo de 1273px empurrava
            // "Situação" para fora da tela, sem rolagem para alcançar.
            larguraMinima={760}
            rotulo={texto("equipe.lista.titulo")}
            colunas={colunas}
            linhas={visiveis}
            chave={(m) => m.id}
            aoAbrirLinha={(m) => setPessoaAberta(m)}
          />
        )}
      </CartaoPainel>
      </ConteudoDaTela>
      </>
      )}
    </div>
  );
}
