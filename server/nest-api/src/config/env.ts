import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(3000),
  APP_URL: z.string().url().default('http://localhost:3000'),
  FRONTEND_URL: z.string().url().default('http://localhost:5173'),

  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),

  REDIS_HOST: z.string().default('localhost'),
  REDIS_PORT: z.coerce.number().default(6379),
  REDIS_PASSWORD: z.string().optional(),
  REDIS_TTL: z.coerce.number().default(3600),

  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 chars'),
  JWT_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 chars'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),

  BCRYPT_SALT_ROUNDS: z.coerce.number().min(10).max(20).default(12),

  THROTTLE_TTL: z.coerce.number().default(60000),
  THROTTLE_LIMIT: z.coerce.number().default(100),
  THROTTLE_AUTH_LIMIT: z.coerce.number().default(5),
  THROTTLE_AUTH_TTL: z.coerce.number().default(900000),

  SMTP_HOST: z.string().default('smtp.gmail.com'),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_SECURE: z.string().default('false'),
  SMTP_USER: z.string().default('noreply@inserth.com'),
  SMTP_PASS: z.string().default(''),
  SMTP_FROM: z.string().default('Inserth <noreply@inserth.com>'),

  TOTP_ISSUER: z.string().default('Inserth'),
  TOTP_WINDOW: z.coerce.number().default(1),

  // Chave que cifra o segredo de 2FA no banco. Sem default de propósito: sem ela
  // o 2FA gravaria segredo em texto claro, então a subida falha aqui — igual à
  // API em Rust, que sai com o nome da variável que faltou.
  TOTP_ENC_KEY: z
    .string({ error: () => 'TOTP_ENC_KEY is required (no default on purpose)' })
    .min(32, 'TOTP_ENC_KEY must be at least 32 chars'),

  // Código mestre do cadastro. Sem default de propósito: um valor escrito no
  // repositório deixa o cadastro aberto em qualquer ambiente que não o defina.
  COMPANY_INVITE_CODE: z
    .string({ error: () => 'COMPANY_INVITE_CODE is required (no default on purpose)' })
    .min(12, 'COMPANY_INVITE_CODE must be at least 12 chars')
    .refine(v => v.trim().toUpperCase() !== 'INST-2025', {
      message: 'COMPANY_INVITE_CODE is the old value published in this repo; set a new unique one',
    }),

  // `auto` = liga em desenvolvimento, desliga em produção. `true` e `false`
  // mandam em qualquer ambiente. O padrão `true` de antes anulava o
  // fechamento em produção: bastava não definir a variável para o documento
  // inteiro da API ficar público.
  SWAGGER_ENABLED: z.enum(['auto', 'true', 'false']).default('auto'),
  SWAGGER_PATH: z.string().default('api/docs'),

  UPDATER_SECRET: z.string().min(16, 'UPDATER_SECRET must be at least 16 chars'),

  // Token das rotas internas de observabilidade (/metrics e o detalhe do /health).
  // Opcional de propósito: sem ele a rota responde 404, em vez de ficar aberta.
  OBSERVABILITY_TOKEN: z.string().min(16, 'OBSERVABILITY_TOKEN must be at least 16 chars').optional(),

  // Teto de heap em MB antes de o /health responder "degraded" (padrão 512).
  HEALTH_HEAP_LIMIT_MB: z.coerce.number().int().positive().optional(),
});

export function envValidation(config: Record<string, unknown>) {
  const result = envSchema.safeParse(config);
  if (!result.success) {
    console.error('❌ Invalid environment variables:');
    result.error.issues.forEach(e => console.error(`  ${e.path.join('.')}: ${e.message}`));
    throw new Error('Environment validation failed');
  }
  return result.data;
}

export type EnvConfig = z.infer<typeof envSchema>;
