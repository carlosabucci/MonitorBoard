import { useEffect, useMemo, useRef, useState } from "react";
import {
  Avatar,
  AvatarGroup,
  Badge,
  BarraProgresso,
  Button,
  CabecalhoPagina,
  Card,
  CartaoPainel,
  EmptyState,
  IconButton,
  Menu,
  Modal,
  PilulaFiltro,
  Segmentado,
  Table, grade } from "@monitorboard/ui-kit";
import type { Coluna, MenuItem } from "@monitorboard/ui-kit";
import { texto, type ChaveSemVariaveis } from "@monitorboard/i18n";
import { useExportarCsv } from "../../use-exportar";
import { ConteudoDaTela } from "../../components/conteudo-da-tela";
import { IconeTresPontos } from "../../components/icones";
import { IconeMais } from "../../components/icones";
/**
 * Projetos — refeita fiel a `docs/design/mockups/projetos.html`.
 *
 * A referência mostra os filtros no topo, a grade de cartões de projeto (nome e
 * situação, barra de progresso com o percentual, tarefas concluídas, time e
 * prazo) e, embaixo, a tabela "Todos os projetos".
 *
 * O que a API de lista entrega por projeto: nome, situação, progresso, prazo e
 * as iniciais do time. Dono do projeto e contagem de tarefas não vêm nela, então
 * a coluna de dono da referência aparece aqui como **Equipe** (o dado que
 * existe) e a contagem de tarefas só aparece quando a tela recebe
 * `tarefas: { feitas, total }` — sem isso, a coluna mostra "—".
 */

/**
 * Os estados da referência (`projetos.html`): "No prazo", "Em risco",
 * "Atrasado" e "Em andamento". O atraso era dobrado em "Em risco" e o cartão
 * dizia "Em dia", palavra que a referência não usa em lugar nenhum.
 */
export type StatusProjeto =
  | "aFazer"
  | "emAndamento"
  | "emRevisao"
  | "emDia"
  | "emRisco"
  | "atrasado"
  | "pausado"
  | "concluido"
  | "cancelado";

export type ProjetoItem = {
  id: string;
  nome: string;
  /** Texto solto que a API manda em `status` (usado no resumo do cartão). */
  cliente: string;
  progresso: number;
  status: StatusProjeto;
  prazo: string;
  /** Mesmo prazo sem o ano: a tabela mostra "28 dez", o cartão "28 dez 2026". */
  prazoCurto?: string;
  /** Iniciais do time, como a API devolve hoje. */
  equipe: string[];
  /** Dono do projeto, como o mockup mostra no cartão e na tabela. */
  dono?: string;
  /** Tarefas do projeto, quando a tela recebe a contagem real. */
  tarefas?: { feitas: number; total: number };
};

export type ProjetosProps = {
  projetos?: ProjetoItem[];
  aoCriar?: () => void;
  /** A busca da tela falhou: o aviso entra no lugar do conteúdo (#169). */
  falha?: boolean;
  /** Refaz a busca da tela. Sem ele, o aviso aparece sem o botão. */
  aoTentarDeNovo?: () => void;
  /** Excluir projeto. Sem isso, o menu do cartão não oferece a ação. */
  aoExcluir?: (projeto: ProjetoItem) => void | Promise<void>;
  /**
   * Projeto a evidenciar ao abrir a tela. É o destino do "Ver projeto" da
   * página da pessoa (#827): a tela de Projetos não tem visão de projeto
   * individual, então o cartão certo é realçado e trazido para a vista.
   *
   * `vez` é o contador do pedido: clicar "Ver projeto" de novo no mesmo
   * projeto tem de realçar outra vez, e só o id não mudaria nada — o efeito
   * não rodaria de novo. O objeto é novo a cada clique.
   */
  destaque?: { id: string; vez: number };
  /** Quanto tempo o cartão do projeto pedido fica realçado. O teste passa um valor curto. */
  duracaoDoDestaqueMs?: number;
};

const CHAVE_STATUS: Record<StatusProjeto, ChaveSemVariaveis> = {
  aFazer: "statusProjeto.aFazer",
  emRevisao: "statusProjeto.emRevisao",
  cancelado: "statusProjeto.cancelado",
  emDia: "statusProjeto.emDia",
  emAndamento: "statusProjeto.emAndamento",
  emRisco: "statusProjeto.emRisco",
  atrasado: "statusProjeto.atrasado",
  pausado: "statusProjeto.pausado",
  concluido: "statusProjeto.concluido",
};

const TOM_STATUS: Record<StatusProjeto, "neutral" | "success" | "warn" | "danger"> = {
  aFazer: "neutral",
  emRevisao: "warn",
  cancelado: "neutral",
  emDia: "success",
  emAndamento: "neutral",
  emRisco: "warn",
  atrasado: "danger",
  pausado: "neutral",
  concluido: "neutral",
};

const COR_BARRA: Record<StatusProjeto, string> = {
  aFazer: "var(--p-fraco, var(--mb-text-3))",
  emRevisao: "var(--p-aviso, #b45309)",
  cancelado: "var(--p-fraco, var(--mb-text-3))",
  emDia: "var(--p-verde, var(--mb-accent))",
  emAndamento: "var(--p-suave, #6e6e73)",
  emRisco: "var(--p-aviso, #b45309)",
  atrasado: "var(--mb-danger, #c0362c)",
  pausado: "var(--p-fraco, var(--mb-text-3))",
  concluido: "var(--p-fraco, var(--mb-text-3))",
};

const IconeEmpresa = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="9.7" cy="8.5" r="3.5" />
    <path d="M3.9 19.5c0-2.8 2.6-4.7 5.8-4.7s5.8 1.9 5.8 4.7" />
    <path d="M16.2 5.6a3.4 3.4 0 0 1 0 6.5" />
    <path d="M17.6 15.1c1.7.6 2.8 1.9 2.8 3.9" />
  </svg>
);

const IconeFunil = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M22 3H2l8 9.5V19l4 2v-8.5L22 3Z" />
  </svg>
);



/** Tempo que o cartão do projeto pedido fica realçado. */
const DURACAO_DO_DESTAQUE_MS = 3200;

type Filtro = "todos" | StatusProjeto;

/** Esfera do filtro: a empresa inteira ou um responsável. */
type Escopo = "empresa" | string;

export function ProjectsPage({
  projetos = [],
  aoCriar,
  aoExcluir,
  falha = false,
  aoTentarDeNovo,
  destaque,
  duracaoDoDestaqueMs = DURACAO_DO_DESTAQUE_MS,
}: ProjetosProps) {
  const [filtro, setFiltro] = useState<Filtro>("todos");
  // Quadro/Lista da referência. O quadro mostra os cartões e a tabela, como no
  // mockup; a lista deixa só a tabela.
  const [visao, setVisao] = useState<"quadro" | "lista">("quadro");
  const [escopo, setEscopo] = useState<Escopo>("empresa");
  const [confirmando, setConfirmando] = useState<ProjetoItem | null>(null);
  const [excluindo, setExcluindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [realcado, setRealcado] = useState<string | null>(null);
  const cartoes = useRef(new Map<string, HTMLDivElement>());

  // Chegada pelo "Ver projeto": o filtro da tela pode esconder justamente o
  // projeto pedido, então ele volta ao padrão antes do realce. Sem isso a
  // pessoa cairia numa lista sem o projeto e sem saber por quê.
  useEffect(() => {
    if (!destaque) return;
    const { id } = destaque;
    setFiltro("todos");
    setEscopo("empresa");
    setVisao("quadro");
    setRealcado(id);
    const rolar = window.setTimeout(() => {
      cartoes.current.get(id)?.scrollIntoView?.({ behavior: "smooth", block: "center" });
    }, 0);
    const apagar = window.setTimeout(() => setRealcado(null), duracaoDoDestaqueMs);
    return () => {
      window.clearTimeout(rolar);
      window.clearTimeout(apagar);
    };
  }, [destaque, duracaoDoDestaqueMs]);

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
    () =>
      projetos
        .filter((p) => (escopo === "empresa" ? true : p.dono === escopo))
        .filter((p) => (filtro === "todos" ? true : p.status === filtro)),
    [projetos, filtro, escopo],
  );

  const ativos = projetos.filter((p) => p.status !== "concluido" && p.status !== "pausado").length;
  // "Exigindo atenção": em risco ou atrasado. A referência conta "em revisão",
  // um estado que nenhum dos oito projetos dela tem — contar zero no cabeçalho
  // só faria a tela parecer quebrada.
  const exigindoAtencao = projetos.filter((p) => p.status === "emRisco" || p.status === "atrasado").length;

  const donos = useMemo(
    () => [...new Set(projetos.map((p) => p.dono).filter((d): d is string => Boolean(d)))].sort((a, b) => a.localeCompare(b, "pt-BR")),
    [projetos],
  );

  // As situações que a API entrega desde o #727: a fazer, em andamento, em
  // revisão, no prazo, em risco, atrasado, pausado, concluído e cancelado.
  const pilulas: { valor: Filtro; chave: ChaveSemVariaveis }[] = [
    { valor: "todos", chave: "projetos.filtro.todos" },
    { valor: "aFazer", chave: "projetos.filtro.aFazer" },
    { valor: "emAndamento", chave: "projetos.filtro.emAndamento" },
    { valor: "emRevisao", chave: "projetos.filtro.emRevisao" },
    { valor: "emDia", chave: "projetos.filtro.emDia" },
    { valor: "emRisco", chave: "projetos.filtro.emRisco" },
    { valor: "atrasado", chave: "projetos.filtro.atrasado" },
    { valor: "pausado", chave: "projetos.filtro.pausado" },
    { valor: "concluido", chave: "projetos.filtro.concluido" },
  ];

  const colunas: Coluna<ProjetoItem>[] = [
    {
      chave: "nome",
      titulo: texto("projetos.coluna.projeto"),
      largura: "27%",
      comparar: (a, b) => a.nome.localeCompare(b.nome, "pt-BR"),
      render: (p) => (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontWeight: 500 }}>
          <span
            style={{ width: 8, height: 8, borderRadius: 2, background: COR_BARRA[p.status], flex: "0 0 auto" }}
            aria-hidden="true"
          />
          {p.nome}
        </span>
      ),
    },
    {
      chave: "dono",
      titulo: texto("projetos.coluna.dono"),
      largura: "16%",
      render: (p) =>
        p.dono ? (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12.5 }}>
            <Avatar name={p.dono} size="sm" />
            {p.dono}
          </span>
        ) : p.equipe.length === 0 ? (
          <span style={{ color: "var(--mb-text-3)" }}>—</span>
        ) : (
          <AvatarGroup nomes={p.equipe} max={3} size="sm" />
        ),
    },
    {
      chave: "progresso",
      titulo: texto("projetos.coluna.progresso"),
      largura: "18%",
      comparar: (a, b) => a.progresso - b.progresso,
      // Na tabela a referência mostra só o número; a barra fica no cartão.
      render: (p) => (
        <span style={{ fontSize: 12.5, color: "var(--mb-text-2)", fontVariantNumeric: "tabular-nums" }}>
          {p.progresso}%
        </span>
      ),
    },
    {
      chave: "tarefas",
      titulo: texto("projetos.coluna.tarefas"),
      largura: 84,
      render: (p) =>
        p.tarefas ? (
          <span style={{ fontVariantNumeric: "tabular-nums", color: "var(--mb-text-2)" }}>
            {p.tarefas.feitas}/{p.tarefas.total}
          </span>
        ) : (
          <span style={{ color: "var(--mb-text-3)" }}>—</span>
        ),
    },
    {
      chave: "prazo",
      titulo: texto("projetos.coluna.prazo"),
      largura: 84,
      // A tabela mostra "28 dez", sem o ano: é o que a referência escreve, e o
      // ano cortado pela largura virava "28 dez 20…".
      render: (p) => (
        <span style={{ color: "var(--mb-text-3)", whiteSpace: "nowrap" }}>
          {p.prazoCurto ?? p.prazo}
        </span>
      ),
    },
    {
      chave: "status",
      titulo: texto("projetos.coluna.status"),
      largura: 120,
      comparar: (a, b) => a.status.localeCompare(b.status),
      render: (p) => (
        // A referência tinge só o "No prazo" (`.pill.acc`); os outros estados
        // ficam neutros, com a cor na bolinha.
        <Badge tom={TOM_STATUS[p.status]} variante={p.status === "emDia" ? "tingida" : "neutra"} bolinha tamanho="sm">
          {texto(CHAVE_STATUS[p.status])}
        </Badge>
      ),
    },
  ];

  if (aoExcluir) {
    colunas.push({
      chave: "acoes",
      titulo: "",
      tipo: "acoes",
      render: (p) => {
        const itens: MenuItem[] = [{ rotulo: "Excluir projeto", onSelect: () => setConfirmando(p) }];
        return (
          <Menu
            rotulo={`Ações do projeto ${p.nome}`}
            itens={itens}
            gatilho={(props) => (
              <IconButton {...props} rotulo={`Ações do projeto ${p.nome}`} icone={<IconeTresPontos />} />
            )}
          />
        );
      },
    });
  }

  const exportar = useExportarCsv();

  // O arquivo leva o recorte da tela: filtro e escopo valem aqui também.
  function exportarProjetos() {
    void exportar(
      texto("projetos.titulo"),
      [
        { titulo: texto("projetos.coluna.projeto"), valor: (p: ProjetoItem) => p.nome },
        { titulo: texto("projetos.coluna.dono"), valor: (p: ProjetoItem) => p.dono },
        { titulo: texto("projetos.coluna.progresso"), valor: (p: ProjetoItem) => `${p.progresso}%` },
        {
          titulo: texto("projetos.coluna.tarefas"),
          valor: (p: ProjetoItem) => (p.tarefas ? `${p.tarefas.feitas}/${p.tarefas.total}` : ""),
        },
        { titulo: texto("projetos.coluna.prazo"), valor: (p: ProjetoItem) => p.prazo },
        { titulo: texto("projetos.coluna.status"), valor: (p: ProjetoItem) => texto(CHAVE_STATUS[p.status]) },
      ],
      visiveis,
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, padding: "0 22px 12px 21px" }}>
      <CabecalhoPagina
        titulo={texto("projetos.titulo")}
        subtitulo={texto("projetos.resumo", undefined, { ativos, atencao: exigindoAtencao })}
        acoes={
          <>
            <Menu
              rotulo={texto("projetos.acoes")}
              itens={[
                { rotulo: texto("projetos.exportarCsv"), onSelect: exportarProjetos },
                { rotulo: texto("projetos.arquivar"), onSelect: () => undefined },
              ]}
              gatilho={(props) => <IconButton {...props} rotulo={texto("projetos.acoes")} icone={<IconeTresPontos />} />}
            />
            <Segmentado
              rotulo={texto("projetos.visao")}
              valor={visao}
              aoMudar={setVisao}
              opcoes={[
                { valor: "quadro", rotulo: texto("projetos.visao.quadro") },
                { valor: "lista", rotulo: texto("projetos.visao.lista") },
              ]}
            />
            <Button variante="primaria" icone={<IconeMais />} onClick={aoCriar}>
              {texto("projetos.novo")}
            </Button>
          </>
        }
        filtros={
          <>
            {/* O mockup tem dois menus aqui. A empresa é a única esfera que a
                API entrega hoje, então ela é uma pílula sem menu (não há o que
                escolher); o status é menu de verdade, com os quatro estados. */}
            <Menu
              rotulo={texto("projetos.escopo")}
              itens={[
                { rotulo: texto("projetos.escopo.empresa"), selecionado: escopo === "empresa", onSelect: () => setEscopo("empresa") },
                ...donos.map((d) => ({ rotulo: d, selecionado: escopo === d, onSelect: () => setEscopo(d) })),
              ]}
              gatilho={(props) => (
                <PilulaFiltro {...props} icone={<IconeEmpresa />}>
                  {escopo === "empresa" ? texto("projetos.escopo.empresa") : escopo}
                </PilulaFiltro>
              )}
            />
            <Menu
              rotulo={texto("projetos.filtro.status")}
              itens={pilulas.map((p) => ({
                rotulo: texto(p.chave),
                selecionado: filtro === p.valor,
                onSelect: () => setFiltro(p.valor),
              }))}
              gatilho={(props) => (
                <PilulaFiltro {...props} icone={<IconeFunil />}>
                  {filtro === "todos"
                    ? texto("projetos.filtro.status")
                    : texto(pilulas.find((p) => p.valor === filtro)?.chave ?? "projetos.filtro.status")}
                </PilulaFiltro>
              )}
            />
          </>
        }
      />

      {/* O aviso entra no lugar do conteúdo, depois do cabeçalho: título,
          pílulas e "Novo projeto" continuam na tela (#169). */}
      <ConteudoDaTela falha={falha} vazio={projetos.length === 0} aoTentarDeNovo={aoTentarDeNovo}>
      {visiveis.length === 0 ? (
        <Card>
          {/* Vazio de tela vazia e vazio de filtro não são a mesma coisa: um pede
              criar o primeiro projeto, o outro pede voltar para "Todos". */}
          <EmptyState
            tamanho="sm"
            titulo={projetos.length === 0 ? texto("projetos.vazioTela") : texto("projetos.vazio")}
            descricao={projetos.length === 0 ? texto("projetos.vazioTelaDescricao") : undefined}
            acao={
              projetos.length === 0
                ? aoCriar
                  ? { rotulo: texto("projetos.novo"), aoClicar: aoCriar }
                  : undefined
                : { rotulo: texto("projetos.verTodos"), aoClicar: () => setFiltro("todos") }
            }
          />
        </Card>
      ) : visao === "lista" ? null : (
        <div style={grade("k3")}>
          {visiveis.map((p) => (
            <div
              key={p.id}
              ref={(el) => {
                if (el) cartoes.current.set(p.id, el);
                else cartoes.current.delete(p.id);
              }}
              data-em-destaque={realcado === p.id ? "true" : undefined}
              // Realce do "Ver projeto" (#827): o cartão do projeto pedido fica
              // com o anel do acento por alguns segundos. Não muda o desenho
              // parado da tela, só o estado de chegada.
              style={
                realcado === p.id
                  ? { borderRadius: 16, outline: "2px solid var(--mb-accent)", outlineOffset: 2, transition: "outline-color .3s" }
                  : undefined
              }
            >
            <CartaoPainel
              titulo={
                // A referência põe o selo de situação logo depois do nome do
                // projeto, não no canto das ações.
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  {p.nome}
                  <Badge tom={TOM_STATUS[p.status]} variante={p.status === "emDia" ? "tingida" : "neutra"} bolinha tamanho="sm">
                    {texto(CHAVE_STATUS[p.status])}
                  </Badge>
                </span>
              }
              acoes={
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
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
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8, marginTop: 8 }}>
                <span style={{ fontSize: 12, color: "var(--p-suave, var(--mb-text-2))" }}>
                  {p.tarefas ? texto("projetos.projeto.tarefas", undefined, { feitas: p.tarefas.feitas, total: p.tarefas.total }) : p.cliente}
                </span>
                <span style={{ fontSize: 12, color: "var(--p-suave, var(--mb-text-2))", fontVariantNumeric: "tabular-nums" }}>
                  {p.progresso}%
                </span>
              </div>
              <BarraProgresso pct={p.progresso} altura={6} mt={6} cor={COR_BARRA[p.status]} />
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 12 }}>
                {p.dono ? (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12.5, color: "var(--mb-text-2)" }}>
                    <Avatar name={p.dono} size="sm" />
                    {p.dono}
                  </span>
                ) : p.equipe.length > 0 ? (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12.5, color: "var(--mb-text-2)" }}>
                    <Avatar name={p.equipe[0]} initials={p.equipe[0]} size="sm" />
                    {p.equipe.length > 1 ? <AvatarGroup nomes={p.equipe.slice(1)} max={2} size="sm" /> : null}
                  </span>
                ) : (
                  <span style={{ fontSize: 12.5, color: "var(--mb-text-3)" }}>{texto("projetos.semEquipe")}</span>
                )}
                <span style={{ fontSize: 12, color: "var(--mb-text-3)", whiteSpace: "nowrap" }}>{p.prazo}</span>
              </div>
            </CartaoPainel>
            </div>
          ))}
        </div>
      )}

      {/* Com o filtro sem resultado, a tabela repetiria o mesmo vazio do cartao
          de cima. Um vazio por resultado: quem explica e oferece a saida e o
          EmptyState. */}
      {visiveis.length === 0 ? null : (
        <CartaoPainel titulo={texto("projetos.todos")} subtitulo={texto("projetos.total", undefined, { visiveis: visiveis.length, total: projetos.length })}>
          <div style={{ marginTop: 8 }}>
            <Table
            larguraMinima={1273}
              rotulo={texto("projetos.todos")}
              colunas={colunas}
              linhas={visiveis}
              chave={(p) => p.id}
              vazio={texto("projetos.vazio")}
              alturaLinha={40}
            />
          </div>
        </CartaoPainel>
      )}

      {erro ? (
        <p role="alert" style={{ margin: 0, fontSize: 12.5, color: "var(--mb-danger)" }}>
          {erro}
        </p>
      ) : null}
      </ConteudoDaTela>

      {/* O modal de confirmação não é conteúdo da tela: ele existe por cima,
          inclusive quando o conteúdo é o aviso de falha (#169). */}
      <Modal
        aberto={confirmando !== null}
        onFechar={() => setConfirmando(null)}
        titulo={texto("projetos.excluir.titulo")}
        descricao={confirmando ? texto("projetos.excluir.descricao", undefined, { nome: confirmando.nome }) : undefined}
        tamanho="sm"
        acoes={
          <>
            <Button variante="fantasma" onClick={() => setConfirmando(null)}>
              {texto("comum.cancelar")}
            </Button>
            <Button variante="primaria" carregando={excluindo} onClick={() => void excluirConfirmado()}>
              {texto("comum.excluir")}
            </Button>
          </>
        }
      >
        <p style={{ margin: 0, fontSize: 13, color: "var(--mb-text-2)" }}>{texto("projetos.excluir.consequencia")}</p>
      </Modal>
    </div>
  );
}
