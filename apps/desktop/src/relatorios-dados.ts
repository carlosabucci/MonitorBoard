import type { Project, Task, TeamMember } from "./api";

/**
 * Dados reais da tela de Relatórios, montados a partir do que existe hoje.
 *
 * A referência é `docs/design/mockups/reports.html`. Ela mostra quatro números,
 * doze semanas, um recorte por área e uma tabela de projetos. Desses:
 *
 * - **sai de tabela existente**: concluídas no mês, semanas, por área, projetos;
 * - **não tem fonte no banco**: tempo médio de ciclo (o `Task` não guarda a data
 *   de criação) e horas registradas (não existe tabela de apontamento). Esses
 *   dois voltam `null` e a tela mostra "—" com "indisponível" — número nenhum é
 *   inventado aqui.
 */

export type DadoOuIndisponivel = number | null;

export type SemanaRelatorio = { rotulo: string; valor: number; anterior: number };

export type AreaRelatorio = { area: string; valor: number };

/** O estado do projeto em código, não no texto: o texto é da tradução. */
export type StatusProjetoRelatorio = "noPrazo" | "emRisco" | "atrasado" | "emAndamento";

/**
 * Traduz o `status` do projeto (que o banco guarda como texto) para o código.
 *
 * A API devolve rótulo livre, em português hoje. Comparar com o rótulo faria a
 * tela quebrar em inglês e espanhol, e o tom do selo saía de regex na palavra:
 * por isso o casamento é por palavra-chave, nos dois idiomas.
 */
export function statusDoProjeto(bruto: string): StatusProjetoRelatorio {
  const texto = bruto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

  if (texto.includes("risco") || texto.includes("risk")) return "emRisco";
  if (texto.includes("atras") || texto.includes("late") || texto.includes("overdue")) return "atrasado";
  if (texto.includes("prazo") || texto.includes("track") || texto.includes("dia")) return "noPrazo";
  return "emAndamento";
}

export type ProjetoRelatorio = {
  id: string;
  nome: string;
  dono: string;
  iniciais: string;
  progresso: number;
  prazo: string;
  status: StatusProjetoRelatorio;
};

export type DadosRelatorios = {
  /** Quantas tarefas passaram para concluída desde o dia 1º do mês corrente. */
  concluidasNoMes: number;
  /** Semanas do trimestre, da mais antiga para a mais recente. */
  semanas: SemanaRelatorio[];
  /** Tarefas concluídas por área (departamento de quem concluiu). */
  porArea: AreaRelatorio[];
  /** Totais do trimestre por situação. */
  situacao: { concluidas: number; emAndamento: number; aFazer: number; atrasadas: number };
  /** Projetos com o dono e o prazo, como na tabela da referência. */
  projetos: ProjetoRelatorio[];
  /** Sem fonte no banco: a tela mostra "—". */
  tempoMedioCiclo: DadoOuIndisponivel;
  horasRegistradas: DadoOuIndisponivel;
  /** Projetos dentro do prazo / total de projetos. */
  projetosNoPrazo: { dentro: number; total: number };
};

const SEMANAS_POR_TRIMESTRE = 12;

/** Segunda-feira da semana ISO que contém a data. */
function inicioDaSemana(data: Date): Date {
  const d = new Date(Date.UTC(data.getUTCFullYear(), data.getUTCMonth(), data.getUTCDate()));
  const dia = d.getUTCDay(); // 0 = domingo
  const volta = dia === 0 ? 6 : dia - 1;
  d.setUTCDate(d.getUTCDate() - volta);
  return d;
}

function somarSemanas(data: Date, semanas: number): Date {
  const d = new Date(data);
  d.setUTCDate(d.getUTCDate() + semanas * 7);
  return d;
}

function concluidaEm(tarefa: Task): Date | null {
  if (!tarefa.done && tarefa.status !== "done") return null;
  const bruto = tarefa.completedAt ?? tarefa.dueDate ?? null;
  if (!bruto) return null;
  const data = new Date(bruto);
  return Number.isNaN(data.getTime()) ? null : data;
}

function estaAtrasada(tarefa: Task, hoje: Date): boolean {
  if (tarefa.done || tarefa.status === "done" || tarefa.status === "cancelled") return false;
  if (!tarefa.dueDate) return false;
  const prazo = new Date(tarefa.dueDate);
  return !Number.isNaN(prazo.getTime()) && prazo < hoje;
}

export function montarRelatorios(
  tasks: Task[],
  team: TeamMember[],
  projects: Project[],
  hoje: Date = new Date(),
): DadosRelatorios {
  const inicioDoMes = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), 1));

  const concluidasNoMes = tasks.filter((t) => {
    const quando = concluidaEm(t);
    return quando !== null && quando >= inicioDoMes;
  }).length;

  // Doze semanas: a última é a semana corrente.
  const semanaAtual = inicioDaSemana(hoje);
  const semanas: SemanaRelatorio[] = [];
  for (let i = SEMANAS_POR_TRIMESTRE - 1; i >= 0; i--) {
    const inicio = somarSemanas(semanaAtual, -i);
    const fim = somarSemanas(inicio, 1);
    const anteriorInicio = somarSemanas(inicio, -1);
    const contar = (de: Date, ate: Date) =>
      tasks.filter((t) => {
        const quando = concluidaEm(t);
        return quando !== null && quando >= de && quando < ate;
      }).length;
    semanas.push({
      rotulo: `S${SEMANAS_POR_TRIMESTRE - i}`,
      valor: contar(inicio, fim),
      anterior: contar(anteriorInicio, inicio),
    });
  }

  // Área = departamento de quem concluiu. Tarefa sem responsável conhecido não
  // entra em área nenhuma: melhor faltar do que inventar dono.
  const deptoPorPessoa = new Map(team.map((m) => [m.id, m.dept]));
  const porAreaMapa = new Map<string, number>();
  for (const tarefa of tasks) {
    if (concluidaEm(tarefa) === null) continue;
    const dono = tarefa.assigneeId ?? tarefa.assignees?.[0]?.id ?? null;
    const area = (dono && deptoPorPessoa.get(dono)) || "Sem área";
    porAreaMapa.set(area, (porAreaMapa.get(area) ?? 0) + 1);
  }
  const porArea = [...porAreaMapa.entries()]
    .map(([area, valor]) => ({ area, valor }))
    .sort((a, b) => b.valor - a.valor);

  const situacao = {
    concluidas: tasks.filter((t) => concluidaEm(t) !== null).length,
    emAndamento: tasks.filter((t) => t.status === "in_progress" || t.status === "review").length,
    aFazer: tasks.filter((t) => t.status === "todo").length,
    atrasadas: tasks.filter((t) => estaAtrasada(t, hoje)).length,
  };

  const nomePorPessoa = new Map(team.map((m) => [m.id, m]));
  const projetos: ProjetoRelatorio[] = projects.map((p) => {
    const donoId = p.team?.[0];
    const dono = donoId ? nomePorPessoa.get(donoId) : undefined;
    return {
      id: p.id,
      nome: p.name,
      dono: dono?.name ?? "—",
      iniciais: dono?.initials ?? "—",
      progresso: p.progress,
      prazo: p.deadline,
      status: statusDoProjeto(p.status),
    };
  });

  const dentro = projects.filter((p) => {
    const prazo = new Date(p.deadline);
    return !Number.isNaN(prazo.getTime()) && prazo >= hoje && p.progress < 100;
  }).length;

  return {
    concluidasNoMes,
    semanas,
    porArea,
    situacao,
    projetos,
    tempoMedioCiclo: null,
    horasRegistradas: null,
    projetosNoPrazo: { dentro, total: projects.length },
  };
}
