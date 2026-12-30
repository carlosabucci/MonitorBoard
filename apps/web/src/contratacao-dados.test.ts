import { describe, expect, it } from "vitest";
import { ETAPA_PARA_STAGE, etapaDaVaga, formatarRemuneracao, montarContratacao } from "./contratacao-dados";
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

/**
 * O cartão da vaga passou a mostrar o que a vaga guarda (#952): a remuneração
 * na linha de contexto, o contrato e o lugar nas etiquetas e o anúncio como
 * link. Vaga antiga, sem esses campos, continua desenhando o cartão de antes —
 * nada de "R$ 0" nem etiqueta vazia.
 */
describe("contratacao-dados · o que a vaga mostra (#952)", () => {
  /** O `Intl` separa símbolo e número com espaço fixo; o teste lê espaço comum. */
  const legivel = (valor?: string) => valor?.replace(/\u00a0/g, " ");

  it("a remuneração entra na linha de contexto, com moeda e período", () => {
    const { candidatos } = montarContratacao([
      vaga({ pais: "BR", regiao: "SP", tipoContrato: "clt", remuneracaoMin: 5000, remuneracaoMax: 7000, moeda: "BRL", periodoRemuneracao: "mes" }),
    ]);
    expect(legivel(candidatos[0].meta)).toContain("R$ 5.000–7.000");
    expect(legivel(candidatos[0].meta)).toContain("por mês");
  });

  it("contrato e lugar viram etiqueta", () => {
    const { candidatos } = montarContratacao([
      vaga({ pais: "US", regiao: "CA", tipoContrato: "w2" }),
    ]);
    expect(candidatos[0].tags).toContain("W-2");
    expect(candidatos[0].tags).toContain("US · CA");
  });

  it("o anúncio vira link, com o rótulo da tela", () => {
    const { candidatos } = montarContratacao([vaga({ linkVaga: "https://linkedin.com/jobs/123" })]);
    expect(candidatos[0].link).toEqual({ href: "https://linkedin.com/jobs/123", rotulo: "Ver anúncio" });
  });

  it("vaga antiga, sem os campos novos, não inventa etiqueta nem valor", () => {
    const { candidatos } = montarContratacao([vaga()]);
    expect(candidatos[0].link).toBeUndefined();
    expect(candidatos[0].tags).toEqual(["Engenharia", "Normal"]);
    expect(legivel(candidatos[0].meta)).not.toContain("R$");
  });

  it("valor sem moeda ou sem período não vira linha de remuneração", () => {
    expect(formatarRemuneracao(vaga({ remuneracaoMin: 5000 }))).toBeUndefined();
    expect(formatarRemuneracao(vaga({ remuneracaoMin: 5000, moeda: "BRL" }))).toBeUndefined();
  });

  it("valor único é valor, não faixa", () => {
    expect(legivel(formatarRemuneracao(vaga({ remuneracaoMin: 60, moeda: "USD", periodoRemuneracao: "hora" })))).toBe("US$ 60 por hora");
  });
});

/**
 * O cartão mostra onde a pessoa trabalha e qual a senioridade (#954): o modelo
 * sozinho não diz onde, então presencial e híbrido levam a cidade junto.
 */
describe("contratacao-dados · modelo e senioridade no cartão (#954)", () => {
  it("híbrido leva a cidade na etiqueta", () => {
    const { candidatos } = montarContratacao([vaga({ modeloTrabalho: "hibrido", cidade: "Londrina", senioridade: "pleno" })]);
    expect(candidatos[0].tags).toContain("Híbrido · Londrina");
    expect(candidatos[0].tags).toContain("Pleno");
  });

  it("remoto não inventa cidade", () => {
    const { candidatos } = montarContratacao([vaga({ modeloTrabalho: "remoto" })]);
    expect(candidatos[0].tags).toContain("Remoto");
  });

  it("vaga antiga, sem modelo nem senioridade, continua com as etiquetas de antes", () => {
    const { candidatos } = montarContratacao([vaga()]);
    expect(candidatos[0].tags).toEqual(["Engenharia", "Normal"]);
  });
});
