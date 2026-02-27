import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY, PERMISSIONS_KEY } from '../decorators';
import { RoleName, Permission } from '../types/role.types';
import { hasPermission } from '../constants/permissions';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<RoleName[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const requiredPermissions = this.reflector.getAllAndOverride<Permission[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles?.length && !requiredPermissions?.length) {
      return true;
    }

    const { user } = context.switchToHttp().getRequest();
    if (!user) throw new ForbiddenException('Acesso negado');

    if (user.roleName === 'pending') {
      throw new ForbiddenException('Seu cargo ainda não foi atribuído. Aguarde aprovação de um administrador.');
    }

    if (user.roleName === 'owner') return true;

    if (requiredRoles?.length) {
      const hasRole = requiredRoles.includes(user.roleName);
      if (!hasRole) throw new ForbiddenException('Cargo sem permissão para este recurso');
    }

    if (requiredPermissions?.length) {
      const hasPerm = requiredPermissions.every(p => hasPermission(user.roleName, p));
      if (!hasPerm) throw new ForbiddenException(`Sem permissão: ${requiredPermissions.join(', ')}`);
    }

    return true;
  }
}