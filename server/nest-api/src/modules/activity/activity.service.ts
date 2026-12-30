import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.module';

@Injectable()
export class ActivityService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(limit = 20) {
    const acts = await this.prisma.activity.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: { user: { select: { id: true, name: true, initials: true, avatarGradient: true } } },
    });
    return acts.map(a => ({
      id:        a.id,
      text:      a.text,
      boldParts: a.boldParts,
      dotColor:  a.dotColor,
      time:      this.formatTime(a.createdAt),
      // O instante também vai: a linha do tempo da pessoa agrupa por dia.
      createdAt: a.createdAt,
      user:      a.user,
    }));
  }

  private formatTime(date: Date): string {
    const diff = Date.now() - new Date(date).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 60) return `Há ${mins} min`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `Há ${hrs}h`;
    return `Há ${Math.floor(hrs / 24)} dias`;
  }
}
