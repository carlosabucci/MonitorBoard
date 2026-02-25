import { NestFactory } from '@nestjs/core';
import { ValidationPipe, VersioningType, Logger } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import helmet from 'helmet';
import * as compression from 'compression';
import * as cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { AllExceptionsFilter as GlobalExceptionsFilter } from './shared/filters/all-exceptions.filter';
import { AllExceptionsFilter as HttpExceptionsFilter } from './shared/filters/http-exception.filter';
import { TransformInterceptor } from './shared/interceptors/transform.interceptor';
import { LoggingInterceptor } from './shared/interceptors/logging.interceptor';
import { MailService } from './shared/mail/mail.service';

async function bootstrap() {
  const logger = new Logger('Bootstrap');

  const app = await NestFactory.create(AppModule, {
    logger: ['error', 'warn', 'log'],
    bufferLogs: false,
  });

  const config      = app.get(ConfigService);
  const port        = config.get<number>('PORT', 3000);
  const frontendUrl = config.get<string>('FRONTEND_URL', 'http://localhost:5173');
  const isDev       = config.get<string>('NODE_ENV') !== 'production';

  // ─── Security headers (Helmet) ──────────────────────────────────────────────
  app.use(helmet({
    crossOriginEmbedderPolicy: false,
    contentSecurityPolicy: isDev ? false : {
      directives: {
        defaultSrc:     ["'self'"],
        scriptSrc:      ["'self'"],
        styleSrc:       ["'self'", "'unsafe-inline'"],
        imgSrc:         ["'self'", 'data:'],
        connectSrc:     ["'self'"],
        frameSrc:       ["'none'"],
        objectSrc:      ["'none'"],
        baseUri:        ["'self'"],
        formAction:     ["'self'"],
        upgradeInsecureRequests: !isDev ? [] : undefined,
      },
    },
    hsts: isDev ? false : {
      maxAge:            31_536_000, // 1 year
      includeSubDomains: true,
      preload:           true,
    },
    referrerPolicy:         { policy: 'strict-origin-when-cross-origin' },
    noSniff:                true,
    xssFilter:              true,
    hidePoweredBy:          true,
    frameguard:             { action: 'deny' },
    permittedCrossDomainPolicies: { permittedPolicies: 'none' },
  }));

  // ─── CORS ──────────────────────────────────────────────────────────────────
  const allowedOrigins = [frontendUrl, 'http://localhost:3000', 'http://localhost:5173'];
  app.enableCors({
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.includes(origin)) {
        cb(null, true);
      } else {
        logger.warn(`CORS bloqueado: ${origin}`);
        cb(new Error('CORS: origem não permitida'));
      }
    },
    credentials:    true,
    methods:        ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-ID'],
    maxAge:         86_400, // 24h preflight cache
  });

  // ─── Middlewares ────────────────────────────────────────────────────────────
  app.use(compression());
  app.use(cookieParser());

  // ─── Routing ────────────────────────────────────────────────────────────────
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

  // ─── Validation ─────────────────────────────────────────────────────────────
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist:            true,
      forbidNonWhitelisted: true,
      transform:            true,
      transformOptions:     { enableImplicitConversion: true },
    }),
  );

  // ─── Filters & Interceptors ─────────────────────────────────────────────────
  app.useGlobalFilters(new GlobalExceptionsFilter(), new HttpExceptionsFilter());
  app.useGlobalInterceptors(new TransformInterceptor(), new LoggingInterceptor());

  // ─── Swagger (dev / explicit opt-in) ────────────────────────────────────────
  if (config.get<string>('SWAGGER_ENABLED') !== 'false') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Inserth API')
      .setDescription(
        `## Inserth Platform\n\n` +
        `**Autenticação:** JWT Bearer Token (access token expira em 15 minutos).\n\n` +
        `**Rate Limiting:**\n` +
        `- \`POST /auth/register\` — 5 req / 15 min por IP\n` +
        `- \`POST /auth/login\` — 10 req / 15 min por IP\n` +
        `- \`POST /auth/forgot-password\` — 3 req / 15 min por IP\n\n` +
        `**Fluxo 2FA:** \`POST /auth/login\` retorna \`tempToken\` → use-o como Bearer em \`POST /auth/2fa/verify\`.\n\n` +
        `**Emails enviados automaticamente:**\n` +
        `- Boas-vindas após registro\n` +
        `- Alerta de login em novo IP\n` +
        `- Link de reset de senha\n` +
        `- Confirmação de alteração de senha\n` +
        `- Ativação/desativação do 2FA\n\n` +
        `**Formato das respostas:**\n\`\`\`json\n{ "success": true, "timestamp": "...", "data": { ... } }\n\`\`\``,
      )
      .setVersion('1.0')
      .setContact('Suporte Inserth', 'https://inserth.com', 'suporte@inserth.com')
      .addBearerAuth(
        { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'Access token JWT (expira em 15min)' },
        'access-token',
      )
      .addTag('Auth',         'Registro, login, tokens, senha e autenticação de dois fatores')
      .addTag('Invite Codes', 'Gerenciamento de códigos de convite')
      .addTag('Health',       'Status e saúde da API')
      .build();

    const document    = SwaggerModule.createDocument(app, swaggerConfig);
    const swaggerPath = config.get<string>('SWAGGER_PATH', 'api/docs');

    SwaggerModule.setup(swaggerPath, app, document, {
      swaggerOptions: {
        persistAuthorization: true,
        tagsSorter:           'alpha',
        operationsSorter:     'alpha',
        docExpansion:         'list',
        filter:               true,
        showRequestDuration:  true,
        tryItOutEnabled:      isDev,
      },
      customSiteTitle: 'Inserth API Docs',
      customCss: `
        .swagger-ui .topbar { background: #0071e3; }
        .swagger-ui .topbar .download-url-wrapper { display: none; }
        .swagger-ui .info .title { color: #0071e3; }
      `,
    });
  }

  // ─── SMTP health check ───────────────────────────────────────────────────────
  const mailService = app.get(MailService);
  const smtpOk      = await mailService.verifyConnection();
  if (!smtpOk) {
    logger.warn('⚠️  Conexão SMTP indisponível — emails não serão enviados');
  }

  // ─── Start ───────────────────────────────────────────────────────────────────
  await app.listen(port);

  logger.log(`🚀  API:     http://localhost:${port}/api/v1`);
  logger.log(`📧  SMTP:    ${smtpOk ? '✅ conectado' : '❌ falhou'}`);
  if (isDev) logger.log(`📄  Swagger: http://localhost:${port}/api/docs`);
}

bootstrap();