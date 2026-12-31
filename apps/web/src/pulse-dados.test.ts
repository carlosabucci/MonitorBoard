import { describe, expect, it } from "vitest";
import { montarPulse, quandoRelativo } from "./pulse-dados";
import type { PulseData } from "./api";

const AGORA = new Date("2026-12-28T21:00:00-03:00");

const dados: PulseData = {
  survey: null,
  kudos: [
    {
      id: "k1",
      createdAt: "2026-12-28T18:00:00-03:00",
      message: "Fechou a migração",
      giver: { id: "u1", name: "Ana Ribeiro" },
      receiver: { id: "u2", name: "Marcos Duarte" },
    },
  ],
  agregados: {
    totalMes: 12,
    pessoasReconhecidas: 4,
    pessoasTotal: 9,
    topReconhecidos: [{ id: "u2", nome: "Marcos Duarte", iniciais: "MD", kudos: 5 }],
    saude: null,
    categoriasMes: null,
    reacoesEnviadas: null,
  },
};

describe("montarPulse", () => {
  it("leva os kudos e os agregados da API para a tela", () => {
    const p = montarPulse(dados, AGORA);
    expect(p.totalMes).toBe(12);
    expect(p.pessoasReconhecidas).toBe(4);
    expect(p.pessoasTotal).toBe(9);
    expect(p.kudos).toHaveLength(1);
    expect(p.kudos[0]).toMatchObject({ de: "Ana Ribeiro", para: "Marcos Duarte", mensagem: "Fechou a migração", quando: "3h" });
    expect(p.topReconhecidos[0]).toMatchObject({ pessoa: "Marcos Duarte", kudos: 5 });
    expect(p.demonstracao).toBe(false);
  });

  it("mantém null no que não tem fonte no banco, sem inventar número", () => {
    const p = montarPulse(dados, AGORA);
    expect(p.saude).toBeNull();
    expect(p.reacoesEnviadas).toBeNull();
    expect(p.categoriasMes).toBeNull();
    expect(p.kudos[0].categoria).toBeNull();
    expect(p.kudos[0].reacoes).toBeNull();
  });

  it("sem resposta da API a tela fica vazia, não em demonstração", () => {
    const p = montarPulse(null, AGORA);
    expect(p.kudos).toEqual([]);
    expect(p.totalMes).toBe(0);
    expect(p.topReconhecidos).toEqual([]);
    expect(p.saude).toBeNull();
    expect(p.demonstracao).toBe(false);
  });

  it("data de kudo vira tempo relativo curto", () => {
    expect(quandoRelativo("2026-12-28T20:30:00-03:00", AGORA)).toBe("30min");
    expect(quandoRelativo("2026-12-28T18:00:00-03:00", AGORA)).toBe("3h");
    expect(quandoRelativo("2026-12-26T21:00:00-03:00", AGORA)).toBe("2d");
    expect(quandoRelativo("nao-e-data", AGORA)).toBe("—");
  });
});

/**
 * A categoria do kudo passou a existir na API (#1129). A tela monta o rótulo a
 * partir de um mapa fechado, então o que chega de fora precisa ser filtrado
 * aqui — senão a pílula sai vazia em vez de a tela ignorar o valor.
 */
describe("montarPulse · categoria do kudo (#1129)", () => {
  const comCategoria = (categoria: string | null): PulseData => ({
    ...dados,
    kudos: [{ ...dados.kudos[0], categoria }],
    agregados: { ...dados.agregados!, categoriasMes: [{ categoria: "inovacao", kudos: 5 }] },
  });

  it("repassa a categoria conhecida e a contagem do mês", () => {
    const tela = montarPulse(comCategoria("inovacao"), AGORA);

    expect(tela.kudos[0].categoria).toBe("inovacao");
    expect(tela.categoriasMes).toEqual([{ categoria: "inovacao", kudos: 5 }]);
  });

  it("kudo antigo, sem categoria, continua sem categoria", () => {
    expect(montarPulse(comCategoria(null), AGORA).kudos[0].categoria).toBeNull();
  });

  it("categoria desconhecida é descartada, no kudo e na tabela do mês", () => {
    const tela = montarPulse(
      {
        ...dados,
        kudos: [{ ...dados.kudos[0], categoria: "outros" }],
        agregados: { ...dados.agregados!, categoriasMes: [{ categoria: "outros", kudos: 3 }] },
      },
      AGORA,
    );

    expect(tela.kudos[0].categoria).toBeNull();
    expect(tela.categoriasMes).toEqual([]);
  });
});
