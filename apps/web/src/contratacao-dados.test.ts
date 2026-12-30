import { describe, expect, it } from "vitest";
import { ETAPA_PARA_STAGE, etapaDaVaga, montarContratacao } from "./contratacao-dados";
import type { VagaContratacao } from "./api";

/**
 * A ponte entre as vagas da API e os cartões do quadro (#472).
 *
 * O servidor tem seis etapas e o quadro tem quatro colunas: o teste trava o
 * mapa nos dois sentidos, porque um erro aqui manda o cartão para a coluna
 * errada e o arrastar grava a etapa errada.
 */
const vaga = (extra: Partial<VagaContratacao> = {}): VagaContratacao => ({
  id: "v1",
  title: "Backend júnior (Rust)",
  dept: "Engenharia",
  stage: "screening",
  candidates: 4,
  deadline: null,
  urgency: "Normal",
  urgencyColor: "var(--blue)",
  open: true,
  createdAt: "2026-12-28T12:00:00.000Z",
  updatedAt: "2026-12-28T12:00:00.000Z",
  ...extra,
});

describe("contratacao-dados", () => {
  it("leva as seis etapas do servidor nas quatro colunas do quadro", () => {
    expect(etapaDaVaga("screening")).toBe("triagem");
    expect(etapaDaVaga("technical")).toBe("entrevista");
    expect(etapaDaVaga("interview")).toBe("entrevista");
    expect(etapaDaVaga("offer")).toBe("proposta");
    expect(etapaDaVaga("hired")).toBe("contratado");
    // Rejeitada saiu do processo: o quadro da referência não tem coluna para ela.
    expect(etapaDaVaga("rejected")).toBeNull();
  });

  it("grava a etapa do servidor que corresponde à coluna", () => {
    expect(ETAPA_PARA_STAGE).toEqual({
      triagem: "screening",
      entrevista: "interview",
      proposta: "offer",
      contratado: "hired",
    });
  });

  it("monta o cartão com o que a vaga tem e nada além", () => {
    const { candidatos } = montarContratacao([vaga()]);

    expect(candidatos).toHaveLength(1);
    expect(candidatos[0]).toMatchObject({
      id: "v1",
      vaga: "Backend júnior (Rust)",
      etapa: "triagem",
      meta: "4 candidatos · Engenharia",
      tags: ["Engenharia", "Normal"],
      // A vaga não tem dono no schema: nada de avatar inventado.
      donoNome: "",
      donoIniciais: "",
    });
  });

  it("usa o singular com um candidato só", () => {
    const { candidatos } = montarContratacao([vaga({ candidates: 1 })]);

    expect(candidatos[0].meta).toBe("1 candidato · Engenharia");
  });

  it("deixa a vaga rejeitada fora do quadro e conta só as abertas", () => {
    const { candidatos, vagasAbertas } = montarContratacao([
      vaga({ id: "v1" }),
      vaga({ id: "v2", stage: "hired", open: false }),
      vaga({ id: "v3", stage: "rejected", open: false }),
    ]);

    expect(candidatos.map((c) => c.id)).toEqual(["v1", "v2"]);
    expect(vagasAbertas).toBe(1);
  });
});
