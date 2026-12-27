import {
  Injectable, ConflictException, NotFoundException, BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../config/prisma.module';
import { GenerateInviteDto, RevokeInviteDto } from './invite.schema';

@Injectable()
export class InviteService {
  constructor(private readonly prisma: PrismaService) {}

  private generateCode(): string {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const digits  = '0123456789';

    const randomLetters = Array.from({ length: 4 }, () =>
      letters[Math.floor(Math.random() * letters.length)],
    ).join('');

    const randomDigits = Array.from({ length: 4 }, () =>
      digits[Math.floor(Math.random() * digits.length)],
    ).join('');

    return `${randomLetters}-${randomDigits}`;
  }

  async generate(dto: GenerateInviteDto, createdById: string) {
    let code: string;
    let attempts = 0;

    do {
      code = this.generateCode();
      attempts++;
      if (attempts > 10) {
        throw new ConflictException('Não foi possível gerar um código único. Tente novamente.');
      }
    } while (
      await this.prisma.inviteCode.findFirst({
        where: { code, usedAt: null, expiresAt: { gt: new Date() } },
      })
    );

    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + dto.expiresInHours);

    const invite = await this.prisma.inviteCode.create({
      data: {
        code,
        expiresAt,
        note: dto.note ?? null,
        createdById,
      },
    });

    return {
      code:      invite.code,
      expiresAt: invite.expiresAt,
      note:      invite.note,
      createdAt: invite.createdAt,
    };
  }

  async findAll() {
    const invites = await this.prisma.inviteCode.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        createdBy: { select: { id: true, name: true, email: true } },
        usedBy:    { select: { id: true, name: true, email: true } },
      },
    });

    return invites.map(inv => ({
      code:      inv.code,
      status:    this.resolveStatus(inv),
      expiresAt: inv.expiresAt,
      usedAt:    inv.usedAt,
      note:      inv.note,
      createdAt: inv.createdAt,
      createdBy: inv.createdBy,
      usedBy:    inv.usedBy ?? null,
    }));
  }

  async findOne(code: string) {
    const invite = await this.prisma.inviteCode.findUnique({
      where: { code },
      include: {
        createdBy: { select: { id: true, name: true, email: true } },
        usedBy:    { select: { id: true, name: true, email: true } },
      },
    });

    if (!invite) throw new NotFoundException('Código de convite não encontrado');

    return {
      code:      invite.code,
      status:    this.resolveStatus(invite),
      expiresAt: invite.expiresAt,
      usedAt:    invite.usedAt,
      note:      invite.note,
      createdAt: invite.createdAt,
      createdBy: invite.createdBy,
      usedBy:    invite.usedBy ?? null,
    };
  }

  async revoke(dto: RevokeInviteDto, revokedById: string) {
    const invite = await this.prisma.inviteCode.findUnique({
      where: { code: dto.code },
    });

    if (!invite) throw new NotFoundException('Código de convite não encontrado');
    if (invite.usedAt)   throw new BadRequestException('Código já foi utilizado e não pode ser revogado');
    if (invite.revokedAt) throw new BadRequestException('Código já foi revogado');

    await this.prisma.inviteCode.update({
      where: { code: dto.code },
      data: { revokedAt: new Date(), revokedById },
    });

    return { message: `Código ${dto.code} revogado com sucesso` };
  }

  async revokeAll(revokedById: string) {
    const now = new Date();

    const { count } = await this.prisma.inviteCode.updateMany({
      where: { usedAt: null, revokedAt: null, expiresAt: { gt: now } },
      data:  { revokedAt: now, revokedById },
    });

    return { message: `${count} código(s) ativo(s) revogado(s)` };
  }

  async cleanupExpired() {
    const { count } = await this.prisma.inviteCode.deleteMany({
      where: {
        usedAt:    null,
        revokedAt: null,
        expiresAt: { lt: new Date() },
      },
    });

    return { message: `${count} código(s) expirado(s) removido(s)` };
  }

  async getStats() {
    const now = new Date();

    const [total, active, used, revoked, expired] = await Promise.all([
      this.prisma.inviteCode.count(),
      this.prisma.inviteCode.count({ where: { usedAt: null, revokedAt: null, expiresAt: { gt: now } } }),
      this.prisma.inviteCode.count({ where: { usedAt: { not: null } } }),
      this.prisma.inviteCode.count({ where: { revokedAt: { not: null } } }),
      this.prisma.inviteCode.count({ where: { usedAt: null, revokedAt: null, expiresAt: { lte: now } } }),
    ]);

    return { total, active, used, revoked, expired };
  }

  private resolveStatus(invite: {
    usedAt: Date | null;
    revokedAt: Date | null;
    expiresAt: Date;
  }): 'active' | 'used' | 'revoked' | 'expired' {
    if (invite.usedAt)    return 'used';
    if (invite.revokedAt) return 'revoked';
    if (invite.expiresAt < new Date()) return 'expired';
    return 'active';
  }
}