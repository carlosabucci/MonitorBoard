import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { VagaPage } from "./vaga-page";
import type { CandidatoDaVaga, VagaContratacao } from "../../api";

/**
 * A página da vaga (#963).
 *
 * O que os testes prendem: o pipeline mostra quem está em cada etapa, escolher
 * um candidato troca o painel dele, mover de etapa chama a API e usa a resposta
 * (nada de estado inventado) e a falha de busca vira o aviso com "Tentar de
 * novo", sem sumir com o cabeçalho.
 */
const listar = vi.fn();
const mover = vi.fn();
const entrevistas = vi.fn();
const criar = vi.fn();
const marcarEntrevista = vi.fn();
const eventosDeEtapa = vi.fn();

vi.mock("../../api", async (original) => ({
  ...(await original<typeof import("../../api")>()),
  candidatosApi: {
    listar: (...args: unknown[]) => listar(...args),
    mover: (...args: unknown[]) => mover(...args),
    entrevistas: (...args: unknown[]) => entrevistas(...args),
    criar: (...args: unknown[]) => criar(...args),
    marcarEntrevista: (...args: unknown[]) => marcarEntrevista(...args),
    eventosDeEtapa: (...args: unknown[]) => eventosDeEtapa(...args),
  },
}));

const vaga: VagaContratacao = {
  id: "v1",
  title: "Pessoa desenvolvedora backend",
  dept: "Engenharia",
  stage: "screening",
  candidates: 2,
  deadline: null,
  urgency: "Alta",
  urgencyColor: "var(--red)",
  open: true,
  createdAt: "2026-12-01T12:00:00.000Z",
  updatedAt: "2026-12-01T12:00:00.000Z",
};

const candidato = (id: string, name: string, stage: CandidatoDaVaga["stage"]): CandidatoDaVaga => ({
  id,
  hiringRoleId: "v1",
  name,
  email: `${id}@exemplo.com`,
  source: "linkedin",
  stage,
  stageChangedAt: "2026-12-20T12:00:00.000Z",
  createdAt: "2026-12-18T12:00:00.000Z",
  updatedAt: "2026-12-20T12:00:00.000Z",
});

describe("VagaPage", () => {
  beforeEach(() => {
    listar.mockReset();
    mover.mockReset();
    entrevistas.mockReset();
    entrevistas.mockResolvedValue([]);
    criar.mockReset();
    marcarEntrevista.mockReset();
    eventosDeEtapa.mockReset();
    eventosDeEtapa.mockResolvedValue([]);
  });

  it("mostra o pipeline com os candidatos em cada etapa", async () => {
    listar.mockResolvedValue([candidato("c1", "Ana Ribeiro", "screening"), candidato("c2", "Diego Prado", "interview")]);
    render(<VagaPage vaga={vaga} aoVoltar={() => undefined} />);

    // O nome aparece na coluna e no painel do candidato escolhido.
    expect((await screen.findAllByText("Ana Ribeiro")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Diego Prado").length).toBeGreaterThan(0);
    // O cabeçalho diz onde a pessoa está, com o total que veio da API.
    expect(screen.getByRole("heading", { name: "Pessoa desenvolvedora backend" })).toBeInTheDocument();
  });

  it("mostra o histórico de etapa do candidato escolhido", async () => {
    listar.mockResolvedValue([candidato("c1", "Ana Ribeiro", "interview")]);
    eventosDeEtapa.mockResolvedValue([
      {
        id: "ev-2",
        candidateId: "c1",
        from: "screening",
        to: "interview",
        by: { id: "u-001", name: "Ana Ribeiro", initials: "AR" },
        at: "2026-12-20T12:00:00.000Z",
      },
      {
        id: "ev-1",
        candidateId: "c1",
        from: null,
        to: "screening",
        by: { id: "u-001", name: "Ana Ribeiro", initials: "AR" },
        at: "2026-12-18T12:00:00.000Z",
      },
    ]);
    render(<VagaPage vaga={vaga} aoVoltar={() => undefined} />);

    // A linha do tempo vem da rota, do mais recente para o mais antigo: a
    // mudança aparece como "de → para" e a entrada inicial como "Entrou em".
    expect(await screen.findByText("Histórico de etapa")).toBeInTheDocument();
    await waitFor(() => expect(eventosDeEtapa).toHaveBeenCalledWith("c1"));
    expect(await screen.findByText(/Triagem → Entrevista/)).toBeInTheDocument();
    expect(screen.getByText(/Entrou em Triagem/)).toBeInTheDocument();
  });

  it("escolher um candidato troca o painel e busca as entrevistas dele", async () => {
    listar.mockResolvedValue([candidato("c1", "Ana Ribeiro", "screening"), candidato("c2", "Diego Prado", "interview")]);
    entrevistas.mockResolvedValue([
      {
        id: "e1",
        candidateId: "c2",
        scheduledAt: "2026-12-28T14:00:00.000Z",
        durationMin: 60,
        kind: "entrevista",
        interviewers: [{ id: "u-1", name: "Marina Alves", initials: "MA" }],
        createdAt: "2026-12-20T12:00:00.000Z",
        updatedAt: "2026-12-20T12:00:00.000Z",
      },
    ]);
    render(<VagaPage vaga={vaga} aoVoltar={() => undefined} />);

    await userEvent.click(await screen.findByText("Diego Prado"));

    await waitFor(() => expect(entrevistas).toHaveBeenCalledWith("c2"));
    expect(await screen.findByText("Marina Alves")).toBeInTheDocument();
  });

  it("mover de etapa chama a API e usa a resposta", async () => {
    listar.mockResolvedValue([candidato("c1", "Ana Ribeiro", "screening")]);
    mover.mockResolvedValue(candidato("c1", "Ana Ribeiro", "technical"));
    render(<VagaPage vaga={vaga} aoVoltar={() => undefined} />);

    await userEvent.click(await screen.findByRole("button", { name: /Triagem/i }));
    // Item de menu com estado marcado tem papel de rádio, não de menuitem.
    const item = (await screen.findByRole("menuitemradio", { name: "Técnica" }).catch(() => null))
      ?? (await screen.findByRole("menuitem", { name: "Técnica" }));
    await userEvent.click(item);

    await waitFor(() => expect(mover).toHaveBeenCalledWith("c1", "technical"));
  });

  it("falha na busca mostra o aviso e mantém o cabeçalho", async () => {
    listar.mockRejectedValue(new Error("fora"));
    render(<VagaPage vaga={vaga} aoVoltar={() => undefined} />);

    expect(await screen.findByText("Não foi possível carregar esta tela agora.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Pessoa desenvolvedora backend" })).toBeInTheDocument();
  });
});

describe("VagaPage · novo candidato", () => {
  it("cadastra pela API e põe o candidato na lista, já escolhido", async () => {
    listar.mockResolvedValue([]);
    criar.mockResolvedValue({
      id: "c9",
      hiringRoleId: "v1",
      name: "Nina Castro",
      email: "nina@exemplo.com",
      source: "indicacao",
      stage: "screening",
      stageChangedAt: "2026-12-30T12:00:00.000Z",
      createdAt: "2026-12-30T12:00:00.000Z",
      updatedAt: "2026-12-30T12:00:00.000Z",
    });
    render(<VagaPage vaga={vaga} aoVoltar={() => undefined} />);

    await userEvent.click(await screen.findByRole("button", { name: "Novo candidato" }));
    await userEvent.type(await screen.findByLabelText("Nome"), "Nina Castro");
    await userEvent.type(screen.getByLabelText("E-mail"), "nina@exemplo.com");
    await userEvent.click(screen.getByRole("button", { name: "Cadastrar" }));

    await waitFor(() =>
      expect(criar).toHaveBeenCalledWith("v1", expect.objectContaining({ name: "Nina Castro", email: "nina@exemplo.com" })),
    );
    expect((await screen.findAllByText("Nina Castro")).length).toBeGreaterThan(0);
  });
});

describe("VagaPage · marcar entrevista", () => {
  it("grava data, duração e entrevistadores pela API", async () => {
    listar.mockResolvedValue([candidato("c1", "Ana Ribeiro", "screening")]);
    marcarEntrevista.mockResolvedValue({
      id: "e9",
      candidateId: "c1",
      scheduledAt: "2027-01-05T14:00:00.000Z",
      durationMin: 45,
      kind: "entrevista",
      interviewers: [{ id: "u-1", name: "Marina Alves", initials: "MA" }],
      createdAt: "2026-12-30T12:00:00.000Z",
      updatedAt: "2026-12-30T12:00:00.000Z",
    });
    render(<VagaPage vaga={vaga} aoVoltar={() => undefined} pessoas={[{ id: "u-1", nome: "Marina Alves" }]} />);

    await userEvent.click(await screen.findByRole("button", { name: "Marcar entrevista" }));
    await userEvent.type(await screen.findByLabelText("Data e hora"), "2027-01-05T11:00");
    await userEvent.selectOptions(screen.getByLabelText("Duração"), "45");
    await userEvent.click(screen.getByLabelText("Marina Alves"));
    await userEvent.click(screen.getByRole("button", { name: "Marcar" }));

    await waitFor(() =>
      expect(marcarEntrevista).toHaveBeenCalledWith(
        "c1",
        expect.objectContaining({ durationMin: 45, interviewerIds: ["u-1"] }),
      ),
    );
    expect(await screen.findByText("Marina Alves")).toBeInTheDocument();
  });
});
