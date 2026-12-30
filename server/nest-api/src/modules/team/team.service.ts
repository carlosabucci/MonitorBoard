import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.module';
import { ROLE_META } from '../../shared/constants/permissions';
import { RoleName } from '../../shared/types/role.types';

@Injectable()
export class TeamService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    const users = await this.prisma.user.findMany({
      where: { accountStatus: 'active', deletedAt: null },
      select: {
        id: true, name: true, initials: true, dept: true,
        avatarGradient: true, avatarUrl: true, status: true, roleName: true,
        lastLoginAt: true,
        // E-mail e data de entrada alimentam a página da pessoa: o e-mail é o
        // contato que ela copia, e a data vira o "no time desde".
        email: true, createdAt: true,
      },
      orderBy: { name: 'asc' },
    });

    return users.map(u => {
      const meta = ROLE_META[u.roleName as RoleName];
      return {
        ...u,
        role:       meta?.label   || u.roleName,
        roleBg:     meta ? `${meta.color}1a` : 'var(--blue-tint)',
        roleColor:  meta?.color   || 'var(--blue)',
      };
    });
  }

  async updateStatus(userId: string, status: 'online' | 'away' | 'offline') {
    return this.prisma.user.update({
      where: { id: userId },
      data: { status },
      select: { id: true, status: true },
    });
  }

  async getStats() {
    const [total, online, away, offline, pending] = await Promise.all([
      this.prisma.user.count({ where: { accountStatus: 'active', deletedAt: null } }),
      this.prisma.user.count({ where: { status: 'online', accountStatus: 'active' } }),
      this.prisma.user.count({ where: { status: 'away',   accountStatus: 'active' } }),
      this.prisma.user.count({ where: { status: 'offline',accountStatus: 'active' } }),
      this.prisma.user.count({ where: { roleName: 'pending', accountStatus: 'active' } }),
    ]);
    return { total, online, away, offline, pending };
  }
}
