/**
 * Handlers de MSW para a API do MonitorBoard.
 *
 * Cobrem as rotas que as telas já consomem, com o mesmo envelope da API real
 * (`{success, timestamp, data}`) e os mesmos nomes de campo do `api.ts`. Rota
 * que não está aqui cai no catch-all e responde 404 no envelope — assim uma tela
 * nova aparece quebrada no dev em vez de pendurar num fetch que nunca volta.
 *
 * As listas mutáveis vivem no módulo: criar, editar e apagar tarefa reflete na
 * próxima leitura, então o fluxo de CRUD dá para revisar de ponta a ponta.
 */
import { HttpResponse, http } from "msw";
import { agora as instanteAgora } from "./agora";
import { falha, ok, type Resposta } from "./envelope";
import type { EntrevistaFixture, TarefaFixture, VagaFixture } from "./fixtures";
import {
  eventosDeEtapa,
  acessosFeedbackDemo,
  atividade,
  ausencias,
  candidatos,
  comentarios,
  convites,
  listaDeConvites,
  entrevistas,
  feedbackDeEntrevista,
  eventos,
  financeiro,
  foraHoje,
  folha,
  linkPublicoDaVaga,
  membros,
  mensagens,
  modelosDeComunicado,
  notificacoes,
  okrs,
  preferenciasDemo,
  projetos,
  pulse,
  regrasDeAusencia,
  relatos,
  saldoDeAusencias,
  saudeFinanceira,
  stats,
  tarefas,
  usuarioDemo,
  vagas,
} from "./fixtures";

/** O `BASE_URL` de desenvolvimento do app (api.ts) aponta para cá. */
export const API = "http://localhost:3000/api/v1";

const responder = ({ status, body }: Resposta) => HttpResponse.json(body, { status });

/**
 * Cópia profunda do fixture. Sem ela, uma ação de escrita no mock (apagar uma
 * mensagem, mudar um projeto) altera o próprio fixture, e o estado "inicial"
 * deixa de existir para o teste seguinte.
 */
const clonar = <T,>(valor: T): T => JSON.parse(JSON.stringify(valor)) as T;

const notificacoesOriginais = clonar(notificacoes);

let usuario = { ...usuarioDemo };
let listaTarefas = clonar(tarefas);
let listaMensagens = clonar(mensagens);
let listaProjetos = clonar(projetos);
let listaOkrs = clonar(okrs);
let listaEventos = clonar(eventos);
let listaVagas = clonar(vagas);
let listaModelos = clonar(modelosDeComunicado);
let listaComunicadosCriados: Record<string, unknown>[] = [];
// A lista de convites é estado: criar um convite tem de aparecer na tela (#837).
let convitesDaLista = clonar(listaDeConvites);
let conviteSeq = 0;

/** Código no formato `LLLL-NNNN`, determinístico para o teste poder prever. */
function codigoDeConvite(): string {
  conviteSeq += 1;
  const letras = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const quatro = [0, 1, 2, 3].map((i) => letras[(conviteSeq * (i + 3)) % 26]).join("");
  return `${quatro}-${String(1000 + conviteSeq).slice(-4)}`;
}
let listaComentarios = clonar(comentarios);
let listaCandidatos = clonar(candidatos);
let listaAusencias = clonar(ausencias);
let listaRegras = clonar(regrasDeAusencia);
let listaEntrevistas = clonar(entrevistas);
let listaEventosDeEtapa = clonar(eventosDeEtapa);
let listaFeedbackDeEntrevista = clonar(feedbackDeEntrevista);

const DIAS_CURTOS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

/** Data do fixture (`2026-12-28`) como a tela mostra (`28/12/2026`). */
const diaCurto = (iso: string) => {
  const [ano, mes, dia] = iso.split("-");
  return `${dia}/${mes}/${ano}`;
};

/** Valor em reais, com sinal: o lançamento de saída aparece negativo. */
const moeda = (valor: number) => {
  const sinal = valor < 0 ? "-" : "";
  const [inteiro, centavos] = Math.abs(valor).toFixed(2).split(".");
  return `${sinal}R$ ${inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${centavos}`;
};

/** Um lançamento do fixture no formato que a API devolve (`FinanceTransaction`). */
const lancamentoDe = (t: { id: string; description: string; category: string; amount: number; date: string; type: string }) => ({
  id: t.id,
  type: t.type,
  category: t.category,
  description: t.description,
  amount: t.amount,
  tag: t.category,
  tagColor: t.type === "revenue" ? "#0a7d4f" : "#b25e09",
  date: diaCurto(t.date),
  rawDate: t.date,
  val: moeda(t.amount),
  createdById: usuarioDemo.id,
  createdAt: `${t.date}T09:00:00.000Z`,
});

/** Quem tem acesso ao Feedback, com a pessoa já resolvida. */
const entradaDeAcesso = (userId: string, grantedAt: string) => {
  const m = membros.find((x) => x.id === userId) ?? membros[0];
  return {
    id: `fa-${m.id}`,
    userId: m.id,
    grantedBy: usuarioDemo.id,
    grantedAt,
    user: {
      id: m.id,
      name: m.name,
      email: m.email,
      initials: m.initials,
      roleName: m.role,
      avatarGradient: m.avatarGradient,
    },
  };
};

let listaTransacoes = financeiro.transactions.map(lancamentoDe);
let preferencias: Record<string, unknown> = { ...preferenciasDemo };
let listaRelatos = clonar(relatos);
let acessosFeedback = acessosFeedbackDemo.map((id, i) => entradaDeAcesso(id, `2026-12-0${i + 1}T12:00:00.000Z`));

/** Quantos dias o gráfico pediu (`?days=`), com teto para não gerar série infinita. */
function lerDias(request: Request): number {
  const pedido = Number(new URL(request.url).searchParams.get("days") ?? 7);
  return Number.isFinite(pedido) ? Math.min(30, Math.max(1, pedido)) : 7;
}

/**
 * Série determinística: os mesmos números a cada execução. Print e teste que
 * mudam de valor sozinhos não servem para comparar nada.
 */
function serie(dias: number, base: number) {
  return Array.from({ length: dias }, (_, i) => {
    const d = instanteAgora();
    d.setDate(d.getDate() - (dias - 1 - i));
    return {
      dia: d.toISOString().slice(0, 10),
      rotulo: DIAS_CURTOS[d.getDay()],
      principal: base + ((i * 7) % 11),
      secundario: Math.max(0, base - 2 + ((i * 5) % 7)),
    };
  });
}

/**
 * A série do gráfico de tarefas sai da própria lista da demonstração (#1253).
 *
 * Em produção quem conta é a rota, no banco. Se o mock devolvesse uma série
 * sintética, o gráfico e a manchete do cartão — que sai da mesma lista de
 * tarefas — discordariam na tela; foi o que apareceu no print da PR.
 *
 * O fixture não guarda data de criação, então `created` usa o prazo, como o
 * cliente fazia antes de a contagem ir para o servidor. A tela só desenha
 * `completed`.
 */
function serieDeTarefas(dias: number) {
  const meiaNoite = (d: Date) => {
    const copia = new Date(d);
    copia.setHours(0, 0, 0, 0);
    return copia.getTime();
  };
  const hoje = meiaNoite(instanteAgora());

  return Array.from({ length: dias }, (_, i) => {
    const d = new Date(hoje);
    d.setDate(d.getDate() - (dias - 1 - i));
    const doDia = (iso: string | null | undefined) => {
      if (!iso) return false;
      const instante = new Date(iso);
      return !Number.isNaN(instante.getTime()) && meiaNoite(instante) === d.getTime();
    };
    return {
      dia: d.toISOString().slice(0, 10),
      rotulo: DIAS_CURTOS[d.getDay()],
      principal: listaTarefas.filter((t) => doDia(t.dueDate)).length,
      secundario: listaTarefas.filter((t) => doDia(t.completedAt)).length,
    };
  });
}

/**
 * As primeiras 120 letras do corpo numa linha, como a API monta a prévia da
 * lista (#1253): espaço colapsado, sem quebra de linha.
 */
function previa(corpo: string): string {
  return corpo.replace(/\s+/g, " ").trim().slice(0, 120);
}

export const handlers = [
  // ─── Auth ────────────────────────────────────────────────────────────────────
  http.post(`${API}/auth/login`, async ({ request }) => {
    const corpo = (await request.json()) as { email?: string; password?: string };
    if (!corpo?.email || !corpo?.password) return responder(falha("Email ou senha incorretos", 401));
    if (corpo.password === "2fa") return responder(ok({ requires2FA: true, tempToken: "temp-token-demo" }));
    return responder(
      ok({
        accessToken: "access-token-demo",
        refreshToken: "refresh-token-demo",
        user: { ...usuario, email: corpo.email },
      }),
    );
  }),

  http.post(`${API}/auth/refresh`, () => responder(ok({ accessToken: "access-token-demo" }))),
  http.post(`${API}/auth/logout`, () => responder(ok({ message: "Sessão encerrada" }))),
  http.get(`${API}/auth/me`, () => responder(ok(usuario))),
  http.patch(`${API}/auth/change-password`, () => responder(ok({ message: "Senha alterada" }))),
  http.get(`${API}/auth/sessions`, () =>
    responder(ok({ currentSession: { id: "s-001", device: "MonitorBoard desktop", lastActiveAt: instanteAgora().toISOString() }, loginHistory: [] })),
  ),
  http.delete(`${API}/auth/sessions/all`, () => responder(ok({ message: "Sessões encerradas" }))),

  // ─── Visão geral ─────────────────────────────────────────────────────────────
  http.get(`${API}/stats`, () => responder(ok(stats))),
  http.get(`${API}/activity`, () => responder(ok(atividade))),

  // ─── Tarefas ─────────────────────────────────────────────────────────────────
  http.get(`${API}/tasks/stats`, () =>
    responder(ok({ total: listaTarefas.length, pending: listaTarefas.filter((t) => !t.done).length, done: listaTarefas.filter((t) => t.done).length })),
  ),
  http.get(`${API}/tasks`, () => responder(ok(listaTarefas))),
  http.post(`${API}/tasks`, async ({ request }) => {
    const corpo = (await request.json()) as Record<string, unknown>;
    const nova: TarefaFixture = {
      id: `t-${Date.now()}`,
      title: String(corpo.title ?? "Nova tarefa"),
      tag: String(corpo.tag ?? "Geral"),
      tagClass: "tag-geral",
      date: "Hoje",
      assigneeInitials: "AR",
      assigneeColor: "#6d5efc",
      done: false,
      priority: "medium",
      status: "todo",
      dueDate: null,
      projectId: null,
      projectName: null,
      assigneeName: usuario.name,
    };
    listaTarefas = [nova, ...listaTarefas];
    return responder(ok(nova, 201));
  }),
  http.patch(`${API}/tasks/:id`, async ({ params, request }) => {
    const corpo = (await request.json()) as Record<string, unknown>;
    const alvo = listaTarefas.find((t) => t.id === params.id);
    if (!alvo) return responder(falha("Tarefa não encontrada", 404));
    Object.assign(alvo, corpo);
    return responder(ok(alvo));
  }),
  http.delete(`${API}/tasks/:id`, ({ params }) => {
    listaTarefas = listaTarefas.filter((t) => t.id !== params.id);
    return new HttpResponse(null, { status: 204 });
  }),

  // ─── Projetos, OKR, equipe ───────────────────────────────────────────────────
  http.get(`${API}/projects`, () => responder(ok(listaProjetos))),
  http.get(`${API}/okr`, () => responder(ok(listaOkrs))),
  http.get(`${API}/team`, () => responder(ok(membros))),
  // A página da pessoa busca as notas de RH dela; a demonstração não tem nenhuma,
  // como a referência do `detalhe.html` mostra.
  http.get(`${API}/hr/notes`, () => responder(ok([]))),
  /**
   * Comentários da linha do tempo (#918). Quem escreve sai da sessão, como na
   * API (`@CurrentUser`), não do corpo; pessoa que não existe responde 404.
   * O texto entra sem espaços nas pontas, do mesmo jeito que a API grava.
   */
  http.get(`${API}/team/:id/comments`, ({ params }) => {
    if (!membros.some((m) => m.id === params.id)) return responder(falha("Pessoa não encontrada", 404));
    return responder(ok(listaComentarios.filter((c) => c.personId === params.id)));
  }),
  http.post(`${API}/team/:id/comments`, async ({ params, request }) => {
    if (!membros.some((m) => m.id === params.id)) return responder(falha("Pessoa não encontrada", 404));
    const { body } = (await request.json()) as { body?: string };
    const texto = (body ?? "").trim();
    if (!texto) return responder(falha("Escreva um comentário", 400));
    const novo = {
      id: `c-${String(listaComentarios.length + 1).padStart(3, "0")}`,
      personId: String(params.id),
      body: texto,
      createdAt: instanteAgora().toISOString(),
      author: {
        id: usuario.id,
        name: usuario.name,
        initials: usuario.initials,
        avatarGradient: usuario.avatarGradient,
        avatarUrl: usuario.avatarUrl ?? null,
      },
    };
    listaComentarios.unshift(novo);
    return responder(ok(novo));
  }),

  // ─── Caixa de entrada e notificações ─────────────────────────────────────────
  // A lista leva a prévia de 120 letras e NÃO leva o corpo, como a API (#1253):
  // a tela desenha a linha com a prévia e busca o corpo em `GET /messages/:id`
  // quando a conversa abre. Se o mock continuasse mandando o corpo, a
  // demonstração nunca exercitaria esse caminho.
  http.get(`${API}/messages/inbox`, () =>
    responder(ok(listaMensagens
      .filter((m) => !m.deleted && !m.archived)
      .map(({ body, ...resto }) => ({ ...resto, preview: previa(body) })))),
  ),
  http.get(`${API}/messages/sent`, () => responder(ok([]))),
  http.get(`${API}/messages/unread-count`, () => responder(ok({ count: listaMensagens.filter((m) => m.unread && !m.deleted && !m.archived).length }))),
  http.post(`${API}/messages/read-all`, () => responder(ok({ message: "Marcadas como lidas" }))),
  http.get(`${API}/notifications`, () => responder(ok(notificacoes))),
  http.post(`${API}/notifications/read-all`, () => responder(ok({ message: "Notificações lidas" }))),

  // ─── Agenda, financeiro, pessoas ─────────────────────────────────────────────
  http.get(`${API}/calendar/events`, () => responder(ok(listaEventos))),
  http.get(`${API}/finances/overview`, () => responder(ok(financeiro))),
  // A lista vem antes do `:code` do Nest: aqui é rota fixa, e o mock não tem
  // `GET /invites/:code`, então a ordem só importa para quem ler.
  http.get(`${API}/invites`, () => responder(ok(convitesDaLista))),
  /**
   * Gerar convite (#837): entra no topo da lista, com prazo de 48 horas por
   * padrão, como o serviço do Nest.
   */
  http.post(`${API}/invites`, async ({ request }) => {
    const corpo = (await request.json().catch(() => ({}))) as { expiresInHours?: number; note?: string };
    const horas = typeof corpo.expiresInHours === "number" ? corpo.expiresInHours : 48;
    const agora = new Date();
    const nota = corpo.note?.trim();
    const novo = {
      code: codigoDeConvite(),
      status: "active" as const,
      createdAt: agora.toISOString(),
      expiresAt: new Date(agora.getTime() + horas * 60 * 60 * 1000).toISOString(),
      note: nota ? nota : null,
      usedAt: null,
      createdBy: { id: usuario.id, name: usuario.name, email: usuario.email },
      usedBy: null,
    };
    convitesDaLista = [novo, ...convitesDaLista];
    return responder(ok(novo, 201));
  }),
  http.get(`${API}/invites/stats`, () => responder(ok(convites))),
  http.get(`${API}/hr/pulse`, () => responder(ok(pulse))),

  // ─── Contratação (#472): o quadro lê as vagas e o arrastar grava a etapa ─────
  /**
   * Link público da vaga (#966). Gerar devolve o endereço; desligar derruba, e
   * gerar de novo é um link novo — como o token rotativo do serviço.
   */
  http.post(`${API}/hr/hiring/:id/public-link`, ({ params }) => {
    if (!listaVagas.some((v) => v.id === params.id)) return responder(falha("Vaga não encontrada", 404));
    return responder(ok(linkPublicoDaVaga, 201));
  }),
  http.delete(`${API}/hr/hiring/:id/public-link`, ({ params }) => {
    if (!listaVagas.some((v) => v.id === params.id)) return responder(falha("Vaga não encontrada", 404));
    return responder(ok({ message: "Link desligado" }));
  }),
  /**
   * Férias e ausências (#957).
   *
   * O mock repete as regras que importam para a tela: os dias úteis são
   * contados aqui (não no cliente), a sobreposição volta como aviso e a
   * ausência médica de outra pessoa sai com `kind` nulo — a tela mostra
   * "Indisponível" e não tem como vazar o tipo.
   */
  http.get(`${API}/hr/absences/balance`, () => responder(ok(saldoDeAusencias))),
  http.get(`${API}/hr/absences/away`, () => responder(ok(foraHoje))),
  http.get(`${API}/hr/absence-rules`, () => responder(ok(listaRegras))),
  http.put(`${API}/hr/absence-rules`, async ({ request }) => {
    const corpo = (await request.json()) as typeof regrasDeAusencia;
    if (!Array.isArray(corpo)) return responder(falha("Lista de regras obrigatória", 400));
    for (const regra of corpo) {
      const alvo = listaRegras.find((r) => r.kind === regra.kind);
      if (!alvo) return responder(falha("Regra inválida", 400));
      Object.assign(alvo, regra, { updatedAt: instanteAgora().toISOString() });
    }
    return responder(ok(listaRegras));
  }),
  http.get(`${API}/hr/absences`, ({ request }) => {
    const url = new URL(request.url);
    const status = url.searchParams.get("status");
    const visiveis = listaAusencias.map((a) =>
      a.kind === "ausencia_medica" && a.userId !== usuario.id ? { ...a, kind: null } : a,
    );
    return responder(ok(status ? visiveis.filter((a) => a.status === status) : visiveis));
  }),
  http.post(`${API}/hr/absences`, async ({ request }) => {
    const corpo = (await request.json()) as {
      kind?: string;
      startDate?: string;
      endDate?: string;
      note?: string;
      userId?: string;
    };
    const tipos = ["ferias", "folga", "licenca", "ausencia_medica"];
    if (!corpo?.kind || !tipos.includes(corpo.kind)) return responder(falha("Tipo de ausência inválido", 400));
    if (!corpo.startDate || !corpo.endDate) return responder(falha("Data obrigatória", 400));
    if (corpo.endDate < corpo.startDate) return responder(falha("Fim antes do começo", 400));
    const dias = diasUteis(corpo.startDate, corpo.endDate);
    if (dias === 0) return responder(falha("Período sem dia útil", 400));

    const agora = instanteAgora().toISOString();
    const criada = {
      id: `ab-${String(listaAusencias.length + 1).padStart(3, "0")}`,
      userId: corpo.userId ?? usuario.id,
      kind: corpo.kind,
      startDate: corpo.startDate,
      endDate: corpo.endDate,
      days: dias,
      status: "solicitado" as const,
      note: corpo.note ?? null,
      approvedById: null,
      approvedAt: null,
      createdAt: agora,
      updatedAt: agora,
    };
    const sobrepostas = listaAusencias.filter(
      (a) => a.userId === criada.userId && a.startDate <= criada.endDate && a.endDate >= criada.startDate,
    );
    listaAusencias.unshift(criada);
    return responder(ok({ ...criada, overlaps: sobrepostas }, 201));
  }),
  http.patch(`${API}/hr/absences/:id/decision`, async ({ params, request }) => {
    const alvo = listaAusencias.find((a) => a.id === params.id);
    if (!alvo) return responder(falha("Ausência não encontrada", 404));
    const corpo = (await request.json()) as { decision?: string };
    if (corpo?.decision !== "aprovado" && corpo?.decision !== "recusado") {
      return responder(falha("Decisão inválida", 400));
    }
    if (alvo.userId === usuario.id) return responder(falha("Ninguém decide o próprio pedido", 403));
    alvo.status = corpo.decision;
    alvo.approvedById = usuario.id;
    alvo.approvedAt = instanteAgora().toISOString();
    alvo.updatedAt = alvo.approvedAt;
    return responder(ok(alvo));
  }),
  http.delete(`${API}/hr/absences/:id`, ({ params }) => {
    const alvo = listaAusencias.find((a) => a.id === params.id);
    if (!alvo) return responder(falha("Ausência não encontrada", 404));
    if (alvo.userId !== usuario.id) return responder(falha("Só o autor cancela o pedido", 403));
    if (alvo.status !== "solicitado") return responder(falha("Pedido já decidido", 400));
    alvo.status = "cancelado";
    alvo.updatedAt = instanteAgora().toISOString();
    return responder(ok({ message: "Pedido cancelado" }));
  }),
  /**
   * Modelos de comunicado (#1083): criar aparece na lista, apagar some, e o
   * comunicado publicado não é tocado — modelo não é comunicado.
   */
  http.get(`${API}/announcements/templates`, () => responder(ok(listaModelos))),
  http.post(`${API}/announcements/templates`, async ({ request }) => {
    const corpo = (await request.json()) as { title?: string; body?: string; tag?: string; channel?: string; audience?: string };
    const titulo = (corpo.title ?? "").trim();
    const textoDoModelo = (corpo.body ?? "").trim();
    if (!titulo || !textoDoModelo) return responder(falha("Título e texto são obrigatórios", 400));
    const agora = instanteAgora().toISOString();
    const criado = {
      id: `tmpl-${String(listaModelos.length + 1).padStart(3, "0")}`,
      title: titulo,
      body: textoDoModelo,
      tag: corpo.tag ?? "Geral",
      tagBg: "#f2f4f7",
      tagColor: "#475467",
      channel: corpo.channel ?? null,
      audience: corpo.audience ?? null,
      createdById: usuario.id,
      createdAt: agora,
      updatedAt: agora,
    };
    listaModelos.unshift(criado);
    return responder(ok(criado, 201));
  }),
  http.delete(`${API}/announcements/templates/:id`, ({ params }) => {
    const antes = listaModelos.length;
    listaModelos = listaModelos.filter((m) => m.id !== params.id);
    if (listaModelos.length === antes) return responder(falha("Modelo não encontrado", 404));
    return responder(ok({ message: "Modelo apagado" }));
  }),
  http.get(`${API}/hr/hiring`, () => responder(ok(listaVagas))),
  /**
   * Criar vaga (#800, #952): a demonstração grava no próprio array, como o
   * `PATCH` da etapa já fazia. Sem esta rota, o "Nova vaga" do modo de
   * demonstração caía no erro genérico — e o cartão criado nunca aparecia.
   */
  http.post(`${API}/hr/hiring`, async ({ request }) => {
    const corpo = (await request.json()) as Partial<VagaFixture> & { urgency?: string };
    if (!corpo?.title || !corpo?.dept) return responder(falha("Título e departamento são obrigatórios", 400));
    const agora = instanteAgora().toISOString();
    const criada: VagaFixture = {
      id: `v-${String(listaVagas.length + 1).padStart(3, "0")}`,
      title: corpo.title,
      dept: corpo.dept,
      stage: "screening",
      candidates: 0,
      deadline: corpo.deadline ?? null,
      urgency: corpo.urgency ?? "normal",
      urgencyColor: corpo.urgency === "alta" ? "#f857a6" : "#6d5efc",
      open: true,
      createdAt: agora,
      updatedAt: agora,
      linkVaga: corpo.linkVaga ?? null,
      pais: corpo.pais ?? null,
      regiao: corpo.regiao ?? null,
      tipoContrato: corpo.tipoContrato ?? null,
      remuneracaoMin: corpo.remuneracaoMin ?? null,
      remuneracaoMax: corpo.remuneracaoMax ?? null,
      moeda: corpo.moeda ?? null,
      periodoRemuneracao: corpo.periodoRemuneracao ?? null,
    };
    listaVagas.unshift(criada);
    return responder(ok(criada, 201));
  }),
  /**
   * Candidatos e entrevistas da vaga (#963). A página da vaga abre pelo cartão
   * do quadro, e no modo de demonstração ela precisa de gente em mais de uma
   * etapa — é o que vai para print. O autor das escritas é a sessão, como na
   * API; etapa fora do funil é 400 e candidato inexistente é 404.
   */
  http.get(`${API}/hr/hiring/:id/candidates`, ({ params }) => {
    if (!listaVagas.some((v) => v.id === params.id)) return responder(falha("Vaga não encontrada", 404));
    // O histórico vem junto com a lista, como na API (#963): a ficha mostra a
    // linha do tempo sem uma chamada por candidato.
    const daVaga = listaCandidatos
      .filter((c) => c.hiringRoleId === params.id)
      .map((c) => ({
        ...c,
        stageEvents: listaEventosDeEtapa
          .filter((e) => e.candidateId === c.id)
          .sort((a, b) => b.at.localeCompare(a.at)),
      }));
    return responder(ok(daVaga));
  }),
  http.post(`${API}/hr/hiring/:id/candidates`, async ({ params, request }) => {
    if (!listaVagas.some((v) => v.id === params.id)) return responder(falha("Vaga não encontrada", 404));
    const corpo = (await request.json()) as { name?: string; email?: string; source?: string };
    const nome = (corpo.name ?? "").trim();
    const email = (corpo.email ?? "").trim().toLowerCase();
    if (!nome || !email) return responder(falha("Nome e e-mail são obrigatórios", 400));
    const agora = instanteAgora().toISOString();
    const criado = {
      id: `cd-${String(listaCandidatos.length + 1).padStart(3, "0")}`,
      hiringRoleId: String(params.id),
      name: nome,
      email,
      source: corpo.source ?? "site",
      stage: "screening" as const,
      stageChangedAt: agora,
      createdAt: agora,
      updatedAt: agora,
    };
    listaCandidatos.unshift(criado);
    return responder(ok(criado, 201));
  }),
  http.patch(`${API}/hr/candidates/:id/stage`, async ({ params, request }) => {
    const alvo = listaCandidatos.find((c) => c.id === params.id);
    if (!alvo) return responder(falha("Candidato não encontrado", 404));
    const corpo = (await request.json()) as { stage?: string };
    const etapas = ["screening", "technical", "interview", "offer", "hired", "rejected"];
    if (!corpo?.stage || !etapas.includes(corpo.stage)) return responder(falha("Etapa inválida", 400));
    const de = alvo.stage;
    alvo.stage = corpo.stage as typeof alvo.stage;
    alvo.stageChangedAt = instanteAgora().toISOString();
    alvo.updatedAt = alvo.stageChangedAt;
    // Como a API: a mudança grava o histórico na mesma operação.
    listaEventosDeEtapa.unshift({
      id: `ev-${String(listaEventosDeEtapa.length + 1).padStart(3, "0")}`,
      candidateId: alvo.id,
      from: de,
      to: alvo.stage,
      by: { id: "u-001", name: "Ana Ribeiro", initials: "AR" },
      at: alvo.stageChangedAt,
      note: null,
    });
    return responder(ok(alvo));
  }),
  http.get(`${API}/hr/candidates/:id/stage-events`, ({ params }) => {
    if (!listaCandidatos.some((c) => c.id === params.id)) return responder(falha("Candidato não encontrado", 404));
    const doCandidato = listaEventosDeEtapa
      .filter((e) => e.candidateId === params.id)
      .sort((a, b) => b.at.localeCompare(a.at));
    return responder(ok(doCandidato));
  }),
  /**
   * Feedback de entrevista (#963). Um registro por entrevistador: quem já
   * avaliou reavalia a própria linha, como a API faz com `upsert`.
   */
  http.get(`${API}/hr/interviews/:id/feedback`, ({ params }) => {
    if (!listaEntrevistas.some((e) => e.id === params.id)) return responder(falha("Entrevista não encontrada", 404));
    const daEntrevista = listaFeedbackDeEntrevista
      .filter((f) => f.interviewId === params.id)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return responder(ok(daEntrevista));
  }),
  http.post(`${API}/hr/interviews/:id/feedback`, async ({ params, request }) => {
    const entrevista = listaEntrevistas.find((e) => e.id === params.id);
    if (!entrevista) return responder(falha("Entrevista não encontrada", 404));
    const corpo = (await request.json()) as {
      score?: number;
      strengths?: string;
      risks?: string;
      recommendation?: string;
    };
    const nota = Number(corpo?.score);
    if (!Number.isInteger(nota) || nota < 1 || nota > 5) return responder(falha("Nota de 1 a 5", 400));
    const fortes = (corpo?.strengths ?? "").trim();
    const riscos = (corpo?.risks ?? "").trim();
    if (!fortes || !riscos) return responder(falha("Pontos fortes e riscos são obrigatórios", 400));
    const recomendacoes = ["seguir", "nao_seguir", "talvez"];
    if (!corpo?.recommendation || !recomendacoes.includes(corpo.recommendation)) {
      return responder(falha("Recomendação inválida", 400));
    }
    const agora = instanteAgora().toISOString();
    const existente = listaFeedbackDeEntrevista.find((f) => f.interviewId === entrevista.id);
    const gravado = {
      id: existente?.id ?? `fb-${String(listaFeedbackDeEntrevista.length + 1).padStart(3, "0")}`,
      interviewId: entrevista.id,
      author: { id: "u-001", name: "Ana Ribeiro", initials: "AR" },
      score: nota,
      strengths: fortes,
      risks: riscos,
      recommendation: corpo.recommendation as "seguir" | "nao_seguir" | "talvez",
      createdAt: existente?.createdAt ?? agora,
      updatedAt: agora,
    };
    if (existente) Object.assign(existente, gravado);
    else listaFeedbackDeEntrevista.push(gravado);
    return responder(ok(gravado, existente ? 200 : 201));
  }),
  http.get(`${API}/hr/candidates/:id/interviews`, ({ params }) => {
    if (!listaCandidatos.some((c) => c.id === params.id)) return responder(falha("Candidato não encontrado", 404));
    const doCandidato = listaEntrevistas
      .filter((e) => e.candidateId === params.id)
      .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))
      .map((e) => ({ ...e, feedback: listaFeedbackDeEntrevista.filter((f) => f.interviewId === e.id) }));
    return responder(ok(doCandidato));
  }),
  /**
   * Marcar entrevista no modo de demonstração (#963). Sem esta rota o botão
   * "Marcar entrevista" da página da vaga caía em "Rota não mapeada" — a tela
   * que vai para print precisa do fluxo inteiro, não só da leitura. As regras
   * são as da API (`EntrevistaSchema`): data, de 15 a 480 minutos (60 por
   * padrão) e de 1 a 8 entrevistadores do time.
   */
  http.post(`${API}/hr/candidates/:id/interviews`, async ({ params, request }) => {
    const alvo = listaCandidatos.find((c) => c.id === params.id);
    if (!alvo) return responder(falha("Candidato não encontrado", 404));
    const corpo = (await request.json()) as {
      scheduledAt?: string;
      durationMin?: number;
      kind?: string;
      interviewerIds?: string[];
    };
    const quando = Date.parse(corpo?.scheduledAt ?? "");
    if (Number.isNaN(quando)) return responder(falha("informe a data da entrevista", 400));
    const duracao = corpo.durationMin ?? 60;
    if (!Number.isInteger(duracao) || duracao < 15 || duracao > 480) {
      return responder(falha("entrevista de menos de 15 minutos não dá tempo", 400));
    }
    const ids = corpo.interviewerIds ?? [];
    if (ids.length < 1 || ids.length > 8) return responder(falha("informe quem entrevista", 400));
    const pessoas = ids.map((id) => membros.find((m) => m.id === id));
    if (pessoas.some((p) => !p)) return responder(falha("entrevistador inválido", 400));
    const escolhidos = pessoas.flatMap((p) => (p ? [p] : []));
    const agora = instanteAgora().toISOString();
    const criada: EntrevistaFixture = {
      id: `en-${String(listaEntrevistas.length + 1).padStart(3, "0")}`,
      candidateId: alvo.id,
      scheduledAt: new Date(quando).toISOString(),
      durationMin: duracao,
      kind: corpo.kind?.trim() || "entrevista",
      interviewers: escolhidos.map((p) => ({ id: p.id, name: p.name, initials: p.initials })),
      createdAt: agora,
      updatedAt: agora,
    };
    listaEntrevistas.push(criada);
    return responder(ok(criada, 201));
  }),
  http.patch(`${API}/hr/hiring/:id`, async ({ params, request }) => {
    const corpo = (await request.json()) as { stage?: string };
    const alvo = listaVagas.find((v) => v.id === params.id);
    if (!alvo) return responder(falha("Vaga não encontrada", 404));
    if (corpo?.stage) alvo.stage = corpo.stage as typeof alvo.stage;
    alvo.updatedAt = instanteAgora().toISOString();
    return responder(ok(alvo));
  }),

  // ─── Mensagens: ações, envio e gráfico ───────────────────────────────────────
  http.get(`${API}/messages/chart`, ({ request }) =>
    responder(ok(serie(lerDias(request), 5).map((d) => ({ day: d.rotulo, date: d.dia, received: d.principal, sent: d.secundario })))),
  ),
  http.post(`${API}/messages/broadcast`, async ({ request }) => {
    const corpo = (await request.json()) as { subject?: string; body?: string };
    if (!corpo?.subject) return responder(falha("Assunto é obrigatório", 400));
    return responder(ok({ message: "Comunicado enviado", destinatarios: membros.length }, 201));
  }),
  // A conversa aberta pede o corpo por aqui: a lista leva só a prévia (#1253).
  http.get(`${API}/messages/:id`, ({ params }) => {
    const alvo = listaMensagens.find((m) => m.id === params.id);
    return alvo ? responder(ok(alvo)) : responder(falha("Mensagem não encontrada", 404));
  }),
  http.post(`${API}/messages/:id/forward`, ({ params }) => {
    const original = listaMensagens.find((m) => m.id === params.id);
    if (!original) return responder(falha("Mensagem não encontrada", 404));
    return responder(ok({ message: "Mensagem encaminhada", subject: `Fwd: ${original.subject}` }, 201));
  }),
  http.post(`${API}/messages`, async ({ request }) => {
    const corpo = (await request.json()) as { recipientId?: string; subject?: string; body?: string };
    if (!corpo?.recipientId || !corpo?.subject) return responder(falha("Destinatário e assunto são obrigatórios", 400));
    const destino = membros.find((m) => m.id === corpo.recipientId);
    if (!destino) return responder(falha("Destinatário não encontrado", 404));
    return responder(
      ok(
        {
          id: `m-${Date.now()}`,
          subject: corpo.subject,
          body: corpo.body ?? "",
          isBroadcast: false,
          time: "agora",
          createdAt: instanteAgora().toISOString(),
          folder: "sent",
          recipient: { id: destino.id, name: destino.name, initials: destino.initials, avatarGradient: destino.avatarGradient },
        },
        201,
      ),
    );
  }),
  http.delete(`${API}/messages/trash`, () => {
    const antes = listaMensagens.length;
    listaMensagens = listaMensagens.filter((m) => !m.deleted);
    return responder(ok({ message: "Lixeira esvaziada", removidas: antes - listaMensagens.length }));
  }),
  http.delete(`${API}/messages/:id/permanent`, ({ params }) => {
    const antes = listaMensagens.length;
    listaMensagens = listaMensagens.filter((m) => m.id !== params.id);
    if (listaMensagens.length === antes) return responder(falha("Mensagem não encontrada", 404));
    return responder(ok({ message: "Mensagem apagada" }));
  }),
  http.delete(`${API}/messages/:id`, ({ params }) => mudarMensagem(String(params.id), { deleted: true })),
  http.patch(`${API}/messages/:id/read`, ({ params }) => mudarMensagem(String(params.id), { unread: false })),
  http.patch(`${API}/messages/:id/unread`, ({ params }) => mudarMensagem(String(params.id), { unread: true })),
  http.patch(`${API}/messages/:id/star`, ({ params }) => {
    const atual = listaMensagens.find((m) => m.id === params.id);
    if (!atual) return responder(falha("Mensagem não encontrada", 404));
    return mudarMensagem(String(params.id), { starred: !atual.starred });
  }),
  http.patch(`${API}/messages/:id/archive`, ({ params }) => mudarMensagem(String(params.id), { archived: true })),
  http.patch(`${API}/messages/:id/restore`, ({ params }) => mudarMensagem(String(params.id), { archived: false, deleted: false })),

  // ─── Tarefas: uma tarefa e o gráfico ─────────────────────────────────────────
  // `/tasks/chart` antes de `/tasks/:id`: o segundo casaria com o primeiro.
  http.get(`${API}/tasks/chart`, ({ request }) =>
    responder(ok(serieDeTarefas(lerDias(request)).map((d) => ({ day: d.rotulo, date: d.dia, created: d.principal, completed: d.secundario })))),
  ),
  http.get(`${API}/tasks/:id`, ({ params }) => {
    const alvo = listaTarefas.find((t) => t.id === params.id);
    return alvo ? responder(ok(alvo)) : responder(falha("Tarefa não encontrada", 404));
  }),

  // ─── Projetos, OKR e agenda: criar, editar, apagar ───────────────────────────
  http.post(`${API}/projects`, async ({ request }) => {
    const corpo = (await request.json()) as Record<string, unknown>;
    if (!corpo?.name) return responder(falha("Nome do projeto é obrigatório", 400));
    const novo = { id: `p-${Date.now()}`, progress: 0, status: "planejado", ...corpo } as (typeof listaProjetos)[number];
    listaProjetos = [novo, ...listaProjetos];
    return responder(ok(novo, 201));
  }),
  http.patch(`${API}/projects/:id`, async ({ params, request }) => {
    const alvo = listaProjetos.find((p) => p.id === params.id);
    if (!alvo) return responder(falha("Projeto não encontrado", 404));
    Object.assign(alvo, (await request.json()) as Record<string, unknown>);
    return responder(ok(alvo));
  }),
  http.delete(`${API}/projects/:id`, ({ params }) => {
    const antes = listaProjetos.length;
    listaProjetos = listaProjetos.filter((p) => p.id !== params.id);
    if (listaProjetos.length === antes) return responder(falha("Projeto não encontrado", 404));
    return responder(ok({ message: "Projeto removido" }));
  }),

  http.post(`${API}/okr`, async ({ request }) => {
    const corpo = (await request.json()) as Record<string, unknown>;
    if (!corpo?.title) return responder(falha("Título do OKR é obrigatório", 400));
    const novo = { id: `o-${Date.now()}`, progress: 0, quarter: "Q4", year: 2026, ...corpo } as (typeof listaOkrs)[number];
    listaOkrs = [novo, ...listaOkrs];
    return responder(ok(novo, 201));
  }),
  http.patch(`${API}/okr/:id`, async ({ params, request }) => {
    const alvo = listaOkrs.find((o) => o.id === params.id);
    if (!alvo) return responder(falha("OKR não encontrado", 404));
    Object.assign(alvo, (await request.json()) as Record<string, unknown>);
    return responder(ok(alvo));
  }),
  http.delete(`${API}/okr/:id`, ({ params }) => {
    const antes = listaOkrs.length;
    listaOkrs = listaOkrs.filter((o) => o.id !== params.id);
    if (listaOkrs.length === antes) return responder(falha("OKR não encontrado", 404));
    return responder(ok({ message: "OKR removido" }));
  }),

  http.post(`${API}/calendar/events`, async ({ request }) => {
    const corpo = (await request.json()) as Record<string, unknown>;
    if (!corpo?.title || !corpo?.date) return responder(falha("Título e data são obrigatórios", 400));
    const agora = instanteAgora().toISOString();
    const novo = { id: `e-${Date.now()}`, color: "#6d5efc", type: "event", createdAt: agora, updatedAt: agora, attendees: [], ...corpo } as unknown as (typeof listaEventos)[number];
    listaEventos = [novo, ...listaEventos];
    return responder(ok(novo, 201));
  }),
  http.patch(`${API}/calendar/events/:id`, async ({ params, request }) => {
    const alvo = listaEventos.find((e) => e.id === params.id);
    if (!alvo) return responder(falha("Evento não encontrado", 404));
    Object.assign(alvo, (await request.json()) as Record<string, unknown>, { updatedAt: instanteAgora().toISOString() });
    return responder(ok(alvo));
  }),
  http.delete(`${API}/calendar/events/:id`, ({ params }) => {
    const antes = listaEventos.length;
    listaEventos = listaEventos.filter((e) => e.id !== params.id);
    if (listaEventos.length === antes) return responder(falha("Evento não encontrado", 404));
    return responder(ok({ message: "Evento removido" }));
  }),

  // ─── Notificações: a API usa PATCH ───────────────────────────────────────────
  // `/notifications/read-all` antes de `/:id/read`, pelo mesmo motivo de /tasks.
  http.patch(`${API}/notifications/read-all`, () => {
    for (const n of notificacoes) n.isNew = false;
    return responder(ok({ message: "Notificações lidas" }));
  }),
  http.patch(`${API}/notifications/:id/read`, ({ params }) => {
    const alvo = notificacoes.find((n) => n.id === params.id);
    if (!alvo) return responder(falha("Notificação não encontrada", 404));
    alvo.isNew = false;
    return responder(ok({ message: "Notificação lida" }));
  }),

  // ─── Pessoas e perfil ────────────────────────────────────────────────────────
  http.get(`${API}/users`, ({ request }) => {
    const url = new URL(request.url);
    const busca = (url.searchParams.get("search") ?? "").toLowerCase();
    const limite = Number(url.searchParams.get("limit") ?? 10);
    const achados = membros
      .filter((m) => {
        if (!busca) return true;
        const nome = m.name?.toLowerCase() ?? "";
        const email = (m as { email?: string }).email?.toLowerCase() ?? "";
        return nome.includes(busca) || email.includes(busca);
      })
      .slice(0, Number.isFinite(limite) ? limite : 10);
    return responder(ok(achados));
  }),
  http.patch(`${API}/users/me`, async ({ request }) => {
    Object.assign(usuario, (await request.json()) as Record<string, unknown>);
    return responder(ok(usuario));
  }),
  http.delete(`${API}/users/me`, () => responder(ok({ message: "Conta encerrada" }))),

  // ─── Comunicados ─────────────────────────────────────────────────────────────
  /**
   * Comunicado novo (#1083). `templateId` só preenche o rascunho: o comunicado
   * guarda o texto, então apagar o modelo depois não o alcança.
   */
  http.post(`${API}/announcements`, async ({ request }) => {
    const corpo = (await request.json()) as {
      title?: string;
      body?: string;
      tag?: string;
      tagBg?: string;
      tagColor?: string;
      pinned?: boolean;
      templateId?: string;
    };
    const modelo = corpo.templateId ? listaModelos.find((m) => m.id === corpo.templateId) : undefined;
    if (corpo.templateId && !modelo) return responder(falha("Modelo não encontrado", 404));

    const titulo = (corpo.title ?? modelo?.title ?? "").trim();
    const textoDoCorpo = (corpo.body ?? modelo?.body ?? "").trim();
    if (!titulo || !textoDoCorpo) return responder(falha("Título e texto são obrigatórios", 400));

    const agora = instanteAgora().toISOString();
    const criado = {
      id: `a-${String(listaComunicadosCriados.length + 6).padStart(3, "0")}`,
      title: titulo,
      body: textoDoCorpo,
      tag: corpo.tag ?? modelo?.tag ?? "Geral",
      tagBg: corpo.tagBg ?? modelo?.tagBg ?? "#f2f4f7",
      tagColor: corpo.tagColor ?? modelo?.tagColor ?? "#475467",
      pinned: corpo.pinned ?? false,
      authorId: usuario.id,
      createdAt: agora,
      updatedAt: agora,
    };
    listaComunicadosCriados.unshift(criado);
    return responder(ok(criado, 201));
  }),
  http.get(`${API}/announcements`, () =>
    responder(
      ok([
        // Os criados pela tela entram na frente: o POST e o GET contam a mesma
        // história, como no serviço.
        ...listaComunicadosCriados,
        {
          id: "a-001",
          title: "Recesso de fim de ano",
          body: "O escritório fica fechado de 24 de dezembro a 4 de janeiro. O suporte continua em plantão das 9h às 13h, com escala publicada no calendário da equipe.",
          author: "Marina Alves",
          date: "2026-12-26T18:20",
          status: "publicado",
          reads: 21,
          comments: 4,
        },
        {
          id: "a-002",
          title: "Novo fluxo de aprovação de despesas",
          body: "A partir de 05 de janeiro, despesas acima de R$ 2.000 passam por duas aprovações: gestor do time e financeiro. O formulário já está no MonitorBoard, em Financeiro → Novo lançamento.",
          author: "Carla Nunes",
          date: "2026-12-22T10:05",
          status: "publicado",
          reads: 19,
          comments: 2,
        },
        {
          id: "a-003",
          title: "Retrospectiva do trimestre",
          body: "Fechamos o trimestre com 62 entregas e o redesign completo em produção. A retrospectiva aberta fica até 05 de janeiro, com três perguntas no Pulse.",
          author: "Rafael Lima",
          date: "2026-12-20T16:40",
          status: "publicado",
          reads: 17,
          comments: 6,
        },
        { id: "a-004", title: "Kickoff do trimestre", body: "Planejamento do primeiro trimestre.", author: "Ana Ribeiro", date: "2027-01-05T09:00", status: "agendado", reads: 0, comments: 0 },
        { id: "a-005", title: "Metas de 2027", body: "Rascunho das metas do ano.", author: "Diego Prado", date: "2026-12-29T10:00", status: "rascunho", reads: 0, comments: 0 },
      ]),
    ),
  ),

  // ─── Auth: cadastro, senha e 2FA ─────────────────────────────────────────────
  http.post(`${API}/auth/register`, async ({ request }) => {
    const corpo = (await request.json()) as { email?: string; inviteCode?: string };
    if (!corpo?.email) return responder(falha("E-mail é obrigatório", 400));
    if (!corpo.inviteCode) return responder(falha("Código de convite inválido", 400));
    return responder(ok({ message: "Código enviado para o e-mail", pendingToken: "pending-token-demo" }, 201));
  }),
  http.post(`${API}/auth/register/verify`, () => responder(ok({ message: "Cadastro confirmado" }, 201))),
  http.post(`${API}/auth/forgot-password`, () => responder(ok({ message: "Se o e-mail existir, o link foi enviado" }))),
  http.post(`${API}/auth/reset-password`, () => responder(ok({ message: "Senha redefinida" }))),
  http.post(`${API}/auth/2fa/setup`, () =>
    responder(ok({ secret: "JBSWY3DPEHPK3PXP", qrCode: "otpauth://totp/MonitorBoard:ana@inserth.com?secret=JBSWY3DPEHPK3PXP" })),
  ),
  http.post(`${API}/auth/2fa/enable`, () => responder(ok({ message: "2FA ativado" }))),
  http.post(`${API}/auth/2fa/disable`, () => responder(ok({ message: "2FA desativado" }))),
  http.post(`${API}/auth/2fa/verify`, () =>
    responder(ok({ accessToken: "access-token-demo", refreshToken: "refresh-token-demo", user: usuario })),
  ),
  // `/auth/sessions/all` já está registrado acima: aqui só a sessão específica.
  http.delete(`${API}/auth/sessions/:id`, () => responder(ok({ message: "Sessão encerrada" }))),

  // ─── Financeiro: saúde, folha e lançamentos ─────────────────────────────────
  // `/finances/overview` já está registrado acima; estas são as três que a tela
  // nova também pede, e sem elas o Financeiro abria só com metade dos números.
  http.get(`${API}/finances/health`, () => responder(ok(saudeFinanceira))),
  http.get(`${API}/finances/payroll`, () => responder(ok(folha))),
  http.get(`${API}/finances/transactions`, ({ request }) => {
    const url = new URL(request.url);
    const pagina = Number(url.searchParams.get("page") ?? 1) || 1;
    const limite = Number(url.searchParams.get("limit") ?? 20) || 20;
    const tipo = url.searchParams.get("type");
    const busca = (url.searchParams.get("search") ?? "").toLowerCase();
    const filtrados = listaTransacoes.filter((t) => {
      if (tipo && t.type !== tipo) return false;
      if (!busca) return true;
      return t.description.toLowerCase().includes(busca) || t.category.toLowerCase().includes(busca);
    });
    const pages = Math.max(1, Math.ceil(filtrados.length / limite));
    return responder(
      ok({
        data: filtrados.slice((pagina - 1) * limite, pagina * limite),
        total: filtrados.length,
        page: pagina,
        pages,
      }),
    );
  }),
  http.post(`${API}/finances/transactions`, async ({ request }) => {
    const corpo = (await request.json()) as {
      type?: string; category?: string; description?: string; amount?: number; date?: string; status?: string;
    };
    if (!corpo?.description || corpo?.amount == null) {
      return responder(falha("Descrição e valor são obrigatórios", 400));
    }
    const hoje = instanteAgora().toISOString().slice(0, 10);
    const nova = lancamentoDe({
      id: `tr-${Date.now()}`,
      description: corpo.description,
      category: corpo.category ?? "Outros",
      amount: corpo.type === "expense" ? -Math.abs(corpo.amount) : corpo.amount,
      date: corpo.date?.slice(0, 10) ?? hoje,
      type: corpo.type ?? "expense",
    });
    listaTransacoes = [nova, ...listaTransacoes];
    return responder(ok(nova, 201));
  }),
  http.delete(`${API}/finances/transactions/:id`, ({ params }) => {
    const antes = listaTransacoes.length;
    listaTransacoes = listaTransacoes.filter((t) => t.id !== params.id);
    if (listaTransacoes.length === antes) return responder(falha("Lançamento não encontrado", 404));
    return responder(ok({ message: "Lançamento apagado" }));
  }),

  // ─── Preferências da conta ──────────────────────────────────────────────────
  // O app lê as preferências na abertura e grava em Configurações. Sem estas
  // duas rotas, idioma e tema nunca chegavam a ser lidos nem salvos no demo.
  http.get(`${API}/users/me/preferences`, () => responder(ok({ preferences: preferencias }))),
  http.patch(`${API}/users/me/preferences`, async ({ request }) => {
    preferencias = { ...preferencias, ...((await request.json()) as Record<string, unknown>) };
    return responder(ok({ preferences: preferencias }));
  }),

  // ─── Feedback: relatos e quem tem acesso ────────────────────────────────────
  // As rotas de acesso vêm antes de `/feedback/:id/*`: `access` casaria com `:id`.
  http.get(`${API}/feedback/access/check`, () => responder(ok({ hasAccess: true, isOwner: true }))),
  http.get(`${API}/feedback/access/users`, () =>
    responder(
      ok(
        membros.map((m) => ({
          id: m.id,
          name: m.name,
          email: m.email,
          initials: m.initials,
          roleName: m.role,
          avatarGradient: m.avatarGradient,
          hasAccess: acessosFeedback.some((a) => a.userId === m.id),
        })),
      ),
    ),
  ),
  http.get(`${API}/feedback/access`, () => responder(ok(acessosFeedback))),
  http.post(`${API}/feedback/access`, async ({ request }) => {
    const corpo = (await request.json()) as { userId?: string };
    const pessoa = membros.find((m) => m.id === corpo?.userId);
    if (!pessoa) return responder(falha("Pessoa não encontrada", 404));
    if (acessosFeedback.some((a) => a.userId === pessoa.id)) {
      return responder(falha("Esta pessoa já tem acesso", 400));
    }
    const entrada = entradaDeAcesso(pessoa.id, instanteAgora().toISOString());
    acessosFeedback = [...acessosFeedback, entrada];
    return responder(ok(entrada, 201));
  }),
  http.delete(`${API}/feedback/access/:userId`, ({ params }) => {
    const antes = acessosFeedback.length;
    acessosFeedback = acessosFeedback.filter((a) => a.userId !== params.userId);
    if (acessosFeedback.length === antes) return responder(falha("Acesso não encontrado", 404));
    return responder(ok({ message: "Acesso removido" }));
  }),
  http.get(`${API}/feedback`, () => responder(ok(listaRelatos))),
  http.post(`${API}/feedback`, async ({ request }) => {
    const corpo = (await request.json()) as {
      title?: string; description?: string; type?: string; priority?: string;
    };
    if (!corpo?.title || !corpo?.description) {
      return responder(falha("Título e descrição são obrigatórios", 400));
    }
    const agora = instanteAgora().toISOString();
    const novo = {
      id: `fb-${Date.now()}`,
      title: corpo.title,
      description: corpo.description,
      type: corpo.type ?? "suggestion",
      status: "open",
      priority: corpo.priority ?? "medium",
      author: {
        id: usuario.id,
        name: usuario.name,
        initials: usuario.initials,
        avatarGradient: usuario.avatarGradient,
      },
      createdAt: agora,
      updatedAt: agora,
      resolvedAt: null,
    } as (typeof relatos)[number];
    listaRelatos = [novo, ...listaRelatos];
    return responder(ok(novo, 201));
  }),
  http.patch(`${API}/feedback/:id/status`, async ({ params, request }) => {
    const alvo = listaRelatos.find((r) => r.id === params.id);
    if (!alvo) return responder(falha("Relato não encontrado", 404));
    const corpo = (await request.json()) as { status?: string };
    const status = corpo?.status;
    if (!status) return responder(falha("Status é obrigatório", 400));
    Object.assign(alvo, {
      status,
      updatedAt: instanteAgora().toISOString(),
      resolvedAt: status === "resolved" ? instanteAgora().toISOString() : alvo.resolvedAt,
    });
    return responder(ok(alvo));
  }),
  http.delete(`${API}/feedback/:id`, ({ params }) => {
    const antes = listaRelatos.length;
    listaRelatos = listaRelatos.filter((r) => r.id !== params.id);
    if (listaRelatos.length === antes) return responder(falha("Relato não encontrado", 404));
    return responder(ok({ message: "Relato apagado" }));
  }),

  // ─── Reconhecimento: kudos do Pulse ─────────────────────────────────────────
  http.post(`${API}/hr/kudos`, async ({ request }) => {
    const corpo = (await request.json()) as { toId?: string; message?: string; categoria?: string | null };
    const destino = membros.find((m) => m.id === corpo?.toId);
    if (!destino) return responder(falha("Pessoa não encontrada", 404));
    if (!corpo?.message?.trim()) return responder(falha("Mensagem é obrigatória", 400));
    return responder(
      ok(
        {
          id: `k-${Date.now()}`,
          createdAt: instanteAgora().toISOString(),
          message: corpo.message,
          giver: { id: usuario.id, name: usuario.name },
          receiver: { id: destino.id, name: destino.name },
          // Categoria do kudo (#1129): a demonstração devolve o que recebeu, do
          // mesmo jeito que a API de verdade.
          categoria: corpo.categoria ?? null,
        },
        201,
      ),
    );
  }),

  // ─── Rota não mapeada ────────────────────────────────────────────────────────
  http.all(`${API}/*`, ({ request }) => {
    const url = new URL(request.url);
    return responder(falha(`Rota não mapeada no mock: ${request.method} ${url.pathname.replace("/api/v1", "")}`, 404));
  }),
];

/** Aplica um campo numa mensagem; 404 quando o id não existe. */
function mudarMensagem(id: string, campos: Record<string, unknown>) {
  const alvo = listaMensagens.find((m) => m.id === id);
  if (!alvo) return responder(falha("Mensagem não encontrada", 404));
  Object.assign(alvo, campos);
  return responder(ok(alvo));
}

/** Só para os testes: devolve as listas ao estado inicial entre um caso e outro. */
export function resetarMocks() {
  usuario = { ...usuarioDemo };
  convitesDaLista = clonar(listaDeConvites);
  conviteSeq = 0;
  listaTarefas = clonar(tarefas);
  listaMensagens = clonar(mensagens);
  listaProjetos = clonar(projetos);
  listaOkrs = clonar(okrs);
  listaEventos = clonar(eventos);
  listaComentarios = clonar(comentarios);
  listaCandidatos = clonar(candidatos);
  listaEntrevistas = clonar(entrevistas);
  listaEventosDeEtapa = clonar(eventosDeEtapa);
  listaAusencias = clonar(ausencias);
  listaRegras = clonar(regrasDeAusencia);
  listaFeedbackDeEntrevista = clonar(feedbackDeEntrevista);
  listaModelos = clonar(modelosDeComunicado);
  listaComunicadosCriados = [];
  notificacoes.splice(0, notificacoes.length, ...clonar(notificacoesOriginais));
  listaTransacoes = financeiro.transactions.map(lancamentoDe);
  preferencias = { ...preferenciasDemo };
  listaRelatos = clonar(relatos);
  acessosFeedback = acessosFeedbackDemo.map((id, i) => entradaDeAcesso(id, `2026-12-0${i + 1}T12:00:00.000Z`));
}

/** Dias úteis entre duas datas ISO, contando as duas pontas e pulando o fim de semana. */
function diasUteis(inicio: string, fim: string): number {
  const umDia = 24 * 60 * 60 * 1000;
  const comeco = new Date(`${inicio}T00:00:00Z`).getTime();
  const termino = new Date(`${fim}T00:00:00Z`).getTime();
  let dias = 0;
  for (let t = comeco; t <= termino; t += umDia) {
    const diaDaSemana = new Date(t).getUTCDay();
    if (diaDaSemana !== 0 && diaDaSemana !== 6) dias += 1;
  }
  return dias;
}
