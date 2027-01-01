import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../config/prisma.module';
import { getPaginationOptions, buildPaginatedResult } from '../../shared/utils/paginate';
import { z } from 'zod';
import { parseInput } from '../../shared/pipes/zod-validation.pipe';
import { EventsBusService } from '../events/events.service';
import type { RoleName } from '../../shared/types/role.types';

/**
 * Os campos da tarefa, **sem padrão nenhum**.
 *
 * O padrão mora no schema de criação e não no de atualização: no Zod 4 o
 * `.partial()` mantém os `.default()` ligados, então `parse({done:true})`
 * devolvia `tag`, `tagClass` e `priority` no padrão e o serviço gravava isso no
 * banco — concluir uma tarefa apagava a prioridade e a tag dela (auditoria A1).
 */
const camposDaTarefa = {
  // `.trim()` antes do `min(1)`: título só com espaço vira vazio e cai no 400
  // (#1151). Sem isso a tarefa nasce com título em branco, que é dado lixo.
  //
  // Nada de escapar `<`, `>` e `&` aqui (auditoria A14): escapar é trabalho da
  // renderização. Escapando na escrita, "P&D" era gravado como "P&amp;D" e o
  // React mostrava o texto escapado na tela, porque o app não desescapa em
  // lugar nenhum. O que já está gravado com entidade fica como está.
  title:       z.string().trim().min(1).max(500),
  description: z.string().max(4000).optional(),
  tag:         z.string(),
  tagClass:    z.string(),
  priority:    z.enum(['low','medium','high','urgent']),
  assigneeId:  z.string().uuid().optional(),
  projectId:   z.string().uuid().optional(),
  dueDate:     z.string().datetime().optional(),
};

export const CreateTaskSchema = z.object({
  ...camposDaTarefa,
  tag:      camposDaTarefa.tag.default('Geral'),
  tagClass: camposDaTarefa.tagClass.default('tag-default'),
  priority: camposDaTarefa.priority.default('medium'),
}).strict();

export const UpdateTaskSchema = z.object({
  ...camposDaTarefa,
  status: z.enum(['todo','in_progress','review','done','cancelled']).optional(),
  done:   z.boolean().optional(),
}).partial().strict();

/** O que toda leitura de tarefa traz: os campos da tela e as três relações que ela mostra. */
/** Uma linha da série diária do gráfico, como o SQL devolve. */
type LinhaDoGrafico = { data: string; criadas: number; concluidas: number };

/** Os rótulos que o app desenha no eixo; a ordem é a do `getUTCDay()`. */
const ROTULOS_DA_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const SELECAO_DA_TAREFA = {
  id: true, title: true, description: true, tag: true, tagClass: true,
  status: true, priority: true, dueDate: true, completedAt: true,
  createdAt: true, updatedAt: true,
  assignee: { select: { id: true, name: true, initials: true, avatarGradient: true } },
  creator:  { select: { id: true, name: true, initials: true } },
  project:  { select: { id: true, name: true } },
} as const;

/** Os cargos que enxergam todas as tarefas — a mesma lista que o `where` de leitura usa. */
const CARGOS_QUE_VEM_TUDO: RoleName[] = ['owner', 'admin', 'manager'];

/** A linha que `mapTask` recebe: exatamente o que a seleção acima devolve. */
type TarefaSelecionada = Prisma.TaskGetPayload<{ select: typeof SELECAO_DA_TAREFA }>;

@Injectable()
export class TasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsBusService,
  ) {}

  private taskSelect = SELECAO_DA_TAREFA;

  async findAll(userId: string, roleName: string, page = 1, limit = 20, filter?: string) {
    const { skip } = getPaginationOptions({ page, limit });
    const isAdmin  = CARGOS_QUE_VEM_TUDO.includes(roleName as RoleName);
    const safeLimit = Math.min(limit, 100);

    const where: Prisma.TaskWhereInput = { deletedAt: null };
    if (!isAdmin) where.OR = [{ assigneeId: userId }, { creatorId: userId }];
    if (filter === 'pending') where.status = { in: ['todo','in_progress','review'] };
    if (filter === 'done')    where.status = 'done';

    const [data, total] = await Promise.all([
      this.prisma.task.findMany({
        where, select: this.taskSelect, skip, take: safeLimit,
        orderBy: [{ priority: 'desc' }, { dueDate: 'asc' }, { createdAt: 'desc' }],
      }),
      this.prisma.task.count({ where }),
    ]);

    return buildPaginatedResult(data.map((t) => this.mapTask(t)), total, page, safeLimit);
  }

  async create(dto: unknown, creatorId: string) {
    const data = parseInput(CreateTaskSchema, dto);

    const creatorUser = await this.prisma.user.findUnique({
      where: { id: creatorId }, select: { name: true },
    });
    const creatorName = creatorUser?.name ?? 'Alguém';

    // `title` é obrigatório no schema (`CreateTaskSchema`) e no banco: o corpo sem
    // ele já morre em 400 no `parseInput`, antes daqui. A checagem continua aqui
    // como rede do compilador: se alguém devolver um `.transform` ao campo, no Zod 4
    // a chave volta a sair opcional no tipo e é este `if` que segura o 400 (#1148).
    const { title } = data;
    if (title === undefined) {
      throw new BadRequestException('title: Required');
    }

    const dadosDaTarefa: Prisma.TaskUncheckedCreateInput = {
      ...data,
      title,
      creatorId,
      dueDate: data.dueDate ? new Date(data.dueDate) : undefined,
    };

    const task = await this.prisma.task.create({
      data: dadosDaTarefa,
      select: this.taskSelect,
    });

    await this.prisma.activity.create({
      data: {
        userId: creatorId,
        text: `{${creatorName}} criou a tarefa {${task.title}}`,
        boldParts: [creatorName, task.title],
        dotColor: 'var(--blue)',
      },
    }).catch(() => {});

    this.avisarTarefa(task);

    return this.mapTask(task);
  }

  async update(id: string, dto: unknown, userId: string, roleName: string) {
    const task = await this.prisma.task.findUnique({
      where: { id }, select: { id: true, assigneeId: true, creatorId: true },
    });
    if (!task) throw new NotFoundException('Tarefa não encontrada');

    const isAdmin = CARGOS_QUE_VEM_TUDO.includes(roleName as RoleName);
    const isOwner = task.creatorId === userId || task.assigneeId === userId;
    if (!isAdmin && !isOwner) throw new ForbiddenException('Sem permissão para editar esta tarefa');

    const data = parseInput(UpdateTaskSchema, dto);
    if (data.done === true)  data.status = 'done';
    if (data.done === false && data.status === 'done') data.status = 'todo';

    // `done` já virou `status` acima e não existe no modelo: sai do payload aqui.
    const { done, dueDate, ...rest } = data;
    void done;

    const updated = await this.prisma.task.update({
      where: { id },
      data: {
        ...rest,
        completedAt: rest.status === 'done' ? new Date() : (rest.status ? null : undefined),
        ...(dueDate !== undefined && { dueDate: dueDate ? new Date(dueDate) : null }),
      },
      select: this.taskSelect,
    });

    // Quem era responsável antes também precisa saber: a tarefa saiu da lista dele.
    this.avisarTarefa(updated, [task.creatorId, task.assigneeId].filter((id): id is string => Boolean(id)));

    return this.mapTask(updated);
  }

  async remove(id: string, userId: string, roleName: string) {
    const task = await this.prisma.task.findUnique({
      where: { id }, select: { creatorId: true, assigneeId: true },
    });
    if (!task) throw new NotFoundException('Tarefa não encontrada');

    const isAdmin = CARGOS_QUE_VEM_TUDO.includes(roleName as RoleName);
    if (!isAdmin && task.creatorId !== userId) throw new ForbiddenException('Sem permissão');

    // Verifica se o modelo Prisma tem o campo deletedAt (soft-delete)
    // Se não tiver, cai direto no hard-delete para garantir que persiste no banco.
    const dmmf = (this.prisma as unknown as {
      _dmmf?: { modelMap?: Record<string, { fields?: { name: string }[] }> };
    })._dmmf;
    const modelFields = Object.keys(
      dmmf?.modelMap?.Task?.fields?.reduce<Record<string, true>>((acc, campo) => {
        acc[campo.name] = true; return acc;
      }, {}) ?? {}
    );
    const hasSoftDelete = modelFields.length === 0 || modelFields.includes('deletedAt');

    if (hasSoftDelete) {
      await this.prisma.task.update({
        where: { id },
        data: { deletedAt: new Date() },
      });
    } else {
      await this.prisma.task.delete({ where: { id } });
    }

    this.events.emit(
      'tasks.changed',
      {
        usuarios: [task.creatorId, task.assigneeId].filter((id): id is string => Boolean(id)),
        cargos: CARGOS_QUE_VEM_TUDO,
      },
      [id],
    );

    return { message: 'Tarefa removida' };
  }

  /**
   * Publica a mudança para quem pode ver a tarefa: o criador, o responsável, os
   * cargos que enxergam todas (ADR 0016). O evento leva só o id — o app rebusca
   * o grupo afetado em vez de confiar no payload.
   */
  private avisarTarefa(
    tarefa: { id: string; creator: { id: string }; assignee: { id: string } | null },
    usuariosAnteriores: string[] = [],
  ): void {
    const usuarios = new Set<string>([tarefa.creator.id, ...usuariosAnteriores]);
    if (tarefa.assignee) usuarios.add(tarefa.assignee.id);

    this.events.emit(
      'tasks.changed',
      { usuarios: [...usuarios], cargos: CARGOS_QUE_VEM_TUDO },
      [tarefa.id],
    );
  }

  async getStats(userId: string, roleName: string) {
    const isAdmin = CARGOS_QUE_VEM_TUDO.includes(roleName as RoleName);
    const where: Prisma.TaskWhereInput = isAdmin
      ? { deletedAt: null }
      : { deletedAt: null, OR: [{ assigneeId: userId }, { creatorId: userId }] };

    const [total, pending, done, urgent] = await Promise.all([
      this.prisma.task.count({ where }),
      this.prisma.task.count({ where: { ...where, status: { in: ['todo','in_progress','review'] } } }),
      this.prisma.task.count({ where: { ...where, status: 'done' } }),
      this.prisma.task.count({ where: { ...where, priority: 'urgent', status: { not: 'done' } } }),
    ]);
    return { total, pending, done, urgent };
  }

  /**
   * Série diária do gráfico da visão geral: tarefas criadas e concluídas por dia.
   *
   * O app já chamava `GET /tasks/chart?days=7` e caía num fallback que carregava
   * a lista inteira de tarefas para contar em JS, porque a rota não existia.
   * Aqui a contagem é do banco: uma consulta com `generate_series` para os dias
   * sem tarefa também aparecerem, e o mesmo escopo da lista (quem não é admin vê
   * o que criou ou o que é seu).
   */
  async getChart(userId: string, roleName: string, days: number) {
    const isAdmin = ['owner','admin','manager'].includes(roleName);
    // O mesmo recorte da lista: sem admin, só o que a pessoa criou ou recebeu.
    const escopo = isAdmin
      ? Prisma.empty
      : Prisma.sql`AND ("assigneeId" = ${userId} OR "creatorId" = ${userId})`;

    const linhas = await this.prisma.$queryRaw<LinhaDoGrafico[]>`
      WITH dias AS (
        SELECT generate_series(
          CURRENT_DATE - ${days - 1}::int,
          CURRENT_DATE,
          '1 day'
        )::date AS dia
      ),
      criadas AS (
        SELECT "createdAt"::date AS dia, COUNT(*)::int AS total
        FROM "Task"
        WHERE "deletedAt" IS NULL
          AND "createdAt" >= CURRENT_DATE - ${days - 1}::int
          ${escopo}
        GROUP BY 1
      ),
      concluidas AS (
        SELECT "completedAt"::date AS dia, COUNT(*)::int AS total
        FROM "Task"
        WHERE "deletedAt" IS NULL
          AND "completedAt" IS NOT NULL
          AND "completedAt" >= CURRENT_DATE - ${days - 1}::int
          ${escopo}
        GROUP BY 1
      )
      SELECT to_char(d.dia, 'YYYY-MM-DD') AS data,
             COALESCE(c.total, 0) AS criadas,
             COALESCE(k.total, 0) AS concluidas
      FROM dias d
      LEFT JOIN criadas   c ON c.dia = d.dia
      LEFT JOIN concluidas k ON k.dia = d.dia
      ORDER BY d.dia ASC
    `;

    return linhas.map((linha) => ({
      day:       ROTULOS_DA_SEMANA[new Date(`${linha.data}T00:00:00Z`).getUTCDay()],
      date:      linha.data,
      created:   linha.criadas,
      completed: linha.concluidas,
    }));
  }

  private mapTask(t: TarefaSelecionada) {
    return {
      id:               t.id,
      title:            t.title,
      description:      t.description ?? null,
      tag:              t.tag,
      tagClass:         t.tagClass,
      status:           t.status,
      priority:         t.priority,
      dueDate:          t.dueDate ? new Date(t.dueDate).toISOString() : null,
      completedAt:      t.completedAt ? new Date(t.completedAt).toISOString() : null,
      createdAt:        t.createdAt,
      updatedAt:        t.updatedAt,
      done:             t.status === 'done',
      // Data de calendário é formatada em UTC: com o fuso do processo, um prazo às
      // 00:00 UTC vira o dia anterior em servidor a oeste de Greenwich (item 14 do
      // `docs/contract-divergences.md`).
      date:             t.dueDate
        ? new Date(t.dueDate).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', timeZone: 'UTC' })
        : 'Sem prazo',
      assigneeInitials: t.assignee?.initials      ?? '??',
      assigneeColor:    t.assignee?.avatarGradient ?? '#0071e3',
      assigneeId:       t.assignee?.id             ?? null,
      assigneeName:     t.assignee?.name           ?? null,
      creator:          t.creator  ?? null,
      creatorId:        t.creator?.id   ?? null,
      creatorName:      t.creator?.name ?? null,
      project:          t.project  ?? null,
      projectId:        t.project?.id   ?? null,
      projectName:      t.project?.name ?? null,
    };
  }
}