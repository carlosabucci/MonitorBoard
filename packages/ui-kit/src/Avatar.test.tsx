import { fireEvent, render, screen } from "@testing-library/react";
import axe from "axe-core";
import { describe, expect, it } from "vitest";
import { Avatar, AvatarGroup, iniciaisDe } from "./Avatar";

describe("iniciaisDe", () => {
  it("usa a primeira e a última palavra", () => {
    expect(iniciaisDe("Ana Ribeiro")).toBe("AR");
    expect(iniciaisDe("Bruno de Souza Salles")).toBe("BS");
    expect(iniciaisDe("Carla")).toBe("C");
    expect(iniciaisDe("  ")).toBe("");
  });
});

describe("Avatar", () => {
  it("sem foto, mostra iniciais com o nome como rótulo", () => {
    render(<Avatar name="Ana Ribeiro" />);
    expect(screen.getByRole("img", { name: "Ana Ribeiro" })).toHaveTextContent("AR");
  });

  it("aceita iniciais prontas da API", () => {
    render(<Avatar name="Ana Ribeiro" initials="AN" />);
    expect(screen.getByRole("img", { name: "Ana Ribeiro" })).toHaveTextContent("AN");
  });

  it("com foto, a imagem leva o nome no alt", () => {
    render(<Avatar name="Ana Ribeiro" src="https://exemplo.test/ana.jpg" />);
    expect(screen.getByRole("img", { name: "Ana Ribeiro" }).tagName).toBe("IMG");
  });

  it("erro na imagem cai para as iniciais em vez de quadrado quebrado", () => {
    render(<Avatar name="Ana Ribeiro" src="https://exemplo.test/quebrada.jpg" />);
    const foto = screen.getByRole("img", { name: "Ana Ribeiro" });
    fireEvent.error(foto);
    expect(screen.getByRole("img", { name: "Ana Ribeiro" })).toHaveTextContent("AR");
  });

  it("o status entra no nome acessível, não só na cor da bolinha", () => {
    render(<Avatar name="Ana Ribeiro" status="online" />);
    expect(screen.getByRole("img", { name: "Ana Ribeiro — online" })).toBeInTheDocument();
  });

  it("o status não muda o tamanho do avatar", () => {
    const { container } = render(<Avatar name="Ana Ribeiro" size="sm" status="away" />);
    expect(container.querySelector(".mb-avatar")?.className).toContain("mb-avatar--sm");
  });

  it("sem violação séria de acessibilidade", async () => {
    const { container } = render(
      <div className="mb-ui">
        <Avatar name="Ana Ribeiro" status="online" />
        <Avatar name="Bruno Salles" src="https://exemplo.test/b.jpg" />
        <AvatarGroup nomes={["Ana Ribeiro", "Bruno Salles", "Carla Nunes", "Diego Matos"]} />
      </div>,
    );
    const resultado = await axe.run(container);
    const serias = resultado.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serias, serias.map((v) => v.id).join(", ")).toHaveLength(0);
  });
});

describe("AvatarGroup", () => {
  it("mostra até o máximo e conta o resto", () => {
    render(<AvatarGroup nomes={["Ana", "Bruno", "Carla", "Diego", "Elisa"]} max={3} />);
    expect(screen.getAllByRole("img")).toHaveLength(3);
    expect(screen.getByText("+2")).toBeInTheDocument();
  });

  it("o grupo diz quantas pessoas são", () => {
    render(<AvatarGroup nomes={["Ana", "Bruno", "Carla", "Diego"]} max={2} />);
    expect(screen.getByRole("group", { name: "4 pessoas, 2 mostradas" })).toBeInTheDocument();
  });
});
