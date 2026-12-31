import { NestFactory } from '@nestjs/core';
import { VersioningType, Logger } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import helmet from 'helmet';
import * as compression from 'compression';
import * as cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './shared/filters/all-exceptions.filter';
import { TransformInterceptor } from './shared/interceptors/transform.interceptor';
import { LoggingInterceptor } from './shared/interceptors/logging.interceptor';
import { requestIdMiddleware } from './shared/middleware/request-id.middleware';
import { aplicarLimiteDeCorpo, limiteLegivel } from './shared/http/body-limits';
import { MailService } from './shared/mail/mail.service';

// ─── Parser de ALLOW_SERVERS ─────────────────────────────────────────────────
// Lê ALLOW_SERVERS do .env e converte para lista de origens HTTP completas.
//
// Formato no .env:
//   ALLOW_SERVERS=localhost:1573,localhost:5173,meusite.com
//
// Regras:
//   - Sem scheme → recebe http:// em dev  ou  https:// em prod automaticamente
//   - Com scheme (http:// ou https://) → usado como está, sem alteração
//   - Espaços e entradas vazias são descartados
//
// Exemplos de saída:
//   dev  → ['http://localhost:1573', 'http://localhost:5173']
//   prod → ['https://meusite.com']
function parseAllowedServers(raw: string, isProd: boolean): string[] {
  const defaultScheme = isProd ? 'https' : 'http';

  return raw
    .split(',')
    .map(s => s.trim())
    .filter(Boolean)
    .map(entry =>
      /^[a-z][a-z0-9+\-.]*:\/\//i.test(entry) ? entry : `${defaultScheme}://${entry}`,
    );
}

async function bootstrap() {
  const logger = new Logger('Bootstrap');

  // `bodyParser: false` porque o limite de corpo passa a ser explícito (#838):
  // os parsers são registrados logo abaixo, com teto vindo do ambiente. Com o
  // parser padrão do Nest o limite seria o de fábrica do body-parser (100 kB),
  // por acidente e não por decisão.
  const app = await NestFactory.create(AppModule, {
    logger:     ['error', 'warn', 'log'],
    bufferLogs: false,
    bodyParser: false,
  });

  // Confia no cabeçalho X-Forwarded-For de um único nível de proxy (dev ou load-balancer).
  // Sem isso, req.ip retorna sempre 127.0.0.1 quando a API roda atrás de qualquer proxy.
  app.getHttpAdapter().getInstance().set('trust proxy', 1);

  // Desligamento limpo (#841): com isto o Nest espera os hooks no SIGTERM em vez
  // de o processo morrer no meio da requisição. A drenagem em si vive no
  // ShutdownService, que o hook do Nest consulta.
  app.enableShutdownHooks();

  const config = app.get(ConfigService);
  const port   = config.get<number>('PORT', 3000);
  const isProd = config.get<string>('NODE_ENV') === 'production';

  // ─── Origens CORS ──────────────────────────────────────────────────────────
  const rawServers   = config.get<string>('ALLOW_SERVERS', '');
  const envOrigins   = parseAllowedServers(rawServers, isProd);

  // Origens nativas do Tauri em build de produção — sempre aceitas
  const tauriOrigins = ['tauri://localhost', 'https://tauri.localhost', 'http://tauri.localhost'];

  const allowedOrigins = [...new Set([...envOrigins, ...tauriOrigins])];

  logger.log(`🌐  Origens CORS permitidas: ${allowedOrigins.join(' | ')}`);

  // ─── Helmet (security headers) ────────────────────────────────────────────
  app.use(helmet({
    crossOriginEmbedderPolicy: false,
    contentSecurityPolicy: isProd
      ? {
          directives: {
            defaultSrc:              ["'self'"],
            scriptSrc:               ["'self'"],
            styleSrc:                ["'self'", "'unsafe-inline'"],
            imgSrc:                  ["'self'", 'data:'],
            connectSrc:              ["'self'"],
            frameSrc:                ["'none'"],
            objectSrc:               ["'none'"],
            baseUri:                 ["'self'"],
            formAction:              ["'self'"],
            upgradeInsecureRequests: [],
          },
        }
      : false, // Desativado em dev para não travar Swagger/Postman
    hsts: isProd
      ? { maxAge: 31_536_000, includeSubDomains: true, preload: true }
      : false,
    referrerPolicy:               { policy: 'strict-origin-when-cross-origin' },
    noSniff:                      true,
    xssFilter:                    true,
    hidePoweredBy:                true,
    frameguard:                   { action: 'deny' },
    permittedCrossDomainPolicies: { permittedPolicies: 'none' },
  }));

  // ─── CORS ──────────────────────────────────────────────────────────────────
  app.enableCors({
    origin: (origin, cb) => {
      // Sem origin: requisições diretas (curl, Postman, app Tauri nativo)
      if (!origin) return cb(null, true);

      if (allowedOrigins.includes(origin)) return cb(null, true);

      logger.warn(`CORS bloqueado: ${origin}`);
      cb(new Error('CORS: origem não permitida'));
    },
    credentials:    true,
    methods:        ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-ID', 'X-Update-Token'],
    maxAge:         86_400, // preflight cacheado por 24h
  });

  // ─── Middlewares ───────────────────────────────────────────────────────────
  // Primeiro de todos: o resto da cadeia (e o log) roda com o id da requisição no contexto.
  app.use(requestIdMiddleware);

  // ─── Limite de corpo (#838) ────────────────────────────────────────────────
  // O teto vale para JSON e formulário. Valor inválido no ambiente cai no padrão
  // de 1 MB em vez de desligar o limite — configuração errada não pode abrir a
  // porta para um corpo de qualquer tamanho.
  // A cadeia (parsers + tradução do 413) vive em `aplicarLimiteDeCorpo` para o
  // teste de integração da #899 montar exatamente a mesma que a produção monta.
  const { limite: tetoDeCorpo, invalido: limiteInvalido } = aplicarLimiteDeCorpo(
    app,
    config.get<string>('BODY_LIMIT'),
  );
  if (limiteInvalido) {
    logger.warn('BODY_LIMIT inválido; usando o padrão de 1 MB');
  }
  logger.log(`📦  Limite de corpo: ${limiteLegivel(tetoDeCorpo)}`);

  // O `compression` bufferiza até encher o bloco: em `text/event-stream` isso é
  // o frame parado no buffer em vez de chegar na hora, e SSE sem imediatez não
  // serve para nada. O filtro deixa o resto do tráfego comprimido como antes.
  app.use(compression({
    filter: (req, res) => {
      const tipo = String(res.getHeader('Content-Type') ?? '');
      if (tipo.includes('text/event-stream')) return false;
      return (compression as unknown as { filter: (req: unknown, res: unknown) => boolean }).filter(req, res);
    },
  }));
  app.use(cookieParser());

  // ─── Routing ───────────────────────────────────────────────────────────────
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

  // ─── Validation ────────────────────────────────────────────────────────────
  // Sem `ValidationPipe` global (auditoria S12): ele era código morto — não há
  // um único decorator de `class-validator` no `src`, toda validação é zod, no
  // `ZodValidationPipe` das rotas e no `parseInput` dos serviços. Pior que
  // morto: no dia em que alguém escrevesse um DTO de classe, o `whitelist`
  // apagaria em silêncio todo campo sem decorator. As dependências
  // (`class-validator`, `class-transformer`) saíram junto.

  // ─── Filters & Interceptors ────────────────────────────────────────────────
  // Um filtro só (auditoria S8): com dois `@Catch()` globais o Nest usa o
  // primeiro que casa e o segundo vira código morto — e o que ficava vivo era o
  // enxuto, então 500 saía sem stack no log e P2002 virava 500 em vez de 409.
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(
    new TransformInterceptor(),
    new LoggingInterceptor(),
  );

  // ─── Swagger ──────────────────────────────────────────────────────────────
  // Fora de produção ele abre por padrão; em produção, só com
  // `SWAGGER_ENABLED=true` explícito. O documento descreve cada rota, cada corpo
  // e cada erro da API — publicá-lo sem querer entrega o mapa para quem procura
  // o que atacar, e o padrão tem que ser o fechado.
  const producao = config.get<string>('NODE_ENV') === 'production';
  const pedido = config.get<string>('SWAGGER_ENABLED') ?? 'auto';
  const swaggerLigado = pedido === 'true' || (pedido === 'auto' && !producao);
  if (swaggerLigado) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('MonitorBoard API')
      .setDescription(
        `## MonitorBoard\n\n` +
        `API de gestão de uma empresa pequena: tarefas, projetos, equipe, financeiro e relatórios.\n\n` +
        `**Autenticação:** JWT Bearer (access token de 15 minutos, refresh de 7 dias).\n\n` +
        `**Rate limiting:** 100 requisições por minuto por IP no geral; nas rotas de autenticação o limite é\n` +
        `menor e está na descrição de cada uma.\n\n` +
        `**Fluxo 2FA:** \`POST /auth/login\` devolve \`tempToken\` quando a conta tem 2FA ativo; use-o como\n` +
        `Bearer em \`POST /auth/2fa/verify\` para abrir a sessão.\n\n` +
        `**Formato das respostas:** o corpo de sucesso vem embrulhado em \`{ "data": ... }\` quando há\n` +
        `paginação; erro vem como \`{ "message", "requestId" }\`.`,
      )
      .setVersion('1.0')
      .setContact('MonitorBoard', 'https://github.com/carlosabucci/MonitorBoard', '')
      .addBearerAuth(
        {
          type:        'http',
          scheme:      'bearer',
          bearerFormat:'JWT',
          description: 'Access token JWT (expira em 15min)',
        },
        'access-token',
      )
      .addTag('Auth',         'Registro, login, tokens, senha e autenticação de dois fatores')
      .addTag('Invite Codes', 'Gerenciamento de códigos de convite')
      .addTag('Health',       'Status e saúde da API')
      .build();

    const swaggerPath = config.get<string>('SWAGGER_PATH', 'api/docs');

    SwaggerModule.setup(
      swaggerPath,
      app,
      SwaggerModule.createDocument(app, swaggerConfig),
      {
        swaggerOptions: {
          persistAuthorization: true,
          tagsSorter:           'alpha',
          operationsSorter:     'alpha',
          docExpansion:         'list',
          filter:               true,
          showRequestDuration:  true,
          tryItOutEnabled:      !isProd,
        },
        customSiteTitle: 'Inserth API Docs',
        customCss: `
          .swagger-ui .topbar { background: #0071e3; }
          .swagger-ui .topbar .download-url-wrapper { display: none; }
          .swagger-ui .info .title { color: #0071e3; }
        `,
      },
    );
  }

  // ─── Start ─────────────────────────────────────────────────────────────────
  await app.listen(port, '0.0.0.0');

  logger.log(`🚀 API is running on: http://0.0.0.0:${port}/api/v1`);

  // ─── SMTP health check ─────────────────────────────────────────────────────
  // Depois do `listen`, e sem `await` (auditoria S3): com o provedor de e-mail
  // fora do ar a checagem espera o timeout do nodemailer — até 120 s — e a API
  // nunca abria a porta (medido: 70 s sem abrir). Provedor de e-mail fora do ar
  // virava crash loop no k8s e `/health/ready` sem resposta. Agora o boot não
  // depende do e-mail: o resultado aparece no log quando chega.
  const mailService = app.get(MailService);
  void mailService.verifyConnection()
    .then(ok => logger.log(ok ? '📧 SMTP: ✅ conectado' : '📧 SMTP: ❌ falhou — emails não serão enviados'))
    .catch(() => logger.warn('⚠️  SMTP: falha ao verificar — emails não serão enviados'));
  
  if (!isProd) {
    logger.log(`📄 Swagger: http://localhost:${port}/api/docs`);
  }
}

bootstrap();