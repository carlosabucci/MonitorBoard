/**
 * Candidatos, entrevistas e comentários da pessoa (#963, #918).
 *
 * São rotas de um `request` só, e é por isso que erram calado: caminho trocado,
 * método errado ou envelope não desembrulhado não quebra build — aparece como
 * funil vazio ou como comentário que não entra na linha do tempo.
 *
 * O `request` é dublê: o que fica preso é o contrato com a API (método, caminho,
 * corpo) e o que a função faz com as duas formas de resposta que a API usa —
 * a lista crua e o envelope `{ data }`.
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

const { candidatosApi, comentariosApi } = await import("./api");

beforeEach(() => {
  request.mockReset();
});

describe("candidatosApi", () => {
  it("lista os candidatos da vaga, com a lista crua", async () => {
    request.mockResolvedValue([{ id: "c-1" }]);

    await expect(candidatosApi.listar("v-1")).resolves.toEqual([{ id: "c-1" }]);
    expect(request).toHaveBeenCalledWith("GET", "/hr/hiring/v-1/candidates");
  });

  it("lista os candidatos quando a API responde no envelope `data`", async () => {
    request.mockResolvedValue({ data: [{ id: "c-2" }] });

    await expect(candidatosApi.listar("v-1")).resolves.toEqual([{ id: "c-2" }]);
  });

  it("sem lista no envelope, devolve lista vazia em vez de quebrar a tela", async () => {
    request.mockResolvedValue({});

    await expect(candidatosApi.listar("v-1")).resolves.toEqual([]);
  });

  it("cria o candidato com os campos normalizados", async () => {
    request.mockResolvedValue({ data: { id: "c-3" } });

    const criado = await candidatosApi.criar("v-1", {
      name: "Ana",
      email: "ana@exemplo.com",
      phone: "",
      source: "linkedin",
      consent: true,
    });

    expect(criado).toEqual({ id: "c-3" });
    expect(request).toHaveBeenCalledWith("POST", "/hr/hiring/v-1/candidates", {
      name: "Ana",
      email: "ana@exemplo.com",
      // Campo vazio vira ausente: a API grava `undefined`, não string vazia.
      phone: undefined,
      source: "linkedin",
      linkedinUrl: undefined,
      consent: true,
    });
  });

  it("sem consentimento explícito, manda falso", async () => {
    request.mockResolvedValue({ id: "c-4" });

    await candidatosApi.criar("v-1", { name: "Bruno", email: "bruno@exemplo.com" });

    expect(request.mock.calls[0]![2]).toMatchObject({ consent: false });
  });

  it("move o candidato de etapa, com a nota e o motivo quando existem", async () => {
    request.mockResolvedValue({ id: "c-5" });

    await candidatosApi.mover("c-5", "interview", { note: "boa conversa" });

    expect(request).toHaveBeenCalledWith("PATCH", "/hr/candidates/c-5/stage", {
      stage: "interview",
      note: "boa conversa",
    });
  });

  it("move sem extras: o corpo leva só a etapa", async () => {
    request.mockResolvedValue({ id: "c-6" });

    await candidatosApi.mover("c-6", "hired");

    expect(request.mock.calls[0]![2]).toEqual({ stage: "hired" });
  });

  it("lista as entrevistas do candidato, crua e no envelope", async () => {
    request.mockResolvedValueOnce([{ id: "e-1" }]).mockResolvedValueOnce({ data: [{ id: "e-2" }] });

    await expect(candidatosApi.entrevistas("c-1")).resolves.toEqual([{ id: "e-1" }]);
    await expect(candidatosApi.entrevistas("c-1")).resolves.toEqual([{ id: "e-2" }]);
    expect(request).toHaveBeenCalledWith("GET", "/hr/candidates/c-1/interviews");
  });

  it("marca a entrevista com data, duração e entrevistadores", async () => {
    request.mockResolvedValue({ data: { id: "e-3" } });

    const marcada = await candidatosApi.marcarEntrevista("c-1", {
      scheduledAt: "2026-12-30T17:00:00.000Z",
      interviewerIds: ["u-1"],
      durationMin: 45,
    });

    expect(marcada).toEqual({ id: "e-3" });
    expect(request).toHaveBeenCalledWith("POST", "/hr/candidates/c-1/interviews", {
      scheduledAt: "2026-12-30T17:00:00.000Z",
      interviewerIds: ["u-1"],
      durationMin: 45,
    });
  });
});

describe("comentariosApi", () => {
  it("lista os comentários da pessoa", async () => {
    request.mockResolvedValue({ data: [{ id: "k-1", body: "Oi" }] });

    await expect(comentariosApi.listar("u-1")).resolves.toEqual([{ id: "k-1", body: "Oi" }]);
    expect(request).toHaveBeenCalledWith("GET", "/team/u-1/comments");
  });

  it("lista vazia quando a API não manda lista", async () => {
    request.mockResolvedValue({});

    await expect(comentariosApi.listar("u-1")).resolves.toEqual([]);
  });

  it("comenta na pessoa com o texto como veio", async () => {
    request.mockResolvedValue({ data: { id: "k-2" } });

    await expect(comentariosApi.comentar("u-1", "  bom trabalho  ")).resolves.toEqual({ id: "k-2" });
    // Quem tira os espaços é a API (o corpo vai como a pessoa escreveu); a tela
    // não deve "consertar" o texto antes de enviar.
    expect(request).toHaveBeenCalledWith("POST", "/team/u-1/comments", { body: "  bom trabalho  " });
  });
});
