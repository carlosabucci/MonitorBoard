import { Injectable, Logger, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { Transporter } from 'nodemailer';

export interface MailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: Transporter;

  constructor(private readonly config: ConfigService) {
    this.transporter = nodemailer.createTransport({
      host:   this.config.getOrThrow<string>('SMTP_HOST'),
      port:   this.config.get<number>('SMTP_PORT', 587),
      secure: this.config.get<string>('SMTP_SECURE') === 'true',
      auth: {
        user: this.config.getOrThrow<string>('SMTP_USER'),
        pass: this.config.getOrThrow<string>('SMTP_PASS'),
      },
      tls: {
        rejectUnauthorized: this.config.get('NODE_ENV') === 'production',
        minVersion: 'TLSv1.2',
      },
      pool: true,
      maxConnections: 5,
      maxMessages: 100,
      rateDelta: 1000,
      rateLimit: 5,
    });
  }

  private baseTemplate(title: string, content: string): string {
    const appName = this.config.get('APP_NAME', 'Inserth');
    const year    = new Date().getFullYear();
    return `
<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${appName} — ${title}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { background: #f0f2f5; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; }
    .wrapper { max-width: 600px; margin: 40px auto; background: #fff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 24px rgba(0,0,0,.08); }
    .header { background: linear-gradient(135deg, #0071e3, #5856d6); padding: 32px 40px; text-align: center; }
    .header h1 { color: #fff; font-size: 22px; font-weight: 700; letter-spacing: -.3px; }
    .header p  { color: rgba(255,255,255,.8); font-size: 13px; margin-top: 4px; }
    .body   { padding: 40px; }
    .body p { color: #374151; font-size: 15px; line-height: 1.7; margin-bottom: 16px; }
    .btn-wrap { text-align: center; margin: 32px 0; }
    .btn { display: inline-block; background: #0071e3; color: #fff !important; text-decoration: none; padding: 14px 36px; border-radius: 10px; font-size: 15px; font-weight: 600; }
    .code-box { background: #f5f7ff; border: 2px dashed #c7d2fe; border-radius: 12px; padding: 28px 20px; text-align: center; margin: 28px 0; }
    .code-box .label { font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 12px; }
    .code-box .digits { font-size: 44px; font-weight: 800; letter-spacing: 10px; color: #0071e3; font-family: 'Courier New', monospace; }
    .code-box .expires { font-size: 12px; color: #9ca3af; margin-top: 12px; }
    .divider { border: none; border-top: 1px solid #f0f2f5; margin: 24px 0; }
    .warning { background: #fff7ed; border-left: 4px solid #f97316; border-radius: 0 8px 8px 0; padding: 14px 18px; margin: 20px 0; color: #92400e; font-size: 13px; line-height: 1.6; }
    .info { background: #eff6ff; border-left: 4px solid #3b82f6; border-radius: 0 8px 8px 0; padding: 14px 18px; margin: 20px 0; color: #1e40af; font-size: 13px; line-height: 1.6; }
    .footer { background: #f9fafb; padding: 24px 40px; text-align: center; color: #9ca3af; font-size: 12px; line-height: 1.6; border-top: 1px solid #f0f2f5; }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="header">
      <h1>${appName}</h1>
      <p>${title}</p>
    </div>
    <div class="body">
      ${content}
    </div>
    <div class="footer">
      <p>Este email foi enviado automaticamente — por favor, não responda.</p>
      <p style="margin-top:8px">© ${year} ${appName}. Todos os direitos reservados.</p>
    </div>
  </div>
</body>
</html>`;
  }

  async send(options: MailOptions): Promise<void> {
    const from = this.config.get<string>('SMTP_FROM', 'Inserth <noreply@inserth.com>');
    try {
      await this.transporter.sendMail({
        from,
        to:      options.to,
        subject: options.subject,
        html:    options.html,
        text:    options.text ?? options.html.replace(/<[^>]*>/g, ''),
        headers: {
          'X-Mailer':   'Inserth Platform',
          'X-Priority': '3',
          'Precedence': 'bulk',
        },
      });
      this.logger.log(`Email enviado → ${options.to} | ${options.subject}`);
    } catch (err: any) {
      this.logger.error(`Falha ao enviar email para ${options.to}: ${err.message}`, err.stack);
      throw new InternalServerErrorException('Falha ao enviar email. Tente novamente mais tarde.');
    }
  }

  // ─── Templates ────────────────────────────────────────────────────────────────

  async sendVerificationCode(to: string, name: string, code: string): Promise<void> {
    const firstName = name.split(' ')[0];
    const content   = `
      <p>Olá, <strong>${firstName}</strong>!</p>
      <p>Você solicitou acesso à plataforma <strong>Inserth</strong>. Use o código abaixo para confirmar seu email e concluir o cadastro:</p>

      <div class="code-box">
        <div class="label">Seu código de verificação</div>
        <div class="digits">${code}</div>
        <div class="expires">⏱ Expira em <strong>10 minutos</strong></div>
      </div>

      <div class="warning">
        ⚠️ <strong>Nunca compartilhe este código.</strong> A equipe Inserth jamais solicitará este código por telefone, chat ou outro canal.
      </div>

      <div class="info">
        🔒 Se você não tentou criar uma conta, ignore este email com segurança. Nenhuma ação será tomada.
      </div>

      <hr class="divider" />
      <p style="font-size:13px;color:#6b7280">Por segurança, este código só pode ser usado uma vez e expira automaticamente.</p>
    `;
    await this.send({
      to,
      subject: `${code} é o seu código de verificação — Inserth`,
      html:    this.baseTemplate('Verificação de Email', content),
    });
  }

  async sendWelcome(to: string, name: string): Promise<void> {
    const firstName = name.split(' ')[0];
    const appName   = this.config.get('APP_NAME', 'Inserth');
    const content   = `
      <p>Olá, <strong>${firstName}</strong>! 🎉</p>
      <p>Seu email foi verificado e sua conta na plataforma <strong>${appName}</strong> foi criada com sucesso.</p>
      <div class="info">
        ℹ️ Seu acesso está <strong>pendente de aprovação</strong> pelo administrador. Assim que seu cargo for atribuído, você receberá uma notificação.
      </div>
      <hr class="divider" />
      <p style="font-size:13px;color:#6b7280">Nunca compartilhe sua senha com ninguém, incluindo a equipe de suporte.</p>
    `;
    await this.send({
      to,
      subject: `Bem-vindo ao ${appName}! Conta criada com sucesso`,
      html:    this.baseTemplate('Conta Criada!', content),
    });
  }

  async sendPasswordReset(to: string, name: string, resetUrl: string): Promise<void> {
    const firstName = name.split(' ')[0];
    const content   = `
      <p>Olá, <strong>${firstName}</strong>!</p>
      <p>Recebemos uma solicitação para redefinir a senha da sua conta. Clique no botão abaixo para criar uma nova senha:</p>
      <div class="btn-wrap">
        <a class="btn" href="${resetUrl}" target="_blank" rel="noopener noreferrer">Redefinir Senha</a>
      </div>
      <div class="warning">
        ⚠️ Este link expira em <strong>1 hora</strong>. Se você não solicitou a redefinição, ignore este email.
      </div>
      <p style="font-size:13px;color:#6b7280;margin-top:16px">Se o botão não funcionar, copie e cole este link:<br/><span style="color:#0071e3;word-break:break-all">${resetUrl}</span></p>
    `;
    await this.send({
      to,
      subject: 'Redefinição de Senha — Ação necessária',
      html:    this.baseTemplate('Redefinição de Senha', content),
    });
  }

  async sendPasswordChanged(to: string, name: string, ip: string): Promise<void> {
    const firstName = name.split(' ')[0];
    const now       = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
    const content   = `
      <p>Olá, <strong>${firstName}</strong>!</p>
      <p>Sua senha foi alterada em <strong>${now}</strong> a partir do IP <code>${ip}</code>.</p>
      <p>Todas as suas sessões ativas foram encerradas por segurança.</p>
      <div class="warning">
        🚨 Se <strong>não foi você</strong>, sua conta pode estar comprometida. Entre em contato com o administrador e use "Esqueci minha senha" para recuperar o acesso.
      </div>
    `;
    await this.send({
      to,
      subject: '⚠️ Senha alterada na sua conta — Inserth',
      html:    this.baseTemplate('Alteração de Senha', content),
    });
  }

  async send2FAEnabled(to: string, name: string, ip: string): Promise<void> {
    const firstName = name.split(' ')[0];
    const now       = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
    const content   = `
      <p>Olá, <strong>${firstName}</strong>!</p>
      <p>A autenticação de dois fatores (2FA) foi <strong>ativada</strong> em ${now} (IP: <code>${ip}</code>).</p>
      <div class="warning">
        🚨 Se não foi você, alguém pode ter acesso à sua conta. Altere sua senha imediatamente.
      </div>
    `;
    await this.send({
      to,
      subject: '🔐 Autenticação de dois fatores ativada — Inserth',
      html:    this.baseTemplate('2FA Ativado', content),
    });
  }

  async send2FADisabled(to: string, name: string, ip: string): Promise<void> {
    const firstName = name.split(' ')[0];
    const now       = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
    const content   = `
      <p>Olá, <strong>${firstName}</strong>!</p>
      <p>A autenticação de dois fatores (2FA) foi <strong>desativada</strong> em ${now} (IP: <code>${ip}</code>).</p>
      <div class="warning">
        🚨 Sua conta está menos segura agora. Se não foi você, <strong>altere sua senha imediatamente</strong> e reative o 2FA.
      </div>
    `;
    await this.send({
      to,
      subject: '⚠️ 2FA desativado na sua conta — Inserth',
      html:    this.baseTemplate('2FA Desativado', content),
    });
  }

  async sendLoginAlert(to: string, name: string, ip: string, userAgent: string): Promise<void> {
    const firstName = name.split(' ')[0];
    const now       = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
    const content   = `
      <p>Olá, <strong>${firstName}</strong>!</p>
      <p>Detectamos um novo login na sua conta a partir de um IP diferente do habitual:</p>
      <table style="width:100%;border-collapse:collapse;margin:20px 0;font-size:14px;border-radius:8px;overflow:hidden">
        <tr style="background:#f9fafb">
          <td style="padding:12px 16px;font-weight:600;color:#374151;width:40%">Data/Hora</td>
          <td style="padding:12px 16px;color:#6b7280">${now}</td>
        </tr>
        <tr>
          <td style="padding:12px 16px;font-weight:600;color:#374151">Endereço IP</td>
          <td style="padding:12px 16px;color:#6b7280"><code>${ip}</code></td>
        </tr>
        <tr style="background:#f9fafb">
          <td style="padding:12px 16px;font-weight:600;color:#374151">Dispositivo</td>
          <td style="padding:12px 16px;color:#6b7280">${userAgent.substring(0, 80)}</td>
        </tr>
      </table>
      <div class="warning">
        🚨 Se não foi você, altere sua senha imediatamente e ative o 2FA.
      </div>
    `;
    await this.send({
      to,
      subject: '🔑 Novo acesso detectado na sua conta — Inserth',
      html:    this.baseTemplate('Alerta de Acesso', content),
    });
  }

  async verifyConnection(): Promise<boolean> {
    try {
      await this.transporter.verify();
      this.logger.log('Conexão SMTP verificada com sucesso');
      return true;
    } catch (err: any) {
      this.logger.error(`Falha na verificação SMTP: ${err.message}`);
      return false;
    }
  }
}