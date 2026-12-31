import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.module';
import { z } from 'zod';
import { parseInput } from '../../shared/pipes/zod-validation.pipe';

const CreateProjectSchema = z.object({
  name:        z.string().min(1).max(200),
  description: z.string().optional(),
  color:       z.string().default('var(--blue)'),
  deadline:    z.string().datetime().optional(),
  memberIds:   z.array(z.string().uuid()).optional(),
});

const UpdateProjectSchema = CreateProjectSchema.partial().extend({
  progress:    z.number().min(0).max(100).optional(),
  status:      z.enum(['planning','active','on_hold','completed','cancelled']).optional(),
  statusLabel: z.string().optional(),
});

/** A situação do cartão, como o app pinta a pílula. */
export type SituacaoProjeto = 'todo' | 'in_progress' | 'in_review' | 'late' | 'paused' | 'done' | 'cancelled';

/** O fuso do app: `America/Sao_Paulo`, o mesmo que o e-mail do Nest usa. */
const FUSO_DO_APP = 'America/Sao_Paulo';

/**
 * A data no fuso do app, como AAAA-MM-DD: compara o dia que a pessoa está vivendo.
 *
 * Comparar em UTC marcaria "atrasado" às 21h do dia anterior em São Paulo, que é o
 * dia que ainda está na tela.
 */
function diaNoApp(data: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: FUSO_DO_APP }).format(data);
}

/**
 * O dia de calendário do prazo, em UTC: é a data gravada e a que a tela mostra.
 *
 * O prazo é meia-noite UTC do dia; quem decide o atraso é o dia do app. O prazo
 * vence quando o dia em São Paulo passa da data gravada, não quando o relógio UTC vira.
 */
function diaDoPrazo(data: Date): string {
  return data.toISOString().slice(0, 10);
}

/**
 * Situação do cartão do projeto, derivada do que ele já tem.
 *
 * Não é coluna: sai do estado, do prazo, do progresso e das tarefas (concluídas e
 * em revisão). A ordem é a mesma da API em Rust (`Project::situation`), e é ela que
 * decide o que o app pinta: cancelado, concluído, pausado, atrasado, em revisão, em
 * andamento, a fazer.
 */
/**
 * O prazo do projeto em ISO.
 *
 * Antes, o servidor devolvia este campo já formatado para a tela ("28 de dez."),
 * e a tela — que formata sozinha, no idioma de quem usa — não conseguia
 * interpretar o texto: todo prazo aparecia como "—" e o relatório contava zero
 * projetos no prazo. Formatar data é trabalho da tela; a API manda o instante.
 */
export function prazoEmIso(prazo: Date | string | null): string | null {
  if (!prazo) return null;
  const data = new Date(prazo);
  return Number.isNaN(data.getTime()) ? null : data.toISOString();
}

export function situacaoDoProjeto(
  projeto: { status: string; progress: number; deadline: Date | string | null },
  tarefas: { done: number; review: number },
  agora: Date = new Date(),
): SituacaoProjeto {
  if (projeto.status === 'cancelled') return 'cancelled';
  // Progresso 100 vence o estado: um projeto com todas as tarefas fechadas está
  // concluído mesmo que ninguém tenha trocado o `status` para `completed`.
  if (projeto.status === 'completed' || projeto.progress >= 100) return 'done';
  if (projeto.status === 'on_hold') return 'paused';

  const prazo = projeto.deadline ? new Date(projeto.deadline) : null;
  if (prazo && !Number.isNaN(prazo.getTime()) && diaDoPrazo(prazo) < diaNoApp(agora)) return 'late';

  if (tarefas.review > 0) return 'in_review';
  if (projeto.progress > 0 || tarefas.done > 0) return 'in_progress';

  return 'todo';
}

@Injectable()
export class ProjectsService {
  constructor(private readonly prisma: PrismaService) {}

  private projectSelect = {
    id: true, name: true, description: true, progress: true, color: true,
    status: true, statusLabel: true, deadline: true, startDate: true,
    createdAt: true, updatedAt: true,
    members: {
      select: {
        role: true,
        user: { select: { id: true, name: true, initials: true, avatarGradient: true } },
      },
    },
    _count: { select: { tasks: true } },
  };

  async findAll() {
    const projects = await this.prisma.project.findMany({
      where: { deletedAt: null },
      select: this.projectSelect,
      orderBy: { updatedAt: 'desc' },
    });
    const contagens = await this.tarefasPorProjeto(projects.map(p => p.id));
    const agora = new Date();

    return projects.map(p => {
      const tarefas = contagens.get(p.id) ?? { done: 0, review: 0 };

      return {
        ...p,
        team:       p.members.map(m => m.user.initials),
        teamFull:   p.members.map(m => m.user),
        taskCount:  p._count.tasks,
        deadline:   prazoEmIso(p.deadline),
        statusBg:   'var(--blue-tint)',
        statusColor: 'var(--blue)',
        // O cartão e o resumo da tela precisam separar o que terminou do que está
        // em revisão; `_count.tasks` só diz o total.
        tasks:      { total: p._count.tasks, done: tarefas.done, review: tarefas.review },
        situation:  situacaoDoProjeto(p, tarefas, agora),
      };
    });
  }

  /** Quantas tarefas de cada projeto terminaram e quantas estão em revisão. */
  private async tarefasPorProjeto(ids: string[]) {
    const contagens = new Map<string, { done: number; review: number }>();
    if (ids.length === 0) return contagens;

    const linhas = await this.prisma.task.groupBy({
      by: ['projectId', 'status'],
      where: { projectId: { in: ids }, status: { in: ['done', 'review'] } },
      _count: { _all: true },
    });

    for (const linha of linhas) {
      if (!linha.projectId) continue;
      const atual = contagens.get(linha.projectId) ?? { done: 0, review: 0 };
      if (linha.status === 'done') atual.done += linha._count._all;
      else atual.review += linha._count._all;
      contagens.set(linha.projectId, atual);
    }

    return contagens;
  }

  async findOne(id: string) {
    const p = await this.prisma.project.findUnique({ where: { id }, select: this.projectSelect });
    if (!p) throw new NotFoundException('Projeto não encontrado');
    return p;
  }

  async create(dto: unknown, creatorId: string) {
    const data = parseInput(CreateProjectSchema, dto);
    // `memberIds` sai do payload: os membros têm rota própria.
    const { memberIds, ...rest } = data;
    void memberIds;
    const project = await this.prisma.project.create({
      data: {
        ...rest,
        deadline: rest.deadline ? new Date(rest.deadline) : undefined,
        members: memberIds?.length
          ? { create: [{ userId: creatorId, role: 'owner' }, ...memberIds.filter(id => id !== creatorId).map(id => ({ userId: id, role: 'member' }))] }
          : { create: [{ userId: creatorId, role: 'owner' }] },
      },
      select: this.projectSelect,
    });
    await this.prisma.activity.create({
      data: { userId: creatorId, text: `criou o projeto {${project.name}}`, boldParts: [project.name], dotColor: 'var(--purple)' },
    });
    return project;
  }

  async update(id: string, dto: unknown) {
    await this.findOne(id);
    const data = parseInput(UpdateProjectSchema, dto);
    const { memberIds, ...rest } = data;
    return this.prisma.project.update({
      where: { id },
      data: { ...rest, deadline: rest.deadline ? new Date(rest.deadline) : undefined },
      select: this.projectSelect,
    });
  }

  async remove(id: string) {
    await this.findOne(id);

    // #460, opção 1: nada em cascata. A tarefa continua existindo, sem projeto, na
    // mesma transação do soft delete — senão ela fica apontando para um projeto que
    // nenhuma tela mostra. O desvínculo entra no feed de atividade para o efeito não
    // ser invisível para quem abre a tarefa depois.
    return this.prisma.$transaction(async (tx) => {
      const desvinculadas = await tx.task.updateMany({
        where: { projectId: id },
        data: { projectId: null },
      });

      await tx.project.update({ where: { id }, data: { deletedAt: new Date() } });

      if (desvinculadas.count > 0) {
        await tx.activity.create({
          data: {
            text: `desvinculou ${desvinculadas.count} ${desvinculadas.count === 1 ? 'tarefa' : 'tarefas'} do projeto removido`,
            boldParts: [],
            dotColor: 'var(--orange)',
            entityId: id,
            entityType: 'project',
          },
        });
      }

      return { message: 'Projeto removido' };
    });
  }
}