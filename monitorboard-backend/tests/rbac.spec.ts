import { hasPermission, ROLE_PERMISSIONS } from '../src/shared/constants/permissions';
import { RoleName, Permission } from '../src/shared/types/role.types';

describe('RBAC — hasPermission()', () => {
  describe('Owner', () => {
    it('should have wildcard access', () => {
      expect(hasPermission('owner', 'view:payroll')).toBe(true);
      expect(hasPermission('owner', 'manage:roles')).toBe(true);
      expect(hasPermission('owner', 'delete:any')).toBe(true);
    });
  });

  describe('Admin', () => {
    it('should have all listed permissions', () => {
      expect(hasPermission('admin', 'view:payroll')).toBe(true);
      expect(hasPermission('admin', 'manage:roles')).toBe(true);
      expect(hasPermission('admin', 'delete:any')).toBe(true);
    });
  });

  describe('Finance', () => {
    it('should only see financial data', () => {
      expect(hasPermission('finance', 'view:payroll')).toBe(true);
      expect(hasPermission('finance', 'view:finance_reports')).toBe(true);
      expect(hasPermission('finance', 'manage:roles')).toBe(false);
      expect(hasPermission('finance', 'delete:any')).toBe(false);
    });
  });

  describe('HR', () => {
    it('should access hr notes but not finance', () => {
      expect(hasPermission('hr', 'view:hr_notes')).toBe(true);
      expect(hasPermission('hr', 'manage:users')).toBe(true);
      expect(hasPermission('hr', 'view:payroll')).toBe(false);
      expect(hasPermission('hr', 'delete:any')).toBe(false);
    });
  });

  describe('Junior Dev', () => {
    it('should have no special permissions', () => {
      const perms: Permission[] = ['view:payroll','view:hr_notes','manage:roles','delete:any'];
      perms.forEach(p => expect(hasPermission('junior_dev', p)).toBe(false));
    });
  });

  describe('Pending', () => {
    it('should have zero permissions', () => {
      expect(hasPermission('pending', 'view:payroll')).toBe(false);
      expect(hasPermission('pending', 'view:org_chart')).toBe(false);
    });
  });

  describe('Senior Dev', () => {
    it('should only approve pr and deploy', () => {
      expect(hasPermission('senior_dev', 'approve:pr')).toBe(true);
      expect(hasPermission('senior_dev', 'approve:deploy')).toBe(true);
      expect(hasPermission('senior_dev', 'view:payroll')).toBe(false);
    });
  });

  describe('All roles defined', () => {
    const expectedRoles: RoleName[] = [
      'owner','admin','manager','tech_lead','team_lead','hr','recruiter',
      'finance','legal','data_analyst','senior_dev','junior_dev','devops',
      'qa_engineer','senior_designer','junior_designer','senior_pm','junior_pm',
      'employee','intern','pending',
    ];
    expectedRoles.forEach(role => {
      it(`should have permissions defined for ${role}`, () => {
        expect(ROLE_PERMISSIONS[role]).toBeDefined();
      });
    });
  });
});
