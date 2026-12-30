import { ApiProperty } from '@nestjs/swagger';

/** Quem fez a atividade: é o que permite a linha do tempo de uma pessoa. */
export class AutorDaAtividadeDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'Ana Ribeiro' })
  name: string;

  @ApiProperty({ example: 'AR' })
  initials: string;

  @ApiProperty({ required: false, nullable: true })
  avatarGradient?: string | null;
}

/** Uma linha do feed de atividades (#837). */
export class AtividadeRespostaDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'Ana moveu {3 tarefas} para Concluída', description: 'O texto com os trechos em destaque entre chaves.' })
  text: string;

  @ApiProperty({ type: [String], example: ['3 tarefas'], description: 'Os trechos que a tela pinta em negrito.' })
  boldParts: string[];

  @ApiProperty({ example: 'var(--blue)' })
  dotColor: string;

  @ApiProperty({ example: 'Há 12 min', description: 'Tempo relativo já em português, pronto para a tela.' })
  time: string;

  @ApiProperty({ example: '2026-12-30T12:48:00.000Z', description: 'O instante: a linha do tempo da pessoa agrupa por dia.' })
  createdAt: Date;

  @ApiProperty({ type: AutorDaAtividadeDto, required: false, nullable: true })
  user?: AutorDaAtividadeDto | null;
}
