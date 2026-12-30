import { ApiProperty } from '@nestjs/swagger';

/** Quem criou o evento. */
export class CriadorDoEventoDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'Ana Ribeiro' })
  name: string;

  @ApiProperty({ example: 'AR' })
  initials: string;
}

/** Quem participa. */
export class ParticipanteDoEventoDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'Diego Prado' })
  name: string;

  @ApiProperty({ example: 'DP' })
  initials: string;

  @ApiProperty({ example: 'linear-gradient(135deg,#11998e,#38ef7d)' })
  avatarGradient: string;
}

/** O evento do calendário como a API devolve (#837). */
export class EventoRespostaDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'Revisão de sprint' })
  title: string;

  @ApiProperty({ nullable: true, example: 'Fechar o que entrou na semana.' })
  description: string | null;

  @ApiProperty({ example: '2027-01-05' })
  date: string;

  @ApiProperty({ nullable: true, example: '14:00' })
  time: string | null;

  @ApiProperty({ nullable: true, example: '15:00' })
  endTime: string | null;

  @ApiProperty({ example: 'var(--blue)' })
  color: string;

  @ApiProperty({ enum: ['event', 'meeting'], example: 'meeting' })
  type: string;

  @ApiProperty({ example: '2026-12-30T12:00:00.000Z' })
  createdAt: Date;

  @ApiProperty({ example: '2026-12-30T12:00:00.000Z' })
  updatedAt: Date;

  @ApiProperty({ type: CriadorDoEventoDto, nullable: true })
  creator: CriadorDoEventoDto | null;

  @ApiProperty({ type: [ParticipanteDoEventoDto] })
  attendees: ParticipanteDoEventoDto[];
}
