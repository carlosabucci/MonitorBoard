/**
 * Vagas de recrutamento (#800, #472, #952).
 *
 * O `hiringApi` é onde o formulário vira corpo de requisição: nomes de campo
 * diferentes (`titulo` → `title`), a cor da urgência que a tela não deve
 * repetir, e o prazo que o `<input type="date">` entrega como dia e a API
 * guarda como data-hora. Errar qualquer um desses não quebra build — a vaga
 * nasce com prazo no dia errado ou com a etiqueta sem cor.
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

const { hiringApi } = await import("./api");

beforeEach(() => {
  request.mockReset();
});

const vagaMinima = {
  titulo: "Pessoa desenvolvedora",
  departamento: "Engenharia",
  urgencia: "alta" as const,
  pais: "BR",
  tipoContrato: "clt" as const,
};

describe("hiringApi", () => {
  it("lista as vagas, com a lista crua e com o envelope", async () => {
    request.mockResolvedValueOnce([{ id: "v-1" }]).mockResolvedValueOnce({ data: [{ id: "v-2" }] });

    await expect(hiringApi.list()).resolves.toEqual([{ id: "v-1" }]);
    await expect(hiringApi.list()).resolves.toEqual([{ id: "v-2" }]);
    expect(request).toHaveBeenCalledWith("GET", "/hr/hiring");
  });

  it("sem lista no envelope, devolve lista vazia", async () => {
    request.mockResolvedValue({});
    await expect(hiringApi.list()).resolves.toEqual([]);
  });

  it("mover de etapa usa a rota da vaga, sem repetição e com prazo curto", async () => {
    request.mockResolvedValue({ id: "v-1", stage: "interview" });

    await hiringApi.updateStage("v-1", "interview");

    expect(request).toHaveBeenCalledWith("PATCH", "/hr/hiring/v-1", { stage: "interview" }, {
      auth: true,
      semRepeticao: true,
      prazoMs: 5_000,
    });
  });

  it("cria a vaga traduzindo os campos do formulário", async () => {
    request.mockResolvedValue({ data: { id: "v-3" } });

    const criada = await hiringApi.create({ ...vagaMinima, prazo: "2027-01-15" });

    expect(criada).toEqual({ id: "v-3" });
    const [metodo, rota, corpo] = request.mock.calls[0]!;
    expect(metodo).toBe("POST");
    expect(rota).toBe("/hr/hiring");
    expect(corpo).toMatchObject({
      title: "Pessoa desenvolvedora",
      dept: "Engenharia",
      urgency: "alta",
      // A cor acompanha a urgência aqui: a tela não repete a tabela.
      urgencyColor: "var(--orange)",
      pais: "BR",
      tipoContrato: "clt",
    });
  });

  it("o prazo do formulário vira meio-dia local, não meia-noite", async () => {
    request.mockResolvedValue({ id: "v-4" });

    await hiringApi.create({ ...vagaMinima, prazo: "2027-01-15" });

    // Meia-noite UTC faria a vaga "vencer ontem" para quem está a oeste.
    expect(request.mock.calls[0]![2].deadline).toBe(new Date("2027-01-15T12:00:00").toISOString());
  });

  it("sem prazo, o campo vai ausente em vez de data inválida", async () => {
    request.mockResolvedValue({ id: "v-5" });

    await hiringApi.create(vagaMinima);

    expect(request.mock.calls[0]![2].deadline).toBeUndefined();
  });

  it("a cor da urgência acompanha cada valor", async () => {
    request.mockResolvedValue({ id: "v-6" });

    await hiringApi.create({ ...vagaMinima, urgencia: "baixa" });
    expect(request.mock.calls[0]![2].urgencyColor).toBe("var(--blue)");

    await hiringApi.create({ ...vagaMinima, urgencia: "normal" });
    expect(request.mock.calls[1]![2].urgencyColor).toBe("var(--blue)");
  });
});
