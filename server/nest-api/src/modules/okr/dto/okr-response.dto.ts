import { ApiProperty } from '@nestjs/swagger';

/** O objetivo como `GET /okr` devolve (#837). */
export class OkrRespostaDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'Reduzir o tempo de resposta do suporte' })
  title: string;

  @ApiProperty({ required: false, nullable: true })
  description?: string | null;

  @ApiProperty({ example: 40, description: 'De 0 a 100.' })
  progress: number;

  @ApiProperty({ example: 'okr-blue', description: 'Classe de cor que a tela aplica.' })
  colorClass: string;

  @ApiProperty({ example: 'Q1' })
  quarter: string;

  @ApiProperty({ example: 2026 })
  year: number;

  @ApiProperty({ required: false, nullable: true })
  projectId?: string | null;

  @ApiProperty({ required: false, nullable: true, enum: ['company', 'team'], description: 'Escopo do objetivo. Nulo = não definido.' })
  scope?: string | null;

  @ApiProperty({ example: '2026-12-30T12:00:00.000Z' })
  createdAt: Date;

  @ApiProperty({ example: '2026-12-30T12:00:00.000Z' })
  updatedAt: Date;
}
