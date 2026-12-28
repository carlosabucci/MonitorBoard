import {
  Injectable, NotFoundException, ForbiddenException, ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../../config/prisma.module';
import { getPaginationOptions, buildPaginatedResult } from '../../shared/utils/paginate';
import { RoleName } from '../../shared/types/role.types';
import { z } from 'zod';
import { EventsBusService } from '../events/events.service';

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
    const data = UpdateUserSchema.parse(dto);
    if (data.name) {
      const p = data.name.trim().split(' ');
      (data as any).initials = p.length >= 2
        ? (p[0][0] + p[p.length - 1][0]).toUpperCase()
        : data.name.slice(0, 2).toUpperCase();
    }
    const updated = await this.prisma.user.update({ where: { id }, data, select: this.selectPublic });
    await this.prisma.auditLog.create({
      data: { userId: actorId, action: 'user_update', resource: 'users', resourceId: id, ipAddress: ip, newValue: data },
    });
    this.events.emit('user.updated', {
      userId:         updated.id,
      name:           updated.name,
      initials:       (updated as any).initials ?? '',
      dept:           updated.dept,
      avatarGradient: updated.avatarGradient,
      avatarUrl:      updated.avatarUrl ?? null,
    });
    return updated;
  }

  async assignRole(id: string, dto: any, actorId: string, ip: string) {
    const user   = await this.findOne(id);
    const parsed = UpdateRoleSchema.parse(dto);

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
      initials:      (updated as any).initials ?? '',
      dept:          updated.dept,
      avatarGradient:updated.avatarGradient,
    });

    return updated;
  }

  async suspend(id: string, actorId: string, ip: string) {
    if (id === actorId) throw new ForbiddenException('Não pode suspender a própria conta');
    await this.findOne(id);
    const user = await this.prisma.user.update({
      where: { id },
      data: { accountStatus: 'suspended', refreshToken: null },
      select: this.selectPublic,
    });
    await this.prisma.auditLog.create({
      data: { userId: actorId, action: 'user_suspend', resource: 'users', resourceId: id, ipAddress: ip },
    });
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

  async updatePreferences(userId: string, data: Record<string, unknown>) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { preferences: data as any },
      select: { preferences: true },
    });
    return { preferences: user.preferences };
  }
}
