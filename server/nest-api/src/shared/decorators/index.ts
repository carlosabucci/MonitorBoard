import { createParamDecorator, ExecutionContext, SetMetadata, applyDecorators, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiUnauthorizedResponse, ApiForbiddenResponse } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Permission } from '../types/role.types';
import { RoleName } from '../types/role.types';
import type { Request } from 'express';
import { ipDoCliente } from '../http/ip-do-cliente';

export const ROLES_KEY = 'roles';
export const PERMISSIONS_KEY = 'permissions';
export const IS_PUBLIC_KEY = 'isPublic';

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const Roles = (...roles: RoleName[]) => SetMetadata(ROLES_KEY, roles);

export const Permissions = (...permissions: Permission[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

export const Auth = (...permissions: Permission[]) =>
  applyDecorators(
    UseGuards(JwtAuthGuard, RolesGuard),
    ApiBearerAuth('access-token'),
    ApiUnauthorizedResponse({ description: 'Token inválido ou expirado' }),
    ApiForbiddenResponse({ description: 'Sem permissão para este recurso' }),
    ...(permissions.length ? [Permissions(...permissions)] : []),
  );

type RequisicaoComUsuario = { user?: Record<string, unknown> };

export const CurrentUser = createParamDecorator(
  (data: string | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest<RequisicaoComUsuario>();
    const user = request.user;
    return data ? user?.[data] : user;
  },
);

export const IpAddress = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string => {
    // `req.ip`, não `x-forwarded-for[0]`: o primeiro valor do cabeçalho é o que
    // o cliente escreveu, e este IP vai para a auditoria (auditoria S4).
    const request = ctx.switchToHttp().getRequest<Request>();
    return ipDoCliente(request);
  },
);
