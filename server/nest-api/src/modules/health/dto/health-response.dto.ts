import { ApiProperty } from '@nestjs/swagger';

/** `GET /health/live`: o processo está de pé (#837). */
export class SinalDeVidaRespostaDto {
  @ApiProperty({ enum: ['ok'], example: 'ok' })
  status: string;

  @ApiProperty({ example: '2026-12-30T12:00:00.000Z' })
  timestamp: string;
}

/** O check do banco. */
export class CheckDoBancoDto {
  @ApiProperty({ enum: ['ok', 'down'], example: 'ok' })
  status: string;

  @ApiProperty({ required: false, example: 3, description: 'Latência da consulta, quando respondeu.' })
  latencyMs?: number;

  @ApiProperty({ required: false, example: 'banco não respondeu em 2000ms' })
  detail?: string;
}

/** Os checks que a prontidão roda. */
export class ChecksDaProntidaoDto {
  @ApiProperty({ type: CheckDoBancoDto })
  database: CheckDoBancoDto;
}

/**
 * `GET /health/ready`: a API consegue atender (#837).
 *
 * 503 quando o banco não responde ou quando o processo já recebeu `SIGTERM`
 * — é assim que o balanceador para de mandar tráfego antes de o processo fechar.
 */
export class ProntidaoRespostaDto {
  @ApiProperty({ enum: ['ok', 'degraded', 'down'], example: 'ok' })
  status: string;

  @ApiProperty({ example: '2026-12-30T12:00:00.000Z' })
  timestamp: string;

  @ApiProperty({ type: ChecksDaProntidaoDto, required: false })
  checks?: ChecksDaProntidaoDto;

  @ApiProperty({ required: false, example: 'desligando', description: 'Presente quando o 503 é o desligamento, não o banco.' })
  detail?: string;
}
