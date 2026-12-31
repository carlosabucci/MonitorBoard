import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { modelosDeComunicadoApi } = vi.hoisted(() => ({
  modelosDeComunicadoApi: { listar: vi.fn(), criar: vi.fn(), apagar: vi.fn() },
}));

vi.mock("../../api", () => ({ modelosDeComunicadoApi }));

import { ModelosDeComunicado } from "./modelos-de-comunicado";

/**
 * Modelos de comunicado (#1083).
 *
 * O item do menu deixou de ser enfeite: abre a lista, cria, apaga e copia o
 * texto. O que a tela não pode fazer é tratar modelo como comunicado — por isso
 * apagar avisa que os comunicados publicados ficam como estão.
 */
const modelo = {
  id: "tmpl-001",
  title: "Manutenção programada",
  body: "Na sexta o sistema fica fora do ar.",
  tag: "Sistema",
  tagBg: "#e6f4ff",
  tagColor: "#0b62d6",
  channel: "plataforma",
  audience: "empresa",
  createdById: "u-001",
  createdAt: "2026-11-12T10:00:00.000Z",
  updatedAt: "2026-11-12T10:00:00.000Z",
};

beforeEach(() => {
  modelosDeComunicadoApi.listar.mockResolvedValue([modelo]);
  modelosDeComunicadoApi.apagar.mockResolvedValue({ message: "Modelo apagado" });
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: vi.fn(async () => undefined) } });
});

describe("Modelos de comunicado", () => {
  it("abre com a lista da API", async () => {
    render(<ModelosDeComunicado aberto onFechar={() => undefined} />);

    expect(await screen.findByText("Manutenção programada")).toBeInTheDocument();
    expect(screen.getByText("Sistema")).toBeInTheDocument();
    expect(screen.getByText("Na sexta o sistema fica fora do ar.")).toBeInTheDocument();
  });

  it("cria um modelo com título e texto e vê na lista", async () => {
    const usuario = userEvent.setup();
    modelosDeComunicadoApi.criar.mockResolvedValue({ ...modelo, id: "tmpl-003", title: "Boas-vindas", body: "Bem-vindo ao time." });
    render(<ModelosDeComunicado aberto onFechar={() => undefined} />);

    await usuario.click(screen.getByRole("button", { name: "Novo modelo" }));
    await usuario.type(screen.getByLabelText("Título"), "Boas-vindas");
    await usuario.type(screen.getByLabelText("Texto"), "Bem-vindo ao time.");
    await usuario.click(screen.getByRole("button", { name: "Salvar modelo" }));

    await waitFor(() =>
      expect(modelosDeComunicadoApi.criar).toHaveBeenCalledWith({ title: "Boas-vindas", body: "Bem-vindo ao time." }),
    );
    expect(await screen.findByText("Boas-vindas")).toBeInTheDocument();
  });

  it("sem título e texto não chama a API e avisa", async () => {
    const usuario = userEvent.setup();
    render(<ModelosDeComunicado aberto onFechar={() => undefined} />);

    await usuario.click(screen.getByRole("button", { name: "Novo modelo" }));
    await usuario.click(screen.getByRole("button", { name: "Salvar modelo" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Título e texto são obrigatórios.");
    expect(modelosDeComunicadoApi.criar).not.toHaveBeenCalled();
  });

  it("um clique em apagar não apaga: pede confirmação", async () => {
    const usuario = userEvent.setup();
    render(<ModelosDeComunicado aberto onFechar={() => undefined} />);

    await usuario.click(await screen.findByRole("button", { name: "Apagar modelo" }));

    // O aviso dos comunicados é a própria pergunta da confirmação.
    expect(screen.getByText(/ficam como estão/)).toBeInTheDocument();
    expect(modelosDeComunicadoApi.apagar).not.toHaveBeenCalled();
    expect(screen.getByText("Manutenção programada")).toBeInTheDocument();
  });

  it("cancelar a confirmação deixa o modelo onde está", async () => {
    const usuario = userEvent.setup();
    render(<ModelosDeComunicado aberto onFechar={() => undefined} />);

    await usuario.click(await screen.findByRole("button", { name: "Apagar modelo" }));
    await usuario.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(modelosDeComunicadoApi.apagar).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Apagar mesmo" })).not.toBeInTheDocument();
  });

  it("confirmado, apaga e diz que os comunicados ficam", async () => {
    const usuario = userEvent.setup();
    render(<ModelosDeComunicado aberto onFechar={() => undefined} />);

    await usuario.click(await screen.findByRole("button", { name: "Apagar modelo" }));
    await usuario.click(screen.getByRole("button", { name: "Apagar mesmo" }));

    await waitFor(() => expect(modelosDeComunicadoApi.apagar).toHaveBeenCalledWith("tmpl-001"));
    expect(screen.queryByText("Manutenção programada")).not.toBeInTheDocument();
    expect(await screen.findByRole("status")).toHaveTextContent("ficam como estão");
  });

  it("copiar põe o texto do modelo na área de transferência", async () => {
    const usuario = userEvent.setup();
    const escrever = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: escrever } });
    render(<ModelosDeComunicado aberto onFechar={() => undefined} />);

    await usuario.click(await screen.findByRole("button", { name: "Copiar texto" }));

    expect(escrever).toHaveBeenCalledWith(modelo.body);
    expect(await screen.findByRole("status")).toHaveTextContent("copiado");
  });
});
