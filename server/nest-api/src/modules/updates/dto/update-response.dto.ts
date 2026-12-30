import { ApiProperty } from '@nestjs/swagger';

/** Uma plataforma do manifesto do Tauri (#837). */
export class PlataformaDoManifestoDto {
  @ApiProperty({ description: 'Assinatura do bundle, que o updater confere.' })
  signature: string;

  @ApiProperty({ description: 'URL do bundle.' })
  url: string;
}

/**
 * `GET /updates/latest`: o manifesto que o Tauri updater lê (#837).
 *
 * Responde 404 quando não há atualização configurada — o updater entende os dois.
 */
export class ManifestoDeAtualizacaoRespostaDto {
  @ApiProperty({ example: '3.2.0' })
  version: string;

  @ApiProperty({ example: 'Correções de contraste e busca global.' })
  notes: string;

  @ApiProperty({ example: '2026-12-30T12:00:00.000Z' })
  pub_date: string;

  @ApiProperty({
    type: Object,
    description: 'Mapa plataforma → { signature, url }, como o Tauri espera.',
    example: { 'windows-x86_64': { signature: 'dW50cnVzdGVk', url: 'https://exemplo.com/MonitorBoard_3.2.0.nsis.zip' } },
  })
  platforms: Record<string, PlataformaDoManifestoDto>;
}
