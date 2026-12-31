/**
 * Cobertura de rotas do pacote de mocks.
 *
 * O `api.ts` chama 59 endpoints; um mock que cobre metade deixa a tela quebrar
 * em "Rota não mapeada" no meio do desenvolvimento. A tabela abaixo é o
 * contrato: cada endpoint que o app chama responde no envelope da API, e as
 * ações de escrita mudam o estado do mock (não fingem sucesso).
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { API, resetarMocks } from "./handlers";
import { server } from "./server";

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => {
  server.resetHandlers();
  resetarMocks();
});
afterAll(() => server.close());

function chamar(metodo: string, caminho: string, corpo?: unknown) {
  return fetch(`${API}${caminho}`, {
    method: metodo,
    headers: { "Content-Type": "application/json" },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
}

const ROTAS: { metodo: string; caminho: string; corpo?: unknown }[] = [
  { metodo: "GET", caminho: "/invites" },
  { metodo: "POST", caminho: "/invites", corpo: { expiresInHours: 24, note: "Convite de teste" } },
  { metodo: "GET", caminho: "/invites/stats" },
  { metodo: "GET", caminho: "/messages/chart?days=7" },
  { metodo: "POST", caminho: "/messages/broadcast", corpo: { subject: "Aviso", body: "Reunião às 15h" } },
  { metodo: "POST", caminho: "/messages/m-001/forward", corpo: { recipientId: "u-002" } },
  { metodo: "POST", caminho: "/messages", corpo: { recipientId: "u-002", subject: "Oi", body: "Tudo bem?" } },
  { metodo: "DELETE", caminho: "/messages/trash" },
  { metodo: "DELETE", caminho: "/messages/m-001/permanent" },
  { metodo: "DELETE", caminho: "/messages/m-002" },
  { metodo: "PATCH", caminho: "/messages/m-001/read" },
  { metodo: "PATCH", caminho: "/messages/m-001/unread" },
  { metodo: "PATCH", caminho: "/messages/m-001/star" },
  { metodo: "PATCH", caminho: "/messages/m-001/archive" },
  { metodo: "PATCH", caminho: "/messages/m-001/restore" },
  { metodo: "GET", caminho: "/tasks/chart?days=7" },
  { metodo: "GET", caminho: "/tasks/t-001" },
  { metodo: "POST", caminho: "/projects", corpo: { name: "Projeto novo" } },
  { metodo: "PATCH", caminho: "/projects/p-001", corpo: { progress: 50 } },
  { metodo: "DELETE", caminho: "/projects/p-001" },
  { metodo: "POST", caminho: "/okr", corpo: { title: "OKR novo" } },
  { metodo: "PATCH", caminho: "/okr/o-001", corpo: { progress: 70 } },
  { metodo: "DELETE", caminho: "/okr/o-001" },
  { metodo: "POST", caminho: "/calendar/events", corpo: { title: "Reunião", date: "2026-12-29" } },
  { metodo: "PATCH", caminho: "/calendar/events/e-001", corpo: { title: "Daily nova" } },
  { metodo: "DELETE", caminho: "/calendar/events/e-001" },
  { metodo: "PATCH", caminho: "/notifications/read-all" },
  { metodo: "PATCH", caminho: "/notifications/n-001/read" },
  { metodo: "GET", caminho: "/users?search=ana&limit=10" },
  { metodo: "PATCH", caminho: "/users/me", corpo: { name: "Ana R." } },
  { metodo: "DELETE", caminho: "/users/me" },
  { metodo: "GET", caminho: "/announcements" },
  { metodo: "POST", caminho: "/auth/register", corpo: { email: "novo@inserth.com", inviteCode: "INSERTH2026" } },
  { metodo: "POST", caminho: "/auth/register/verify", corpo: { token: "x", code: "123456" } },
  { metodo: "POST", caminho: "/auth/forgot-password", corpo: { email: "ana@inserth.com" } },
  { metodo: "POST", caminho: "/auth/reset-password", corpo: { token: "x", newPassword: "y" } },
  { metodo: "POST", caminho: "/auth/2fa/setup" },
  { metodo: "POST", caminho: "/auth/2fa/enable", corpo: { token: "123456" } },
  { metodo: "POST", caminho: "/auth/2fa/disable", corpo: { token: "123456" } },
  { metodo: "POST", caminho: "/auth/2fa/verify", corpo: { token: "123456" } },
  { metodo: "DELETE", caminho: "/auth/sessions/s-001" },
  { metodo: "POST", caminho: "/hr/hiring/v-001/public-link" },
  { metodo: "DELETE", caminho: "/hr/hiring/v-001/public-link" },
  { metodo: "GET", caminho: "/hr/absences" },
  { metodo: "GET", caminho: "/hr/absences/balance" },
  { metodo: "GET", caminho: "/hr/absences/away?date=2026-12-31" },
  { metodo: "POST", caminho: "/hr/absences", corpo: { kind: "ferias", startDate: "2027-02-01", endDate: "2027-02-12" } },
  { metodo: "PATCH", caminho: "/hr/absences/ab-003/decision", corpo: { decision: "aprovado" } },
  { metodo: "DELETE", caminho: "/hr/absences/ab-001" },
  { metodo: "GET", caminho: "/hr/absence-rules" },
  { metodo: "PUT", caminho: "/hr/absence-rules", corpo: [] },
  { metodo: "POST", caminho: "/announcements", corpo: { title: "Aviso", body: "Texto do comunicado" } },
  { metodo: "GET", caminho: "/announcements/templates" },
  { metodo: "POST", caminho: "/announcements/templates", corpo: { title: "Aviso", body: "Texto do modelo" } },
  { metodo: "DELETE", caminho: "/announcements/templates/tmpl-002" },
  { metodo: "GET", caminho: "/hr/hiring/v-001/candidates" },
  { metodo: "POST", caminho: "/hr/hiring/v-001/candidates", corpo: { name: "Nina Castro", email: "nina@exemplo.com" } },
  { metodo: "PATCH", caminho: "/hr/candidates/cd-001/stage", corpo: { stage: "technical" } },
  { metodo: "GET", caminho: "/hr/candidates/cd-001/stage-events" },
  { metodo: "GET", caminho: "/hr/candidates/cd-001/interviews" },
  { metodo: "POST", caminho: "/hr/candidates/cd-001/interviews", corpo: { scheduledAt: "2027-01-05T14:00:00.000Z", interviewerIds: ["u-001"] } },
  { metodo: "GET", caminho: "/team/u-001/comments" },
  { metodo: "POST", caminho: "/team/u-001/comments", corpo: { body: "Comentário de teste" } },
];

describe("toda rota que o api.ts chama responde", () => {
  for (const { metodo, caminho, corpo } of ROTAS) {
    it(`${metodo} ${caminho}`, async () => {
      const res = await chamar(metodo, caminho, corpo);
      expect(res.status, `${metodo} ${caminho}`).toBeLessThan(400);
      const json = await res.json();
      expect(json.success).toBe(true);
    });
  }
});

describe("as ações mudam o estado, não fingem sucesso", () => {
  it("marcar como lida derruba o contador de não lidas", async () => {
    const antes = await (await chamar("GET", "/messages/unread-count")).json();
    await chamar("PATCH", "/messages/m-001/read");
    const depois = await (await chamar("GET", "/messages/unread-count")).json();
    expect(depois.data.count).toBe(antes.data.count - 1);
  });

  it("arquivar tira da caixa de entrada", async () => {
    await chamar("PATCH", "/messages/m-003/archive");
    const caixa = await (await chamar("GET", "/messages/inbox")).json();
    expect(caixa.data.map((m: { id: string }) => m.id)).not.toContain("m-003");
  });

  it("apagar manda para a lixeira, e esvaziar a lixeira remove de vez", async () => {
    await chamar("DELETE", "/messages/m-002");
    let caixa = await (await chamar("GET", "/messages/inbox")).json();
    expect(caixa.data.map((m: { id: string }) => m.id)).not.toContain("m-002");

    await chamar("DELETE", "/messages/trash");
    const permanente = await chamar("DELETE", "/messages/m-002/permanent");
    expect(permanente.status).toBe(404);
  });

  it("convite criado aparece na lista, com prazo e nota", async () => {
    const criado = await (await chamar("POST", "/invites", { expiresInHours: 24, note: "  Convite do time  " })).json();
    expect(criado.data.code).toMatch(/^[A-Z]{4}-\d{4}$/);
    expect(criado.data.note).toBe("Convite do time");
    expect(criado.data.status).toBe("active");

    const lista = await (await chamar("GET", "/invites")).json();
    expect(lista.data.map((c: { code: string }) => c.code)).toContain(criado.data.code);
  });

  it("projeto criado aparece na lista", async () => {
    await chamar("POST", "/projects", { name: "Projeto de teste" });
    const lista = await (await chamar("GET", "/projects")).json();
    expect(lista.data.map((p: { name: string }) => p.name)).toContain("Projeto de teste");
  });

  it("id que não existe responde 404, em vez de sucesso vazio", async () => {
    const res = await chamar("PATCH", "/messages/m-999/read");
    expect(res.status).toBe(404);
    const tarefa = await chamar("GET", "/tasks/t-999");
    expect(tarefa.status).toBe(404);
  });

  it("comunicado sem assunto é recusado", async () => {
    const res = await chamar("POST", "/messages/broadcast", { body: "sem assunto" });
    expect(res.status).toBe(400);
  });

  it("rota que o app não chama responde 404 com a mensagem do envelope", async () => {
    const res = await chamar("GET", "/nao-existe");
    expect(res.status).toBe(404);
    const json = await res.json();
    expect(Object.keys(json)).toEqual(["message"]);
    expect(json.message).toContain("Rota não mapeada");
  });

  it("candidato criado entra na vaga e muda de etapa", async () => {
    const criado = await (await chamar("POST", "/hr/hiring/v-001/candidates", { name: "  Nina Castro  ", email: "NINA@exemplo.com" })).json();
    expect(criado.data.email).toBe("nina@exemplo.com");
    expect(criado.data.stage).toBe("screening");

    const movido = await (await chamar("PATCH", `/hr/candidates/${criado.data.id}/stage`, { stage: "technical" })).json();
    expect(movido.data.stage).toBe("technical");

    const lista = await (await chamar("GET", "/hr/hiring/v-001/candidates")).json();
    expect(lista.data.map((c: { id: string }) => c.id)).toContain(criado.data.id);
  });

  it("entrevista marcada aparece na lista do candidato", async () => {
    const criada = await (
      await chamar("POST", "/hr/candidates/cd-001/interviews", {
        scheduledAt: "2027-01-05T14:00:00.000Z",
        interviewerIds: ["u-001"],
        durationMin: 45,
      })
    ).json();
    expect(criada.data.durationMin).toBe(45);
    expect(criada.data.interviewers.map((p: { id: string }) => p.id)).toEqual(["u-001"]);

    const lista = await (await chamar("GET", "/hr/candidates/cd-001/interviews")).json();
    expect(lista.data.map((e: { id: string }) => e.id)).toContain(criada.data.id);
  });

  it("entrevista sem entrevistador é recusada", async () => {
    const res = await chamar("POST", "/hr/candidates/cd-001/interviews", {
      scheduledAt: "2027-01-05T14:00:00.000Z",
      interviewerIds: [],
    });
    expect(res.status).toBe(400);
  });

  it("etapa fora do funil e candidato inexistente são recusados", async () => {
    expect((await chamar("PATCH", "/hr/candidates/cd-001/stage", { stage: "contratado" })).status).toBe(400);
    expect((await chamar("GET", "/hr/candidates/cd-999/interviews")).status).toBe(404);
  });

  it("comentário entra na lista da pessoa, sem espaços nas pontas", async () => {
    await chamar("POST", "/team/u-001/comments", { body: "  Fica para segunda.  " });
    const lista = await (await chamar("GET", "/team/u-001/comments")).json();
    expect(lista.data[0].body).toBe("Fica para segunda.");
    expect(lista.data[0].author.id).toBe("u-001");
  });

  it("comentário vazio é recusado, e pessoa que não existe responde 404", async () => {
    expect((await chamar("POST", "/team/u-001/comments", { body: "   " })).status).toBe(400);
    expect((await chamar("GET", "/team/u-999/comments")).status).toBe(404);
  });

  it("resetarMocks devolve o estado inicial", async () => {
    await chamar("DELETE", "/messages/m-002");
    resetarMocks();
    const caixa = await (await chamar("GET", "/messages/inbox")).json();
    expect(caixa.data.map((m: { id: string }) => m.id)).toContain("m-002");
  });
});
