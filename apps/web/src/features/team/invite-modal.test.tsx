/**
 * O botão "Convidar pessoa" da tela de equipe abria um callback que o app não
 * passava (#382). Este teste cobre o modal que passou a ser o destino dele.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { invitesApi } from "../../api";
import { InviteModal } from "./invite-modal";

vi.mock("../../api", () => ({
  invitesApi: { create: vi.fn() },
}));

const criar = invitesApi.create as unknown as ReturnType<typeof vi.fn>;

beforeEach(() => {
  criar.mockReset();
});

describe("InviteModal", () => {
  it("gera o convite com a expiração padrão e a nota informada", async () => {
    criar.mockResolvedValue({ code: "INSERTH-2026", status: "active" });
    const aoCriar = vi.fn();
    render(<InviteModal aberto aoFechar={() => undefined} aoCriar={aoCriar} />);

    await userEvent.type(screen.getByLabelText(/Nota/), "Time de produto");
    await userEvent.click(screen.getByRole("button", { name: "Gerar código" }));

    await waitFor(() => expect(criar).toHaveBeenCalled());
    const [expira, nota] = criar.mock.calls[0];
    expect(expira).toBe(48);
    expect(nota).toBe("Time de produto");
    expect(await screen.findByText("INSERTH-2026")).toBeInTheDocument();
    // A troca de conteúdo do modal é anunciada.
    expect(screen.getByRole("status")).toHaveTextContent("Código gerado");
    expect(aoCriar).toHaveBeenCalledWith({ code: "INSERTH-2026", status: "active" });
  });

  it("recusa expiração fora da faixa sem chamar a API", async () => {
    render(<InviteModal aberto aoFechar={() => undefined} />);

    const horas = screen.getByLabelText(/Expira em/);
    await userEvent.clear(horas);
    await userEvent.type(horas, "0");
    await userEvent.click(screen.getByRole("button", { name: "Gerar código" }));

    expect(criar).not.toHaveBeenCalled();
    const mensagem = await screen.findByText(/vai de 1 a 720 horas/);
    expect(mensagem).toBeInTheDocument();
    // O erro mora no campo de horas, não na nota, e o foco vai para ele.
    expect(horas).toHaveAttribute("aria-invalid", "true");
    expect(horas).toHaveFocus();
    expect(horas).toHaveAttribute("aria-describedby", mensagem.id);
    expect(screen.getByLabelText(/Nota/)).not.toHaveAttribute("aria-invalid");
  });

  it("mostra a mensagem da API quando a criação falha", async () => {
    criar.mockRejectedValue(new Error("Código de convite inválido"));
    render(<InviteModal aberto aoFechar={() => undefined} />);

    await userEvent.click(screen.getByRole("button", { name: "Gerar código" }));

    const aviso = await screen.findByText("Código de convite inválido");
    expect(aviso).toBeInTheDocument();
    // Falha da API é aviso do formulário, não erro de campo.
    expect(aviso).toHaveAttribute("role", "alert");
    expect(screen.getByLabelText(/Expira em/)).not.toHaveAttribute("aria-invalid");
  });
});
