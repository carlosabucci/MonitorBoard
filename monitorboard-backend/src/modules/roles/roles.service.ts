import { Injectable } from '@nestjs/common';
import { ROLE_PERMISSIONS, ROLE_META, hasPermission } from '../../shared/constants/permissions';
import { RoleName, Permission } from '../../shared/types/role.types';

@Injectable()
export class RolesService {
  getRoles() {
    return Object.entries(ROLE_META).map(([key, meta]) => ({
      key,
      label: meta.label,
      color: meta.color,
      permissions: ROLE_PERMISSIONS[key as RoleName],
    }));
  }

  getRolePermissions(roleName: RoleName) {
    const perms = ROLE_PERMISSIONS[roleName];
    const meta  = ROLE_META[roleName];
    if (!meta) return null;
    return { roleName, label: meta.label, color: meta.color, permissions: perms };
  }

  checkPermission(roleName: RoleName, permission: Permission) {
    return { roleName, permission, allowed: hasPermission(roleName, permission) };
  }
}
