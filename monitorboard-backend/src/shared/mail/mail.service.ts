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

type Theme = 'blue' | 'green' | 'amber' | 'rose' | 'cyan' | 'orange' | 'violet';

interface ThemeTokens {
  bg: string;
  sphere1: string;
  sphere2: string;
  sphere3: string;
  sphere4: string;
  eyebrow: string;
  titleGradient: string;
  subtitleColor: string;
  nameGradient: string;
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

  // ── Theme tokens ─────────────────────────────────────────────────────────────

  private theme(t: Theme): ThemeTokens {
    const map: Record<Theme, ThemeTokens> = {
      blue: {
        bg: 'linear-gradient(160deg,#e8f0ff 0%,#dce8ff 40%,#cddeff 100%)',
        sphere1: 'radial-gradient(circle at 35% 30%,rgba(255,255,255,.7) 0%,rgba(147,197,253,.6) 35%,rgba(59,130,246,.45) 70%,rgba(37,99,235,.3) 100%)',
        sphere2: 'radial-gradient(circle at 40% 30%,rgba(255,255,255,.65) 0%,rgba(147,197,253,.55) 30%,rgba(59,130,246,.4) 65%,rgba(29,78,216,.25) 100%)',
        sphere3: 'radial-gradient(circle at 38% 28%,rgba(255,255,255,.6) 0%,rgba(186,230,253,.5) 40%,rgba(96,165,250,.35) 100%)',
        sphere4: 'radial-gradient(circle at 38% 28%,rgba(255,255,255,.55) 0%,rgba(186,230,253,.45) 40%,rgba(96,165,250,.3) 100%)',
        eyebrow: 'rgba(37,99,235,.6)',
        titleGradient: 'linear-gradient(170deg,#93c5fd 0%,#3b82f6 25%,#2563eb 55%,#1d4ed8 80%,#1e40af 100%)',
        subtitleColor: 'rgba(30,64,175,.65)',
        nameGradient: 'linear-gradient(135deg,#3b82f6,#1d4ed8)',
      },
      green: {
        bg: 'linear-gradient(160deg,#e8fff4 0%,#d1fae5 40%,#a7f3d0 100%)',
        sphere1: 'radial-gradient(circle at 35% 30%,rgba(255,255,255,.7) 0%,rgba(110,231,183,.6) 35%,rgba(16,185,129,.45) 70%,rgba(5,150,105,.3) 100%)',
        sphere2: 'radial-gradient(circle at 40% 30%,rgba(255,255,255,.65) 0%,rgba(110,231,183,.55) 30%,rgba(16,185,129,.4) 65%,rgba(5,150,105,.25) 100%)',
        sphere3: 'radial-gradient(circle at 38% 28%,rgba(255,255,255,.6) 0%,rgba(167,243,208,.5) 40%,rgba(52,211,153,.35) 100%)',
        sphere4: 'radial-gradient(circle at 38% 28%,rgba(255,255,255,.55) 0%,rgba(167,243,208,.45) 40%,rgba(52,211,153,.3) 100%)',
        eyebrow: 'rgba(5,150,105,.7)',
        titleGradient: 'linear-gradient(170deg,#6ee7b7 0%,#10b981 30%,#059669 65%,#047857 100%)',
        subtitleColor: 'rgba(5,150,105,.65)',
        nameGradient: 'linear-gradient(135deg,#10b981,#059669)',
      },
      amber: {
        bg: 'linear-gradient(160deg,#fffbeb 0%,#fef3c7 40%,#fde68a 100%)',
        sphere1: 'radial-gradient(circle at 35% 30%,rgba(255,255,255,.7) 0%,rgba(253,230,138,.6) 35%,rgba(245,158,11,.45) 70%,rgba(217,119,6,.3) 100%)',
        sphere2: 'radial-gradient(circle at 40% 30%,rgba(255,255,255,.65) 0%,rgba(253,230,138,.55) 30%,rgba(245,158,11,.4) 65%,rgba(217,119,6,.25) 100%)',
        sphere3: 'radial-gradient(circle at 38% 28%,rgba(255,255,255,.6) 0%,rgba(254,243,199,.5) 40%,rgba(251,191,36,.35) 100%)',
        sphere4: 'radial-gradient(circle at 38% 28%,rgba(255,255,255,.55) 0%,rgba(254,243,199,.45) 40%,rgba(251,191,36,.3) 100%)',
        eyebrow: 'rgba(180,83,9,.7)',
        titleGradient: 'linear-gradient(170deg,#fcd34d 0%,#f59e0b 30%,#d97706 65%,#b45309 100%)',
        subtitleColor: 'rgba(180,83,9,.65)',
        nameGradient: 'linear-gradient(135deg,#f59e0b,#d97706)',
      },
      rose: {
        bg: 'linear-gradient(160deg,#fff1f2 0%,#ffe4e6 40%,#fecdd3 100%)',
        sphere1: 'radial-gradient(circle at 35% 30%,rgba(255,255,255,.7) 0%,rgba(253,164,175,.6) 35%,rgba(244,63,94,.45) 70%,rgba(225,29,72,.3) 100%)',
        sphere2: 'radial-gradient(circle at 40% 30%,rgba(255,255,255,.65) 0%,rgba(253,164,175,.55) 30%,rgba(244,63,94,.4) 65%,rgba(225,29,72,.25) 100%)',
        sphere3: 'radial-gradient(circle at 38% 28%,rgba(255,255,255,.6) 0%,rgba(254,205,211,.5) 40%,rgba(251,113,133,.35) 100%)',
        sphere4: 'radial-gradient(circle at 38% 28%,rgba(255,255,255,.55) 0%,rgba(254,205,211,.45) 40%,rgba(251,113,133,.3) 100%)',
        eyebrow: 'rgba(190,18,60,.6)',
        titleGradient: 'linear-gradient(170deg,#fda4af 0%,#f43f5e 30%,#e11d48 65%,#be123c 100%)',
        subtitleColor: 'rgba(190,18,60,.6)',
        nameGradient: 'linear-gradient(135deg,#f43f5e,#e11d48)',
      },
      cyan: {
        bg: 'linear-gradient(160deg,#ecfeff 0%,#cffafe 40%,#a5f3fc 100%)',
        sphere1: 'radial-gradient(circle at 35% 30%,rgba(255,255,255,.7) 0%,rgba(103,232,249,.6) 35%,rgba(6,182,212,.45) 70%,rgba(8,145,178,.3) 100%)',
        sphere2: 'radial-gradient(circle at 40% 30%,rgba(255,255,255,.65) 0%,rgba(103,232,249,.55) 30%,rgba(6,182,212,.4) 65%,rgba(8,145,178,.25) 100%)',
        sphere3: 'radial-gradient(circle at 38% 28%,rgba(255,255,255,.6) 0%,rgba(165,243,252,.5) 40%,rgba(34,211,238,.35) 100%)',
        sphere4: 'radial-gradient(circle at 38% 28%,rgba(255,255,255,.55) 0%,rgba(165,243,252,.45) 40%,rgba(34,211,238,.3) 100%)',
        eyebrow: 'rgba(14,116,144,.65)',
        titleGradient: 'linear-gradient(170deg,#67e8f9 0%,#06b6d4 30%,#0891b2 65%,#0e7490 100%)',
        subtitleColor: 'rgba(14,116,144,.6)',
        nameGradient: 'linear-gradient(135deg,#06b6d4,#0891b2)',
      },
      orange: {
        bg: 'linear-gradient(160deg,#fff7ed 0%,#ffedd5 40%,#fed7aa 100%)',
        sphere1: 'radial-gradient(circle at 35% 30%,rgba(255,255,255,.7) 0%,rgba(253,186,116,.6) 35%,rgba(249,115,22,.45) 70%,rgba(234,88,12,.3) 100%)',
        sphere2: 'radial-gradient(circle at 40% 30%,rgba(255,255,255,.65) 0%,rgba(253,186,116,.55) 30%,rgba(249,115,22,.4) 65%,rgba(234,88,12,.25) 100%)',
        sphere3: 'radial-gradient(circle at 38% 28%,rgba(255,255,255,.6) 0%,rgba(254,215,170,.5) 40%,rgba(251,146,60,.35) 100%)',
        sphere4: 'radial-gradient(circle at 38% 28%,rgba(255,255,255,.55) 0%,rgba(254,215,170,.45) 40%,rgba(251,146,60,.3) 100%)',
        eyebrow: 'rgba(194,65,12,.65)',
        titleGradient: 'linear-gradient(170deg,#fdba74 0%,#f97316 30%,#ea580c 65%,#c2410c 100%)',
        subtitleColor: 'rgba(194,65,12,.6)',
        nameGradient: 'linear-gradient(135deg,#f97316,#ea580c)',
      },
      violet: {
        bg: 'linear-gradient(160deg,#f5f3ff 0%,#ede9fe 40%,#ddd6fe 100%)',
        sphere1: 'radial-gradient(circle at 35% 30%,rgba(255,255,255,.7) 0%,rgba(196,181,253,.6) 35%,rgba(139,92,246,.45) 70%,rgba(124,58,237,.3) 100%)',
        sphere2: 'radial-gradient(circle at 40% 30%,rgba(255,255,255,.65) 0%,rgba(196,181,253,.55) 30%,rgba(139,92,246,.4) 65%,rgba(124,58,237,.25) 100%)',
        sphere3: 'radial-gradient(circle at 38% 28%,rgba(255,255,255,.6) 0%,rgba(221,214,254,.5) 40%,rgba(167,139,250,.35) 100%)',
        sphere4: 'radial-gradient(circle at 38% 28%,rgba(255,255,255,.55) 0%,rgba(221,214,254,.45) 40%,rgba(167,139,250,.3) 100%)',
        eyebrow: 'rgba(109,40,217,.6)',
        titleGradient: 'linear-gradient(170deg,#c4b5fd 0%,#8b5cf6 30%,#7c3aed 65%,#6d28d9 100%)',
        subtitleColor: 'rgba(109,40,217,.6)',
        nameGradient: 'linear-gradient(135deg,#8b5cf6,#7c3aed)',
      },
    };
    return map[t];
  }

  // ── Shared inline styles ──────────────────────────────────────────────────────

  private get css(): string {
    return `
<style>
@import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400&display=swap');
*,*::before,*::after{margin:0;padding:0;box-sizing:border-box}
body{background:#f0f4ff;font-family:'Plus Jakarta Sans',-apple-system,sans-serif;-webkit-font-smoothing:antialiased}
.outer{padding:40px 16px}
.wrapper{max-width:580px;margin:0 auto;background:#fff;border-radius:28px;overflow:hidden;box-shadow:0 0 0 1px rgba(59,130,246,.1),0 8px 32px rgba(0,0,20,.1),0 32px 80px rgba(0,0,40,.14)}
/* header */
.eh{position:relative;min-height:300px;overflow:hidden;display:table;width:100%;text-align:center}
.eh-inner{display:table-cell;vertical-align:bottom;padding:52px 52px 44px;position:relative;z-index:2}
.eh-bg{position:absolute;inset:0;z-index:0}
/* spheres */
.sp{position:absolute;border-radius:50%;pointer-events:none;z-index:1}
.sp1{width:280px;height:280px;top:-70px;right:-60px;filter:blur(.5px);box-shadow:inset -20px -20px 60px rgba(0,0,80,.08),inset 10px 10px 40px rgba(255,255,255,.35)}
.sp2{width:200px;height:200px;bottom:-40px;left:-50px;filter:blur(.5px);box-shadow:inset -14px -14px 40px rgba(0,0,80,.07),inset 8px 8px 28px rgba(255,255,255,.3)}
.sp3{width:120px;height:120px;top:-20px;left:60px;filter:blur(.3px)}
.sp4{width:90px;height:90px;bottom:20px;right:80px;filter:blur(.3px)}
/* header text */
.eh-eyebrow{font-size:11px;font-weight:600;letter-spacing:2.5px;text-transform:uppercase;margin-bottom:16px}
.eh-title{font-size:72px;font-weight:800;letter-spacing:-3px;line-height:1;-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text;margin-bottom:6px}
.eh-sub{font-size:14.5px;font-weight:400;margin-top:2px}
/* body */
.eb{background:#fff;padding:44px 52px}
.greeting{font-size:22px;font-weight:700;color:#0f172a;letter-spacing:-.4px;margin-bottom:12px}
.greeting .hi{-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text}
.bodytext{font-size:15px;color:#475569;line-height:1.82;margin-bottom:14px}
/* code */
.code-wrap{margin:32px 0}
.clrow{display:flex;align-items:center;gap:10px;margin-bottom:16px}
.clline{flex:1;height:1px;background:linear-gradient(90deg,transparent,#bfdbfe)}
.clline.r{background:linear-gradient(90deg,#bfdbfe,transparent)}
.cllabel{font-size:10px;font-weight:600;letter-spacing:2px;text-transform:uppercase;color:#93c5fd;white-space:nowrap}
.code-card{background:linear-gradient(160deg,#f0f7ff,#e0edff);border:1.5px solid rgba(59,130,246,.18);border-radius:20px;padding:36px 24px 28px;text-align:center;position:relative;overflow:hidden}
.code-card::before{content:'';position:absolute;top:0;left:0;right:0;height:3px;background:linear-gradient(90deg,#93c5fd,#3b82f6,#6366f1,#8b5cf6,#3b82f6,#93c5fd)}
.drow{display:flex;align-items:center;justify-content:center;gap:8px}
.dw{width:58px;height:78px;background:linear-gradient(175deg,#fff,#eff6ff);border:1.5px solid rgba(59,130,246,.2);border-radius:14px;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 4px rgba(0,0,0,.04),0 8px 24px rgba(59,130,246,.1),inset 0 1px 0 rgba(255,255,255,.9)}
.dn{font-family:'Plus Jakarta Sans',sans-serif;font-size:38px;font-weight:800;background:linear-gradient(170deg,#60a5fa,#2563eb 50%,#1d4ed8);-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text;line-height:1}
.dsep{width:6px;height:6px;border-radius:50%;background:linear-gradient(135deg,#93c5fd,#3b82f6);opacity:.5;flex-shrink:0}
.exprow{display:flex;align-items:center;justify-content:center;gap:7px;margin-top:18px;font-size:11.5px;font-weight:500;color:#94a3b8}
.expdot{width:7px;height:7px;border-radius:50%;background:linear-gradient(135deg,#fbbf24,#f59e0b);box-shadow:0 0 7px rgba(251,191,36,.5);flex-shrink:0}
/* divider */
.div{display:flex;align-items:center;gap:12px;margin:28px 0}
.dl{flex:1;height:1px;background:linear-gradient(90deg,transparent,#e2e8f0 40%,#e2e8f0 60%,transparent)}
.dd{width:3px;height:3px;border-radius:50%;background:#cbd5e1;flex-shrink:0}
/* alerts */
.al{border-radius:12px;padding:14px 18px;margin:12px 0;font-size:13.5px;line-height:1.72;display:flex;gap:12px;align-items:flex-start}
.ai{flex-shrink:0;width:18px;height:18px;margin-top:2px}
.ai svg{width:18px;height:18px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.aw{background:#fffbeb;border:1px solid rgba(217,119,6,.2);color:#78350f}
.an{background:#eff6ff;border:1px solid rgba(59,130,246,.2);color:#1e3a8a}
.ad{background:#fff1f2;border:1px solid rgba(225,29,72,.18);color:#881337}
.ao{background:#f0fdf4;border:1px solid rgba(5,150,105,.18);color:#14532d}
.al strong{font-weight:600}
/* button */
.bw{text-align:center;margin:32px 0}
.btn{display:inline-block;text-decoration:none;padding:14px 48px;border-radius:980px;font-family:'Plus Jakarta Sans',sans-serif;font-size:15px;font-weight:700;letter-spacing:-.2px;color:#fff}
/* table */
.mt{width:100%;border-collapse:collapse;font-size:13.5px;border-radius:12px;overflow:hidden;border:1px solid #e8f0fe;margin:20px 0}
.mt tr:nth-child(odd) td{background:#f8faff}
.mt tr:nth-child(even) td{background:#fff}
.mt tr:last-child td{border-bottom:none}
.mt td{padding:11px 17px;color:#374151;border-bottom:1px solid #e8f0fe;vertical-align:middle}
.mt td:first-child{font-weight:600;color:#0f172a;width:44%;font-size:12.5px}
.mt code{background:#eff6ff;border:1px solid rgba(59,130,246,.18);border-radius:6px;padding:2px 7px;font-family:'SF Mono','Fira Code',monospace;font-size:12px;color:#2563eb}
/* fine print */
.fp{font-size:12px;color:#94a3b8;line-height:1.8;margin-top:16px}
.fp a{color:#3b82f6;text-decoration:none}
/* footer */
.ef{background:#f8faff;border-top:1px solid #e8f0fe;padding:22px 52px;text-align:center}
.ef-l{display:inline-flex;align-items:center;gap:8px;margin-bottom:10px}
.ef-m{width:22px;height:22px;border-radius:6px;background:linear-gradient(135deg,#3b82f6,#2563eb);display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(59,130,246,.3)}
.ef-m svg{width:12px;height:12px}
.ef-n{font-size:13px;font-weight:700;color:#64748b}
.ef p{font-size:11.5px;color:#94a3b8;line-height:1.75}
@media(max-width:600px){.eb,.ef{padding:32px 24px}.eh-inner{padding:40px 24px 36px}.eh-title{font-size:52px;letter-spacing:-2px}.dw{width:44px;height:64px}.dn{font-size:28px}.dsep{display:none}}
</style>`;
  }

  // ── Shared HTML helpers ────────────────────────────────────────────────────────

  private spheres(t: ThemeTokens): string {
    return `
    <div class="sp sp1" style="background:${t.sphere1}"></div>
    <div class="sp sp2" style="background:${t.sphere2}"></div>
    <div class="sp sp3" style="background:${t.sphere3}"></div>
    <div class="sp sp4" style="background:${t.sphere4}"></div>`;
  }

  private header(appName: string, t: ThemeTokens, titleText: string, subtitleText: string): string {
    return `
  <div class="eh">
    <div class="eh-bg" style="background:${t.bg}">${this.spheres(t)}</div>
    <div class="eh-inner">
      <div class="eh-eyebrow" style="color:${t.eyebrow}">${appName}</div>
      <div class="eh-title" style="background:${t.titleGradient};-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text">${titleText}</div>
      <div class="eh-sub" style="color:${t.subtitleColor}">${subtitleText}</div>
    </div>
  </div>`;
  }

  private codeBox(code: string): string {
    const digits = code.split('').map(d => `<div class="dw"><span class="dn">${d}</span></div>`).join('<div class="dsep"></div>');
    return `
    <div class="code-wrap">
      <div class="clrow"><div class="clline r"></div><span class="cllabel">Código de Verificação</span><div class="clline"></div></div>
      <div class="code-card">
        <div class="drow">${digits}</div>
        <div class="exprow">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
          Expira em <strong style="color:#64748b">10 minutos</strong>
          <div class="expdot"></div>
        </div>
      </div>
    </div>`;
  }

  private alertWarn(msg: string): string {
    return `<div class="al aw"><div class="ai"><svg viewBox="0 0 24 24"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg></div><span>${msg}</span></div>`;
  }
  private alertInfo(msg: string): string {
    return `<div class="al an"><div class="ai"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg></div><span>${msg}</span></div>`;
  }
  private alertDanger(msg: string): string {
    return `<div class="al ad"><div class="ai"><svg viewBox="0 0 24 24"><polygon points="7.86 2 16.14 2 22 7.86 22 16.14 16.14 22 7.86 22 2 16.14 2 7.86 7.86 2"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg></div><span>${msg}</span></div>`;
  }
  private alertOk(msg: string): string {
    return `<div class="al ao"><div class="ai"><svg viewBox="0 0 24 24"><path d="M22 11.08V12a10 10 0 11-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg></div><span>${msg}</span></div>`;
  }

  private footer(appName: string, year: number): string {
    return `
  <div class="ef">
    <div class="ef-l">
      <div class="ef-m"><svg viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg></div>
      <div class="ef-n">${appName}</div>
    </div>
    <p>Este email foi enviado automaticamente — por favor, não responda.</p>
    <p style="margin-top:4px">© ${year} ${appName}. Todos os direitos reservados.</p>
  </div>`;
  }

  private wrap(appName: string, title: string, innerHtml: string): string {
    const year = new Date().getFullYear();
    return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1.0"/>
<meta name="color-scheme" content="light"/>
<title>${appName} — ${title}</title>
${this.css}
</head>
<body>
<div class="outer">
<div class="wrapper">
${innerHtml}
${this.footer(appName, year)}
</div>
</div>
</body>
</html>`;
  }

  // ── Mailer ────────────────────────────────────────────────────────────────────

  async send(options: MailOptions): Promise<void> {
    const from = this.config.get<string>('SMTP_FROM', 'Inserth <noreply@inserth.com>');
    try {
      await this.transporter.sendMail({
        from,
        to:      options.to,
        subject: options.subject,
        html:    options.html,
        text:    options.text ?? options.html.replace(/<[^>]*>/g, ''),
        headers: { 'X-Mailer': 'Inserth Platform', 'X-Priority': '3', 'Precedence': 'bulk' },
      });
      this.logger.log(`Email enviado → ${options.to} | ${options.subject}`);
    } catch (err: any) {
      this.logger.error(`Falha ao enviar email para ${options.to}: ${err.message}`, err.stack);
      throw new InternalServerErrorException('Falha ao enviar email. Tente novamente mais tarde.');
    }
  }

  // ── Templates ─────────────────────────────────────────────────────────────────

  async sendVerificationCode(to: string, name: string, code: string): Promise<void> {
    const firstName = name.split(' ')[0];
    const appName   = this.config.get('APP_NAME', 'Inserth');
    const t         = this.theme('blue');
    const body = `
  ${this.header(appName, t, code, 'Seu código de verificação')}
  <div class="eb">
    <p class="greeting">Olá, <span class="hi" style="background:${t.nameGradient}">${firstName}</span></p>
    <p class="bodytext">Para concluir seu cadastro, use o código acima. Ele é único, pessoal e <strong>expira em 10 minutos</strong>.</p>
    ${this.codeBox(code)}
    ${this.alertWarn('<strong>Nunca compartilhe este código.</strong> A equipe Inserth jamais solicitará este código por telefone, chat ou qualquer outro canal.')}
    ${this.alertInfo('Se você não tentou criar uma conta, ignore este email. Nenhuma ação será tomada.')}
    <div class="div"><div class="dl"></div><div class="dd"></div><div class="dl"></div></div>
    <p class="fp">Por segurança, este código é de uso único e expira automaticamente após 10 minutos.</p>
  </div>`;
    await this.send({ to, subject: `${code} — Seu código de verificação Inserth`, html: this.wrap(appName, 'Verificação', body) });
  }

  async sendWelcome(to: string, name: string): Promise<void> {
    const firstName = name.split(' ')[0];
    const appName   = this.config.get('APP_NAME', 'Inserth');
    const t         = this.theme('green');
    const body = `
  ${this.header(appName, t, 'Bem-vindo', 'Conta criada com sucesso')}
  <div class="eb">
    <p class="greeting">Bem-vindo, <span class="hi" style="background:${t.nameGradient}">${firstName}</span></p>
    <p class="bodytext">Seu email foi verificado e sua conta foi criada com sucesso na plataforma <strong>${appName}</strong>.</p>
    ${this.alertOk('Email verificado e conta ativa com sucesso.')}
    ${this.alertInfo('Seu acesso está <strong>pendente de aprovação</strong> pelo administrador. Você receberá um email assim que seu cargo for atribuído.')}
    <div class="div"><div class="dl"></div><div class="dd"></div><div class="dl"></div></div>
    <p class="fp">Nunca compartilhe sua senha com ninguém, incluindo a equipe de suporte.</p>
  </div>`;
    await this.send({ to, subject: `Bem-vindo ao ${appName}! Conta criada com sucesso`, html: this.wrap(appName, 'Bem-vindo', body) });
  }

  async sendPasswordReset(to: string, name: string, resetUrl: string): Promise<void> {
    const firstName = name.split(' ')[0];
    const appName   = this.config.get('APP_NAME', 'Inserth');
    const t         = this.theme('amber');
    const body = `
  ${this.header(appName, t, 'Redefina', 'Redefinição de senha · expira em 1 hora')}
  <div class="eb">
    <p class="greeting">Olá, <span class="hi" style="background:${t.nameGradient}">${firstName}</span></p>
    <p class="bodytext">Recebemos uma solicitação para redefinir a senha da sua conta. Clique no botão para criar uma nova senha segura.</p>
    <div class="bw"><a class="btn" href="${resetUrl}" target="_blank" rel="noopener noreferrer" style="background:linear-gradient(135deg,#f59e0b,#d97706);box-shadow:0 4px 20px rgba(217,119,6,.35)">Redefinir Senha</a></div>
    ${this.alertWarn('Este link expira em <strong>1 hora</strong>. Após isso, será necessário solicitar um novo.')}
    ${this.alertInfo('Se você não solicitou a redefinição, ignore este email. Sua senha não será alterada.')}
    <div class="div"><div class="dl"></div><div class="dd"></div><div class="dl"></div></div>
    <p class="fp">Se o botão não funcionar, cole o link: <a href="${resetUrl}">${resetUrl}</a></p>
  </div>`;
    await this.send({ to, subject: 'Redefinição de Senha — Ação necessária', html: this.wrap(appName, 'Redefinir Senha', body) });
  }

  async sendPasswordChanged(to: string, name: string, ip: string): Promise<void> {
    const firstName = name.split(' ')[0];
    const appName   = this.config.get('APP_NAME', 'Inserth');
    const now       = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
    const t         = this.theme('rose');
    const body = `
  ${this.header(appName, t, 'Atenção', 'Senha alterada na sua conta')}
  <div class="eb">
    <p class="greeting">Olá, <span class="hi" style="background:${t.nameGradient}">${firstName}</span></p>
    <p class="bodytext">Sua senha foi alterada. Todas as sessões ativas foram encerradas por segurança.</p>
    <table class="mt">
      <tr><td>Data / Hora</td><td>${now} BRT</td></tr>
      <tr><td>Endereço IP</td><td><code>${ip}</code></td></tr>
      <tr><td>Sessões encerradas</td><td>Todos os dispositivos</td></tr>
    </table>
    ${this.alertDanger('Se <strong>não foi você</strong>, sua conta pode estar comprometida. Contate o suporte e redefina sua senha imediatamente.')}
    <div class="div"><div class="dl"></div><div class="dd"></div><div class="dl"></div></div>
    <p class="fp">Esta notificação é enviada sempre que a senha é alterada, como medida de segurança.</p>
  </div>`;
    await this.send({ to, subject: 'Senha alterada na sua conta — Inserth', html: this.wrap(appName, 'Senha Alterada', body) });
  }

  async send2FAEnabled(to: string, name: string, ip: string): Promise<void> {
    const firstName = name.split(' ')[0];
    const appName   = this.config.get('APP_NAME', 'Inserth');
    const now       = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
    const t         = this.theme('cyan');
    const body = `
  ${this.header(appName, t, 'Seguro', '2FA ativado com sucesso')}
  <div class="eb">
    <p class="greeting">Olá, <span class="hi" style="background:${t.nameGradient}">${firstName}</span></p>
    <p class="bodytext">A autenticação de dois fatores foi ativada com sucesso. Todos os acessos futuros exigirão verificação adicional.</p>
    <table class="mt">
      <tr><td>Ativado em</td><td>${now} BRT</td></tr>
      <tr><td>Endereço IP</td><td><code>${ip}</code></td></tr>
      <tr><td>Status</td><td>2FA ativo</td></tr>
    </table>
    ${this.alertOk('O 2FA protege sua conta mesmo que sua senha seja comprometida.')}
    ${this.alertDanger('Se não foi você quem ativou, alguém pode ter acesso. <strong>Altere sua senha imediatamente.</strong>')}
    <div class="div"><div class="dl"></div><div class="dd"></div><div class="dl"></div></div>
    <p class="fp">Guarde seus códigos de recuperação em local seguro.</p>
  </div>`;
    await this.send({ to, subject: '2FA ativado na sua conta — Inserth', html: this.wrap(appName, '2FA Ativado', body) });
  }

  async send2FADisabled(to: string, name: string, ip: string): Promise<void> {
    const firstName = name.split(' ')[0];
    const appName   = this.config.get('APP_NAME', 'Inserth');
    const now       = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
    const t         = this.theme('orange');
    const body = `
  ${this.header(appName, t, 'Cuidado', '2FA desativado na sua conta')}
  <div class="eb">
    <p class="greeting">Olá, <span class="hi" style="background:${t.nameGradient}">${firstName}</span></p>
    <p class="bodytext">A autenticação de dois fatores foi desativada na sua conta. Recomendamos reativá-la o quanto antes.</p>
    <table class="mt">
      <tr><td>Desativado em</td><td>${now} BRT</td></tr>
      <tr><td>Endereço IP</td><td><code>${ip}</code></td></tr>
      <tr><td>Status</td><td>2FA inativo</td></tr>
    </table>
    ${this.alertWarn('Sua conta está <strong>menos segura</strong> agora. Reative o 2FA nas configurações.')}
    ${this.alertDanger('Se não foi você, <strong>altere sua senha imediatamente</strong> e reative o 2FA.')}
    <div class="div"><div class="dl"></div><div class="dd"></div><div class="dl"></div></div>
    <p class="fp">Esta notificação é enviada sempre que o 2FA é modificado na conta.</p>
  </div>`;
    await this.send({ to, subject: '2FA desativado na sua conta — Inserth', html: this.wrap(appName, '2FA Desativado', body) });
  }

  async sendLoginAlert(to: string, name: string, ip: string, userAgent: string): Promise<void> {
    const firstName = name.split(' ')[0];
    const appName   = this.config.get('APP_NAME', 'Inserth');
    const now       = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
    const t         = this.theme('violet');
    const body = `
  ${this.header(appName, t, 'Acesso', 'Novo login detectado na sua conta')}
  <div class="eb">
    <p class="greeting">Olá, <span class="hi" style="background:${t.nameGradient}">${firstName}</span></p>
    <p class="bodytext">Detectamos um novo acesso à sua conta a partir de um IP diferente do habitual.</p>
    <table class="mt">
      <tr><td>Data / Hora</td><td>${now} BRT</td></tr>
      <tr><td>Endereço IP</td><td><code>${ip}</code></td></tr>
      <tr><td>Dispositivo</td><td>${userAgent.substring(0, 80)}</td></tr>
    </table>
    ${this.alertDanger('Se não foi você, <strong>altere sua senha imediatamente</strong> e ative o 2FA para proteger sua conta.')}
    <div class="div"><div class="dl"></div><div class="dd"></div><div class="dl"></div></div>
    <p class="fp">Se foi você quem acessou, ignore este email. Notificações são enviadas sempre que um novo IP é detectado.</p>
  </div>`;
    await this.send({ to, subject: 'Novo acesso detectado na sua conta — Inserth', html: this.wrap(appName, 'Alerta de Acesso', body) });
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