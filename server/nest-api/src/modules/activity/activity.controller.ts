import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { ActivityService } from './activity.service';
import { Auth } from '../../shared/decorators';

@ApiTags('Activity')
@Controller({ path: 'activity', version: '1' })
@Auth()
export class ActivityController {
  constructor(private readonly activityService: ActivityService) {}

  @Get()
  @ApiOperation({ summary: 'Feed de atividades recentes' })
  findAll(@Query('limit') limit = 20) {
    return this.activityService.findAll(+limit);
  }
}