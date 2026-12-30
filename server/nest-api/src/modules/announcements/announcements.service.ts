import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.module';
import { z } from 'zod';
import { parseInput } from '../../shared/pipes/zod-validation.pipe';

const AnnouncementSchema = z.object({
  title:    z.string().min(1).max(300),
  body:     z.string().min(1),
  tag:      z.string().default('Update'),
  tagBg:    z.string().default('var(--blue-tint)'),
  tagColor: z.string().default('var(--blue)'),
  pinned:   z.boolean().default(false),
});

@Injectable()
export class AnnouncementsService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.announcement.findMany({ orderBy: [{ pinned: 'desc' }, { createdAt: 'desc' }] });
  }

  findOne(id: string) {
    return this.prisma.announcement.findUnique({ where: { id } });
  }

  async create(dto: any, authorId: string) {
    const data = parseInput(AnnouncementSchema, dto);
    const ann  = await this.prisma.announcement.create({ data: { ...data, authorId } as any });
    await this.prisma.activity.create({
      data: { userId: authorId, text: `publicou o comunicado {${ann.title}}`, boldParts: [ann.title], dotColor: 'var(--orange)' },
    });
    return ann;
  }

  async update(id: string, dto: any) {
    const exists = await this.findOne(id);
    if (!exists) throw new NotFoundException('Comunicado não encontrado');
    return this.prisma.announcement.update({ where: { id }, data: parseInput(AnnouncementSchema.partial(), dto) as any });
  }

  async remove(id: string) {
    const exists = await this.findOne(id);
    if (!exists) throw new NotFoundException('Comunicado não encontrado');
    await this.prisma.announcement.delete({ where: { id } });
    return { message: 'Comunicado removido' };
  }
}