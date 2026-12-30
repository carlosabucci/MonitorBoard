/**
 * O corpo que o formulário de vaga manda para a API (#952).
 *
 * A tela já pede link, país, região, contrato e remuneração; o que este teste
 * prende é que eles saem no `POST /hr/hiring`. Um campo que a tela coleta e o
 * cliente esquece de mandar é o pior dos dois mundos: a pessoa preenche, vê o
 * formulário fechar e o dado não existe em lugar nenhum.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const responder = () => ({
  ok: true,
  status: 201,
  headers: new Headers({ "content-type": "application/json" }),
  json: async () => ({ data: { id: "v-001" } }),
});

describe("hiringApi.create (#952)", () => {
  it("manda link, país, região, contrato e remuneração no corpo do POST", async () => {
    fetchMock.mockResolvedValue(responder());
    const { hiringApi } = await import("./api");

    await hiringApi.create({
      titulo: "Pessoa desenvolvedora (Rust)",
      departamento: "Engenharia",
      urgencia: "alta",
      prazo: "2026-12-30",
      linkVaga: "https://linkedin.com/jobs/123",
      pais: "BR",
      regiao: "SP",
      tipoContrato: "clt",
      remuneracaoMin: 5000,
      remuneracaoMax: 7000,
      moeda: "BRL",
      periodoRemuneracao: "mes",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("/hr/hiring");
    const corpo = JSON.parse(String(init.body));
    expect(corpo).toMatchObject({
      title: "Pessoa desenvolvedora (Rust)",
      dept: "Engenharia",
      urgency: "alta",
      linkVaga: "https://linkedin.com/jobs/123",
      pais: "BR",
      regiao: "SP",
      tipoContrato: "clt",
      remuneracaoMin: 5000,
      remuneracaoMax: 7000,
      moeda: "BRL",
      periodoRemuneracao: "mes",
    });
    // O prazo continua indo como data-hora, meio-dia local: é o que a API grava.
    const prazo = new Date(corpo.deadline);
    expect(prazo.getDate()).toBe(30);
    expect(prazo.getHours()).toBe(12);
  });

  it("vaga sem remuneração não manda valor solto nem período órfão", async () => {
    fetchMock.mockResolvedValue(responder());
    const { hiringApi } = await import("./api");

    await hiringApi.create({
      titulo: "Designer",
      departamento: "Design",
      urgencia: "normal",
      pais: "US",
      tipoContrato: "w2",
    });

    const corpo = JSON.parse(String(fetchMock.mock.calls[0][1].body));
    expect(corpo.pais).toBe("US");
    expect(corpo.tipoContrato).toBe("w2");
    expect(corpo.remuneracaoMin).toBeUndefined();
    expect(corpo.periodoRemuneracao).toBeUndefined();
    expect(corpo.linkVaga).toBeUndefined();
  });
});
