import { Controller, Get, Param, Version } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiOkResponse } from '@nestjs/swagger';
import { CargoRespostaDto, PermissaoConcedidaRespostaDto } from './dto/role-response.dto';
import { RolesService } from './roles.service';
import { Auth, Public } from '../../shared/decorators';
import { RoleName, Permission } from '../../shared/types/role.types';

@ApiTags('Roles')
@Controller('roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Listar todos os cargos e suas permissões' })
  @ApiOkResponse({ type: [CargoRespostaDto] })
  findAll() {
    return this.rolesService.getRoles();
  }

  @Auth()
  @Get(':roleName/permissions')
  @ApiOperation({ summary: 'Permissões de um cargo específico' })
  @ApiOkResponse({ type: CargoRespostaDto })
  getPermissions(@Param('roleName') roleName: RoleName) {
    return this.rolesService.getRolePermissions(roleName);
  }

  @Auth()
  @Get(':roleName/check/:permission')
  @ApiOperation({ summary: 'Verificar se cargo tem permissão específica' })
  @ApiOkResponse({ type: PermissaoConcedidaRespostaDto })
  check(@Param('roleName') roleName: RoleName, @Param('permission') permission: Permission) {
    return this.rolesService.checkPermission(roleName, permission);
  }
}
