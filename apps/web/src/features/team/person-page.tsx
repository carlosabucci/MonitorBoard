import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Button, ConteudoDaPagina, IconButton, Menu, Skeleton, useToast } from "@monitorboard/ui-kit";
import type { MenuItem } from "@monitorboard/ui-kit";
import { texto } from "@monitorboard/i18n";
import { ApiError, comentariosApi, hrApi, usersApi, type ComentarioDaPessoa, type HrNote, type Task } from "../../api";
import { useExportarCsv } from "../../use-exportar";
import { formatarComFormato } from "../../lib/format";
import { CHAVE_PAPEL, CHAVE_SITUACAO } from "./papeis";
import type { MembroEquipe } from "./team-page";
import { FuncaoModal, NotaModal } from "./pessoa-modais";

/**
 * Página da pessoa, fiel a `docs/design/mockups/detalhe.html`.
 *
 * A referência mostra cinco números, o projeto atual, a linha do tempo e quatro
 * blocos na coluna da direita. O que tem fonte no sistema aparece: tarefas
 * abertas, concluídas no mês, tempo de casa, projeto atual (com a contagem de
 * tarefas dele), linha do tempo (o feed de atividade filtrado pela pessoa) e as
 * notas de RH de quem tem permissão. O que não tem fonte fica de fora em vez de
 * virar número inventado: horas da semana e carga só entram quando a API (ou a
 * demonstração) manda o dado, e "tags" não existe no modelo, então o bloco não
 * é desenhado.
 */

/** Uma linha da linha do tempo: o texto da atividade e quando ela aconteceu. */
export type AtividadeDaPessoa = {
  id: string;
  texto: string;
  quando: string;
  /** Quem gerou a atividade: é o filtro da linha do tempo desta pessoa. */
  pessoaId?: string;
  /** Instante da atividade. Sem ele, o item entra sem cabeçalho de dia. */
  quandoIso?: string;
};

/** O projeto como a página precisa dele: nome e contagem de tarefas. */
export type ProjetoDaPessoa = {
  id: string;
  nome: string;
  tarefas?: { feitas: number; total: number };
};

export type PessoaProps = {
  membro: MembroEquipe;
  /** Já filtradas pelo dono da tela: as tarefas desta pessoa. */
  tarefas: Task[];
  /** Projetos do sistema, para o cartão "Projeto atual". */
  projetos?: ProjetoDaPessoa[];
  /** Atividade do sistema; a página mostra só a desta pessoa. */
  atividades?: AtividadeDaPessoa[];
  aoVoltar: () => void;
  aoAnterior?: () => void;
  aoProximo?: () => void;
  /** Leva para a tela de Projetos. Sem ele o botão não aparece. */
  aoVerProjeto?: (id: string) => void;
  /**
   * Abre o menu "Editar função" no bloco de função. Vem de quem gerencia a
   * equipe: a rota (`PATCH /users/:id`) aceita qualquer autenticado, então o
   * recorte de cargo é da tela, e sem ele o menu não aparece.
   */
  podeEditarFuncao?: boolean;
};

const mesmoDia = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** Rótulo do dia na linha do tempo: Hoje, Ontem ou a data. */
function rotuloDoDia(iso: string | undefined, hoje: Date): string | null {
  if (!iso) return null;
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return null;
  if (mesmoDia(data, hoje)) return texto("pessoa.tempo.hoje");
  const ontem = new Date(hoje);
  ontem.setDate(ontem.getDate() - 1);
  if (mesmoDia(data, ontem)) return texto("pessoa.tempo.ontem");
  return formatarComFormato(data, { day: "2-digit", month: "short" });
}

/** O ícone de copiar da referência (`detalhe.html`, ao lado do e-mail). */
const IconeCopiar = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="8.6" y="8.6" width="11.6" height="11.6" rx="3.2" />
    <path d="M15.4 5.4a2.8 2.8 0 0 0-2.8-1.8H6.6a2.8 2.8 0 0 0-2.8 2.8v6a2.8 2.8 0 0 0 1.8 2.8" />
  </svg>
);

/** O ⋯ do bloco de contato, como no `detalhe.html`. */
function IconeTresPontos() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="5" cy="12" r="1.4" fill="currentColor" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" />
      <circle cx="19" cy="12" r="1.4" fill="currentColor" />
    </svg>
  );
}

/** O lápis dos blocos de função, carga e notas. */
function IconeLapis() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4.2 19.8h3.6L19 8.6a2.4 2.4 0 0 0-3.4-3.4L4.2 16.2Z" />
      <path d="m14.6 6.2 3.2 3.2" />
    </svg>
  );
}

/** Seta do pager do cabeçalho, como no `detalhe.html`. */
function IconeSeta({ paraCima }: { paraCima: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paraCima ? "m6.5 14.5 5.5-5.5 5.5 5.5" : "m6.5 9.5 5.5 5.5 5.5-5.5"} />
    </svg>
  );
}

function IconeChevron() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

/** A ilustração do cartão "Projeto atual": duas fichas e o visto verde. */
function IlustracaoProjeto() {
  return (
    <svg width="112" height="92" viewBox="0 0 112 92" fill="none" aria-hidden="true" style={{ flex: "0 0 auto" }}>
      <rect x="16" y="6" width="52" height="66" rx="10" fill="var(--mb-surface)" stroke="var(--mb-border)" />
      <rect x="26" y="18" width="26" height="4" rx="2" fill="var(--mb-border)" />
      <rect x="26" y="28" width="18" height="4" rx="2" fill="var(--mb-border)" opacity="0.6" />
      <rect x="44" y="22" width="52" height="64" rx="10" fill="var(--mb-surface)" stroke="var(--mb-border)" />
      <rect x="54" y="34" width="22" height="4" rx="2" fill="var(--mb-border)" />
      <rect x="54" y="44" width="30" height="4" rx="2" fill="var(--mb-border)" opacity="0.6" />
      <rect x="54" y="54" width="16" height="4" rx="2" fill="var(--mb-border)" opacity="0.6" />
      <circle cx="80" cy="68" r="12" fill="rgba(31,157,85,.14)" />
      <path d="m75 68 3.4 3.4L85 65" stroke="#1f9d55" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Estado da busca das notas de RH: carregando, sem permissão, erro ou pronto. */
type EstadoNotas =
  | { situacao: "carregando" }
  | { situacao: "restrito" }
  | { situacao: "erro" }
  | { situacao: "pronto"; notas: HrNote[] };

export function PersonPage({ membro, tarefas, projetos = [], atividades = [], aoVoltar, aoAnterior, aoProximo, aoVerProjeto, podeEditarFuncao = false }: PessoaProps) {
  const exportar = useExportarCsv();
  const { show } = useToast();

  const abertas = tarefas.filter((t) => !t.done && t.status !== "done" && t.status !== "cancelled").length;

  // Concluídas no mês: a referência conta o mês corrente, não a semana.
  const agora = new Date();
  const concluidasNoMes = tarefas.filter((t) => {
    if (!t.done && t.status !== "done") return false;
    if (!t.completedAt) return false;
    const data = new Date(t.completedAt);
    if (Number.isNaN(data.getTime())) return false;
    return data.getMonth() === agora.getMonth() && data.getFullYear() === agora.getFullYear();
  }).length;

  // Projeto atual: o que tem mais tarefas abertas desta pessoa; sem aberta
  // nenhuma, o que tem mais tarefas dela de qualquer estado.
  const projetoAtual = useMemo(() => {
    const porProjeto = new Map<string, { abertas: number; total: number }>();
    for (const t of tarefas) {
      if (!t.projectId) continue;
      const entrada = porProjeto.get(t.projectId) ?? { abertas: 0, total: 0 };
      entrada.total += 1;
      if (!t.done && t.status !== "done" && t.status !== "cancelled") entrada.abertas += 1;
      porProjeto.set(t.projectId, entrada);
    }
    const escolhido = [...porProjeto.entries()].sort((a, b) => b[1].abertas - a[1].abertas || b[1].total - a[1].total)[0];
    if (!escolhido) return null;
    const doCatalogo = projetos.find((p) => p.id === escolhido[0]);
    if (!doCatalogo) return null;
    return { ...doCatalogo, contagem: doCatalogo.tarefas ?? { feitas: escolhido[1].total - escolhido[1].abertas, total: escolhido[1].total } };
  }, [tarefas, projetos]);

  // Linha do tempo em grupos de dia, como a referência: Hoje, Ontem e a data.
  const gruposDaTimeline = useMemo(() => {
    const grupos: { rotulo: string | null; itens: AtividadeDaPessoa[] }[] = [];
    // Mais recente primeiro, como o feed de origem: o agrupamento por dia só
    // corta a lista em blocos.
    const ordenadas = [...atividades].sort((a, b) => {
      const qa = a.quandoIso ? new Date(a.quandoIso).getTime() : Number.NEGATIVE_INFINITY;
      const qb = b.quandoIso ? new Date(b.quandoIso).getTime() : Number.NEGATIVE_INFINITY;
      return qb - qa;
    });
    for (const a of ordenadas) {
      const rotulo = rotuloDoDia(a.quandoIso, agora);
      const ultimo = grupos[grupos.length - 1];
      if (ultimo && ultimo.rotulo === rotulo) ultimo.itens.push(a);
      else grupos.push({ rotulo, itens: [a] });
    }
    return grupos;
    // `agora` muda a cada render; o agrupamento só depende dos itens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [atividades]);

  // Notas de RH: só entram para quem tem `view:hr_notes`. Sem a permissão a API
  // responde 403 e o bloco diz isso, em vez de fingir que não há nota.
  const [notas, setNotas] = useState<EstadoNotas>({ situacao: "carregando" });
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    let vivo = true;
    setNotas({ situacao: "carregando" });
    hrApi
      .getNotes(membro.id)
      .then((lista) => {
        if (vivo) setNotas({ situacao: "pronto", notas: Array.isArray(lista) ? lista : [] });
      })
      .catch((erro: unknown) => {
        if (!vivo) return;
        // Sem a permissão `view:hr_notes` a API responde 403. Quem decide é o
        // status do `ApiError`, como no resto do app — a mensagem do servidor
        // não é contrato e muda de idioma.
        setNotas(erro instanceof ApiError && erro.status === 403 ? { situacao: "restrito" } : { situacao: "erro" });
      });
    return () => {
      vivo = false;
    };
  }, [membro.id, tentativa]);

  // Comentários da linha do tempo (#918). A rota é da própria pessoa, então a
  // carga mora aqui, como as notas de RH — a tela não precisa saber disso.
  const [comentarios, setComentarios] = useState<ComentarioDaPessoa[]>([]);
  const [comentario, setComentario] = useState("");
  const [enviandoComentario, setEnviandoComentario] = useState(false);
  const [erroComentario, setErroComentario] = useState("");
  useEffect(() => {
    let vivo = true;
    setComentarios([]);
    setComentario("");
    setErroComentario("");
    comentariosApi
      .listar(membro.id)
      .then((lista) => {
        if (vivo) setComentarios(Array.isArray(lista) ? lista : []);
      })
      .catch(() => {
        // Sem comentários a tela continua útil: a caixa de escrever fica, e o
        // erro de leitura não vira uma tela de erro por cima da pessoa.
        if (vivo) setComentarios([]);
      });
    return () => {
      vivo = false;
    };
  }, [membro.id]);

  async function enviarComentario(evento: React.FormEvent) {
    evento.preventDefault();
    const limpo = comentario.trim();
    if (!limpo || enviandoComentario) return;

    setEnviandoComentario(true);
    setErroComentario("");
    try {
      const criado = await comentariosApi.comentar(membro.id, limpo);
      // A API devolve o comentário criado: entra na lista sem recarregar a página.
      setComentarios((atual) => [criado, ...atual]);
      setComentario("");
    } catch {
      setErroComentario(texto("pessoa.comentario.erro"));
    } finally {
      setEnviandoComentario(false);
    }
  }

  async function copiarEmail() {
    if (!membro.email) return;
    try {
      await navigator.clipboard.writeText(membro.email);
      show({ title: texto("pessoa.emailCopiado") });
    } catch {
      show({ title: texto("pessoa.contato.email"), description: membro.email });
    }
  }

  // ── Menus de seção (`detalhe.html`) ────────────────────────────────────────
  // Cada bloco da coluna da direita tem um ⋯/lápis na referência. Só entra menu
  // onde existe gravação: contato (copiar), função (`PATCH /users/:id`) e notas
  // (`POST /hr/notes`). "Carga de trabalho" fica sem menu porque não tem fonte.
  const [notaAberta, setNotaAberta] = useState(false);
  const [funcaoAberta, setFuncaoAberta] = useState(false);
  // O departamento salvo na hora vale mais que o da lista até a tela recarregar.
  const [departamentoSalvo, setDepartamentoSalvo] = useState<string | undefined>(undefined);
  useEffect(() => {
    setDepartamentoSalvo(undefined);
    setNotaAberta(false);
    setFuncaoAberta(false);
  }, [membro.id]);
  const departamentoAtual = departamentoSalvo ?? membro.departamento;

  async function salvarNota(nota: { titulo: string; texto: string }) {
    await hrApi.createNote(membro.id, nota.titulo, nota.texto);
    show({ title: texto("pessoa.nota.criada") });
    // Recarrega o bloco: a nota nova tem de aparecer sem recarregar a tela toda.
    setTentativa((n) => n + 1);
  }

  async function salvarFuncao(novoDepartamento: string) {
    await usersApi.updateProfile(membro.id, { dept: novoDepartamento });
    setDepartamentoSalvo(novoDepartamento);
    show({ title: texto("pessoa.funcao.salva") });
  }

  const acoes: MenuItem[] = [];
  if (membro.email) {
    acoes.push({ rotulo: texto("pessoa.copiarEmail"), onSelect: () => void copiarEmail() });
  }
  acoes.push({
    rotulo: texto("pessoa.exportarTarefas"),
    onSelect: () =>
      void exportar(
        `${membro.nome} — ${texto("pessoa.tarefas.titulo")}`,
        [
          { titulo: texto("pessoa.coluna.tarefa"), valor: (t: Task) => t.title },
          { titulo: texto("pessoa.coluna.projeto"), valor: (t: Task) => t.projectName ?? texto("pessoa.semProjeto") },
          { titulo: texto("pessoa.coluna.prazo"), valor: (t: Task) => t.dueDate ?? "" },
        ],
        tarefas,
      ),
  });

  const numeros = [
    { rotulo: texto("pessoa.kpi.abertas"), valor: String(abertas) },
    { rotulo: texto("pessoa.kpi.concluidasMes"), valor: String(concluidasNoMes) },
    membro.horasSemana === undefined ? null : { rotulo: texto("pessoa.kpi.horasSemana"), valor: `${membro.horasSemana}h` },
    membro.desde ? { rotulo: texto("pessoa.kpi.desde"), valor: membro.desde } : null,
    membro.carga === undefined ? null : { rotulo: texto("pessoa.kpi.carga"), valor: `${membro.carga}%` },
  ].filter((n): n is { rotulo: string; valor: string } => n !== null);

  const linhaContato = (rotulo: string, valor: string) => (
    <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, padding: "7px 0" }}>
      <span style={{ fontSize: 12.5, color: "var(--mb-text-3)" }}>{rotulo}</span>
      <span style={{ fontSize: 13, textAlign: "right", wordBreak: "break-word" }}>{valor}</span>
    </div>
  );

  /**
   * Um bloco da coluna da direita. `acoes` vazio ou ausente desenha o bloco sem
   * menu — e o botão não aparece, em vez de aparecer e não fazer nada.
   */
  const bloco = (titulo: string, corpo: ReactNode, acoesDoBloco?: MenuItem[], glifo: "menu" | "lapis" = "lapis") => (
    <div style={{ marginBottom: 20 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 7 }}>
        <span style={{ fontSize: 14, fontWeight: 600 }}>{titulo}</span>
        {acoesDoBloco && acoesDoBloco.length > 0 ? (
          <Menu
            rotulo={`${texto("pessoa.secao.acoes")} — ${titulo}`}
            itens={acoesDoBloco}
            alinhamento="fim"
            gatilho={(props) => (
              <IconButton
                {...props}
                rotulo={`${texto("pessoa.secao.acoes")} — ${titulo}`}
                tamanhoIcone={16}
                icone={glifo === "menu" ? <IconeTresPontos /> : <IconeLapis />}
              />
            )}
          />
        ) : null}
      </div>
      <div style={{ fontSize: 14, color: "var(--mb-text-2)", lineHeight: 1.55 }}>{corpo}</div>
    </div>
  );

  return (
    <ConteudoDaPagina detalhe gap={0}>
      {/* Cabeçalho do `detalhe.html`: botão redondo de voltar (34x34, borda de
          1px), a migalha "Equipe" ao lado dele, e as ações mais o pager à direita. */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
        <button
          type="button"
          onClick={aoVoltar}
          aria-label={texto("pessoa.voltar")}
          style={{
            width: 34,
            height: 34,
            borderRadius: "50%",
            border: "1px solid var(--mb-border)",
            background: "var(--mb-surface)",
            color: "var(--mb-text)",
            display: "grid",
            placeItems: "center",
            cursor: "pointer",
            padding: 0,
          }}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m15 18-6-6 6-6" />
          </svg>
        </button>
        <span style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 14, color: "var(--mb-text-2)" }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="9.7" cy="8.5" r="3.5" />
            <path d="M3.9 19.5c0-2.8 2.6-4.7 5.8-4.7s5.8 1.9 5.8 4.7" />
            <path d="M16.2 5.6a3.4 3.4 0 0 1 0 6.5" />
            <path d="M17.6 15.1c1.7.6 2.8 1.9 2.8 3.9" />
          </svg>
          {texto("pessoa.equipe")}
        </span>
        <span style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8 }}>
          {acoes.length > 0 ? (
            <Menu
              rotulo={texto("pessoa.maisAcoes")}
              itens={acoes}
              gatilho={(props) => (
                <Button {...props} variante="fantasma" tamanho="sm">
                  {texto("pessoa.maisAcoes")} <IconeChevron />
                </Button>
              )}
            />
          ) : null}
          {/* O pager é uma pílula com borda e dois botões redondos de 28px, e
              fica sempre no lugar: com uma pessoa só, as duas setas aparecem
              apagadas, como na referência. */}
          <span
            style={{
              display: "flex",
              alignItems: "center",
              gap: 2,
              border: "1px solid var(--mb-border)",
              borderRadius: 999,
              padding: 2,
            }}
          >
            <button
              type="button"
              onClick={aoAnterior}
              disabled={!aoAnterior}
              aria-label={texto("pessoa.anterior")}
              style={{
                width: 28,
                height: 28,
                borderRadius: "50%",
                border: 0,
                background: "transparent",
                color: "var(--mb-text-2)",
                display: "grid",
                placeItems: "center",
                cursor: aoAnterior ? "pointer" : "default",
                opacity: aoAnterior ? 1 : 0.4,
              }}
            >
              <IconeSeta paraCima />
            </button>
            <button
              type="button"
              onClick={aoProximo}
              disabled={!aoProximo}
              aria-label={texto("pessoa.proxima")}
              style={{
                width: 28,
                height: 28,
                borderRadius: "50%",
                border: 0,
                background: "transparent",
                color: "var(--mb-text-2)",
                display: "grid",
                placeItems: "center",
                cursor: aoProximo ? "pointer" : "default",
                opacity: aoProximo ? 1 : 0.4,
              }}
            >
              <IconeSeta paraCima={false} />
            </button>
          </span>
        </span>
      </div>

      {/* `.det-title` da referência é um `h1` de 28px/600. */}
      <h1 style={{ fontSize: 28, fontWeight: 600, letterSpacing: "-0.022em", margin: "0 0 18px" }}>{membro.nome}</h1>

      {/* `.stats`: rótulo de 13,5px em cima, número em 15px/600, 52px entre eles. */}
      <div style={{ display: "flex", gap: 52, flexWrap: "wrap", marginBottom: 26 }}>
        {numeros.map((n) => (
          <span key={n.rotulo} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontSize: 13.5, color: "var(--mb-text-2)" }}>{n.rotulo}</span>
            <span style={{ fontSize: 15, fontWeight: 600 }}>{n.valor}</span>
          </span>
        ))}
      </div>

      {/* `.det-grid`: conteúdo elástico à esquerda, 296px fixos à direita. */}
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 296px", gap: 22, alignItems: "start" }}>
        <div style={{ minWidth: 0 }}>
          <h2 style={{ fontSize: 15, fontWeight: 600, margin: "0 0 10px" }}>{texto("pessoa.projetoAtual")}</h2>
          <div
            style={{
              border: "1px solid var(--mb-border)",
              borderRadius: 14,
              background: "var(--mb-surface)",
              padding: 18,
              marginBottom: 22,
            }}
          >
            {projetoAtual ? (
              <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, color: "var(--mb-text-2)", marginBottom: 10 }}>
                    {projetoAtual.nome}
                    {projetoAtual.tarefas
                      ? ` · ${texto("pessoa.projeto.legenda", undefined, { feitas: projetoAtual.tarefas.feitas, total: projetoAtual.tarefas.total })}`
                      : null}
                  </div>
                  {aoVerProjeto ? (
                    <Button variante="fantasma" tamanho="sm" onClick={() => aoVerProjeto(projetoAtual.id)}>
                      {texto("pessoa.projeto.ver")}
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="m9 18 6-6-6-6" />
                      </svg>
                    </Button>
                  ) : null}
                </div>
                <IlustracaoProjeto />
              </div>
            ) : (
              <span style={{ fontSize: 14, color: "var(--mb-text-2)" }}>{texto("pessoa.projeto.vazio")}</span>
            )}
          </div>

          <h2 style={{ fontSize: 15, fontWeight: 600, margin: "0 0 10px" }}>{texto("pessoa.linhaDoTempo")}</h2>
          <div style={{ border: "1px solid var(--mb-border)", borderRadius: 14, background: "var(--mb-surface)", padding: 18 }}>
            {/* A caixa de comentário da referência (`.comment`), acima da linha
                do tempo: é o que a pessoa abre a página para fazer (#918). */}
            <form onSubmit={(e) => void enviarComentario(e)} style={{ border: "1px solid var(--mb-border)", borderRadius: 14, overflow: "hidden", marginBottom: 14 }}>
              <textarea
                aria-label={texto("pessoa.comentario.campo")}
                placeholder={texto("pessoa.comentario.placeholder")}
                value={comentario}
                onChange={(e) => setComentario(e.target.value)}
                rows={2}
                style={{
                  width: "100%",
                  border: 0,
                  outline: "none",
                  resize: "vertical",
                  padding: "13px 14px",
                  font: "inherit",
                  fontSize: 14,
                  color: "var(--mb-text)",
                  background: "transparent",
                }}
              />
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  borderTop: "1px solid var(--mb-border)",
                  background: "var(--mb-surface-2)",
                  padding: "9px 14px",
                }}
              >
                <span style={{ marginLeft: "auto" }}>
                  <Button
                    variante="primaria"
                    tamanho="sm"
                    type="submit"
                    carregando={enviandoComentario}
                    disabled={!comentario.trim()}
                  >
                    {texto("pessoa.comentario.enviar")}
                  </Button>
                </span>
              </div>
            </form>
            {/* A dica fica **abaixo** da caixa, como na referência (`.hint` em
                `docs/design/mockups/detalhe.html`), e não dentro da barra de
                ferramentas (#918). */}
            <p style={{ margin: "0 0 12px", fontSize: 12.5, color: "var(--mb-text-3)" }}>
              {texto("pessoa.comentario.dica")}
            </p>
            {erroComentario ? (
              <p role="alert" style={{ margin: "0 0 12px", fontSize: 12.5, color: "var(--mb-danger, #d13b3b)" }}>
                {erroComentario}
              </p>
            ) : null}

            {comentarios.length > 0 ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 12 }}>
                {comentarios.map((c) => (
                  <div key={c.id} style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                    <span
                      aria-hidden="true"
                      style={{
                        flex: "0 0 auto",
                        width: 28,
                        height: 28,
                        borderRadius: "50%",
                        background: c.author.avatarGradient,
                        color: "#fff",
                        fontSize: 11.5,
                        fontWeight: 600,
                        display: "grid",
                        placeItems: "center",
                      }}
                    >
                      {c.author.initials}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 12.5, color: "var(--mb-text-3)" }}>
                        <strong style={{ color: "var(--mb-text)", fontWeight: 600 }}>{c.author.name}</strong>
                        {" · "}
                        {formatarComFormato(new Date(c.createdAt), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                      </div>
                      <div style={{ fontSize: 14, color: "var(--mb-text)", whiteSpace: "pre-wrap" }}>{c.body}</div>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            {gruposDaTimeline.length === 0 ? (
              <span style={{ fontSize: 14, color: "var(--mb-text-2)" }}>{texto("pessoa.linhaDoTempo.vazio")}</span>
            ) : (
              <div style={{ position: "relative" }}>
                {/* O fio da linha do tempo, como no `.tl:before` da referência. */}
                <span
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    left: 4,
                    top: 18,
                    bottom: 10,
                    width: 1,
                    background: "var(--mb-border)",
                  }}
                />
                {gruposDaTimeline.map((grupo, i) => (
                  <div key={`${grupo.rotulo ?? "sem-dia"}-${i}`}>
                    {grupo.rotulo ? (
                      <div style={{ fontSize: 13, color: "var(--mb-text-3)", margin: "10px 0 2px", paddingLeft: 21 }}>{grupo.rotulo}</div>
                    ) : null}
                    {grupo.itens.map((item) => (
                      <div key={item.id} style={{ display: "flex", gap: 12, fontSize: 14, padding: "9px 0", alignItems: "flex-start" }}>
                        <span
                          aria-hidden="true"
                          style={{
                            position: "relative",
                            zIndex: 2,
                            width: 9,
                            height: 9,
                            borderRadius: 3,
                            background: "var(--mb-text)",
                            marginTop: 4,
                            flex: "0 0 9px",
                            boxShadow: "0 0 0 3px var(--mb-surface)",
                          }}
                        />
                        <span style={{ minWidth: 0 }}>{item.texto}</span>
                        <span style={{ marginLeft: "auto", color: "var(--mb-text-3)", fontSize: 13, whiteSpace: "nowrap" }}>{item.quando}</span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <aside aria-label={texto("pessoa.contato.titulo")}>
          {bloco(
            texto("pessoa.contato.titulo"),
            <div style={{ display: "flex", flexDirection: "column" }}>
              {/* A referência mostra o e-mail como link, com o ícone de copiar
                  ao lado (`detalhe.html`). O resto do bloco é o do app, que tem
                  mais linhas do que o mockup. */}
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, padding: "7px 0" }}>
                <span style={{ fontSize: 12.5, color: "var(--mb-text-3)" }}>{texto("pessoa.contato.email")}</span>
                {membro.email ? (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, wordBreak: "break-word" }}>
                    <a href={`mailto:${membro.email}`} style={{ color: "var(--mb-accent)" }}>
                      {membro.email}
                    </a>
                    <IconButton
                      rotulo={texto("pessoa.copiarEmail")}
                      title={texto("pessoa.copiarEmail")}
                      tamanho="sm"
                      tamanhoIcone={16}
                      icone={<IconeCopiar />}
                      onClick={() => void copiarEmail()}
                    />
                  </span>
                ) : (
                  <span style={{ fontSize: 13, textAlign: "right" }}>{texto("pessoa.indisponivel")}</span>
                )}
              </div>
              {linhaContato(texto("pessoa.contato.papel"), texto(CHAVE_PAPEL[membro.papel]))}
              {linhaContato(texto("pessoa.contato.situacao"), texto(CHAVE_SITUACAO[membro.situacao]))}
              {linhaContato(texto("pessoa.contato.ultimoAcesso"), membro.ultimoAcesso)}
            </div>,
            membro.email ? [{ rotulo: texto("pessoa.copiarEmail"), onSelect: () => void copiarEmail() }] : undefined,
            "menu",
          )}
          {bloco(
            texto("pessoa.funcao.titulo"),
            <div style={{ display: "flex", flexDirection: "column" }}>
              {linhaContato(texto("pessoa.funcao.cargo"), membro.cargo?.trim() ? membro.cargo : texto("pessoa.indisponivel"))}
              {linhaContato(texto("pessoa.funcao.departamento"), departamentoAtual?.trim() ? departamentoAtual : texto("pessoa.indisponivel"))}
            </div>,
            podeEditarFuncao ? [{ rotulo: texto("pessoa.funcao.editar"), onSelect: () => setFuncaoAberta(true) }] : undefined,
          )}
          {membro.carga === undefined
            ? null
            : bloco(
                texto("pessoa.carga.titulo"),
                texto("pessoa.carga.legenda", undefined, { pct: membro.carga, abertas }),
              )}
          {bloco(
            texto("pessoa.notas.titulo"),
            notas.situacao === "carregando" ? (
              <Skeleton linhas={2} />
            ) : notas.situacao === "restrito" ? (
              <span>{texto("pessoa.notas.restrito")}</span>
            ) : notas.situacao === "erro" ? (
              <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                {texto("pessoa.notas.erro")}
                <Button variante="fantasma" tamanho="sm" onClick={() => setTentativa((n) => n + 1)}>
                  {texto("pessoa.notas.tentar")}
                </Button>
              </span>
            ) : notas.notas.length === 0 ? (
              <span>{texto("pessoa.notas.vazio")}</span>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {notas.notas.map((nota) => (
                  <div key={nota.id} style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                    <span style={{ fontSize: 13.5, fontWeight: 600, color: "var(--mb-text)" }}>{nota.title}</span>
                    <span>{nota.body}</span>
                    <span style={{ fontSize: 12, color: "var(--mb-text-3)" }}>
                      {[nota.author?.name, formatarComFormato(new Date(nota.createdAt), { day: "2-digit", month: "short" })]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </div>
                ))}
              </div>
            ),
            notas.situacao === "pronto"
              ? [{ rotulo: texto("pessoa.notas.adicionar"), onSelect: () => setNotaAberta(true) }]
              : undefined,
          )}
        </aside>
      </div>

      <NotaModal aberto={notaAberta} aoFechar={() => setNotaAberta(false)} aoSalvar={salvarNota} />
      <FuncaoModal
        aberto={funcaoAberta}
        aoFechar={() => setFuncaoAberta(false)}
        departamentoAtual={departamentoAtual ?? ""}
        aoSalvar={salvarFuncao}
      />
    </ConteudoDaPagina>
  );
}
