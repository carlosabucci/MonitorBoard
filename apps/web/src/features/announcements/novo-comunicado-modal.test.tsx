import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { criarComunicado, modelosDeComunicadoApi } = vi.hoisted(() => ({
  criarComunicado: vi.fn(),
  modelosDeComunicadoApi: { listar: vi.fn(), criar: vi.fn(), apagar: vi.fn() },
}));

vi.mock("../../api", () => ({ criarComunicado, modelosDeComunicadoApi }));

import { NovoComunicadoModal } from "./novo-comunicado-modal";

/**
 * O formulário de comunicado (#1083).
 *
 * A regra é o contrato do `POST /announcements`: título e corpo obrigatórios, e
 * só os campos que a API aceita — canal e público não existem aqui porque não
 * existem lá. Modelo escolhido viaja como `templateId`, e o texto digitado é
 * quem manda.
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
  criarComunicado.mockResolvedValue({ id: "a-006" });
  modelosDeComunicadoApi.listar.mockResolvedValue([modelo]);
});

describe("Novo comunicado", () => {
  it("sem título e texto não chama a API e avisa", async () => {
    const usuario = userEvent.setup();
    render(<NovoComunicadoModal aberto onFechar={() => undefined} />);

    await usuario.click(screen.getByRole("button", { name: "Publicar comunicado" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Título e texto são obrigatórios.");
    expect(criarComunicado).not.toHaveBeenCalled();
  });

  it("manda só os campos que a API aceita, com a etiqueta escolhida", async () => {
    const usuario = userEvent.setup();
    const aoCriar = vi.fn();
    render(<NovoComunicadoModal aberto onFechar={() => undefined} aoCriar={aoCriar} />);

    await usuario.type(screen.getByLabelText("Título"), "  Recesso  ");
    await usuario.type(screen.getByLabelText("Texto"), " O escritório fecha. ");
    await usuario.selectOptions(screen.getByLabelText("Etiqueta"), "Pessoas");
    await usuario.click(screen.getByRole("checkbox"));
    await usuario.click(screen.getByRole("button", { name: "Publicar comunicado" }));

    await waitFor(() =>
      expect(criarComunicado).toHaveBeenCalledWith({
        title: "Recesso",
        body: "O escritório fecha.",
        tag: "Pessoas",
        tagBg: "#e7f8ef",
        tagColor: "#0a7d4f",
        pinned: true,
      }),
    );
    // Criou: a lista recarrega e o formulário fecha.
    expect(aoCriar).toHaveBeenCalledTimes(1);
  });

  it("escolher modelo preenche título, texto e etiqueta na tela", async () => {
    const usuario = userEvent.setup();
    render(<NovoComunicadoModal aberto onFechar={() => undefined} />);

    await usuario.selectOptions(await screen.findByLabelText("Começar de um modelo"), "tmpl-001");

    // A pessoa vê o texto do modelo e pode editar antes de publicar.
    expect(screen.getByLabelText("Título")).toHaveValue("Manutenção programada");
    expect(screen.getByLabelText("Texto")).toHaveValue("Na sexta o sistema fica fora do ar.");
    expect(screen.getByLabelText("Etiqueta")).toHaveValue("Sistema");
  });

  it("com modelo escolhido, o templateId vai junto e o texto digitado manda", async () => {
    const usuario = userEvent.setup();
    render(<NovoComunicadoModal aberto onFechar={() => undefined} />);

    await usuario.selectOptions(await screen.findByLabelText("Começar de um modelo"), "tmpl-001");
    await usuario.clear(screen.getByLabelText("Título"));
    await usuario.type(screen.getByLabelText("Título"), "Manutenção de sexta");
    await usuario.click(screen.getByRole("button", { name: "Publicar comunicado" }));

    await waitFor(() =>
      expect(criarComunicado).toHaveBeenCalledWith(expect.objectContaining({ templateId: "tmpl-001", title: "Manutenção de sexta" })),
    );
  });

  it("falha da API não fecha o formulário e avisa", async () => {
    const usuario = userEvent.setup();
    const onFechar = vi.fn();
    criarComunicado.mockRejectedValueOnce(new Error("500"));
    render(<NovoComunicadoModal aberto onFechar={onFechar} />);

    await usuario.type(screen.getByLabelText("Título"), "Aviso");
    await usuario.type(screen.getByLabelText("Texto"), "Texto");
    await usuario.click(screen.getByRole("button", { name: "Publicar comunicado" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível publicar agora.");
    expect(onFechar).not.toHaveBeenCalled();
  });
});
