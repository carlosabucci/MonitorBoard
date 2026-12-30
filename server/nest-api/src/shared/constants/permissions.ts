import { RoleName, Permission } from '../types/role.types';

export const ROLE_PERMISSIONS: Record<RoleName, Permission[] | ['*']> = {
  owner:           ['*'],
  admin:           [
    'view:payroll', 'view:finance_reports', 'view:hr_notes', 'manage:hiring', 'view:audit_logs',
    'view:team_performance', 'view:org_chart', 'manage:users', 'manage:roles',
    'manage:projects', 'manage:integrations', 'approve:deploy', 'approve:pr',
    'invite:member', 'create:announcement', 'delete:any', 'view:all_messages',
  ],
  manager:         [
    'view:team_performance', 'view:org_chart', 'manage:projects',
    'invite:member', 'create:announcement', 'approve:pr',
  ],
  tech_lead:       [
    'view:team_performance', 'manage:projects', 'approve:deploy', 'approve:pr',
  ],
  team_lead:       [
    'view:team_performance', 'manage:projects', 'approve:pr',
  ],
  hr:              [
    'view:hr_notes', 'manage:hiring', 'view:team_performance', 'view:org_chart',
    'manage:users', 'invite:member',
  ],
  // Quem recruta é quem mexe no funil: candidato e entrevista exigem
  // `manage:hiring` desde a #963, e o recrutador é o cargo que faz isso.
  recruiter:       ['view:org_chart', 'invite:member', 'view:hr_notes', 'manage:hiring'],
  finance:         ['view:payroll', 'view:finance_reports'],
  legal:           ['view:hr_notes', 'view:audit_logs'],
  data_analyst:    ['view:team_performance', 'view:finance_reports'],
  senior_dev:      ['approve:pr', 'approve:deploy'],
  junior_dev:      [],
  devops:          ['approve:deploy', 'manage:integrations'],
  qa_engineer:     ['approve:pr'],
  senior_designer: [],
  junior_designer: [],
  senior_pm:       ['view:team_performance', 'manage:projects'],
  junior_pm:       ['view:team_performance'],
  employee:        [],
  intern:          [],
  pending:         [],
};

export const ROLE_META: Record<RoleName, { label: string; color: string }> = {
  owner:           { label: 'Owner',           color: '#5856d6' },
  admin:           { label: 'Admin',            color: '#0071e3' },
  manager:         { label: 'Manager',          color: '#ff9500' },
  tech_lead:       { label: 'Tech Lead',        color: '#af52de' },
  team_lead:       { label: 'Team Lead',        color: '#32ade6' },
  hr:              { label: 'RH / Pessoas',     color: '#ff6b6b' },
  recruiter:       { label: 'Recrutamento',     color: '#4ecdc4' },
  finance:         { label: 'Financeiro',       color: '#28cd41' },
  legal:           { label: 'Jurídico',         color: '#8e8e93' },
  data_analyst:    { label: 'Data Analyst',     color: '#5856d6' },
  senior_dev:      { label: 'Senior Dev',       color: '#0071e3' },
  junior_dev:      { label: 'Junior Dev',       color: '#32ade6' },
  devops:          { label: 'DevOps',           color: '#ff3b30' },
  qa_engineer:     { label: 'QA Engineer',      color: '#ff9500' },
  senior_designer: { label: 'Senior Designer',  color: '#af52de' },
  junior_designer: { label: 'Junior Designer',  color: '#d63384' },
  senior_pm:       { label: 'Senior PM',        color: '#ff6b35' },
  junior_pm:       { label: 'Junior PM',        color: '#ffd166' },
  employee:        { label: 'Funcionário',      color: '#636e72' },
  intern:          { label: 'Estagiário',       color: '#b2bec3' },
  pending:         { label: 'Aguardando',       color: '#fdcb6e' },
};

export function hasPermission(role: RoleName, permission: Permission): boolean {
  const perms = ROLE_PERMISSIONS[role];
  if (!perms) return false;
  // Type-safe wildcard check: owner has ['*'] which grants all permissions
  if ((perms as string[]).includes('*')) return true;
  return (perms as Permission[]).includes(permission);
}