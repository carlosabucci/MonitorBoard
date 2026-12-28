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
import { falha, ok, type Resposta } from "./envelope";
import type { TarefaFixture } from "./fixtures";
import {
  atividade,
  convites,
  eventos,
  financeiro,
  membros,
  mensagens,
  notificacoes,
  okrs,
  projetos,
  pulse,
  stats,
  tarefas,
  usuarioDemo,
} from "./fixtures";

/** O `BASE_URL` de desenvolvimento do app (api.ts) aponta para cá. */
export const API = "http://localhost:3000/api/v1";

const responder = ({ status, body }: Resposta) => HttpResponse.json(body, { status });

const usuario = { ...usuarioDemo };
let listaTarefas = [...tarefas];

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
    responder(ok({ currentSession: { id: "s-001", device: "MonitorBoard desktop", lastActiveAt: new Date().toISOString() }, loginHistory: [] })),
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
  http.get(`${API}/projects`, () => responder(ok(projetos))),
  http.get(`${API}/okr`, () => responder(ok(okrs))),
  http.get(`${API}/team`, () => responder(ok(membros))),

  // ─── Caixa de entrada e notificações ─────────────────────────────────────────
  http.get(`${API}/messages/inbox`, () => responder(ok(mensagens))),
  http.get(`${API}/messages/sent`, () => responder(ok([]))),
  http.get(`${API}/messages/unread-count`, () => responder(ok({ count: mensagens.filter((m) => m.unread).length }))),
  http.post(`${API}/messages/read-all`, () => responder(ok({ message: "Marcadas como lidas" }))),
  http.get(`${API}/notifications`, () => responder(ok(notificacoes))),
  http.post(`${API}/notifications/read-all`, () => responder(ok({ message: "Notificações lidas" }))),

  // ─── Agenda, financeiro, pessoas ─────────────────────────────────────────────
  http.get(`${API}/calendar/events`, () => responder(ok(eventos))),
  http.get(`${API}/finances/overview`, () => responder(ok(financeiro))),
  http.get(`${API}/invites/stats`, () => responder(ok(convites))),
  http.get(`${API}/hr/pulse`, () => responder(ok(pulse))),

  // ─── Rota não mapeada ────────────────────────────────────────────────────────
  http.all(`${API}/*`, ({ request }) => {
    const url = new URL(request.url);
    return responder(falha(`Rota não mapeada no mock: ${request.method} ${url.pathname.replace("/api/v1", "")}`, 404));
  }),
];

/** Só para os testes: devolve as listas ao estado inicial entre um caso e outro. */
export function resetarMocks() {
  listaTarefas = [...tarefas];
}
