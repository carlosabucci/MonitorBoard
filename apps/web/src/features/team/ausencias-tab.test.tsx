import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Ausencia, SaldoDeAusencias } from "../../api";
import { AusenciasTab } from "./ausencias-tab";

const { ausenciasApi } = vi.hoisted(() => ({
  ausenciasApi: {
    listar: vi.fn(),
    saldo: vi.fn(),
    decidir: vi.fn(),
    cancelar: vi.fn(),
    pedir: vi.fn(),
    foraHoje: vi.fn(),
    regras: vi.fn(),
    salvarRegras: vi.fn(),
  },
}));

vi.mock("../../api", () => ({ ausenciasApi }));

/**
 * A aba Ausências da Equipe (#957).
 *
 * O que importa aqui é o recorte de permissão e o que a API esconde: pedido de
 * outra pessoa só ganha botão de decidir para quem gerencia, e ausência médica
 * sem tipo aparece como "Indisponível" — a tela nunca inventa o tipo que a API
 * não mandou.
 */
const pendente: Ausencia = {
  id: "ab-001",
  userId: "u-002",
  kind: "ferias",
  startDate: "2027-01-12",
  endDate: "2027-01-26",
  days: 11,
  status: "solicitado",
  note: null,
  approvedById: null,
  approvedAt: null,
  createdAt: "2026-12-18T14:02:00.000Z",
  updatedAt: "2026-12-18T14:02:00.000Z",
};

const saldo: SaldoDeAusencias = { accruedDays: 30, takenDays: 11, pendingDays: 11, availableDays: 19 };

const membros = [
  { id: "u-001", nome: "Ana Ribeiro" },
  { id: "u-002", nome: "Rafael Nunes" },
];

beforeEach(() => {
  ausenciasApi.listar.mockResolvedValue([pendente]);
  ausenciasApi.saldo.mockResolvedValue(saldo);
});

describe("Aba Ausências", () => {
  it("mostra o saldo e o pedido pendente de outra pessoa", async () => {
    render(<AusenciasTab membros={membros} podeGerir euId="u-001" />);

    expect(await screen.findByText("Rafael Nunes")).toBeInTheDocument();
    expect(screen.getByText("19")).toBeInTheDocument();
    expect(screen.getByText("12/01/2027 – 26/01/2027")).toBeInTheDocument();
    expect(screen.getByText("Solicitado")).toBeInTheDocument();
  });

  it("ausência médica sem tipo aparece como Indisponível", async () => {
    ausenciasApi.listar.mockResolvedValue([{ ...pendente, kind: null, status: "aprovado" }]);
    render(<AusenciasTab membros={membros} podeGerir euId="u-001" />);

    expect(await screen.findByText("Indisponível")).toBeInTheDocument();
  });

  it("quem gerencia aprova o pedido de outra pessoa", async () => {
    const usuario = userEvent.setup();
    ausenciasApi.decidir.mockResolvedValue({ ...pendente, status: "aprovado" });
    render(<AusenciasTab membros={membros} podeGerir euId="u-001" />);

    await usuario.click(await screen.findByRole("button", { name: "Aprovar" }));

    await waitFor(() => expect(ausenciasApi.decidir).toHaveBeenCalledWith("ab-001", "aprovado"));
    expect(await screen.findByText("Aprovado")).toBeInTheDocument();
  });

  it("ninguém decide o próprio pedido: o botão é o de cancelar", async () => {
    ausenciasApi.listar.mockResolvedValue([{ ...pendente, userId: "u-001" }]);
    render(<AusenciasTab membros={membros} podeGerir euId="u-001" />);

    expect(await screen.findByRole("button", { name: "Cancelar pedido" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Aprovar" })).not.toBeInTheDocument();
  });

  it("sem permissão de gestão não aparece botão de decisão", async () => {
    render(<AusenciasTab membros={membros} euId="u-001" />);

    // Sem a coluna Pessoa (só quem gerencia vê), o período é o que identifica o pedido.
    expect(await screen.findByText("12/01/2027 – 26/01/2027")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Aprovar" })).not.toBeInTheDocument();
  });

  it("o pedido vai para a API com as datas escolhidas, e a sobreposição vira aviso", async () => {
    const usuario = userEvent.setup();
    ausenciasApi.pedir.mockResolvedValue({ ...pendente, id: "ab-009", userId: "u-001", overlaps: [pendente] });
    render(<AusenciasTab membros={membros} euId="u-001" />);

    await usuario.click(await screen.findByRole("button", { name: "Pedir ausência" }));
    await usuario.selectOptions(screen.getByLabelText("Tipo"), "folga");
    await usuario.type(screen.getByLabelText("Primeiro dia"), "2027-02-01");
    await usuario.type(screen.getByLabelText("Último dia"), "2027-02-03");
    await usuario.click(screen.getByRole("button", { name: "Enviar pedido" }));

    await waitFor(() =>
      expect(ausenciasApi.pedir).toHaveBeenCalledWith({ kind: "folga", startDate: "2027-02-01", endDate: "2027-02-03" }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent("1 pedido");
  });
});
