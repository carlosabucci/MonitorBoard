/**
 * Os três desfechos do boot (#1001): demonstração, sessão guardada e falha.
 *
 * O defeito que originou o teste foi um `useState(true)` no `App`: o app abria
 * a casca vazia para quem não tinha sessão. Aqui o contrato é o que impede a
 * volta dele — o boot só abre o app com uma pessoa em mãos.
 */
import { describe, expect, it, vi } from "vitest";
import { sessaoDoBoot } from "./sessao-do-boot";

const pessoa = { id: "u-1", name: "Ana Ribeiro" };

describe("sessaoDoBoot", () => {
  it("sem demonstração, só restaura a sessão guardada", async () => {
    const entrarNaDemo = vi.fn();
    const restaurar = vi.fn().mockResolvedValue(pessoa);

    const sessao = await sessaoDoBoot({ demo: false, entrarNaDemo, restaurar });

    expect(sessao).toEqual(pessoa);
    expect(entrarNaDemo).not.toHaveBeenCalled();
    expect(restaurar).toHaveBeenCalledTimes(1);
  });

  it("sem sessão guardada, devolve null — é o que leva à tela de entrada", async () => {
    const sessao = await sessaoDoBoot({
      demo: false,
      entrarNaDemo: vi.fn(),
      restaurar: vi.fn().mockResolvedValue(null),
    });

    expect(sessao).toBeNull();
  });

  it("na demonstração, entra na conta de demonstração antes de restaurar", async () => {
    const ordem: string[] = [];
    const entrarNaDemo = vi.fn(async () => {
      ordem.push("demo");
    });
    const restaurar = vi.fn(async () => {
      ordem.push("restore");
      return pessoa;
    });

    const sessao = await sessaoDoBoot({ demo: true, entrarNaDemo, restaurar });

    expect(sessao).toEqual(pessoa);
    expect(ordem).toEqual(["demo", "restore"]);
  });

  it("demonstração que falha não impede o restore", async () => {
    const restaurar = vi.fn().mockResolvedValue(pessoa);

    const sessao = await sessaoDoBoot({
      demo: true,
      entrarNaDemo: vi.fn().mockRejectedValue(new Error("servidor de demonstração fora")),
      restaurar,
    });

    expect(sessao).toEqual(pessoa);
    expect(restaurar).toHaveBeenCalledTimes(1);
  });

  it("falha inesperada ao restaurar vira null, e não app preso no splash", async () => {
    const sessao = await sessaoDoBoot({
      demo: false,
      entrarNaDemo: vi.fn(),
      restaurar: vi.fn().mockRejectedValue(new Error("rede caiu")),
    });

    expect(sessao).toBeNull();
  });
});
