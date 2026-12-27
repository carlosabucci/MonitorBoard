import { Injectable, Logger, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

export interface MailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

type Theme = 'blue' | 'green' | 'amber' | 'rose' | 'cyan' | 'orange' | 'violet';

interface ThemeTokens {
  accent: string;
  btnBg: string;
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  // Providers
  private smtpTransporter: Transporter | null = null;
  private resend: Resend | null = null;

  // Active provider after verifyConnection()
  private activeProvider: 'smtp' | 'resend' | null = null;

  constructor(private readonly config: ConfigService) {
    // ── SMTP setup ──────────────────────────────────────────────────────────
    const smtpHost = this.config.get<string>('SMTP_HOST');
    const smtpUser = this.config.get<string>('SMTP_USER');
    const smtpPass = this.config.get<string>('SMTP_PASS');

    if (smtpHost && smtpUser && smtpPass) {
      this.smtpTransporter = nodemailer.createTransport({
        host:   smtpHost,
        port:   this.config.get<number>('SMTP_PORT', 465),
        secure: this.config.get<string>('SMTP_SECURE', 'true') === 'true',
        auth:   { user: smtpUser, pass: smtpPass },
      });
    }

    // ── Resend setup (fallback) ──────────────────────────────────────────────
    const resendKey = this.config.get<string>('RESEND_API_KEY');
    if (resendKey) {
      this.resend = new Resend(resendKey);
    }
  }

  // ── Theme tokens ──────────────────────────────────────────────────────────────

  private theme(t: Theme): ThemeTokens {
    const map: Record<Theme, ThemeTokens> = {
      blue:   { accent: '#0071e3', btnBg: '#0071e3' },
      green:  { accent: '#1d8348', btnBg: '#1d8348' },
      amber:  { accent: '#b45309', btnBg: '#d97706' },
      rose:   { accent: '#be123c', btnBg: '#e11d48' },
      cyan:   { accent: '#0284c7', btnBg: '#0284c7' },
      orange: { accent: '#c2410c', btnBg: '#ea580c' },
      violet: { accent: '#6d28d9', btnBg: '#7c3aed' },
    };
    return map[t];
  }

  // ── HTML builders (email-safe, table-based layout) ────────────────────────────

  private header(appName: string, t: ThemeTokens, title: string, subtitle: string): string {
    return `
      <table width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr><td height="4" style="background:${t.accent};font-size:0;line-height:0;">&nbsp;</td></tr>
        <tr>
          <td style="padding:36px 48px 28px;border-bottom:1px solid #f0f0f0;">
            <p style="margin:0 0 18px 0;font-size:12px;font-weight:600;color:#8a8a8e;letter-spacing:.3px;font-family:-apple-system,'Helvetica Neue',Helvetica,Arial,sans-serif;">${appName}</p>
            <h1 style="margin:0 0 6px 0;font-size:26px;font-weight:600;color:#1d1d1f;letter-spacing:-.4px;line-height:1.2;font-family:-apple-system,'Helvetica Neue',Helvetica,Arial,sans-serif;">${title}</h1>
            <p style="margin:0;font-size:14px;color:#8a8a8e;font-family:-apple-system,'Helvetica Neue',Helvetica,Arial,sans-serif;">${subtitle}</p>
          </td>
        </tr>
      </table>`;
  }

  private codeBox(code: string): string {
    const digits = code.split('').map(d =>
      `<td width="48" height="64" align="center" valign="middle"
        style="width:48px;height:64px;background:#ffffff;border-radius:10px;border:1px solid #e5e5ea;text-align:center;vertical-align:middle;">
        <span style="font-size:30px;font-weight:600;color:#1d1d1f;font-family:-apple-system,'Helvetica Neue',Helvetica,Arial,sans-serif;">${d}</span>
      </td>
      <td width="8" style="width:8px;"></td>`
    ).join('');

    return `
      <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 24px 0;">
        <tr>
          <td style="padding:0 0 10px 0;">
            <p style="margin:0;font-size:11px;font-weight:600;letter-spacing:1px;text-transform:uppercase;color:#8a8a8e;font-family:-apple-system,'Helvetica Neue',Helvetica,Arial,sans-serif;">Código de Verificação</p>
          </td>
        </tr>
        <tr>
          <td align="center" bgcolor="#f5f5f7" style="background:#f5f5f7;border-radius:12px;padding:24px;">
            <table cellpadding="0" cellspacing="0" border="0" align="center">
              <tr>${digits}</tr>
            </table>
            <p style="margin:14px 0 0 0;font-size:12px;color:#8a8a8e;font-family:-apple-system,'Helvetica Neue',Helvetica,Arial,sans-serif;">
              Expira em <strong style="color:#515154;">10 minutos</strong>
            </p>
          </td>
        </tr>
      </table>`;
  }

  private alert(type: 'warn' | 'info' | 'danger' | 'ok', msg: string): string {
    const s = {
      warn:   { bg: '#fffbeb', color: '#78350f', border: '#fde68a' },
      info:   { bg: '#eff6ff', color: '#1e3a8a', border: '#bfdbfe' },
      danger: { bg: '#fff5f5', color: '#9b1c1c', border: '#fecaca' },
      ok:     { bg: '#f0fdf4', color: '#14532d', border: '#bbf7d0' },
    }[type];
    return `
      <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:12px 0;">
        <tr>
          <td bgcolor="${s.bg}"
            style="background:${s.bg};border:1px solid ${s.border};border-radius:10px;padding:13px 16px;color:${s.color};font-size:13.5px;line-height:1.65;font-family:-apple-system,'Helvetica Neue',Helvetica,Arial,sans-serif;">
            ${msg}
          </td>
        </tr>
      </table>`;
  }

  private button(label: string, url: string, t: ThemeTokens): string {
    return `
      <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0;">
        <tr>
          <td align="center">
            <a href="${url}" target="_blank" rel="noopener noreferrer"
              style="display:inline-block;background:${t.btnBg};color:#ffffff;text-decoration:none;padding:13px 40px;border-radius:980px;font-size:15px;font-weight:500;letter-spacing:-.1px;font-family:-apple-system,'Helvetica Neue',Helvetica,Arial,sans-serif;">
              ${label}
            </a>
          </td>
        </tr>
      </table>`;
  }

  private metaTable(rows: Array<[string, string]>): string {
    const rowsHtml = rows.map(([key, val], i) => `
      <tr>
        <td width="44%" style="padding:11px 16px;font-size:13px;font-weight:500;color:#1d1d1f;background:${i % 2 === 0 ? '#fafafa' : '#ffffff'};border-bottom:1px solid #e8e8ed;font-family:-apple-system,'Helvetica Neue',Helvetica,Arial,sans-serif;">${key}</td>
        <td style="padding:11px 16px;font-size:13px;color:#515154;background:${i % 2 === 0 ? '#fafafa' : '#ffffff'};border-bottom:1px solid #e8e8ed;font-family:-apple-system,'Helvetica Neue',Helvetica,Arial,sans-serif;">${val}</td>
      </tr>`).join('');
    return `
      <table width="100%" cellpadding="0" cellspacing="0" border="0"
        style="border-collapse:collapse;border:1px solid #e8e8ed;border-radius:10px;overflow:hidden;margin:20px 0;">
        ${rowsHtml}
      </table>`;
  }

  private divider(): string {
    return `
      <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0;">
        <tr><td height="1" bgcolor="#f0f0f0" style="font-size:0;line-height:0;">&nbsp;</td></tr>
      </table>`;
  }

  private finePrint(text: string): string {
    return `<p style="margin:16px 0 0 0;font-size:12px;color:#8a8a8e;line-height:1.7;font-family:-apple-system,'Helvetica Neue',Helvetica,Arial,sans-serif;">${text}</p>`;
  }

  private greeting(firstName: string): string {
    return `<p style="margin:0 0 10px 0;font-size:16px;font-weight:500;color:#1d1d1f;font-family:-apple-system,'Helvetica Neue',Helvetica,Arial,sans-serif;">
      Olá, <strong style="font-weight:600;">${firstName}</strong>
    </p>`;
  }

  private bodyText(msg: string): string {
    return `<p style="margin:0 0 20px 0;font-size:15px;color:#515154;line-height:1.7;font-family:-apple-system,'Helvetica Neue',Helvetica,Arial,sans-serif;">${msg}</p>`;
  }

  private footer(appName: string, year: number): string {
    return `
      <table width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr>
          <td bgcolor="#f5f5f7" style="background:#f5f5f7;border-top:1px solid #e8e8ed;padding:24px 48px;text-align:center;">
            <p style="margin:0 0 4px 0;font-size:13px;font-weight:600;color:#6e6e73;font-family:-apple-system,'Helvetica Neue',Helvetica,Arial,sans-serif;">${appName}</p>
            <p style="margin:0;font-size:12px;color:#8a8a8e;line-height:1.7;font-family:-apple-system,'Helvetica Neue',Helvetica,Arial,sans-serif;">
              Este email foi enviado automaticamente — por favor, não responda.<br/>
              © ${year} ${appName}. Todos os direitos reservados.
            </p>
          </td>
        </tr>
      </table>`;
  }

  private wrap(appName: string, title: string, bodyHtml: string): string {
    const year = new Date().getFullYear();
    return `<!DOCTYPE html>
<html lang="pt-BR" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1.0"/>
  <meta name="color-scheme" content="light"/>
  <meta http-equiv="X-UA-Compatible" content="IE=edge"/>
  <!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
  <title>${appName} — ${title}</title>
  <style>
    body, table, td, a { -webkit-text-size-adjust:100%; -ms-text-size-adjust:100%; }
    table, td { mso-table-lspace:0pt; mso-table-rspace:0pt; border-collapse:collapse; }
    body { margin:0!important; padding:0!important; background-color:#f5f5f7; }
    @media screen and (max-width:600px) {
      .email-container { width:100%!important; }
      .email-body-td { padding:28px 24px!important; }
      .email-header-td { padding:28px 24px 24px!important; }
      .email-footer-td { padding:20px 24px!important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#f5f5f7;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f5f5f7">
    <tr>
      <td align="center" style="padding:48px 16px;">
        <table class="email-container" width="560" cellpadding="0" cellspacing="0" border="0"
          style="width:560px;max-width:560px;background:#ffffff;border-radius:18px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,.08),0 8px 24px rgba(0,0,0,.10);">
          <tr>
            <td>
              ${bodyHtml}
              ${this.footer(appName, year)}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
  }

  private wrapBody(content: string): string {
    return `
      <table width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr>
          <td class="email-body-td" style="padding:36px 48px;">
            ${content}
          </td>
        </tr>
      </table>`;
  }

  // ── Mailer ────────────────────────────────────────────────────────────────────

  /**
   * Tenta enviar via SMTP primeiro; se falhar, faz fallback para Resend.
   * Se nenhum estiver disponível, lança InternalServerErrorException.
   */
  async send(options: MailOptions): Promise<void> {
    const smtpFrom   = this.config.get<string>('SMTP_FROM',   'Inserth LTDA <noreply@inserth.com>');
    const resendFrom = this.config.get<string>('RESEND_FROM', smtpFrom);
    const plainText  = options.text ?? options.html.replace(/<[^>]*>/g, '');

    // ── Tentativa 1: SMTP ──────────────────────────────────────────────────
    if (this.smtpTransporter) {
      try {
        await this.smtpTransporter.sendMail({
          from:    smtpFrom,
          to:      options.to,
          subject: options.subject,
          html:    options.html,
          text:    plainText,
        });
        this.logger.log(`[SMTP] Email enviado → ${options.to} | ${options.subject}`);
        return;
      } catch (smtpErr: any) {
        this.logger.warn(`[SMTP] Falha ao enviar (${smtpErr.message}) — tentando Resend como fallback`);
      }
    }

    // ── Tentativa 2: Resend (fallback) ─────────────────────────────────────
    if (this.resend) {
      try {
        const { error } = await this.resend.emails.send({
          from:    resendFrom,
          to:      options.to,
          subject: options.subject,
          html:    options.html,
          text:    plainText,
        });
        if (error) throw new Error(error.message);
        this.logger.log(`[Resend] Email enviado → ${options.to} | ${options.subject}`);
        return;
      } catch (resendErr: any) {
        this.logger.error(`[Resend] Falha ao enviar: ${resendErr.message}`, resendErr.stack);
      }
    }

    // ── Nenhum provider funcionou ──────────────────────────────────────────
    throw new InternalServerErrorException('Falha ao enviar email. Tente novamente mais tarde.');
  }

  // ── Templates ─────────────────────────────────────────────────────────────────

  async sendVerificationCode(to: string, name: string, code: string): Promise<void> {
    const firstName = name.split(' ')[0];
    const appName   = this.config.get('APP_NAME', 'Inserth LTDA');
    const t         = this.theme('blue');
    const html = this.wrap(appName, 'Verificação', `
      ${this.header(appName, t, 'Verifique seu email', 'Código de verificação')}
      ${this.wrapBody(`
        ${this.greeting(firstName)}
        ${this.bodyText(`Para concluir seu cadastro, use o código abaixo. Ele é único, pessoal e expira em <strong>10 minutos</strong>.`)}
        ${this.codeBox(code)}
        ${this.alert('warn', `<strong>Nunca compartilhe este código.</strong> A equipe ${appName} jamais solicitará este código por telefone, chat ou qualquer outro canal.`)}
        ${this.alert('info', 'Se você não tentou criar uma conta, ignore este email. Nenhuma ação será tomada.')}
        ${this.divider()}
        ${this.finePrint('Por segurança, este código é de uso único e expira automaticamente após 10 minutos.')}
      `)}`);
    await this.send({ to, subject: `${code} — Seu código de verificação ${appName}`, html });
  }

  async sendWelcome(to: string, name: string): Promise<void> {
    const firstName = name.split(' ')[0];
    const appName   = this.config.get('APP_NAME', 'Inserth LTDA');
    const t         = this.theme('green');
    const html = this.wrap(appName, 'Bem-vindo', `
      ${this.header(appName, t, `Bem-vindo ao ${appName}`, 'Conta criada com sucesso')}
      ${this.wrapBody(`
        ${this.greeting(firstName)}
        ${this.bodyText(`Seu email foi verificado e sua conta foi criada com sucesso na plataforma <strong>${appName}</strong>.`)}
        ${this.alert('ok', 'Email verificado e conta ativa com sucesso.')}
        ${this.alert('info', 'Seu acesso está <strong>pendente de aprovação</strong> pelo administrador. Você receberá um email assim que seu cargo for atribuído.')}
        ${this.divider()}
        ${this.finePrint('Nunca compartilhe sua senha com ninguém, incluindo a equipe de suporte.')}
      `)}`);
    await this.send({ to, subject: `Bem-vindo ao ${appName}! Conta criada com sucesso`, html });
  }

  async sendPasswordReset(to: string, name: string, resetUrl: string): Promise<void> {
    const firstName = name.split(' ')[0];
    const appName   = this.config.get('APP_NAME', 'Inserth LTDA');
    const t         = this.theme('amber');
    const html = this.wrap(appName, 'Redefinir Senha', `
      ${this.header(appName, t, 'Redefinição de senha', 'Expira em 1 hora')}
      ${this.wrapBody(`
        ${this.greeting(firstName)}
        ${this.bodyText('Recebemos uma solicitação para redefinir a senha da sua conta. Clique no botão abaixo para criar uma nova senha segura.')}
        ${this.button('Redefinir Senha', resetUrl, t)}
        ${this.alert('warn', 'Este link expira em <strong>1 hora</strong>. Após isso, será necessário solicitar um novo.')}
        ${this.alert('info', 'Se você não solicitou a redefinição, ignore este email. Sua senha não será alterada.')}
        ${this.divider()}
        ${this.finePrint(`Se o botão não funcionar, cole o link: <a href="${resetUrl}" style="color:#0071e3;text-decoration:none;">${resetUrl}</a>`)}
      `)}`);
    await this.send({ to, subject: 'Redefinição de Senha — Ação necessária', html });
  }

  async sendPasswordChanged(to: string, name: string, ip: string): Promise<void> {
    const firstName = name.split(' ')[0];
    const appName   = this.config.get('APP_NAME', 'Inserth LTDA');
    const now       = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
    const t         = this.theme('rose');
    const codeStyle = `background:#e8e8ed;border-radius:5px;padding:2px 6px;font-family:'SF Mono','Menlo',Courier,monospace;font-size:12px;`;
    const html = this.wrap(appName, 'Senha Alterada', `
      ${this.header(appName, t, 'Senha alterada', 'Atividade detectada na sua conta')}
      ${this.wrapBody(`
        ${this.greeting(firstName)}
        ${this.bodyText('Sua senha foi alterada. Todas as sessões ativas foram encerradas por segurança.')}
        ${this.metaTable([
          ['Data / Hora', `${now} BRT`],
          ['Endereço IP', `<code style="${codeStyle}">${ip}</code>`],
          ['Sessões encerradas', 'Todos os dispositivos'],
        ])}
        ${this.alert('danger', 'Se <strong>não foi você</strong>, sua conta pode estar comprometida. Contate o suporte e redefina sua senha imediatamente.')}
        ${this.divider()}
        ${this.finePrint('Esta notificação é enviada sempre que a senha é alterada, como medida de segurança.')}
      `)}`);
    await this.send({ to, subject: 'Senha alterada na sua conta — Inserth LTDA', html });
  }

  async send2FAEnabled(to: string, name: string, ip: string): Promise<void> {
    const firstName = name.split(' ')[0];
    const appName   = this.config.get('APP_NAME', 'Inserth LTDA');
    const now       = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
    const t         = this.theme('cyan');
    const codeStyle = `background:#e8e8ed;border-radius:5px;padding:2px 6px;font-family:'SF Mono','Menlo',Courier,monospace;font-size:12px;`;
    const html = this.wrap(appName, '2FA Ativado', `
      ${this.header(appName, t, '2FA ativado', 'Autenticação de dois fatores habilitada')}
      ${this.wrapBody(`
        ${this.greeting(firstName)}
        ${this.bodyText('A autenticação de dois fatores foi ativada com sucesso. Todos os acessos futuros exigirão verificação adicional.')}
        ${this.metaTable([
          ['Ativado em', `${now} BRT`],
          ['Endereço IP', `<code style="${codeStyle}">${ip}</code>`],
          ['Status', '2FA ativo'],
        ])}
        ${this.alert('ok', 'O 2FA protege sua conta mesmo que sua senha seja comprometida.')}
        ${this.alert('danger', 'Se não foi você quem ativou, alguém pode ter acesso. <strong>Altere sua senha imediatamente.</strong>')}
        ${this.divider()}
        ${this.finePrint('Guarde seus códigos de recuperação em local seguro.')}
      `)}`);
    await this.send({ to, subject: '2FA ativado na sua conta — Inserth LTDA', html });
  }

  async send2FADisabled(to: string, name: string, ip: string): Promise<void> {
    const firstName = name.split(' ')[0];
    const appName   = this.config.get('APP_NAME', 'Inserth LTDA');
    const now       = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
    const t         = this.theme('orange');
    const codeStyle = `background:#e8e8ed;border-radius:5px;padding:2px 6px;font-family:'SF Mono','Menlo',Courier,monospace;font-size:12px;`;
    const html = this.wrap(appName, '2FA Desativado', `
      ${this.header(appName, t, '2FA desativado', 'Autenticação de dois fatores removida')}
      ${this.wrapBody(`
        ${this.greeting(firstName)}
        ${this.bodyText('A autenticação de dois fatores foi desativada na sua conta. Recomendamos reativá-la o quanto antes.')}
        ${this.metaTable([
          ['Desativado em', `${now} BRT`],
          ['Endereço IP', `<code style="${codeStyle}">${ip}</code>`],
          ['Status', '2FA inativo'],
        ])}
        ${this.alert('warn', 'Sua conta está <strong>menos segura</strong> agora. Reative o 2FA nas configurações.')}
        ${this.alert('danger', 'Se não foi você, <strong>altere sua senha imediatamente</strong> e reative o 2FA.')}
        ${this.divider()}
        ${this.finePrint('Esta notificação é enviada sempre que o 2FA é modificado na conta.')}
      `)}`);
    await this.send({ to, subject: '2FA desativado na sua conta — Inserth LTDA', html });
  }

  async sendLoginAlert(to: string, name: string, ip: string, userAgent: string): Promise<void> {
    const firstName = name.split(' ')[0];
    const appName   = this.config.get('APP_NAME', 'Inserth LTDA');
    const now       = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
    const t         = this.theme('violet');
    const codeStyle = `background:#e8e8ed;border-radius:5px;padding:2px 6px;font-family:'SF Mono','Menlo',Courier,monospace;font-size:12px;`;
    const html = this.wrap(appName, 'Alerta de Acesso', `
      ${this.header(appName, t, 'Novo acesso detectado', 'Alerta de segurança')}
      ${this.wrapBody(`
        ${this.greeting(firstName)}
        ${this.bodyText('Detectamos um novo acesso à sua conta a partir de um IP diferente do habitual.')}
        ${this.metaTable([
          ['Data / Hora', `${now} BRT`],
          ['Endereço IP', `<code style="${codeStyle}">${ip}</code>`],
          ['Dispositivo', userAgent.substring(0, 80)],
        ])}
        ${this.alert('danger', 'Se não foi você, <strong>altere sua senha imediatamente</strong> e ative o 2FA para proteger sua conta.')}
        ${this.divider()}
        ${this.finePrint('Se foi você quem acessou, ignore este email. Notificações são enviadas sempre que um novo IP é detectado.')}
      `)}`);
    await this.send({ to, subject: 'Novo acesso detectado na sua conta — Inserth LTDA', html });
  }

  // ── Connection health check ───────────────────────────────────────────────────

  /**
   * Verifica SMTP primeiro. Se falhar, tenta Resend.
   * Retorna true se ao menos um provider estiver disponível.
   * Também define `activeProvider` para fins de log.
   */
  async verifyConnection(): Promise<boolean> {
    // ── Testa SMTP ──────────────────────────────────────────────────────────
    if (this.smtpTransporter) {
      try {
        await this.smtpTransporter.verify();
        this.activeProvider = 'smtp';
        this.logger.log('✅ [SMTP] Conexão verificada com sucesso');
        return true;
      } catch (err: any) {
        this.logger.warn(`⚠️  [SMTP] Falha na verificação: ${err.message} — tentando Resend como fallback`);
      }
    }

    // ── Testa Resend (fallback) ─────────────────────────────────────────────
    if (this.resend) {
      try {
        const { error } = await this.resend.domains.list();
        if (error) throw new Error(error.message);
        this.activeProvider = 'resend';
        this.logger.log('✅ [Resend] Conexão verificada com sucesso (fallback ativo)');
        return true;
      } catch (err: any) {
        this.logger.error(`❌ [Resend] Falha na verificação: ${err.message}`);
      }
    }

    this.activeProvider = null;
    this.logger.error('❌ Nenhum provider de email disponível (SMTP e Resend falharam)');
    return false;
  }
}