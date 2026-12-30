import {
  Controller, Get, Patch, Delete, Body, Param, Query, HttpCode, HttpStatus, Version,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery, ApiOkResponse } from '@nestjs/swagger';
import {
  PaginaDeUsuariosRespostaDto, UsuarioDetalhadoRespostaDto, UsuarioPublicoRespostaDto,
  PreferenciasRespostaDto,
} from './dto/user-response.dto';
import { MensagemRespostaDto } from '../auth/dto/auth-response.dto';
import { UsersService } from './users.service';
import { Auth, CurrentUser, IpAddress, Permissions } from '../../shared/decorators';

@ApiTags('Users')
@Controller('users')

@Auth()
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @ApiOperation({ summary: 'Listar usuários' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiOkResponse({ type: PaginaDeUsuariosRespostaDto })
  findAll(
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Query('search') search?: string,
  ) {
    return this.usersService.findAll(+page, +limit, search);
  }

  @Get('pending')
  @Permissions('manage:roles')
  @ApiOperation({ summary: 'Usuários aguardando atribuição de cargo' })
  @ApiOkResponse({ type: [UsuarioPublicoRespostaDto] })
  getPending() {
    return this.usersService.getPendingUsers();
  }

  @Get('me/preferences')
  @ApiOperation({ summary: 'Obter preferências do usuário autenticado' })
  @ApiOkResponse({ type: PreferenciasRespostaDto })
  getPreferences(@CurrentUser('id') userId: string) {
    return this.usersService.getPreferences(userId);
  }

  @Patch('me/preferences')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Atualizar preferências do usuário autenticado', description: 'Merge raso: a chave que não veio continua gravada.' })
  @ApiOkResponse({ type: PreferenciasRespostaDto })
  updatePreferences(
    @CurrentUser('id') userId: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.usersService.updatePreferences(userId, body);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Buscar usuário por ID' })
  @ApiOkResponse({ type: UsuarioDetalhadoRespostaDto })
  findOne(@Param('id') id: string) {
    return this.usersService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Atualizar dados do usuário' })
  @ApiOkResponse({ type: UsuarioPublicoRespostaDto })
  update(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser('id') actorId: string,
    @IpAddress() ip: string,
  ) {
    return this.usersService.update(id, body, actorId, ip);
  }

  @Patch(':id/role')
  @Permissions('manage:roles')
  @ApiOperation({ summary: 'Atribuir cargo ao usuário (admin/owner)' })
  @ApiOkResponse({ type: UsuarioPublicoRespostaDto })
  assignRole(
    @Param('id') id: string,
    @Body() body: { roleName: string },
    @CurrentUser('id') actorId: string,
    @IpAddress() ip: string,
  ) {
    return this.usersService.assignRole(id, body, actorId, ip);
  }

  @Patch(':id/suspend')
  @Permissions('manage:users')
  @ApiOperation({ summary: 'Suspender conta de usuário' })
  @ApiOkResponse({ type: UsuarioPublicoRespostaDto })
  suspend(
    @Param('id') id: string,
    @CurrentUser('id') actorId: string,
    @IpAddress() ip: string,
  ) {
    return this.usersService.suspend(id, actorId, ip);
  }

  @Patch(':id/restore')
  @Permissions('manage:users')
  @ApiOperation({ summary: 'Restaurar conta suspensa' })
  @ApiOkResponse({ type: UsuarioPublicoRespostaDto })
  restore(
    @Param('id') id: string,
    @CurrentUser('id') actorId: string,
    @IpAddress() ip: string,
  ) {
    return this.usersService.restore(id, actorId, ip);
  }

  @Delete('me')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Excluir a própria conta (soft delete)' })
  @ApiOkResponse({ type: MensagemRespostaDto })
  deleteOwnAccount(
    @CurrentUser('id') userId: string,
    @IpAddress() ip: string,
  ) {
    return this.usersService.deleteOwnAccount(userId, ip);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @Permissions('delete:any')
  @ApiOperation({ summary: 'Remover usuário (soft delete)' })
  @ApiOkResponse({ type: MensagemRespostaDto })
  remove(
    @Param('id') id: string,
    @CurrentUser('id') actorId: string,
    @IpAddress() ip: string,
  ) {
    return this.usersService.softDelete(id, actorId, ip);
  }

}
