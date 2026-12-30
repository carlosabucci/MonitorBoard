import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';
import { PERMISSIONS_KEY } from '../decorators';
import { hasPermission } from '../constants/permissions';
import type { RoleName } from '../types/role.types';

/**
 * A permissão de escrever no funil de recrutamento (#963).
 *
 * O controller de RH inteiro exige `view:hr_notes`, que é a permissão de **ler**
 * nota de RH. Escrever candidato e entrevista é escrita sobre dado pessoal, e
 * ganhou permissão própria (`manage:hiring`). Este teste prova as duas metades:
 * quem só lê leva 403, e quem recruta passa.
 */
function contexto(roleName: RoleName) {
  return {
    switchToHttp: () => ({ getRequest: () => ({ user: { roleName } }) }),
    getHandler: () => undefined,
    getClass: () => undefined,
  } as never;
}

function guardaCom(permissoes: string[]) {
  const reflector = {
    getAllAndOverride: (chave: string) => (chave === PERMISSIONS_KEY ? permissoes : undefined),
  } as unknown as Reflector;
  return new RolesGuard(reflector);
}

describe('permissão de escrever no funil (#963)', () => {
  it('quem só lê nota de RH não escreve candidato', () => {
    // `legal` tem exatamente `view:hr_notes` e `view:audit_logs`.
    expect(hasPermission('legal', 'view:hr_notes')).toBe(true);
    expect(hasPermission('legal', 'manage:hiring')).toBe(false);
    expect(() => guardaCom(['manage:hiring']).canActivate(contexto('legal'))).toThrow(ForbiddenException);
  });

  it('quem recruta escreve', () => {
    expect(hasPermission('recruiter', 'manage:hiring')).toBe(true);
    expect(guardaCom(['manage:hiring']).canActivate(contexto('recruiter'))).toBe(true);
  });

  it('admin e hr escrevem, e o dono escreve por ser dono', () => {
    expect(hasPermission('admin', 'manage:hiring')).toBe(true);
    expect(hasPermission('hr', 'manage:hiring')).toBe(true);
    expect(hasPermission('owner', 'manage:hiring')).toBe(true);
  });

  it('ler continua valendo para quem só lê: a permissão nova não fecha a leitura', () => {
    expect(guardaCom(['view:hr_notes']).canActivate(contexto('legal'))).toBe(true);
    expect(guardaCom(['view:hr_notes']).canActivate(contexto('recruiter'))).toBe(true);
  });

  it('cargo sem atribuição não passa, nem com a permissão nova', () => {
    expect(() => guardaCom(['manage:hiring']).canActivate(contexto('pending'))).toThrow(ForbiddenException);
  });
});
