import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.module';
import { getPaginationOptions, buildPaginatedResult } from '../../shared/utils/paginate';
import { z } from 'zod';

export const CreateTaskSchema = z.object({
  title:       z.string().min(1).max(500),
  description: z.string().optional(),
  tag:         z.string().default('Geral'),
  tagClass:    z.string().default('tag-default'),
  priority:    z.enum(['low','medium','high','urgent']).default('medium'),
  assigneeId:  z.string().uuid().optional(),
  projectId:   z.string().optional(),
  dueDate:     z.string().datetime().optional(),
});

export const UpdateTaskSchema = CreateTaskSchema.partial().extend({
  status: z.enum(['todo','in_progress','review','done','cancelled']).optional(),
  done:   z.boolean().optional(),
});

@Injectable()
export class TasksService {
  constructor(private readonly prisma: PrismaService) {}

  private taskSelect = {
    id: true, title: true, description: true, tag: true, tagClass: true,
    status: true, priority: true, dueDate: true, completedAt: true,
    createdAt: true, updatedAt: true,
    assignee: { select: { id: true, name: true, initials: true, avatarGradient: true } },
    creator:  { select: { id: true, name: true, initials: true } },
    project:  { select: { id: true, name: true } },
  };

  async findAll(userId: string, roleName: string, page = 1, limit = 20, filter?: string) {
    const { skip } = getPaginationOptions({ page, limit });
    const isAdmin  = ['owner','admin','manager'].includes(roleName);

    const where: any = { deletedAt: null };
    if (!isAdmin) where.OR = [{ assigneeId: userId }, { creatorId: userId }];
    if (filter === 'pending') where.status = { in: ['todo','in_progress','review'] };
    if (filter === 'done')    where.status = 'done';

    const [data, total] = await Promise.all([
      this.prisma.task.findMany({ where, select: this.taskSelect, skip, take: limit, orderBy: [{ priority: 'desc' }, { dueDate: 'asc' }] }),
      this.prisma.task.count({ where }),
    ]);

    const mapped = data.map((t: any) => ({
      ...t,
      done:             t.status === 'done',
      date:             t.dueDate ? new Date(t.dueDate).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }) : 'Sem prazo',
      assigneeInitials: t.assignee?.initials || '??',
      assigneeColor:    '#0071e3',
    }));

    return buildPaginatedResult(mapped, total, page, limit);
  }

  async create(dto: any, creatorId: string) {
    const data = CreateTaskSchema.parse(dto);

    // Pre-fetch creator name since task.create won't return the relation without select
    const creatorUser = await this.prisma.user.findUnique({
      where: { id: creatorId },
      select: { name: true },
    });
    const creatorName = creatorUser?.name || 'Alguém';

    const task = await this.prisma.task.create({
      data: { ...data, creatorId, dueDate: data.dueDate ? new Date(data.dueDate) : undefined } as any,
      select: this.taskSelect,
    });

    await this.prisma.activity.create({
      data: {
        userId: creatorId,
        text: `{${creatorName}} criou a tarefa {${task.title}}`,
        boldParts: [creatorName, task.title],
        dotColor: 'var(--blue)',
      },
    });
    return task;
  }

  async update(id: string, dto: any, userId: string, roleName: string) {
    const task = await this.prisma.task.findUnique({ where: { id }, select: { id: true, assigneeId: true, creatorId: true } });
    if (!task) throw new NotFoundException('Tarefa não encontrada');

    const isAdmin = ['owner','admin','manager'].includes(roleName);
    const isOwner = task.creatorId === userId || task.assigneeId === userId;
    if (!isAdmin && !isOwner) throw new ForbiddenException('Sem permissão para editar esta tarefa');

    const data = UpdateTaskSchema.parse(dto);
    if ((data as any).done === true)  (data as any).status = 'done';
    if ((data as any).done === false && (data as any).status === 'done') (data as any).status = 'todo';

    const updated = await this.prisma.task.update({
      where: { id },
      data: {
        ...data,
        completedAt: data.status === 'done' ? new Date() : null,
        dueDate:     (data as any).dueDate ? new Date((data as any).dueDate) : undefined,
      } as any,
      select: this.taskSelect,
    });
    return updated;
  }

  async remove(id: string, userId: string, roleName: string) {
    const task = await this.prisma.task.findUnique({ where: { id }, select: { creatorId: true } });
    if (!task) throw new NotFoundException('Tarefa não encontrada');

    const isAdmin = ['owner','admin','manager'].includes(roleName);
    if (!isAdmin && task.creatorId !== userId) throw new ForbiddenException('Sem permissão');

    await this.prisma.task.update({ where: { id }, data: { deletedAt: new Date() } });
    return { message: 'Tarefa removida' };
  }

  async getStats(userId: string, roleName: string) {
    const isAdmin = ['owner','admin','manager'].includes(roleName);
    const where: any = isAdmin ? { deletedAt: null } : { deletedAt: null, OR: [{ assigneeId: userId }, { creatorId: userId }] };

    const [total, pending, done, urgent] = await Promise.all([
      this.prisma.task.count({ where }),
      this.prisma.task.count({ where: { ...where, status: { in: ['todo','in_progress','review'] } } }),
      this.prisma.task.count({ where: { ...where, status: 'done' } }),
      this.prisma.task.count({ where: { ...where, priority: 'urgent', status: { not: 'done' } } }),
    ]);
    return { total, pending, done, urgent };
  }
}