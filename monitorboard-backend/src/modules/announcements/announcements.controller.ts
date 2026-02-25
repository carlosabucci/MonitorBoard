import { Controller, Get, Post, Patch, Delete, Body, Param, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { AnnouncementsService } from './announcements.service';
import { Auth, CurrentUser, Permissions } from '../../shared/decorators';

@ApiTags('Announcements')
@Controller({ path: 'announcements', version: '1' })
@Auth()
export class AnnouncementsController {
  constructor(private readonly announcementsService: AnnouncementsService) {}

  @Get()
  findAll() { return this.announcementsService.findAll(); }

  @Get(':id')
  findOne(@Param('id') id: string) { return this.announcementsService.findOne(id); }

  @Post()
  @Permissions('create:announcement')
  create(@Body() body: any, @CurrentUser('id') uid: string) { return this.announcementsService.create(body, uid); }

  @Patch(':id')
  @Permissions('create:announcement')
  update(@Param('id') id: string, @Body() body: any) { return this.announcementsService.update(id, body); }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @Permissions('delete:any')
  remove(@Param('id') id: string) { return this.announcementsService.remove(id); }
}