import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.module';
import { z } from 'zod';

const OkrSchema = z.object({
  title:       z.string().min(1).max(300),
  description: z.string().optional(),
  progress:    z.number().min(0).max(100).default(0),
  colorClass:  z.string().default('okr-blue'),
  quarter:     z.string().default('Q1'),
  year:        z.number().int().default(2025),
  projectId:   z.string().optional(),
});

@Injectable()
export class OkrService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.oKR.findMany({ orderBy: { progress: 'desc' } });
  }

  findOne(id: string) {
    return this.prisma.oKR.findUnique({ where: { id } });
  }

  create(dto: any) {
    return this.prisma.oKR.create({ data: OkrSchema.parse(dto) as any });
  }

  async update(id: string, dto: any) {
    const exists = await this.findOne(id);
    if (!exists) throw new NotFoundException('OKR não encontrado');
    return this.prisma.oKR.update({ where: { id }, data: OkrSchema.partial().parse(dto) as any });
  }

  async remove(id: string) {
    await this.prisma.oKR.delete({ where: { id } });
    return { message: 'OKR removido' };
  }
}