import {
  Injectable, NotFoundException, ForbiddenException, ConflictException, BadRequestException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../config/prisma.module';
import { getPaginationOptions, buildPaginatedResult } from '../../shared/utils/paginate';
import { RoleName } from '../../shared/types/role.types';
import { z } from 'zod';
import { EventsBusService } from '../events/events.service';
import { parseInput } from '../../shared/pipes/zod-validation.pipe';

/** Teto do JSON de preferências: 16 KB, o mesmo do Rust (`MAX_PREFERENCES`). */
const MAX_PREFERENCES_BYTES = 16 * 1024;

export const UpdateUserSchema = z.object({
  name:           z.string().min(2).max(100).optional(),
  dept:           z.string().max(100).optional(),
  avatarGradient: z.string().optional(),
  // base64 data URL ou URL externa — limitado a ~1 MB (base64 de ~750 KB de imagem)
  avatarUrl:      z.string().max(1_100_000).nullable().optional(),
});

export const UpdateRoleSchema = z.object({
  roleName: z.enum([
    'owner','admin','manager','tech_lead','team_lead','hr','recruiter',
    'finance','legal','data_analyst','senior_dev','junior_dev','devops',
    'qa_engineer','senior_designer','junior_designer','senior_pm','junior_pm',
    'employee','intern','pending',
  ]),
});

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsBusService,
  ) {}

  private selectPublic = {
    id: true, name: true, email: true, initials: true, dept: true,
    roleName: true, status: true, avatarGradient: true, avatarUrl: true,
    accountStatus: true, createdAt: true, lastLoginAt: true,
  };

  async findAll(page = 1, limit = 20, search?: string) {
    const { skip } = getPaginationOptions({ page, limit });

    const where = search
      ? { OR: [
          { name:  { contains: search, mode: 'insensitive' as const } },
          { email: { contains: search, mode: 'insensitive' as const } },
          { dept:  { contains: search, mode: 'insensitive' as const } },
        ], deletedAt: null }
      : { deletedAt: null };

    const [data, total] = await Promise.all([
      this.prisma.user.findMany({ where, select: this.selectPublic, skip, take: limit, orderBy: { name: 'asc' } }),
      this.prisma.user.count({ where }),
    ]);

    return buildPaginatedResult(data, total, page, limit);
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { ...this.selectPublic, twoFactorEnabled: true },
    });
    if (!user) throw new NotFoundException('Usuário não encontrado');
    return user;
  }

  async update(id: string, dto: any, actorId: string, ip: string) {
    await this.findOne(id);
    const dados = parseInput(UpdateUserSchema, dto);
    const data: Prisma.UserUpdateInput = { ...dados };
    if (typeof data.name === 'string') {
      const p = data.name.trim().split(' ');
      data.initials = p.length >= 2
        ? (p[0][0] + p[p.length - 1][0]).toUpperCase()
        : data.name.slice(0, 2).toUpperCase();
    }
    const updated = await this.prisma.user.update({ where: { id }, data, select: this.selectPublic });
    await this.prisma.auditLog.create({
      data: { userId: actorId, action: 'user_update', resource: 'users', resourceId: id, ipAddress: ip, newValue: data as unknown as Prisma.InputJsonValue },
    });
    this.events.emit('user.updated', {
      userId:         updated.id,
      name:           updated.name,
      initials:       updated.initials ?? '',
      dept:           updated.dept,
      avatarGradient: updated.avatarGradient,
      avatarUrl:      updated.avatarUrl ?? null,
    });
    return updated;
  }

  async assignRole(id: string, dto: any, actorId: string, ip: string) {
    const user   = await this.findOne(id);
    const parsed = parseInput(UpdateRoleSchema, dto);

    if (id === actorId) throw new ForbiddenException('Não pode alterar o próprio cargo');

    const oldRole = user.roleName;
    const updated = await this.prisma.user.update({
      where: { id },
      data: { roleName: parsed.roleName },
      select: this.selectPublic,
    });

    await this.prisma.auditLog.create({
      data: {
        userId: actorId, action: 'role_change', resource: 'users', resourceId: id, ipAddress: ip,
        oldValue: { roleName: oldRole }, newValue: { roleName: parsed.roleName },
      },
    });

    await this.prisma.notification.create({
      data: {
        userId: id, title: 'Cargo atribuído',
        body: `Seu cargo foi definido: ${parsed.roleName}`,
        type: 'system', icon: 'shield',
        iconBg: 'var(--blue-tint)', iconColor: 'var(--blue)',
      },
    });

    this.events.emit('user.role_changed', {
      userId:        updated.id,
      roleName:      updated.roleName,
      name:          updated.name,
      initials:      (updated).initials ?? '',
      dept:          updated.dept,
      avatarGradient:updated.avatarGradient,
    });

    return updated;
  }

  async suspend(id: string, actorId: string, ip: string) {
    if (id === actorId) throw new ForbiddenException('Não pode suspender a própria conta');
    await this.findOne(id);
    // Suspender encerra as sessões de verdade (#revisão): zerar só a coluna única
    // deixava as linhas de `Session` de pé, e cada aparelho continuava renovando
    // pelo caminho por dispositivo. A suspensão e a auditoria vão na mesma
    // transação: conta suspensa sem rastro, ou rastro sem a suspensão, são os
    // dois estados que não podem existir.
    const [user] = await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id },
        data: { accountStatus: 'suspended', refreshToken: null, refreshTokenExp: null },
        select: this.selectPublic,
      }),
      this.prisma.session.deleteMany({ where: { userId: id } }),
      this.prisma.auditLog.create({
        data: { userId: actorId, action: 'user_suspend', resource: 'users', resourceId: id, ipAddress: ip },
      }),
    ]);
    this.events.emit('user.suspended', { userId: id });
    return user;
  }

  async restore(id: string, actorId: string, ip: string) {
    await this.findOne(id);
    const user = await this.prisma.user.update({
      where: { id },
      data: { accountStatus: 'active' },
      select: this.selectPublic,
    });
    await this.prisma.auditLog.create({
      data: { userId: actorId, action: 'user_update', resource: 'users', resourceId: id, ipAddress: ip, metadata: { restored: true } },
    });
    this.events.emit('user.restored', { userId: id, accountStatus: 'active' });
    return user;
  }

  async softDelete(id: string, actorId: string, ip: string) {
    if (id === actorId) throw new ForbiddenException('Não pode remover a própria conta');
    await this.findOne(id);
    const user = await this.prisma.user.update({
      where: { id },
      data: { deletedAt: new Date(), accountStatus: 'deleted', refreshToken: null },
      select: this.selectPublic,
    });
    await this.prisma.auditLog.create({
      data: { userId: actorId, action: 'user_delete', resource: 'users', resourceId: id, ipAddress: ip },
    });
    this.events.emit('user.deleted', { userId: id });
    return { message: 'Usuário removido' };
  }

  /**
   * Autoexclusão: soft delete da própria conta.
   *
   * O id vem do token, nunca do corpo: não existe caminho para excluir outra conta por aqui.
   * O último owner ativo não pode se excluir, senão a conta fica sem quem administre.
   */
  async deleteOwnAccount(userId: string, ip: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, roleName: true, deletedAt: true },
    });
    if (!user || user.deletedAt) throw new NotFoundException('Usuário não encontrado');

    if (user.roleName === 'owner') {
      const outrosOwners = await this.prisma.user.count({
        where: {
          roleName: 'owner',
          accountStatus: 'active',
          deletedAt: null,
          id: { not: userId },
        },
      });
      if (outrosOwners === 0) {
        throw new ConflictException('O último owner da conta não pode se excluir');
      }
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        deletedAt: new Date(),
        accountStatus: 'deleted',
        refreshToken: null,
        refreshTokenExp: null,
      },
      select: { id: true },
    });

    await this.prisma.auditLog.create({
      data: {
        userId,
        action: 'user_delete',
        resource: 'users',
        resourceId: userId,
        ipAddress: ip,
        metadata: { self: true },
      },
    });

    this.events.emit('user.deleted', { userId });

    return { message: 'Conta removida' };
  }

  async getPendingUsers() {
    return this.prisma.user.findMany({
      where: { roleName: 'pending', accountStatus: 'active', deletedAt: null },
      select: this.selectPublic,
      orderBy: { createdAt: 'asc' },
    });
  }

  async getPreferences(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { preferences: true },
    });
    if (!user) throw new NotFoundException('Usuário não encontrado');
    return { preferences: user.preferences ?? {} };
  }

  /**
   * `PATCH` faz merge raso: a chave que não veio no corpo continua gravada, que é a
   * semântica da #151 e o que o app espera ao trocar só o tema.
   *
   * O merge é uma instrução só no banco (`||` de jsonb), igual no Rust: ler e depois
   * gravar deixaria dois `PATCH` simultâneos do mesmo usuário perderem uma chave.
   *
   * O teto de 16 KB é medido num lugar só, no banco (`octet_length` do jsonb depois do
   * merge), para as duas APIs recusarem exatamente o mesmo corpo.
   */
  async updatePreferences(userId: string, data: Record<string, unknown>) {
    if (data === null || typeof data !== 'object' || Array.isArray(data)) {
      throw new BadRequestException('Preferências precisam ser um objeto');
    }

    const patch = JSON.stringify(data);

    const [linha] = await this.prisma.$queryRaw<Array<{ preferences: unknown }>>`
      UPDATE "User"
         SET "preferences" = COALESCE("preferences", '{}'::jsonb) || ${patch}::jsonb,
             "updatedAt" = now()
       WHERE "id" = ${userId}
         AND "deletedAt" IS NULL
         AND octet_length((COALESCE("preferences", '{}'::jsonb) || ${patch}::jsonb)::text) <= ${MAX_PREFERENCES_BYTES}
      RETURNING "preferences"
    `;

    if (!linha) {
      // Nenhuma linha: ou a conta não existe, ou o resultado passaria do teto. A consulta
      // de existência usa o mesmo filtro de `deletedAt` do `UPDATE`.
      const atual = await this.prisma.user.findFirst({
        where: { id: userId, deletedAt: null },
        select: { id: true },
      });
      if (!atual) throw new NotFoundException('Usuário não encontrado');
      throw new BadRequestException('Preferências acima do tamanho máximo');
    }

    return { preferences: linha.preferences ?? {} };
  }
}
