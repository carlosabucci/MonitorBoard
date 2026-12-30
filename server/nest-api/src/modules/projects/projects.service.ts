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
    return projects.map(p => ({
      ...p,
      team:       p.members.map(m => m.user.initials),
      teamFull:   p.members.map(m => m.user),
      taskCount:  p._count.tasks,
      deadline:   p.deadline ? new Date(p.deadline).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : null,
      statusBg:   'var(--blue-tint)',
      statusColor: 'var(--blue)',
    }));
  }

  async findOne(id: string) {
    const p = await this.prisma.project.findUnique({ where: { id }, select: this.projectSelect });
    if (!p) throw new NotFoundException('Projeto não encontrado');
    return p;
  }

  async create(dto: any, creatorId: string) {
    const data = parseInput(CreateProjectSchema, dto);
    const { memberIds, ...rest } = data;
    const project = await this.prisma.project.create({
      data: {
        ...rest,
        deadline: rest.deadline ? new Date(rest.deadline) : undefined,
        members: memberIds?.length
          ? { create: [{ userId: creatorId, role: 'owner' }, ...memberIds.filter(id => id !== creatorId).map(id => ({ userId: id, role: 'member' }))] }
          : { create: [{ userId: creatorId, role: 'owner' }] },
      } as any,
      select: this.projectSelect,
    });
    await this.prisma.activity.create({
      data: { userId: creatorId, text: `criou o projeto {${project.name}}`, boldParts: [project.name], dotColor: 'var(--purple)' },
    });
    return project;
  }

  async update(id: string, dto: any) {
    await this.findOne(id);
    const data = parseInput(UpdateProjectSchema, dto);
    const { memberIds, ...rest } = data as any;
    return this.prisma.project.update({
      where: { id },
      data: { ...rest, deadline: rest.deadline ? new Date(rest.deadline) : undefined } as any,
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