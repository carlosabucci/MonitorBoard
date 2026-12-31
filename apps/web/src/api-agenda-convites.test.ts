/**
 * Calendário e convites de acesso.
 *
 * Do calendário, o que importa é o `fetchCalendarEvents`: ele existe porque a
 * tela precisa distinguir "não há evento" de "a API não respondeu" (#169). Se
 * ele voltasse lista vazia no erro, a tela ficaria limpa e sem aviso — foi
 * exatamente o bug que a #169 abriu.
 *
 * Dos convites, o `note` opcional: string vazia ou só com espaços não pode
 * virar um campo `note` no corpo.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.fn();

vi.mock("./platform/http", async (importOriginal) => {
  const real = await importOriginal<typeof import("./platform/http")>();
  return {
    ...real,
    request: (...args: unknown[]) => request(...args),
  };
});

const { calendarApi, fetchCalendarEvents, invitesApi } = await import("./api");

beforeEach(() => {
  request.mockReset();
});

describe("calendarApi", () => {
  it("lê, cria, edita e apaga nas rotas certas", async () => {
    request.mockResolvedValue({});

    await calendarApi.getAll();
    await calendarApi.create({ title: "Reunião", date: "2026-12-30" });
    await calendarApi.update("e-1", { title: "Reunião nova" });
    await calendarApi.delete("e-1");

    expect(request.mock.calls.map((c) => [c[0], c[1]])).toEqual([
      ["GET", "/calendar/events"],
      ["POST", "/calendar/events"],
      ["PATCH", "/calendar/events/e-1"],
      ["DELETE", "/calendar/events/e-1"],
    ]);
    expect(request.mock.calls[1]![2]).toEqual({ title: "Reunião", date: "2026-12-30" });
    expect(request.mock.calls[2]![2]).toEqual({ title: "Reunião nova" });
  });

  it("fetchCalendarEvents devolve os eventos quando a API responde", async () => {
    request.mockResolvedValue([{ id: "e-1", title: "Daily" }]);

    await expect(fetchCalendarEvents()).resolves.toEqual([{ id: "e-1", title: "Daily" }]);
  });

  it("fetchCalendarEvents lança quando a API não responde", async () => {
    request.mockRejectedValue(new Error("500"));

    // Lista vazia aqui esconderia a falha: a tela mostraria um mês limpo como se
    // não houvesse evento nenhum (#169).
    await expect(fetchCalendarEvents()).rejects.toThrow("calendário indisponível");
  });

  it("calendário vazio de verdade continua sendo lista vazia", async () => {
    request.mockResolvedValue([]);

    await expect(fetchCalendarEvents()).resolves.toEqual([]);
  });
});

describe("invitesApi", () => {
  it("lista, estatísticas e revogação nas rotas certas", async () => {
    request.mockResolvedValue({});

    await invitesApi.list();
    await invitesApi.stats();
    await invitesApi.revoke("ABC-123");
    await invitesApi.revokeAll();
    await invitesApi.cleanup();

    expect(request.mock.calls.map((c) => [c[0], c[1]])).toEqual([
      ["GET", "/invites"],
      ["GET", "/invites/stats"],
      ["DELETE", "/invites/revoke"],
      ["DELETE", "/invites/revoke-all"],
      ["DELETE", "/invites/cleanup"],
    ]);
    expect(request.mock.calls[2]![2]).toEqual({ code: "ABC-123" });
  });

  it("convite sem nota não leva o campo", async () => {
    request.mockResolvedValue({ code: "X" });

    await invitesApi.create(48);

    expect(request).toHaveBeenCalledWith("POST", "/invites", { expiresInHours: 48 });
  });

  it("nota só com espaços também não vai", async () => {
    request.mockResolvedValue({ code: "X" });

    await invitesApi.create(24, "   ");

    expect(request.mock.calls[0]![2]).toEqual({ expiresInHours: 24 });
  });

  it("nota de verdade vai sem os espaços das pontas", async () => {
    request.mockResolvedValue({ code: "X" });

    await invitesApi.create(24, "  para a Ana  ");

    expect(request.mock.calls[0]![2]).toEqual({ expiresInHours: 24, note: "para a Ana" });
  });

  it("mudar validade usa a rota do convite", async () => {
    request.mockResolvedValue({ code: "X" });

    await invitesApi.updateExpiry("ABC-123", 72);

    expect(request).toHaveBeenCalledWith("PATCH", "/invites/ABC-123", { expiresInHours: 72 });
  });
});
