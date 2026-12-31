import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MarcarEntrevistaModal, type DadosDaEntrevista } from "./marcar-entrevista-modal";

/**
 * O formulário de entrevista (#963).
 *
 * As regras que valem: sem data não marca, sem entrevistador não marca, e a
 * hora local que o campo entrega vira instante antes de ir para a API — o
 * banco guarda instante, e mandar "2026-12-30T14:00" cru faria a entrevista
 * aparecer em outro fuso para quem visse de fora.
 */
const pessoas = [
  { id: "u1", nome: "Ana Ribeiro" },
  { id: "u2", nome: "Bruno Salles" },
];

function montar(aoSalvar: (dados: DadosDaEntrevista) => Promise<void> = async () => undefined) {
  const onFechar = vi.fn();
  render(<MarcarEntrevistaModal aberto onFechar={onFechar} pessoas={pessoas} aoSalvar={aoSalvar} />);
  return { onFechar };
}

describe("Marcar entrevista", () => {
  it("sem data, não chama a API e avisa", async () => {
    const usuario = userEvent.setup();
    const aoSalvar = vi.fn(async (_dados: DadosDaEntrevista) => undefined);
    montar(aoSalvar);

    await usuario.click(screen.getByRole("button", { name: "Marcar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Informe data e hora.");
    expect(aoSalvar).not.toHaveBeenCalled();
  });

  it("com data mas sem entrevistador, também não marca", async () => {
    const usuario = userEvent.setup();
    const aoSalvar = vi.fn(async (_dados: DadosDaEntrevista) => undefined);
    montar(aoSalvar);

    await usuario.type(screen.getByLabelText("Data e hora"), "2026-12-30T14:00");
    await usuario.click(screen.getByRole("button", { name: "Marcar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Escolha pelo menos uma pessoa para entrevistar.");
    expect(aoSalvar).not.toHaveBeenCalled();
  });

  it("marca com data, duração e entrevistadores, e fecha", async () => {
    const usuario = userEvent.setup();
    const aoSalvar = vi.fn(async (_dados: DadosDaEntrevista) => undefined);
    const { onFechar } = montar(aoSalvar);

    await usuario.type(screen.getByLabelText("Data e hora"), "2026-12-30T14:00");
    await usuario.selectOptions(screen.getByLabelText("Duração"), "45");
    await usuario.click(screen.getByLabelText("Ana Ribeiro"));
    await usuario.click(screen.getByLabelText("Bruno Salles"));
    await usuario.click(screen.getByRole("button", { name: "Marcar" }));

    await waitFor(() => expect(aoSalvar).toHaveBeenCalledTimes(1));
    const dados = aoSalvar.mock.calls[0]![0];
    expect(dados.durationMin).toBe(45);
    expect(dados.interviewerIds).toEqual(["u1", "u2"]);
    // Instante, não a string crua do campo: é o que o banco guarda.
    expect(dados.scheduledAt).toBe(new Date("2026-12-30T14:00").toISOString());
    expect(onFechar).toHaveBeenCalledTimes(1);
  });

  it("desmarcar um entrevistador tira ele da lista", async () => {
    const usuario = userEvent.setup();
    const aoSalvar = vi.fn(async (_dados: DadosDaEntrevista) => undefined);
    montar(aoSalvar);

    await usuario.type(screen.getByLabelText("Data e hora"), "2026-12-30T14:00");
    await usuario.click(screen.getByLabelText("Ana Ribeiro"));
    await usuario.click(screen.getByLabelText("Bruno Salles"));
    await usuario.click(screen.getByLabelText("Ana Ribeiro"));
    await usuario.click(screen.getByRole("button", { name: "Marcar" }));

    await waitFor(() => expect(aoSalvar).toHaveBeenCalledTimes(1));
    expect(aoSalvar.mock.calls[0]![0].interviewerIds).toEqual(["u2"]);
  });

  it("se a API recusar, o modal fica aberto e avisa", async () => {
    const usuario = userEvent.setup();
    const aoSalvar = vi.fn(async (_dados: DadosDaEntrevista) => {
      throw new Error("400");
    });
    const { onFechar } = montar(aoSalvar);

    await usuario.type(screen.getByLabelText("Data e hora"), "2026-12-30T14:00");
    await usuario.click(screen.getByLabelText("Ana Ribeiro"));
    await usuario.click(screen.getByRole("button", { name: "Marcar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível marcar a entrevista agora.");
    expect(onFechar).not.toHaveBeenCalled();
  });

  it("cancelar fecha sem marcar, e fechar durante a gravação não fecha", async () => {
    const usuario = userEvent.setup();
    let liberar: () => void = () => undefined;
    const aoSalvar = vi.fn(
      (_dados: DadosDaEntrevista) =>
        new Promise<void>((resolve) => {
          liberar = resolve;
        }),
    );
    const { onFechar } = montar(aoSalvar);

    await usuario.type(screen.getByLabelText("Data e hora"), "2026-12-30T14:00");
    await usuario.click(screen.getByLabelText("Ana Ribeiro"));
    await usuario.click(screen.getByRole("button", { name: "Marcar" }));

    await usuario.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onFechar).not.toHaveBeenCalled();

    liberar();
    await waitFor(() => expect(onFechar).toHaveBeenCalledTimes(1));
  });
});
