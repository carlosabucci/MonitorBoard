import { ApiProperty } from '@nestjs/swagger';

/** A notificação como `GET /notifications` devolve (#837). */
export class NotificacaoRespostaDto {
  @ApiProperty({ example: '9f1b2c3d-4e5f-4a6b-8c9d-0e1f2a3b4c5d' })
  id: string;

  @ApiProperty({ example: 'bell' })
  icon: string;

  @ApiProperty({ example: '#eef2ff' })
  iconBg: string;

  @ApiProperty({ example: '#2f6fdb' })
  iconColor: string;

  @ApiProperty({ example: 'Nova tarefa' })
  title: string;

  @ApiProperty({ example: 'Ana atribuiu uma tarefa a você' })
  body: string;

  @ApiProperty({ example: 'há 2 min', description: 'Tempo já formatado para a tela.' })
  time: string;

  @ApiProperty({ example: true, description: 'Não lida. Derivado de `readAt`.' })
  isNew: boolean;

  @ApiProperty({ required: false, nullable: true })
  readAt?: string | null;
}

/** `GET /notifications/unread-count`. */
export class ContagemDeNaoLidasDto {
  @ApiProperty({ example: 3 })
  count: number;
}
