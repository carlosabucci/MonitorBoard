import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../../config/prisma.module';
import { z } from 'zod';

// ── Zod Schemas ───────────────────────────────────────────────────────────────

const CreateFeedbackSchema = z.object({
  title:       z.string().min(3).max(300),
  description: z.string().min(10).max(5000),
  type:        z.enum(['bug_report', 'suggestion']),
  priority:    z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
});

// ── Service ───────────────────────────────────────────────────────────────────

@Injectable()
export class FeedbackService {
  constructor(private readonly prisma: PrismaService) {}

  // ── Access helpers ──────────────────────────────────────────────────────────

  private isOwner(roleName: string): boolean {
    return roleName === 'owner';
  }

  private async assertOwner(roleName: string): Promise<void> {
    if (!this.isOwner(roleName)) {
      throw new ForbiddenException('Apenas o owner pode realizar esta ação');
    }
  }

  private async hasWhitelistAccess(userId: string): Promise<boolean> {
    const access = await (this.prisma as any).feedbackAccess.findUnique({
      where: { userId },
    });
    return !!access;
  }

  async checkAccess(userId: string, roleName: string) {
    if (this.isOwner(roleName)) return { hasAccess: true, isOwner: true };
    const hasAccess = await this.hasWhitelistAccess(userId);
    return { hasAccess, isOwner: false };
  }

  private async assertAccess(userId: string, roleName: string): Promise<void> {
    const { hasAccess } = await this.checkAccess(userId, roleName);
    if (!hasAccess) {
      throw new ForbiddenException('Acesso restrito — solicite permissão ao owner');
    }
  }

  // ── Access management (owner only) ─────────────────────────────────────────

  async getAccessList(roleName: string) {
    await this.assertOwner(roleName);
    return (this.prisma as any).feedbackAccess.findMany({
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            initials: true,
            roleName: true,
            avatarGradient: true,
          },
        },
      },
      orderBy: { grantedAt: 'asc' },
    });
  }

  async grantAccess(userId: string, grantedBy: string, roleName: string) {
    await this.assertOwner(roleName);

    if (userId === grantedBy) {
      throw new ForbiddenException('O owner já tem acesso irrestrito');
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('Usuário não encontrado');

    const existing = await (this.prisma as any).feedbackAccess.findUnique({
      where: { userId },
    });
    if (existing) throw new ConflictException('Usuário já tem acesso');

    return (this.prisma as any).feedbackAccess.create({
      data: { userId, grantedBy },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            initials: true,
            avatarGradient: true,
          },
        },
      },
    });
  }

  async revokeAccess(targetUserId: string, roleName: string) {
    await this.assertOwner(roleName);
    const access = await (this.prisma as any).feedbackAccess.findUnique({
      where: { userId: targetUserId },
    });
    if (!access) throw new NotFoundException('Acesso não encontrado');
    await (this.prisma as any).feedbackAccess.delete({ where: { userId: targetUserId } });
    return { message: 'Acesso revogado com sucesso' };
  }

  // ── Feedback CRUD ───────────────────────────────────────────────────────────

  async getFeedback(userId: string, roleName: string) {
    await this.assertAccess(userId, roleName);
    return (this.prisma as any).feedback.findMany({
      include: {
        author: {
          select: {
            id: true,
            name: true,
            initials: true,
            avatarGradient: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createFeedback(dto: unknown, authorId: string, roleName: string) {
    await this.assertAccess(authorId, roleName);
    const data = CreateFeedbackSchema.parse(dto);
    return (this.prisma as any).feedback.create({
      data: { ...data, authorId },
      include: {
        author: {
          select: {
            id: true,
            name: true,
            initials: true,
            avatarGradient: true,
          },
        },
      },
    });
  }

  async updateStatus(id: string, status: string, roleName: string) {
    await this.assertOwner(roleName);
    const validStatuses = ['open', 'in_progress', 'resolved', 'closed'];
    if (!validStatuses.includes(status)) {
      throw new ForbiddenException(`Status inválido. Use: ${validStatuses.join(', ')}`);
    }
    const feedback = await (this.prisma as any).feedback.findUnique({ where: { id } });
    if (!feedback) throw new NotFoundException('Feedback não encontrado');

    return (this.prisma as any).feedback.update({
      where: { id },
      data: {
        status,
        resolvedAt: status === 'resolved' ? new Date() : null,
      },
    });
  }

  async deleteFeedback(id: string, requesterId: string, roleName: string) {
    const feedback = await (this.prisma as any).feedback.findUnique({ where: { id } });
    if (!feedback) throw new NotFoundException('Feedback não encontrado');

    // Owner pode deletar qualquer; autor pode deletar o próprio se ainda aberto
    const canDelete =
      this.isOwner(roleName) ||
      (feedback.authorId === requesterId && feedback.status === 'open');

    if (!canDelete) {
      throw new ForbiddenException('Sem permissão para deletar este feedback');
    }

    await (this.prisma as any).feedback.delete({ where: { id } });
    return { message: 'Feedback removido' };
  }

  // ── Util: listar todos os usuários (para o owner selecionar quem adicionar) ──

  async getUsers(roleName: string) {
    await this.assertOwner(roleName);
    const accessList = await (this.prisma as any).feedbackAccess.findMany({
      select: { userId: true },
    });
    const accessIds = new Set(accessList.map((a: any) => a.userId));

    const users = await this.prisma.user.findMany({
      where: { accountStatus: 'active' },
      select: {
        id: true,
        name: true,
        email: true,
        initials: true,
        roleName: true,
        avatarGradient: true,
      },
      orderBy: { name: 'asc' },
    });

    return users.map((u) => ({ ...u, hasAccess: accessIds.has(u.id) }));
  }
}
