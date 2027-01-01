import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Checkbox, Radio } from "./Escolha";

describe("Checkbox e Radio", () => {
  it("a caixa liga e desliga e avisa quem a usa", async () => {
    const mudar = vi.fn();
    render(<Checkbox rotulo="Convidar por e-mail" marcado={false} aoMudar={mudar} />);

    await userEvent.click(screen.getByRole("checkbox", { name: "Convidar por e-mail" }));
    expect(mudar).toHaveBeenCalledWith(true);
  });

  it("a opção única se anuncia como radio e aceita descrição", () => {
    render(<Radio rotulo="Pular" descricao="Quem já existe fica como está" marcado aoMudar={() => undefined} name="duplicata" />);

    const opcao = screen.getByRole("radio", { name: /Pular/ });
    expect(opcao).toBeChecked();
    expect(opcao).toHaveAccessibleDescription("Quem já existe fica como está");
  });

  it("desabilitado não chama quem escuta", async () => {
    const mudar = vi.fn();
    render(<Checkbox rotulo="Convidar" marcado={false} aoMudar={mudar} desabilitado />);

    await userEvent.click(screen.getByRole("checkbox", { name: "Convidar" }));
    expect(mudar).not.toHaveBeenCalled();
  });

  /**
   * Sem `name`, cada opção é um grupo de um: as setas não navegam entre elas e
   * o leitor de tela anuncia cada radio como se fosse independente. O tipo
   * agora exige o nome; este teste prende o que ele produz no DOM.
   */
  it("duas opções com o mesmo nome formam um grupo só", () => {
    render(
      <>
        <Radio name="duplicata" rotulo="Pular" marcado={false} aoMudar={() => undefined} />
        <Radio name="duplicata" rotulo="Atualizar" marcado aoMudar={() => undefined} />
      </>,
    );

    const [pular, atualizar] = screen.getAllByRole("radio");
    expect(pular).toHaveAttribute("name", "duplicata");
    expect(atualizar).toHaveAttribute("name", "duplicata");
    expect(atualizar).toBeChecked();
  });
});
