import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.module';
import { ROLE_META } from '../../shared/constants/permissions';
import { RoleName } from '../../shared/types/role.types';
import {
  ComentarioDaPessoa,
  ComentarioDaPessoaSchema,
  Presenca,
  PresencaSchema,
} from './dto/person-comment.schema';
import { parseInput } from '../../shared/pipes/zod-validation.pipe';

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

  async updateStatus(userId: string, corpo: unknown) {
    const { status }: Presenca = parseInput(PresencaSchema, corpo);

    return this.prisma.user.update({
      where: { id: userId },
      data: { status },
      select: { id: true, status: true },
    });
  }

  /**
   * Comentários da página da pessoa (página da pessoa), mais recentes primeiro.
   *
   * A visibilidade é a da página — "só você e o time" —, então não há filtro por
   * autor: quem está autenticado e abre a pessoa lê os comentários dela. Não é
   * nota de RH (`HrNote`), que é privada e tem tela própria.
   */
  async listComments(subjectId: string) {
    await this.garantirPessoa(subjectId);

    return this.prisma.personComment.findMany({
      where: { subjectId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        body: true,
        createdAt: true,
        author: {
          select: { id: true, name: true, initials: true, avatarGradient: true, avatarUrl: true },
        },
      },
    });
  }

  async addComment(subjectId: string, authorId: string, corpo: unknown) {
    await this.garantirPessoa(subjectId);
    const { body } = parseInput<ComentarioDaPessoa>(ComentarioDaPessoaSchema, corpo);

    return this.prisma.personComment.create({
      data: { subjectId, authorId, body },
      select: {
        id: true,
        body: true,
        createdAt: true,
        author: {
          select: { id: true, name: true, initials: true, avatarGradient: true, avatarUrl: true },
        },
      },
    });
  }

  /** Pessoa que não existe (ou foi apagada) é 404, não lista vazia silenciosa. */
  private async garantirPessoa(subjectId: string): Promise<void> {
    const pessoa = await this.prisma.user.findFirst({
      where: { id: subjectId, deletedAt: null },
      select: { id: true },
    });

    if (!pessoa) throw new NotFoundException('Pessoa não encontrada');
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
