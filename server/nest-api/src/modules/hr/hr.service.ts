import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.module';
import { z } from 'zod';
import { parseInput } from '../../shared/pipes/zod-validation.pipe';

const HrNoteSchema = z.object({
  subjectId: z.string().uuid(),
  title:     z.string().min(1).max(300),
  body:      z.string().min(1),
  private:   z.boolean().default(true),
});

const HiringRoleSchema = z.object({
  title:        z.string().min(1).max(300),
  dept:         z.string().min(1),
  stage:        z.enum(['screening','technical','interview','offer','hired','rejected']).default('screening'),
  candidates:   z.number().int().min(0).default(0),
  deadline:     z.string().datetime().optional(),
  urgency:      z.string().default('Normal'),
  urgencyColor: z.string().default('var(--blue)'),
  open:         z.boolean().default(true),
});

@Injectable()
export class HrService {
  constructor(private readonly prisma: PrismaService) {}

  async getNotes(requesterId: string, subjectId?: string) {
    return this.prisma.hrNote.findMany({
      where: subjectId ? { subjectId } : {},
      include: {
        subject: { select: { id: true, name: true, initials: true } },
        author:  { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createNote(dto: any, authorId: string) {
    const data = parseInput(HrNoteSchema, dto);
    const user = await this.prisma.user.findUnique({ where: { id: data.subjectId } });
    if (!user) throw new NotFoundException('Usuário não encontrado');
    return this.prisma.hrNote.create({ data: { ...data, authorId } as any });
  }

  async deleteNote(id: string, requesterId: string) {
    const note = await this.prisma.hrNote.findUnique({ where: { id } });
    if (!note) throw new NotFoundException('Nota não encontrada');
    if (note.authorId !== requesterId) throw new ForbiddenException('Apenas o autor pode remover');
    await this.prisma.hrNote.delete({ where: { id } });
    return { message: 'Nota removida' };
  }

  async getHiringRoles() {
    return this.prisma.hiringRole.findMany({ orderBy: { createdAt: 'desc' } });
  }

  async createHiringRole(dto: any) {
    const data = parseInput(HiringRoleSchema, dto);
    return this.prisma.hiringRole.create({
      data: { ...data, deadline: data.deadline ? new Date(data.deadline) : undefined } as any,
    });
  }

  async updateHiringRole(id: string, dto: any) {
    const data = parseInput(HiringRoleSchema.partial(), dto);

    // Id que não existe é 404, não erro do servidor (divergência 16 do
    // `docs/contract-divergences.md`): o `update` do Prisma estourava e virava 500.
    const existe = await this.prisma.hiringRole.findUnique({ where: { id }, select: { id: true } });
    if (!existe) throw new NotFoundException('Vaga não encontrada');

    try {
      return await this.prisma.hiringRole.update({ where: { id }, data: data as any });
    } catch (erro) {
      // Corrida: outra requisição apagou a vaga entre a checagem e o update. O P2025 não
      // chega ao filtro que o traduz, então a tradução para 404 fica aqui.
      if ((erro as any)?.code === 'P2025') throw new NotFoundException('Vaga não encontrada');
      throw erro;
    }
  }

  /**
   * Pulse: pesquisa mais recente, últimos kudos e os agregados que a tela mostra.
   *
   * Tudo sai das tabelas que existem (`PulseSurvey`, `Kudos`, `User`). O que não
   * tem fonte — categoria do kudo e reação — vem `null`, e a tela mostra
   * "indisponível" em vez de número inventado (#416).
   */
  async getPulse() {
    const agora   = new Date();
    const inicioMes = new Date(agora.getFullYear(), agora.getMonth(), 1);

    const [survey, kudos, kudosDoMes, pessoasTotal] = await Promise.all([
      this.prisma.pulseSurvey.findFirst({ orderBy: { createdAt: 'desc' } }),
      this.prisma.kudos.findMany({
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: {
          giver:    { select: { id: true, name: true } },
          receiver: { select: { id: true, name: true } },
        },
      }),
      this.prisma.kudos.findMany({
        where: { createdAt: { gte: inicioMes } },
        select: { toId: true },
      }),
      this.prisma.user.count({ where: { accountStatus: 'active' } }),
    ]);

    const porPessoa = new Map<string, number>();
    for (const k of kudosDoMes) porPessoa.set(k.toId, (porPessoa.get(k.toId) ?? 0) + 1);

    const topo = [...porPessoa.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([id, total]) => ({ id, total }));

    const pessoasDoTopo = topo.length
      ? await this.prisma.user.findMany({
          where: { id: { in: topo.map(t => t.id) } },
          select: { id: true, name: true, initials: true },
        })
      : [];

    const topReconhecidos = topo.map(t => {
      const pessoa = pessoasDoTopo.find(p => p.id === t.id);
      return { id: t.id, nome: pessoa?.name ?? '—', iniciais: pessoa?.initials ?? '', kudos: t.total };
    });

    return {
      survey,
      kudos,
      agregados: {
        /** Kudos dados no mês corrente. */
        totalMes: kudosDoMes.length,
        /** Quantas pessoas diferentes receberam kudo no mês. */
        pessoasReconhecidas: porPessoa.size,
        /** Pessoas ativas na empresa, para a razão "x de y". */
        pessoasTotal,
        /** Top 5 de quem mais recebeu kudo no mês. */
        topReconhecidos,
        /** Saúde do time = satisfação da última pesquisa (0–100). Sem pesquisa: null. */
        saude: survey?.satisfaction ?? null,
        /** Kudos não têm categoria no schema: null em vez de categoria inventada. */
        categoriasMes: null,
        /** Não existe tabela de reação a kudo: null. */
        reacoesEnviadas: null,
      },
    };
  }

  async createKudos(giverId: string, dto: { toId: string; message: string }) {
    return this.prisma.kudos.create({ data: { giverId, toId: dto.toId, message: dto.message } });
  }
}