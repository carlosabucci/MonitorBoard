import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.module';
import { z } from 'zod';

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
    const data = HrNoteSchema.parse(dto);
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
    const data = HiringRoleSchema.parse(dto);
    return this.prisma.hiringRole.create({
      data: { ...data, deadline: data.deadline ? new Date(data.deadline) : undefined } as any,
    });
  }

  async updateHiringRole(id: string, dto: any) {
    const data = HiringRoleSchema.partial().parse(dto);
    return this.prisma.hiringRole.update({ where: { id }, data: data as any });
  }

  async getPulse() {
    const latest = await this.prisma.pulseSurvey.findFirst({ orderBy: { createdAt: 'desc' } });
    const kudos  = await this.prisma.kudos.findMany({
      take: 10,
      orderBy: { createdAt: 'desc' },
      include: {
        giver:    { select: { id: true, name: true } },
        receiver: { select: { id: true, name: true } },
      },
    });
    return { survey: latest, kudos };
  }

  async createKudos(giverId: string, dto: { toId: string; message: string }) {
    return this.prisma.kudos.create({ data: { giverId, toId: dto.toId, message: dto.message } });
  }
}