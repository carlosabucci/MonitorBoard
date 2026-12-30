import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.module';
import { z } from 'zod';
import { parseInput } from '../../shared/pipes/zod-validation.pipe';

const OkrSchema = z.object({
  title:       z.string().min(1).max(300),
  description: z.string().optional(),
  progress:    z.number().min(0).max(100).default(0),
  colorClass:  z.string().default('okr-blue'),
  quarter:     z.string().default('Q1'),
  year:        z.number().int().default(2025),
  projectId:   z.string().optional(),
  // Escopo do objetivo: "company" (toda a empresa) ou "team". Opcional, como no Rust.
  scope:       z.string().optional(),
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
    return this.prisma.oKR.create({ data: parseInput(OkrSchema, dto) as any });
  }

  async update(id: string, dto: any) {
    const exists = await this.findOne(id);
    if (!exists) throw new NotFoundException('OKR não encontrado');
    return this.prisma.oKR.update({ where: { id }, data: parseInput(OkrSchema.partial(), dto) as any });
  }

  async remove(id: string) {
    // Id que não existe é 404, não erro do servidor (divergência 15 do
    // `docs/contract-divergences.md`): o `delete` do Prisma estoura P2025 e virava 500.
    const existe = await this.prisma.oKR.findUnique({ where: { id }, select: { id: true } });
    if (!existe) throw new NotFoundException('OKR não encontrado');

    try {
      await this.prisma.oKR.delete({ where: { id } });
    } catch (erro) {
      // Corrida: outra requisição apagou entre a checagem e o delete. O P2025 não chega
      // ao filtro que o traduz (o `HttpExceptionsFilter` responde tudo), então a
      // tradução para 404 fica aqui.
      if ((erro as any)?.code === 'P2025') throw new NotFoundException('OKR não encontrado');
      throw erro;
    }

    return { message: 'OKR removido' };
  }
}