//! Cargo e permissão, na matriz que o `RolesGuard` do `NestJS` aplica hoje.
//!
//! São 21 cargos e 17 permissões. O `owner` tem todas; os outros têm a lista do
//! `shared/constants/permissions.ts`. Nada aqui conhece banco nem HTTP.

/// Cargo do usuário, na ordem e nos nomes do enum `RoleName` do Prisma.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RoleName {
    /// Dono da conta: todas as permissões.
    Owner,
    /// Administração.
    Admin,
    /// Gestão.
    Manager,
    /// Liderança técnica.
    TechLead,
    /// Liderança de time.
    TeamLead,
    /// Recursos humanos.
    Hr,
    /// Recrutamento.
    Recruiter,
    /// Financeiro.
    Finance,
    /// Jurídico.
    Legal,
    /// Análise de dados.
    DataAnalyst,
    /// Desenvolvimento sênior.
    SeniorDev,
    /// Desenvolvimento júnior.
    JuniorDev,
    /// Infraestrutura.
    DevOps,
    /// Qualidade.
    QaEngineer,
    /// Design sênior.
    SeniorDesigner,
    /// Design júnior.
    JuniorDesigner,
    /// Produto sênior.
    SeniorPm,
    /// Produto júnior.
    JuniorPm,
    /// Funcionário.
    Employee,
    /// Estagiário.
    Intern,
    /// Conta criada, cargo ainda não atribuído.
    Pending,
}

impl RoleName {
    /// Todos os cargos, na ordem do enum.
    pub const ALL: [Self; 21] = [
        Self::Owner,
        Self::Admin,
        Self::Manager,
        Self::TechLead,
        Self::TeamLead,
        Self::Hr,
        Self::Recruiter,
        Self::Finance,
        Self::Legal,
        Self::DataAnalyst,
        Self::SeniorDev,
        Self::JuniorDev,
        Self::DevOps,
        Self::QaEngineer,
        Self::SeniorDesigner,
        Self::JuniorDesigner,
        Self::SeniorPm,
        Self::JuniorPm,
        Self::Employee,
        Self::Intern,
        Self::Pending,
    ];

    /// Nome que o banco guarda e o token carrega.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Owner => "owner",
            Self::Admin => "admin",
            Self::Manager => "manager",
            Self::TechLead => "tech_lead",
            Self::TeamLead => "team_lead",
            Self::Hr => "hr",
            Self::Recruiter => "recruiter",
            Self::Finance => "finance",
            Self::Legal => "legal",
            Self::DataAnalyst => "data_analyst",
            Self::SeniorDev => "senior_dev",
            Self::JuniorDev => "junior_dev",
            Self::DevOps => "devops",
            Self::QaEngineer => "qa_engineer",
            Self::SeniorDesigner => "senior_designer",
            Self::JuniorDesigner => "junior_designer",
            Self::SeniorPm => "senior_pm",
            Self::JuniorPm => "junior_pm",
            Self::Employee => "employee",
            Self::Intern => "intern",
            Self::Pending => "pending",
        }
    }

    /// Lê o nome gravado na coluna.
    #[must_use]
    pub fn from_db(raw: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|role| role.as_str() == raw)
    }

    /// Permissões que o cargo concede.
    #[must_use]
    pub fn permissions(self) -> &'static [Permission] {
        match self {
            Self::Owner => &Permission::ALL,
            Self::Admin => &[
                Permission::ViewPayroll,
                Permission::ViewFinanceReports,
                Permission::ViewHrNotes,
                Permission::ManageHiring,
                Permission::ViewAuditLogs,
                Permission::ViewTeamPerformance,
                Permission::ViewOrgChart,
                Permission::ManageUsers,
                Permission::ManageRoles,
                Permission::ManageProjects,
                Permission::ManageIntegrations,
                Permission::ApproveDeploy,
                Permission::ApprovePr,
                Permission::InviteMember,
                Permission::CreateAnnouncement,
                Permission::DeleteAny,
                Permission::ViewAllMessages,
            ],
            Self::Manager => &[
                Permission::ViewTeamPerformance,
                Permission::ViewOrgChart,
                Permission::ManageProjects,
                Permission::InviteMember,
                Permission::CreateAnnouncement,
                Permission::ApprovePr,
            ],
            Self::TechLead => &[
                Permission::ViewTeamPerformance,
                Permission::ManageProjects,
                Permission::ApproveDeploy,
                Permission::ApprovePr,
            ],
            Self::TeamLead => &[
                Permission::ViewTeamPerformance,
                Permission::ManageProjects,
                Permission::ApprovePr,
            ],
            Self::Hr => &[
                Permission::ViewHrNotes,
                Permission::ManageHiring,
                Permission::ViewTeamPerformance,
                Permission::ViewOrgChart,
                Permission::ManageUsers,
                Permission::InviteMember,
            ],
            Self::Recruiter => &[
                Permission::ViewOrgChart,
                Permission::InviteMember,
                Permission::ViewHrNotes,
                Permission::ManageHiring,
            ],
            Self::Finance => &[Permission::ViewPayroll, Permission::ViewFinanceReports],
            Self::Legal => &[Permission::ViewHrNotes, Permission::ViewAuditLogs],
            Self::DataAnalyst => &[
                Permission::ViewTeamPerformance,
                Permission::ViewFinanceReports,
            ],
            Self::SeniorDev => &[Permission::ApprovePr, Permission::ApproveDeploy],
            Self::DevOps => &[Permission::ApproveDeploy, Permission::ManageIntegrations],
            Self::QaEngineer => &[Permission::ApprovePr],
            Self::SeniorPm => &[Permission::ViewTeamPerformance, Permission::ManageProjects],
            Self::JuniorPm => &[Permission::ViewTeamPerformance],
            Self::JuniorDev
            | Self::SeniorDesigner
            | Self::JuniorDesigner
            | Self::Employee
            | Self::Intern
            | Self::Pending => &[],
        }
    }

    /// Se o cargo tem a permissão. O `owner` tem todas.
    #[must_use]
    pub fn has_permission(self, permission: Permission) -> bool {
        self.permissions().contains(&permission)
    }

    /// Nome que a tela mostra, igual ao `ROLE_META` do `NestJS`.
    #[must_use]
    pub const fn label(self) -> &'static str {
        match self {
            Self::Owner => "Owner",
            Self::Admin => "Admin",
            Self::Manager => "Manager",
            Self::TechLead => "Tech Lead",
            Self::TeamLead => "Team Lead",
            Self::Hr => "RH / Pessoas",
            Self::Recruiter => "Recrutamento",
            Self::Finance => "Financeiro",
            Self::Legal => "Jurídico",
            Self::DataAnalyst => "Data Analyst",
            Self::SeniorDev => "Senior Dev",
            Self::JuniorDev => "Junior Dev",
            Self::DevOps => "DevOps",
            Self::QaEngineer => "QA Engineer",
            Self::SeniorDesigner => "Senior Designer",
            Self::JuniorDesigner => "Junior Designer",
            Self::SeniorPm => "Senior PM",
            Self::JuniorPm => "Junior PM",
            Self::Employee => "Funcionário",
            Self::Intern => "Estagiário",
            Self::Pending => "Aguardando",
        }
    }

    /// Cor do cargo na tela, igual ao `ROLE_META` do `NestJS`.
    #[must_use]
    pub const fn color(self) -> &'static str {
        match self {
            Self::Owner | Self::DataAnalyst => "#5856d6",
            Self::Admin | Self::SeniorDev => "#0071e3",
            Self::Manager | Self::QaEngineer => "#ff9500",
            Self::TechLead | Self::SeniorDesigner => "#af52de",
            Self::TeamLead | Self::JuniorDev => "#32ade6",
            Self::Hr => "#ff6b6b",
            Self::Recruiter => "#4ecdc4",
            Self::Finance => "#28cd41",
            Self::Legal => "#8e8e93",
            Self::DevOps => "#ff3b30",
            Self::JuniorDesigner => "#d63384",
            Self::SeniorPm => "#ff6b35",
            Self::JuniorPm => "#ffd166",
            Self::Employee => "#636e72",
            Self::Intern => "#b2bec3",
            Self::Pending => "#fdcb6e",
        }
    }
}

/// Permissão que uma rota pode exigir.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Permission {
    /// Ver folha de pagamento.
    ViewPayroll,
    /// Ver relatórios financeiros.
    ViewFinanceReports,
    /// Ver notas de RH.
    ViewHrNotes,
    /// Escrever no funil de recrutamento: candidato, etapa e entrevista.
    ManageHiring,
    /// Ver trilha de auditoria.
    ViewAuditLogs,
    /// Ver desempenho do time.
    ViewTeamPerformance,
    /// Ver organograma.
    ViewOrgChart,
    /// Gerenciar usuários.
    ManageUsers,
    /// Gerenciar cargos.
    ManageRoles,
    /// Gerenciar projetos.
    ManageProjects,
    /// Gerenciar integrações.
    ManageIntegrations,
    /// Aprovar deploy.
    ApproveDeploy,
    /// Aprovar pull request.
    ApprovePr,
    /// Convidar membro.
    InviteMember,
    /// Criar comunicado.
    CreateAnnouncement,
    /// Apagar qualquer coisa.
    DeleteAny,
    /// Ver todas as mensagens.
    ViewAllMessages,
}

impl Permission {
    /// Todas as permissões, na ordem do contrato.
    pub const ALL: [Self; 17] = [
        Self::ViewPayroll,
        Self::ViewFinanceReports,
        Self::ViewHrNotes,
        Self::ManageHiring,
        Self::ViewAuditLogs,
        Self::ViewTeamPerformance,
        Self::ViewOrgChart,
        Self::ManageUsers,
        Self::ManageRoles,
        Self::ManageProjects,
        Self::ManageIntegrations,
        Self::ApproveDeploy,
        Self::ApprovePr,
        Self::InviteMember,
        Self::CreateAnnouncement,
        Self::DeleteAny,
        Self::ViewAllMessages,
    ];

    /// Lê a permissão pelo nome do contrato, como o `:permission` da rota.
    #[must_use]
    pub fn from_db(raw: &str) -> Option<Self> {
        Self::ALL
            .into_iter()
            .find(|permission| permission.as_str() == raw)
    }

    /// Nome que o contrato usa.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::ViewPayroll => "view:payroll",
            Self::ViewFinanceReports => "view:finance_reports",
            Self::ViewHrNotes => "view:hr_notes",
            Self::ManageHiring => "manage:hiring",
            Self::ViewAuditLogs => "view:audit_logs",
            Self::ViewTeamPerformance => "view:team_performance",
            Self::ViewOrgChart => "view:org_chart",
            Self::ManageUsers => "manage:users",
            Self::ManageRoles => "manage:roles",
            Self::ManageProjects => "manage:projects",
            Self::ManageIntegrations => "manage:integrations",
            Self::ApproveDeploy => "approve:deploy",
            Self::ApprovePr => "approve:pr",
            Self::InviteMember => "invite:member",
            Self::CreateAnnouncement => "create:announcement",
            Self::DeleteAny => "delete:any",
            Self::ViewAllMessages => "view:all_messages",
        }
    }
}

/// Estado da conta, o que o `JwtStrategy` confere antes de deixar passar.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AccountStatus {
    /// Conta ativa.
    Active,
    /// Conta criada e ainda sem aprovação: entra na API, mas o cargo `pending` a barra onde há exigência.
    Pending,
    /// Conta suspensa: o token é recusado.
    Suspended,
    /// Conta removida: o token é recusado.
    Deleted,
}

impl AccountStatus {
    /// Lê o nome gravado na coluna.
    #[must_use]
    pub fn from_db(raw: &str) -> Option<Self> {
        match raw {
            "active" => Some(Self::Active),
            "pending" => Some(Self::Pending),
            "suspended" => Some(Self::Suspended),
            "deleted" => Some(Self::Deleted),
            _ => None,
        }
    }

    /// Se a conta pode usar a API.
    ///
    /// Só `suspended` e `deleted` ficam de fora, como no `JwtStrategy` do Nest: uma
    /// conta `pending` entra e é barrada pela permissão, não pela sessão.
    #[must_use]
    pub fn can_use_the_api(self) -> bool {
        matches!(self, Self::Active | Self::Pending)
    }
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::{AccountStatus, Permission, RoleName};

    /// A matriz do `permissions.ts`, escrita à parte para o teste não ser tautológico.
    fn esperado(role: RoleName) -> Vec<&'static str> {
        match role.as_str() {
            "owner" => Permission::ALL.iter().map(|p| p.as_str()).collect(),
            "admin" => vec![
                "view:payroll",
                "view:finance_reports",
                "view:hr_notes",
                "manage:hiring",
                "view:audit_logs",
                "view:team_performance",
                "view:org_chart",
                "manage:users",
                "manage:roles",
                "manage:projects",
                "manage:integrations",
                "approve:deploy",
                "approve:pr",
                "invite:member",
                "create:announcement",
                "delete:any",
                "view:all_messages",
            ],
            "manager" => vec![
                "view:team_performance",
                "view:org_chart",
                "manage:projects",
                "invite:member",
                "create:announcement",
                "approve:pr",
            ],
            "tech_lead" => vec![
                "view:team_performance",
                "manage:projects",
                "approve:deploy",
                "approve:pr",
            ],
            "team_lead" => vec!["view:team_performance", "manage:projects", "approve:pr"],
            "hr" => vec![
                "view:hr_notes",
                "manage:hiring",
                "view:team_performance",
                "view:org_chart",
                "manage:users",
                "invite:member",
            ],
            "recruiter" => vec![
                "view:org_chart",
                "invite:member",
                "view:hr_notes",
                "manage:hiring",
            ],
            "finance" => vec!["view:payroll", "view:finance_reports"],
            "legal" => vec!["view:hr_notes", "view:audit_logs"],
            "data_analyst" => vec!["view:team_performance", "view:finance_reports"],
            "senior_dev" => vec!["approve:pr", "approve:deploy"],
            "devops" => vec!["approve:deploy", "manage:integrations"],
            "qa_engineer" => vec!["approve:pr"],
            "senior_pm" => vec!["view:team_performance", "manage:projects"],
            "junior_pm" => vec!["view:team_performance"],
            "junior_dev" | "senior_designer" | "junior_designer" | "employee" | "intern"
            | "pending" => vec![],
            outro => panic!("cargo sem expectativa: {outro}"),
        }
    }

    #[test]
    fn the_matrix_matches_the_nest_constants() {
        assert_eq!(RoleName::ALL.len(), 21);
        assert_eq!(Permission::ALL.len(), 17);

        for role in RoleName::ALL {
            let mut encontrado: Vec<&'static str> =
                role.permissions().iter().map(|p| p.as_str()).collect();
            let mut esperado = esperado(role);
            encontrado.sort_unstable();
            esperado.sort_unstable();

            assert_eq!(encontrado, esperado, "cargo {}", role.as_str());
        }
    }

    #[test]
    fn every_role_times_every_permission_matches_the_expected_list() {
        for role in RoleName::ALL {
            let esperado = esperado(role);

            for permission in Permission::ALL {
                let tem = esperado.contains(&permission.as_str());

                assert_eq!(
                    role.has_permission(permission),
                    tem,
                    "{} × {}",
                    role.as_str(),
                    permission.as_str()
                );
            }
        }
    }

    #[test]
    fn owner_and_admin_have_every_permission() {
        // O `owner` pelo curinga; o `admin` porque a lista dele traz as 16.
        for role in RoleName::ALL {
            let todas = Permission::ALL
                .iter()
                .all(|permission| role.has_permission(*permission));
            let esperado = matches!(role, RoleName::Owner | RoleName::Admin);

            assert_eq!(todas, esperado, "cargo {}", role.as_str());
        }
    }

    #[test]
    fn names_round_trip() {
        for role in RoleName::ALL {
            assert_eq!(RoleName::from_db(role.as_str()), Some(role));
        }
        assert_eq!(RoleName::from_db("owner "), None);
        assert_eq!(
            AccountStatus::from_db("active"),
            Some(AccountStatus::Active)
        );
        // Os quatro valores do enum do Prisma, e o que cada um pode fazer.
        assert_eq!(
            AccountStatus::from_db("pending"),
            Some(AccountStatus::Pending)
        );
        assert_eq!(
            AccountStatus::from_db("suspended"),
            Some(AccountStatus::Suspended)
        );
        assert_eq!(
            AccountStatus::from_db("deleted"),
            Some(AccountStatus::Deleted)
        );
        assert!(AccountStatus::Active.can_use_the_api());
        assert!(AccountStatus::Pending.can_use_the_api());
        assert!(!AccountStatus::Suspended.can_use_the_api());
        assert!(!AccountStatus::Deleted.can_use_the_api());
    }
}
