/**
 * O calendário mostrava "Dezembro" sem ano e não tinha como andar de mês: a
 * referência tem setas na barra e o ano no cabeçalho. Este teste prende as duas
 * coisas.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Calendario, type EventoCalendario } from "./Calendario";

const eventos: EventoCalendario[] = [
  { id: "e1", titulo: "Revisão do plano", data: "2026-12-30", hora: "10:00", tipo: "reuniao" },
];

describe("Calendario — cabeçalho e navegação", () => {
  it("mostra mês com ano e a contagem de eventos", () => {
    render(<Calendario mes="2026-12" eventos={eventos} hoje="2026-12-29" />);

    expect(screen.getByRole("heading", { name: "Calendário" })).toBeInTheDocument();
    expect(screen.getAllByText("Dezembro 2026 · 1 eventos").length).toBeGreaterThan(0);
  });

  it("as setas da barra andam de mês", async () => {
    render(<Calendario mes="2026-12" eventos={eventos} hoje="2026-12-29" />);

    await userEvent.click(screen.getByRole("button", { name: "Próximo mês" }));
    expect(screen.getAllByText(/Janeiro 2027/).length).toBeGreaterThan(0);

    await userEvent.click(screen.getByRole("button", { name: "Mês anterior" }));
    await userEvent.click(screen.getByRole("button", { name: "Mês anterior" }));
    expect(screen.getAllByText(/Novembro 2026/).length).toBeGreaterThan(0);
  });
});
