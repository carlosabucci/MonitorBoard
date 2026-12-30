export type RoleName =
  | 'owner' | 'admin' | 'manager' | 'tech_lead' | 'team_lead'
  | 'hr' | 'recruiter' | 'finance' | 'legal' | 'data_analyst'
  | 'senior_dev' | 'junior_dev' | 'devops' | 'qa_engineer'
  | 'senior_designer' | 'junior_designer' | 'senior_pm' | 'junior_pm'
  | 'employee' | 'intern' | 'pending';

export type Permission =
  | 'view:payroll'
  | 'view:finance_reports'
  | 'view:hr_notes'
  | 'manage:hiring'
  | 'view:audit_logs'
  | 'view:team_performance'
  | 'view:org_chart'
  | 'manage:users'
  | 'manage:roles'
  | 'manage:projects'
  | 'manage:integrations'
  | 'approve:deploy'
  | 'approve:pr'
  | 'invite:member'
  | 'create:announcement'
  | 'delete:any'
  | 'view:all_messages';
