import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiOkResponse } from '@nestjs/swagger';
import { AppService } from './app.service';

@ApiTags('Health')
@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  @ApiOperation({ summary: 'Health check' })
  @ApiOkResponse({
    description: 'Estado da API e das dependências.',
    schema: {
      type: 'object',
      properties: {
        status: { type: 'string', example: 'ok' },
        uptime: { type: 'number', example: 1234.5 },
        version: { type: 'string', example: '3.1.0' },
        checks: { type: 'object', additionalProperties: { type: 'string' } },
      },
    },
  })
  getHealth() {
    return this.appService.getHealth();
  }
}
