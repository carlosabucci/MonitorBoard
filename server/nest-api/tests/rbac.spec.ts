import { INestApplication, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { TransformInterceptor } from '../src/shared/interceptors/transform.interceptor';
import { hasPermission, ROLE_PERMISSIONS } from '../src/shared/constants/permissions';
import { RoleName, Permission } from '../src/shared/types/role.types';

/**
 * Cargos e permissões (#842, terceira parte).
 *
 * A primeira metade deste arquivo confere a **tabela**: cada cargo tem as
 * permissões que o domínio declara. A segunda confere o que a tabela vale de
 * verdade: três pessoas de cargos diferentes entram na API e a mesma rota
 * responde 200 para uma e 403 para as outras. Tabela certa com guard errado
 * passa na primeira e falha na segunda — e é a segunda que o usuário sente.
 */

const SENHA = process.env.SEED_PASSWORD ?? '';
const PESSOAS = {
  admin: process.env.SEED_EMAIL ?? 'rafael@inserth.com',
  junior: 'fernando@inserth.com',
  employee: 'juliana@inserth.com',
};

jest.setTimeout(60_000);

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

describe('permissão de verdade, com uma pessoa por cargo (#842)', () => {
  let app: INestApplication;
  const tokens: Record<string, string> = {};

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) {
      throw new Error('este teste precisa de DATABASE_URL (veja o job "API contra banco" no CI)');
    }
    if (!SENHA) {
      throw new Error('este teste precisa de SEED_PASSWORD: é a senha que o seed grava nos usuários');
    }

    const { AppModule } = await import('../src/app.module');

    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = modulo.createNestApplication({ logger: false });
    app.setGlobalPrefix('api');
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    // O mesmo interceptor do `main.ts`: é ele que embrulha a resposta em `data`,
    // e é o `data` que o app lê.
    app.useGlobalInterceptors(new TransformInterceptor());
    await app.init();

    for (const [cargo, email] of Object.entries(PESSOAS)) {
      const login = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email, password: SENHA });

      if (login.status !== 200) {
        throw new Error(`login de ${email} (${cargo}) falhou com ${login.status}: o seed mudou?`);
      }
      tokens[cargo] = login.body.data.accessToken;
    }
  });

  afterAll(async () => {
    await app?.close();
  });

  const comToken = (cargo: keyof typeof PESSOAS) => ({ Authorization: `Bearer ${tokens[cargo]}` });

  it('sem token é 401 em rota autenticada', async () => {
    const resposta = await request(app.getHttpServer()).get('/api/v1/team');
    expect(resposta.status).toBe(401);
  });

  it('qualquer pessoa autenticada lê a equipe', async () => {
    for (const cargo of Object.keys(PESSOAS) as Array<keyof typeof PESSOAS>) {
      const resposta = await request(app.getHttpServer()).get('/api/v1/team').set(comToken(cargo));
      expect(resposta.status).toBe(200);
    }
  });

  it('folha de pagamento: admin lê, júnior e employee recebem 403', async () => {
    const admin = await request(app.getHttpServer()).get('/api/v1/finances/payroll').set(comToken('admin'));
    expect(admin.status).toBe(200);

    for (const cargo of ['junior', 'employee'] as const) {
      const resposta = await request(app.getHttpServer()).get('/api/v1/finances/payroll').set(comToken(cargo));
      expect(resposta.status).toBe(403);
    }
  });

  it('criar comunicado: admin publica, júnior recebe 403', async () => {
    const admin = await request(app.getHttpServer())
      .post('/api/v1/announcements')
      .set(comToken('admin'))
      .send({ title: 'Aviso do teste de permissão', body: 'Conteúdo do teste.' });

    expect([200, 201]).toContain(admin.status);

    const junior = await request(app.getHttpServer())
      .post('/api/v1/announcements')
      .set(comToken('junior'))
      .send({ title: 'Aviso do júnior', body: 'Não deveria entrar.' });

    expect(junior.status).toBe(403);
  });

  it('a resposta de 403 não vaza o recurso: é recusa antes da consulta', async () => {
    const resposta = await request(app.getHttpServer())
      .get('/api/v1/finances/payroll')
      .set(comToken('employee'));

    expect(resposta.status).toBe(403);
    expect(resposta.body?.data).toBeUndefined();
  });
});
