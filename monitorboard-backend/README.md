# Inserth API

Backend da plataforma Inserth — NestJS + PostgreSQL + Prisma + JWT + RBAC

---

## 🚀 Stack

| Camada     | Tecnologia              |
|------------|------------------------|
| Framework  | NestJS v10             |
| Linguagem  | TypeScript 5           |
| ORM        | Prisma 5               |
| Banco      | PostgreSQL 16          |
| Cache      | Redis 7                |
| Auth       | JWT (Access + Refresh) |
| 2FA        | TOTP (speakeasy)       |
| Validação  | Zod + class-validator  |
| Docs       | Swagger / OpenAPI      |

---

## ⚡ Setup rápido

### Pré-requisitos
- Node.js 20+
- Docker e Docker Compose

### 1. Clone e instale dependências

```bash
npm install
```

### 2. Configurar variáveis de ambiente

```bash
cp .env.example .env
# edite .env com suas configurações
```

**Variáveis obrigatórias:**
```
JWT_SECRET=<string aleatória com 64+ chars>
JWT_REFRESH_SECRET=<outra string aleatória com 64+ chars>
DATABASE_URL=postgresql://inserth:password@localhost:5432/inserth_db
```

Gerar secrets seguros:
```bash
node -e "console.log(require('crypto').randomBytes(64).toString('base64'))"
```

### 3. Subir banco e Redis

```bash
docker-compose up postgres redis -d
```

### 4. Gerar cliente Prisma + migrations + seed

```bash
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
```

### 5. Iniciar em desenvolvimento

```bash
npm run start:dev
```

### 6. Acessar

- **API:** http://localhost:3000/api/v1
- **Swagger:** http://localhost:3000/api/docs
- **Health:** http://localhost:3000/api

---

## 📡 Endpoints

### Auth `POST /api/v1/auth/...`
| Método | Rota                | Descrição                    | Auth |
|--------|---------------------|------------------------------|------|
| POST   | /register           | Criar conta                  | ❌   |
| POST   | /login              | Login                        | ❌   |
| POST   | /refresh            | Renovar access token         | ❌   |
| POST   | /logout             | Encerrar sessão              | ✅   |
| GET    | /me                 | Dados do usuário atual       | ✅   |
| PATCH  | /change-password    | Alterar senha                | ✅   |
| POST   | /forgot-password    | Solicitar reset de senha     | ❌   |
| POST   | /reset-password     | Redefinir senha com token    | ❌   |
| POST   | /2fa/setup          | Configurar 2FA               | ✅   |
| POST   | /2fa/enable         | Ativar 2FA                   | ✅   |
| POST   | /2fa/disable        | Desativar 2FA                | ✅   |

### Users `GET /api/v1/users/...`
| Método | Rota             | Permissão       |
|--------|------------------|-----------------|
| GET    | /               | any             |
| GET    | /pending        | manage:roles    |
| GET    | /:id            | any             |
| PATCH  | /:id            | any (próprio)   |
| PATCH  | /:id/role       | manage:roles    |
| PATCH  | /:id/suspend    | manage:users    |
| DELETE | /:id            | delete:any      |

### Módulos disponíveis
- `/team` — Equipe + status
- `/tasks` — Tarefas (CRUD + filtros)
- `/projects` — Projetos
- `/messages` — Inbox
- `/notifications` — Notificações
- `/okr` — OKRs & Metas
- `/reports` — Relatórios
- `/announcements` — Comunicados
- `/activity` — Feed de atividades
- `/stats` — Dashboard stats
- `/roles` — Cargos e permissões

### Módulos restritos
| Rota        | Permissão necessária    |
|-------------|------------------------|
| /finance    | view:finance_reports   |
| /hr/*       | view:hr_notes          |
| /audit      | view:audit_logs        |

---

## 🔒 RBAC — Cargos e Permissões

| Cargo           | Permissões principais                              |
|-----------------|---------------------------------------------------|
| owner           | Tudo (*wildcard*)                                 |
| admin           | Todas exceto wildcard                             |
| manager         | Projetos, time, comunicados                       |
| tech_lead       | Deploy, PR, projetos                              |
| hr              | Notas RH, usuários, org chart                     |
| finance         | Folha, relatórios financeiros                     |
| legal           | Notas RH, auditoria                               |
| senior_dev      | Aprovar PR + deploy                               |
| devops          | Deploy + integrações                              |
| pending         | Nenhuma — aguarda atribuição                      |

---

## 🛡️ Segurança implementada

- ✅ Helmet (headers HTTP seguros)
- ✅ Rate limiting por IP (global + auth stricter)
- ✅ JWT Access (15min) + Refresh (7 dias)
- ✅ Refresh tokens hasheados no banco
- ✅ bcrypt com salt rounds configurável (default: 12)
- ✅ Validação de força de senha
- ✅ 2FA via TOTP (Google Authenticator)
- ✅ RBAC com guards e decorators
- ✅ Soft delete (usuários nunca apagados fisicamente)
- ✅ Audit log de todas as ações sensíveis
- ✅ Zod schemas para validação de input
- ✅ CORS configurado por allowlist
- ✅ Variáveis de ambiente validadas no boot
- ✅ Stack trace nunca exposto em produção
- ✅ Usuários pending bloqueados pelo guard

---

## 🧪 Testes

```bash
# Unit tests
npm test

# Coverage
npm run test:cov

# RBAC unit test
npx jest tests/rbac.spec.ts
```

---

## 📦 Docker completo

```bash
# Sobe tudo (API + Postgres + Redis)
docker-compose up --build

# Só o banco e redis
docker-compose up postgres redis -d
```

---

## 🔗 Conectar ao frontend

No `api.ts` do frontend, substitua as funções mock por chamadas reais:

```typescript
const API = 'http://localhost:3000/api/v1';
const token = localStorage.getItem('access_token');

export async function fetchStats(): Promise<Stats> {
  const res = await fetch(`${API}/stats`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const { data } = await res.json();
  return data;
}
```

---

## 📝 Credenciais de seed

| Email                  | Senha          | Cargo          |
|------------------------|----------------|----------------|
| rafael@inserth.com     | troque-esta-senha   | Admin          |
| ana@inserth.com        | troque-esta-senha   | Senior Designer|
| pedro@inserth.com      | troque-esta-senha   | Senior Dev     |
| mariana@inserth.com    | troque-esta-senha   | Senior PM      |
