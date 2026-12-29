import { describe, expect, it } from "vitest";
import type { Project, Task, TeamMember } from "./api";
import { montarRelatorios, statusDoProjeto } from "./relatorios-dados";

const time: TeamMember[] = [
  { id: "u1", name: "Ana", initials: "AN", role: "Dev", roleBg: "", roleColor: "", dept: "Engenharia", status: "online", avatarGradient: "" },
  { id: "u2", name: "Bia", initials: "BI", role: "Designer", roleBg: "", roleColor: "", dept: "Design", status: "online", avatarGradient: "" },
];

const tarefa = (parcial: Partial<Task>): Task => ({
  id: parcial.id ?? "t",
  title: "Tarefa",
  tag: "dev",
  tagClass: "tag",
  date: "—",
  assigneeInitials: "AN",
  assigneeColor: "#000",
  done: false,
  ...parcial,
});

const projeto = (parcial: Partial<Project>): Project => ({
  id: parcial.id ?? "p",
  name: "Projeto",
  color: "#000",
  progress: 40,
  team: ["u1"],
  deadline: "2027-01-10",
  status: "No prazo",
  statusBg: "",
  statusColor: "",
  ...parcial,
});

// 15/01/2027 é sexta-feira; a semana corrente começa em 11/01.
const HOJE = new Date("2027-01-15T12:00:00Z");

describe("montarRelatorios", () => {
  it("conta só as concluídas do mês corrente", () => {
    const dados = montarRelatorios(
      [
        tarefa({ id: "a", done: true, completedAt: "2027-01-05T10:00:00Z" }),
        tarefa({ id: "b", done: true, completedAt: "2026-12-28T10:00:00Z" }),
        tarefa({ id: "c", done: true, completedAt: "2027-01-12T10:00:00Z" }),
      ],
      time,
      [],
      HOJE,
    );
    expect(dados.concluidasNoMes).toBe(2);
  });

  it("monta doze semanas e a última é a semana corrente", () => {
    const dados = montarRelatorios(
      [
        tarefa({ id: "a", done: true, completedAt: "2027-01-13T10:00:00Z" }),
        tarefa({ id: "b", done: true, completedAt: "2027-01-14T10:00:00Z" }),
        tarefa({ id: "c", done: true, completedAt: "2027-01-01T10:00:00Z" }),
      ],
      time,
      [],
      HOJE,
    );
    expect(dados.semanas).toHaveLength(12);
    expect(dados.semanas[11].rotulo).toBe("S12");
    expect(dados.semanas[11].valor).toBe(2);
  });

  it("agrupa as concluídas pela área de quem concluiu e não inventa área", () => {
    const dados = montarRelatorios(
      [
        tarefa({ id: "a", done: true, completedAt: "2027-01-10T10:00:00Z", assigneeId: "u1" }),
        tarefa({ id: "b", done: true, completedAt: "2027-01-11T10:00:00Z", assigneeId: "u1" }),
        tarefa({ id: "c", done: true, completedAt: "2027-01-12T10:00:00Z", assigneeId: "u2" }),
        tarefa({ id: "d", done: true, completedAt: "2027-01-12T10:00:00Z" }),
      ],
      time,
      [],
      HOJE,
    );
    expect(dados.porArea[0]).toEqual({ area: "Engenharia", valor: 2 });
    expect(dados.porArea.find((a) => a.area === "Design")?.valor).toBe(1);
    expect(dados.porArea.find((a) => a.area === "Sem área")?.valor).toBe(1);
  });

  it("conta situação e atrasadas pelo prazo", () => {
    const dados = montarRelatorios(
      [
        tarefa({ id: "a", status: "in_progress" }),
        tarefa({ id: "b", status: "todo", dueDate: "2027-01-01T10:00:00Z" }),
        tarefa({ id: "c", status: "todo", dueDate: "2027-02-01T10:00:00Z" }),
        tarefa({ id: "d", done: true, completedAt: "2027-01-10T10:00:00Z" }),
      ],
      time,
      [],
      HOJE,
    );
    expect(dados.situacao).toEqual({ concluidas: 1, emAndamento: 1, aFazer: 2, atrasadas: 1 });
  });

  it("projetos: dono pelo primeiro do time e contagem dentro do prazo", () => {
    const dados = montarRelatorios(
      [],
      time,
      [
        projeto({ id: "p1", deadline: "2027-02-01" }),
        projeto({ id: "p2", deadline: "2027-01-01" }),
        projeto({ id: "p3", deadline: "2027-03-01", progress: 100 }),
      ],
      HOJE,
    );
    expect(dados.projetos[0]).toMatchObject({ nome: "Projeto", dono: "Ana", iniciais: "AN" });
    expect(dados.projetosNoPrazo).toEqual({ dentro: 1, total: 3 });
  });

  it("o que não tem fonte volta null, não zero", () => {
    const dados = montarRelatorios([], [], [], HOJE);
    expect(dados.tempoMedioCiclo).toBeNull();
    expect(dados.horasRegistradas).toBeNull();
  });
});

describe("statusDoProjeto", () => {
  it("traduz os rótulos que a API manda hoje, em português", () => {
    expect(statusDoProjeto("No prazo")).toBe("noPrazo");
    expect(statusDoProjeto("Em risco")).toBe("emRisco");
    expect(statusDoProjeto("Atrasado")).toBe("atrasado");
    expect(statusDoProjeto("Em andamento")).toBe("emAndamento");
    expect(statusDoProjeto("Em dia")).toBe("noPrazo");
  });

  it("aceita os códigos em inglês, sem acento e em qualquer caixa", () => {
    expect(statusDoProjeto("on_track")).toBe("noPrazo");
    expect(statusDoProjeto("AT RISK")).toBe("emRisco");
    expect(statusDoProjeto("Overdue")).toBe("atrasado");
    expect(statusDoProjeto("in_progress")).toBe("emAndamento");
  });

  it("estado desconhecido cai em andamento, nunca em erro", () => {
    expect(statusDoProjeto("")).toBe("emAndamento");
    expect(statusDoProjeto("qualquer coisa")).toBe("emAndamento");
  });
});
