import { ApiProperty } from '@nestjs/swagger';

/** O comunicado como `GET /announcements` devolve (#837). */
export class ComunicadoRespostaDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'Novo horário de expediente' })
  title: string;

  @ApiProperty({ example: 'A partir de janeiro o expediente começa às 9h.' })
  body: string;

  @ApiProperty({ example: 'Update' })
  tag: string;

  @ApiProperty({ example: 'var(--blue-tint)' })
  tagBg: string;

  @ApiProperty({ example: 'var(--blue)' })
  tagColor: string;

  @ApiProperty({ example: false, description: 'Comunicado fixado no topo da lista.' })
  pinned: boolean;

  @ApiProperty({ required: false, nullable: true, description: 'Quem publicou.' })
  authorId?: string | null;

  @ApiProperty({ example: '2026-12-30T12:00:00.000Z' })
  createdAt: Date;

  @ApiProperty({ example: '2026-12-30T12:00:00.000Z' })
  updatedAt: Date;
}
