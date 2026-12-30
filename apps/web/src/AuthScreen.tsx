/**
 * AuthScreen.tsx
 *
 * Substitui o componente AuthScreen inline do App.tsx.
 * Conecta cada etapa do fluxo de registro/login à API real via authApi.
 *
 * Uso no App.tsx — trocar a função AuthScreen por este import:
 *   import { AuthScreen } from "./AuthScreen";
 */

import React, { useState, useEffect } from "react";
import { Shimmer, logoPreto, logoBranco } from "@monitorboard/ui-kit";
import { texto } from "@monitorboard/i18n";
import {
  authApi, ApiError, TokenStore,
  fetchCurrentUser, fetchStats, fetchMessages, fetchTasks,
  fetchNotifications, fetchTeam, fetchActivity, fetchProjects,
  fetchOKRs, fetchAnnouncements,
} from "./api";
import type { PreloadedData } from "./App";
import { EstadoIndisponivel } from "./components/estado-indisponivel";

// ─── Sub-tipos internos ───────────────────────────────────────────────────────
type AuthStep = "login" | "register1" | "register2" | "register3" | "register4" | "success" | "2fa";

// ─── Ícone inline (copiado do App.tsx para manter independência) ──────────────
function Icon({ name, size = 15, sw = 1.5 }: { name: string; size?: number; sw?: number }) {
  const icons: Record<string, React.ReactElement> = {
    "mail":         <><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></>,
    "lock":         <><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></>,
    "user":         <><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></>,
    "eye":          <><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></>,
    "eye-off":      <><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><path d="m1 1 22 22"/></>,
    "alert-circle": <><circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/></>,
    "arrow-left":   <><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></>,
    "briefcase":    <><rect x="2" y="7" width="20" height="14" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></>,
    "check":        <><path d="M20 6 9 17l-5-5"/></>,
    "shield-check": <><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></>,
    "layout-grid":  <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
    "moon":         <><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z"/></>,
    "sun":          <><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></>,
    "smartphone":   <><rect x="5" y="2" width="14" height="20" rx="2" ry="2"/><path d="M12 18h.01"/></>,
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
      {icons[name] ?? null}
    </svg>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENTE PRINCIPAL
// ─────────────────────────────────────────────────────────────────────────────


// ─────────────────────────────────────────────────────────────────────────────
// PRELOADER: carrega todos os dados do painel antes de liberar o acesso
// ─────────────────────────────────────────────────────────────────────────────

const LOAD_STEPS = [
  { label: "entrada.carregando.sessao",       key: "user"          },
  { label: "entrada.carregando.estatisticas", key: "stats"         },
  { label: "entrada.carregando.mensagens",    key: "messages"      },
  { label: "entrada.carregando.tarefas",      key: "tasks"         },
  { label: "entrada.carregando.notificacoes", key: "notifications" },
  { label: "entrada.carregando.equipe",       key: "team"          },
  { label: "entrada.carregando.atividades",   key: "activity"      },
  { label: "entrada.carregando.projetos",     key: "projects"      },
  { label: "entrada.carregando.metas",        key: "okrs"          },
  { label: "entrada.carregando.comunicados",  key: "announcements" },
] as const;

export function AuthSuccessPreloader({
  userName,
  onReady,
}: {
  userName?: string;
  onReady: (data: PreloadedData) => void;
}) {
  const [completedSteps, setCompletedSteps] = useState<string[]>([]);
  /**
   * O carregamento do painel é um `Promise.all` de dez buscas: sem catch, uma
   * falha deixava o app parado no "Preparando…" para sempre, sem dizer nada
   * (#169). Agora a falha aparece e o botão refaz as dez.
   */
  const [falhou, setFalhou] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const [currentStep, setCurrentStep] = useState(0);
  const [done, _setDone] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadAll() {
      const mark = (key: string) => {
        if (!cancelled) {
          setCompletedSteps(p => [...p, key]);
          setCurrentStep(p => p + 1);
        }
      };

      try {
      const [user, stats, messages, tasks, notifications, team, activity, projects, okrs, announcements] =
        await Promise.all([
          fetchCurrentUser().then(r  => { mark("user");          return r; }),
          fetchStats().then(r         => { mark("stats");         return r; }),
          fetchMessages().then(r      => { mark("messages");      return r; }),
          fetchTasks().then(r         => { mark("tasks");         return r; }),
          fetchNotifications().then(r => { mark("notifications"); return r; }),
          fetchTeam().then(r          => { mark("team");          return r; }),
          fetchActivity().then(r      => { mark("activity");      return r; }),
          fetchProjects().then(r      => { mark("projects");      return r; }),
          fetchOKRs().then(r          => { mark("okrs");          return r; }),
          fetchAnnouncements().then(r => { mark("announcements"); return r; }),
        ]);

      if (!cancelled) {
        onReady({ 
          user: user!, 
          stats: stats!, 
          messages: messages ?? [], 
          tasks: tasks ?? [], 
          notifications: notifications ?? [], 
          team: team ?? [], 
          activity: activity ?? [], 
          // Mesmo motivo do App: a forma nova vem da camada de API tipada, e o
          // `PreloadedData` ainda fala a forma antiga (#43).
          projects: (projects ?? []) as unknown as PreloadedData["projects"],
          okrs: (okrs ?? []) as unknown as PreloadedData["okrs"],
          announcements: (announcements ?? []) as unknown as PreloadedData["announcements"] 
        });
      }
      } catch {
        if (!cancelled) setFalhou(true);
      }
    }

    loadAll();
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- TODO(#43): dívida de lint da noite, revisar junto com a tipagem
  }, [tentativa]);

  const pct = Math.round((completedSteps.length / LOAD_STEPS.length) * 100);

  if (falhou) {
    return (
      <div className="auth-success">
        <div className="auth-success-title">{texto("entrada.sucesso.preparando")}</div>
        <div className="auth-success-sub">
          <EstadoIndisponivel
            mensagem={texto("comum.apiIndisponivel")}
            aoTentarDeNovo={() => {
              setFalhou(false);
              setCompletedSteps([]);
              setCurrentStep(0);
              setTentativa((n) => n + 1);
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="auth-success">
      <div className={`auth-success-ring${done ? " done" : ""}`}>
        {done
          ? <Icon name="check" size={32} sw={2.5} />
          : <span className="auth-spinner auth-spinner-lg" />}
      </div>

      <div className="auth-success-title">
        {done
          ? (userName ? texto("entrada.sucesso.contaCriada") : texto("entrada.sucesso.loginFeito"))
          : texto("entrada.sucesso.preparando")}
      </div>

      <div className="auth-success-sub">
        {done
          ? (userName
              ? texto("entrada.sucesso.bemVindo", undefined, { nome: userName.split(" ")[0] })
              : texto("entrada.sucesso.tudoPronto"))
          : texto(LOAD_STEPS[Math.min(currentStep, LOAD_STEPS.length - 1)].label)}
      </div>

      {/* Barra de progresso */}
      <div className="auth-preload-bar-wrap">
        <div className="auth-preload-bar" style={{ width: `${pct}%` }} />
      </div>
      <div className="auth-preload-pct">{pct}%</div>

      {/* Lista de etapas: a área de status é a lista, não cada barra (#791). */}
      <div className="auth-preload-steps" role="status" aria-busy="true">
        {LOAD_STEPS.map(s => {
          const isDone = completedSteps.includes(s.key);
          const isCurrent = !isDone && LOAD_STEPS[currentStep]?.key === s.key;
          return (
            <div key={s.key} className={`auth-preload-step${isDone ? " done" : ""}${isCurrent ? " active" : ""}`}>
              <div className="auth-preload-step-dot">
                {isDone && <Icon name="check" size={9} sw={2.5} />}
              </div>
              {/*
               * Etapa pendente é barra de shimmer, não texto: o que ainda não
               * carregou não tem o que dizer, e a lista deixa de ser uma parede
               * de dez frases. A etapa atual e as concluídas mantêm o texto
               * porque são informação; o rótulo da pendente fica no DOM para o
               * leitor de tela.
               */}
              {isDone || isCurrent ? (
                <span>{texto(s.label)}</span>
              ) : (
                <>
                  <span className="mb-oculto">{texto(s.label)}</span>
                  <Shimmer
                    width={Math.max(72, Math.min(168, texto(s.label).length * 7))}
                    height={10}
                    rounded="sm"
                    decorativo
                  />
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function AuthScreen({
  onLogin,
  dark,
  onToggleDark,
}: {
  onLogin: (data: PreloadedData) => void;
  dark: boolean;
  onToggleDark: () => void;
}) {
  const [step, setStep]       = useState<AuthStep>("login");
  const [showPass, setShowPass]   = useState(false);
  const [showPass2, setShowPass2] = useState(false);
  const [loading, setLoading]     = useState(false);
  const [shake, setShake]         = useState(false);

  // ── Login ──────────────────────────────────────────────────────────────────
  const [loginEmail, setLoginEmail]   = useState("");
  const [loginPass, setLoginPass]     = useState("");
  const [loginErr, setLoginErr]       = useState("");
  const [rememberMe, setRememberMe]   = useState(false);
  const [tempToken, setTempToken]     = useState(""); // para 2FA

  // ── Registro ───────────────────────────────────────────────────────────────
  const [regName, setRegName]         = useState("");
  const [regEmail, setRegEmail]       = useState("");
  const [regPass, setRegPass]         = useState("");
  const [regPass2, setRegPass2]       = useState("");
  const [regCode, setRegCode]         = useState(["", "", "", ""]);
  const [regCodeDash, setRegCodeDash] = useState(["", "", "", ""]);
  const [pendingToken, setPendingToken] = useState(""); // JWT da etapa 1
  const [otp, setOtp]                 = useState(["", "", "", "", "", ""]);
  const [otpErr, setOtpErr]           = useState("");
  const [regErr, setRegErr]           = useState("");
  /** Mesma ideia da etapa 1: senha ou confirmação. */
  const [reg2ErroCampo, setReg2ErroCampo] = useState<"senha" | "confirmar" | null>(null);
  const [reg1Err, setReg1Err]         = useState("");
  /**
   * Qual campo da etapa 1 falhou. O erro é uma mensagem só, mas marcar os três
   * campos como inválidos quando só um falhou é mentira para quem usa leitor de
   * tela: a mensagem diz qual é, e o atributo também precisa dizer.
   */
  const [reg1ErroCampo, setReg1ErroCampo] = useState<"nome" | "email" | "codigo" | null>(null);

  const doShake = () => { setShake(true); setTimeout(() => setShake(false), 400); };

  // ── Password strength ──────────────────────────────────────────────────────
  const pwStrength = (p: string) => {
    let s = 0;
    if (p.length >= 8) s++; if (/[A-Z]/.test(p)) s++;
    if (/[0-9]/.test(p)) s++; if (/[^a-zA-Z0-9]/.test(p)) s++;
    return s;
  };
  const str      = pwStrength(regPass);
  const strLabel = [
    "",
    texto("entrada.forca.fraca"),
    texto("entrada.forca.razoavel"),
    texto("entrada.forca.boa"),
    texto("entrada.forca.forte"),
  ][str];
  const strColor = ["", "var(--red)", "var(--orange)", "var(--blue)", "var(--green)"][str];
  const stepNum  = { login: 0, register1: 1, register2: 2, register3: 3, register4: 4, success: 5, "2fa": 0 }[step];

  // ── Input helpers ──────────────────────────────────────────────────────────

  // Parte ESQUERDA do invite code: apenas letras A-Z  (ex: IVNO)
  const handleCodeLetters = (idx: number, val: string) => {
    const letter = val.replace(/[^A-Za-z]/g, "").toUpperCase().slice(-1);
    const n = [...regCode]; n[idx] = letter; setRegCode(n);
    if (letter && idx < 3) document.getElementById(`rc${idx + 1}`)?.focus();
  };

  // Parte DIREITA do invite code: apenas dígitos 0-9  (ex: 2009)
  const handleCodeDigits = (idx: number, val: string) => {
    const digit = val.replace(/\D/g, "").slice(-1);
    const n = [...regCodeDash]; n[idx] = digit; setRegCodeDash(n);
    if (digit && idx < 3) document.getElementById(`rd${idx + 1}`)?.focus();
  };

  const handleOtpInput = (idx: number, val: string) => {
    const digits = val.replace(/\D/g, "");
    const n = [...otp]; n[idx] = digits.slice(-1); setOtp(n);
    if (digits && idx < 5) document.getElementById(`otp${idx + 1}`)?.focus();
  };

  // ─────────────────────────────────────────────────────────────────────────
  // HANDLERS COM CHAMADAS À API
  // ─────────────────────────────────────────────────────────────────────────

  const handleLogin = async () => {
    setLoginErr("");
    if (!loginEmail || !loginPass) { setLoginErr("Preencha email e senha."); doShake(); return; }
    if (!loginEmail.includes("@")) { setLoginErr(texto("entrada.erro.emailInvalido")); doShake(); return; }

    setLoading(true);
    try {
      const result = await authApi.login({ email: loginEmail, password: loginPass });

      if ("requires2FA" in result && result.requires2FA) {
        // Login parcial — precisa de 2FA
        setTempToken(result.tempToken);
        setStep("2fa");
      } else {
        // Login completo — tokens já foram persistidos pelo authApi.login
        TokenStore.setRememberMe(rememberMe);
        setStep("success");
      }
    } catch (err) {
      const msg = err instanceof ApiError ? err.userMessage : "Erro ao conectar com o servidor.";
      setLoginErr(msg);
      doShake();
    } finally {
      setLoading(false);
    }
  };

  const handle2FA = async () => {
    const code = otp.join("");
    setOtpErr("");
    if (code.length < 6) { setOtpErr(texto("entrada.doisFatores.erroCodigo")); doShake(); return; }

    setLoading(true);
    try {
      await authApi.verify2FA({ token: code }, tempToken);
      TokenStore.setRememberMe(rememberMe);
      setStep("success");
    } catch (err) {
      const msg = err instanceof ApiError ? err.userMessage : texto("entrada.doisFatores.erroInvalido");
      setOtpErr(msg);
      doShake();
    } finally {
      setLoading(false);
    }
  };

  /**
   * Registro etapa 1 (register1 → register2):
   * Apenas validação local + avança o wizard.
   * A chamada à API acontece em handleReg2 (após senha definida),
   * pois precisamos de todos os campos juntos.
   */
  const handleReg1 = () => {
    setReg1Err("");
    setReg1ErroCampo(null);
    if (!regName.trim()) { setReg1Err("Informe seu nome completo."); setReg1ErroCampo("nome"); doShake(); return; }
    if (!regEmail.includes("@")) { setReg1Err(texto("entrada.erro.emailCorporativo")); setReg1ErroCampo("email"); doShake(); return; }
    if (regCode.some(c => !c) || regCodeDash.some(c => !c)) {
      setReg1Err(texto("entrada.erro.codigoIncompleto")); setReg1ErroCampo("codigo"); doShake(); return;
    }
    if (regCode.some(c => !/^[A-Za-z]$/.test(c))) {
      setReg1Err(texto("entrada.erro.codigoLetras")); setReg1ErroCampo("codigo"); doShake(); return;
    }
    if (regCodeDash.some(c => !/^\d$/.test(c))) {
      setReg1Err(texto("entrada.erro.codigoNumeros")); setReg1ErroCampo("codigo"); doShake(); return;
    }
    setStep("register2");
  };

  /**
   * Registro etapa 2 (register2 → register3):
   * Chama POST /auth/register com todos os dados.
   * Guarda o `pendingToken` para a etapa 3 (OTP).
   */
  const handleReg2 = async () => {
    setRegErr("");
    setReg2ErroCampo(null);
    if (regPass.length < 8) { setRegErr(texto("entrada.erro.senhaCurta")); setReg2ErroCampo("senha"); doShake(); return; }
    if (regPass !== regPass2) { setRegErr(texto("entrada.erro.senhasDiferentes")); setReg2ErroCampo("confirmar"); doShake(); return; }

    const inviteCode = `${regCode.join("")}-${regCodeDash.join("")}`;

    setLoading(true);
    try {
      const res = await authApi.register({
        name:       regName.trim(),
        email:      regEmail.trim().toLowerCase(),
        password:   regPass,
        inviteCode,
      });
      setPendingToken(res.pendingToken);
      setStep("register3");
    } catch (err) {
      const msg = err instanceof ApiError ? err.userMessage : "Erro ao criar conta.";
      setRegErr(msg);
      doShake();
    } finally {
      setLoading(false);
    }
  };

  /**
   * Registro etapa 3 — confirma o código OTP recebido por email.
   * Chama POST /auth/register/verify com pendingToken + code.
   */
  const handleOtp = async () => {
    setOtpErr("");
    const code = otp.join("");
    if (code.length < 6) { setOtpErr(texto("entrada.doisFatores.erroCodigo")); doShake(); return; }

    setLoading(true);
    try {
      await authApi.verifyRegister({ pendingToken, code });
      setStep("register4"); // etapa de revisão
    } catch (err) {
      const msg = err instanceof ApiError ? err.userMessage : texto("entrada.doisFatores.erroInvalido");
      setOtpErr(msg);
      doShake();
    } finally {
      setLoading(false);
    }
  };

  /**
   * Registro etapa 4 — revisão final, dispara login automático.
   */
  const handleFinal = async () => {
    setLoading(true);
    try {
      await authApi.login({
        email:    regEmail.trim().toLowerCase(),
        password: regPass,
      });
      setStep("success");
    } catch {
      // Conta criada mas login automático falhou (ex: conta pending)
      // Redireciona para tela de login mesmo assim
      setStep("success");
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (!pendingToken) return;
    // Reenvia solicitando novo código — re-chama register para gerar novo pendingToken
    try {
      const inviteCode = `${regCode.join("")}-${regCodeDash.join("")}`;
      const res = await authApi.register({
        name:       regName.trim(),
        email:      regEmail.trim().toLowerCase(),
        password:   regPass,
        inviteCode,
      });
      setPendingToken(res.pendingToken);
      setOtp(["", "", "", "", "", ""]);
      setOtpErr("");
    } catch {
      setOtpErr(texto("entrada.doisFatores.erroReenviar"));
    }
  };

  // ─────────────────────────────────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────────────────────────────────

  return (
    <div className="auth-page">
      <div className="bg-canvas">{[1, 2, 3, 4, 5].map(i => <div key={i} className="bg-blob" />)}</div>
      <div className="auth-top-ctrl">
        <div className="auth-ctrl-btn" onClick={onToggleDark}>
          <Icon name={dark ? "sun" : "moon"} size={16} sw={1.5} />
        </div>
      </div>

      <div className="auth-wrap">
        <div className={`auth-card${shake ? " auth-shake" : ""}`}>

          {/* Header */}
          <div className="auth-card-header">
            <div className="auth-logo-mark">
              <img src={logoPreto} className="auth-logo-mark-light" alt="MonitorBoard" />
              <img src={logoBranco} className="auth-logo-mark-dark" alt="MonitorBoard" />
            </div>
            <div className="auth-brand-name">Inserth</div>
            <div className="auth-brand-tagline">{texto("entrada.tagline")}</div>
          </div>

          {/* Barra de progresso do registro */}
          {step !== "login" && step !== "success" && step !== "2fa" && (
            <div className="auth-step-progress">
              {[1, 2, 3, 4].map((n, i) => (
                <div key={n} style={{ display: "flex", alignItems: "center" }}>
                  <div className={`auth-step-dot${stepNum === n ? " active" : ""}${stepNum > n ? " done" : ""}`}>
                    {stepNum > n ? <Icon name="check" size={12} sw={2.5} /> : n}
                  </div>
                  {i < 3 && (
                    <div className="auth-step-line">
                      <div className={`auth-step-line-fill${stepNum > n ? " full" : ""}`} />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* ── LOGIN ────────────────────────────────────────────────────── */}
          {step === "login" && (
            <div className="auth-panel">
              <div className="auth-panel-title">{texto("entrada.login.titulo")}</div>
              <div className="auth-panel-sub">{texto("entrada.login.subtitulo")}</div>

              <div className="auth-form-field">
                <label className="auth-form-label" htmlFor="login-email">{texto("entrada.campo.email")}</label>
                <div className="auth-input-wrap">
                  <span className="auth-input-icon"><Icon name="mail" size={15} sw={1.5} /></span>
                  <input id="login-email" className="auth-f-input" type="email" placeholder={texto("entrada.campo.emailPlaceholder")}
                    autoComplete="email"
                    aria-invalid={loginErr ? true : undefined}
                    aria-describedby={loginErr ? "login-erro" : undefined}
                    value={loginEmail} onChange={e => setLoginEmail(e.target.value)}
                    onKeyDown={e => e.key === "Enter" && handleLogin()} />
                </div>
              </div>

              <div className="auth-form-field">
                <label className="auth-form-label" htmlFor="login-senha">{texto("entrada.campo.senha")}</label>
                <div className="auth-input-wrap">
                  <span className="auth-input-icon"><Icon name="lock" size={15} sw={1.5} /></span>
                  <input id="login-senha" className="auth-f-input" type={showPass ? "text" : "password"} placeholder={texto("entrada.campo.senhaPlaceholder")}
                    autoComplete="current-password"
                    aria-invalid={loginErr ? true : undefined}
                    aria-describedby={loginErr ? "login-erro" : undefined}
                    value={loginPass} onChange={e => setLoginPass(e.target.value)}
                    onKeyDown={e => e.key === "Enter" && handleLogin()} />
                  <button type="button" className="auth-pass-eye" aria-label={showPass ? texto("entrada.campo.ocultarSenha") : texto("entrada.campo.mostrarSenha")} aria-pressed={showPass} onClick={() => setShowPass(v => !v)}>
                    <Icon name={showPass ? "eye-off" : "eye"} size={15} sw={1.5} />
                  </button>
                </div>
              </div>

              <div className="auth-remember-row">
                <input
                  type="checkbox"
                  id="rememberMe"
                  className="auth-remember-check"
                  checked={rememberMe}
                  onChange={e => setRememberMe(e.target.checked)}
                />
                <label htmlFor="rememberMe" className="auth-remember-label">{texto("entrada.login.lembrar")}</label>
              </div>

              {loginErr && (
                <div className="auth-err-row" id="login-erro" role="alert">
                  <Icon name="alert-circle" size={14} sw={1.5} /><span>{loginErr}</span>
                </div>
              )}

              <button className={`auth-btn auth-btn-primary${loading ? " loading" : ""}`}
                aria-busy={loading || undefined}
                onClick={handleLogin} disabled={loading}>
                {loading ? <span className="auth-spinner" /> : texto("entrada.login.entrar")}
              </button>

              <div className="auth-divider"><span>{texto("entrada.login.ou")}</span></div>
              <button className="auth-btn auth-btn-ghost" onClick={() => setStep("register1")}>
                {texto("entrada.login.criarConta")}
              </button>
            </div>
          )}

          {/* ── 2FA ──────────────────────────────────────────────────────── */}
          {step === "2fa" && (
            <div className="auth-panel">
              <div className="auth-back-link" onClick={() => setStep("login")}>
                <Icon name="arrow-left" size={13} sw={1.5} /> {texto("entrada.voltarLogin")}
              </div>
              <div className="auth-panel-title">{texto("entrada.doisFatores.titulo")}</div>
              <div className="auth-panel-sub">
                {texto("entrada.doisFatores.descricao")}
              </div>
              <div style={{ display: "flex", justifyContent: "center", margin: "6px 0 16px" }}>
                <Icon name="smartphone" size={40} sw={1} />
              </div>
              <div className="auth-otp-wrap">
                {[0, 1, 2, 3, 4, 5].map(i => (
                  <input key={i} id={`otp${i}`} className="auth-otp-digit" maxLength={1} inputMode="numeric"
                    value={otp[i]}
                    onChange={e => handleOtpInput(i, e.target.value)}
                    onKeyDown={e => { if (e.key === "Backspace" && !otp[i] && i > 0) document.getElementById(`otp${i - 1}`)?.focus(); }} />
                ))}
              </div>
              {otpErr && (
                <div className="auth-err-row">
                  <Icon name="alert-circle" size={14} sw={1.5} /><span>{otpErr}</span>
                </div>
              )}
              <button className={`auth-btn auth-btn-primary${loading ? " loading" : ""}`}
                onClick={handle2FA} disabled={loading}>
                {loading ? <span className="auth-spinner" /> : texto("entrada.doisFatores.verificar")}
              </button>
            </div>
          )}

          {/* ── REGISTER 1 — Dados + invite code ─────────────────────────── */}
          {step === "register1" && (
            <div className="auth-panel">
              <div className="auth-back-link" onClick={() => setStep("login")}>
                <Icon name="arrow-left" size={13} sw={1.5} /> {texto("entrada.voltarLogin")}
              </div>
              <div className="auth-panel-title">{texto("entrada.cadastro.titulo")}</div>
              <div className="auth-panel-sub">{texto("entrada.cadastro.subtitulo")}</div>

              <div className="auth-form-row2">
                <div className="auth-form-field">
                  <label className="auth-form-label" htmlFor="reg-nome">{texto("entrada.campo.nome")}</label>
                  <div className="auth-input-wrap">
                    <span className="auth-input-icon"><Icon name="user" size={15} sw={1.5} /></span>
                    <input id="reg-nome" className="auth-f-input" type="text" placeholder="Rafael Alves"
                      autoComplete="name"
                      aria-invalid={reg1ErroCampo === "nome" ? true : undefined}
                      aria-describedby={reg1ErroCampo === "nome" ? "reg1-erro" : undefined}
                      value={regName} onChange={e => setRegName(e.target.value)} />
                  </div>
                </div>
                <div className="auth-form-field">
                  <label className="auth-form-label" htmlFor="reg-email">{texto("entrada.campo.emailCorporativo")}</label>
                  <div className="auth-input-wrap">
                    <span className="auth-input-icon"><Icon name="mail" size={15} sw={1.5} /></span>
                    <input id="reg-email" className="auth-f-input" type="email" placeholder={texto("entrada.campo.emailPlaceholder")}
                      autoComplete="email"
                      aria-invalid={reg1ErroCampo === "email" ? true : undefined}
                      aria-describedby={reg1ErroCampo === "email" ? "reg1-erro" : undefined}
                      value={regEmail} onChange={e => setRegEmail(e.target.value)} />
                  </div>
                </div>
              </div>

              <div className="auth-form-field">
                <span className="auth-form-label" id="codigo-empresa">{texto("entrada.campo.codigoEmpresa")}</span>
                <div
                  className="auth-code-wrap"
                  role="group"
                  aria-labelledby="codigo-empresa"
                  /* `aria-invalid` num grupo o leitor de tela ignora; o erro
                     chega por `aria-describedby`, e o estado inválido fica nas
                     caixas, que são os campos de verdade. */
                  aria-describedby={reg1ErroCampo === "codigo" ? "reg1-erro" : undefined}
                >
                  <div className="auth-code-seg">
                    {[0, 1, 2, 3].map(i => (
                      <input key={i} id={`rc${i}`} className="auth-code-char" maxLength={1} inputMode="text" autoCapitalize="characters" value={regCode[i]}
                        aria-label={texto("entrada.campo.codigoLetra", undefined, { n: i + 1 })}
                        aria-invalid={reg1ErroCampo === "codigo" ? true : undefined}
                        onChange={e => handleCodeLetters(i, e.target.value)}
                        onKeyDown={e => { if (e.key === "Backspace" && !regCode[i] && i > 0) document.getElementById(`rc${i - 1}`)?.focus(); }} />
                    ))}
                  </div>
                  <div className="auth-code-dash">—</div>
                  <div className="auth-code-seg">
                    {[0, 1, 2, 3].map(i => (
                      <input key={i} id={`rd${i}`} className="auth-code-char" maxLength={1} inputMode="numeric" value={regCodeDash[i]}
                        aria-label={texto("entrada.campo.codigoNumero", undefined, { n: i + 1 })}
                        aria-invalid={reg1ErroCampo === "codigo" ? true : undefined}
                        onChange={e => handleCodeDigits(i, e.target.value)}
                        onKeyDown={e => { if (e.key === "Backspace" && !regCodeDash[i] && i > 0) document.getElementById(`rd${i - 1}`)?.focus(); }} />
                    ))}
                  </div>
                </div>
                <div className="auth-hint">{texto("entrada.cadastro.codigoDica")}</div>
              </div>

              {reg1Err && (
                <div className="auth-err-row" role="alert" id="reg1-erro">
                  <Icon name="alert-circle" size={14} sw={1.5} /><span>{reg1Err}</span>
                </div>
              )}

              <button className={`auth-btn auth-btn-primary${loading ? " loading" : ""}`}
                onClick={handleReg1} disabled={loading}>
                {loading ? <span className="auth-spinner" /> : texto("entrada.continuar")}
              </button>
            </div>
          )}

          {/* ── REGISTER 2 — Senha ───────────────────────────────────────── */}
          {step === "register2" && (
            <div className="auth-panel">
              <div className="auth-back-link" onClick={() => setStep("register1")}>
                <Icon name="arrow-left" size={13} sw={1.5} /> {texto("entrada.voltar")}
              </div>
              <div className="auth-panel-title">{texto("entrada.senha.titulo")}</div>
              <div className="auth-panel-sub">{texto("entrada.senha.subtitulo")}</div>

              <div className="auth-info-notice">
                <Icon name="briefcase" size={14} sw={1.5} />
                <span>{texto("entrada.senha.avisoCargo")}</span>
              </div>

              <div className="auth-form-field">
                <label className="auth-form-label" htmlFor="reg-senha">{texto("entrada.campo.senha")}</label>
                <div className="auth-input-wrap">
                  <span className="auth-input-icon"><Icon name="lock" size={15} sw={1.5} /></span>
                  <input id="reg-senha" className="auth-f-input" type={showPass ? "text" : "password"}
                    placeholder={texto("entrada.campo.senhaMinima")} autoComplete="new-password" value={regPass}
                    aria-invalid={reg2ErroCampo === "senha" ? true : undefined}
                    aria-describedby={reg2ErroCampo === "senha" ? "reg-erro" : undefined}
                    onChange={e => setRegPass(e.target.value)} />
                  <button type="button" className="auth-pass-eye" aria-label={showPass ? texto("entrada.campo.ocultarSenha") : texto("entrada.campo.mostrarSenha")} aria-pressed={showPass} onClick={() => setShowPass(v => !v)}>
                    <Icon name={showPass ? "eye-off" : "eye"} size={15} sw={1.5} />
                  </button>
                </div>
                {regPass.length > 0 && (
                  <div style={{ marginTop: 6 }}>
                    <div className="auth-str-bars">
                      {[1, 2, 3, 4].map(n => (
                        <div key={n} className="auth-s-bar"
                          style={{ background: str >= n ? strColor : "var(--divider)" }} />
                      ))}
                    </div>
                    <div className="auth-str-label" style={{ color: strColor }}>{strLabel}</div>
                  </div>
                )}
              </div>

              <div className="auth-form-field">
                <label className="auth-form-label" htmlFor="reg-confirmar">{texto("entrada.campo.confirmarSenha")}</label>
                <div className="auth-input-wrap">
                  <span className="auth-input-icon"><Icon name="lock" size={15} sw={1.5} /></span>
                  <input id="reg-confirmar" className="auth-f-input" type={showPass2 ? "text" : "password"}
                    placeholder={texto("entrada.campo.repitaSenha")} autoComplete="new-password" value={regPass2}
                    aria-invalid={reg2ErroCampo === "confirmar" ? true : undefined}
                    aria-describedby={reg2ErroCampo === "confirmar" ? "reg-erro" : undefined}
                    onChange={e => setRegPass2(e.target.value)} />
                  <button type="button" className="auth-pass-eye" aria-label={showPass2 ? texto("entrada.campo.ocultarSenha") : texto("entrada.campo.mostrarSenha")} aria-pressed={showPass2} onClick={() => setShowPass2(v => !v)}>
                    <Icon name={showPass2 ? "eye-off" : "eye"} size={15} sw={1.5} />
                  </button>
                </div>
              </div>

              {regErr && (
                <div className="auth-err-row" role="alert" id="reg-erro">
                  <Icon name="alert-circle" size={14} sw={1.5} /><span>{regErr}</span>
                </div>
              )}

              <button className={`auth-btn auth-btn-primary${loading ? " loading" : ""}`}
                onClick={handleReg2} disabled={loading}>
                {loading ? <span className="auth-spinner" /> : texto("entrada.continuar")}
              </button>
            </div>
          )}

          {/* ── REGISTER 3 — OTP de email ─────────────────────────────────── */}
          {step === "register3" && (
            <div className="auth-panel">
              <div className="auth-back-link" onClick={() => setStep("register2")}>
                <Icon name="arrow-left" size={13} sw={1.5} /> {texto("entrada.voltar")}
              </div>
              <div className="auth-panel-title">{texto("entrada.email.titulo")}</div>
              <div className="auth-panel-sub">
                {texto("entrada.email.descricao", undefined, { email: regEmail || texto("entrada.campo.emailPlaceholder") })}
              </div>

              <div className="auth-otp-wrap">
                {[0, 1, 2, 3, 4, 5].map(i => (
                  <input key={i} id={`otp${i}`} className="auth-otp-digit" maxLength={1} inputMode="numeric"
                    value={otp[i]}
                    onChange={e => handleOtpInput(i, e.target.value)}
                    onKeyDown={e => { if (e.key === "Backspace" && !otp[i] && i > 0) document.getElementById(`otp${i - 1}`)?.focus(); }} />
                ))}
              </div>

              {otpErr && (
                <div className="auth-err-row">
                  <Icon name="alert-circle" size={14} sw={1.5} /><span>{otpErr}</span>
                </div>
              )}

              <button className={`auth-btn auth-btn-primary${loading ? " loading" : ""}`}
                onClick={handleOtp} disabled={loading}>
                {loading ? <span className="auth-spinner" /> : texto("entrada.email.confirmar")}
              </button>

              <div style={{ textAlign: "center", marginTop: 14, fontSize: 12.5, color: "var(--text4)" }}>
                {texto("entrada.email.naoRecebeu")}{" "}
                <span style={{ color: "var(--blue)", fontWeight: 600, cursor: "pointer" }}
                  onClick={handleResendOtp}>
                  {texto("entrada.email.reenviar")}
                </span>
              </div>
            </div>
          )}

          {/* ── REGISTER 4 — Revisão ──────────────────────────────────────── */}
          {step === "register4" && (
            <div className="auth-panel">
              <div className="auth-panel-title">{texto("entrada.revisao.titulo")}</div>
              <div className="auth-panel-sub">{texto("entrada.revisao.subtitulo")}</div>

              <div className="auth-review-card">
                <div className="auth-rev-av">
                  {(regName || "RA").split(" ").slice(0, 2).map(w => w[0]).join("").toUpperCase()}
                </div>
                <div style={{ flex: 1 }}>
                  <div className="auth-rev-name">{regName || texto("entrada.revisao.seuNome")}</div>
                  <div className="auth-rev-role">{texto("entrada.revisao.selo")}</div>
                </div>
                <div className="auth-rev-badge"
                  style={{ background: "var(--surface-inset)", color: "var(--text3)" }}>
                  {texto("entrada.revisao.aguardandoCargo")}
                </div>
              </div>

              <div className="auth-rev-rows">
                <div className="auth-rev-row">
                  <span className="auth-rev-row-label">{texto("entrada.campo.email")}</span>
                  <span className="auth-rev-row-val">{regEmail || "—"}</span>
                </div>
                <div className="auth-rev-row">
                  <span className="auth-rev-row-label">{texto("entrada.campo.codigoEmpresa")}</span>
                  <span className="auth-rev-row-val">
                    {regCode.join("")}-{regCodeDash.join("")}
                  </span>
                </div>
                <div className="auth-rev-row">
                  <span className="auth-rev-row-label">{texto("entrada.revisao.emailVerificado")}</span>
                  <span className="auth-rev-row-val"
                    style={{ color: "var(--green)", display: "flex", alignItems: "center", gap: 4 }}>
                    <Icon name="shield-check" size={13} sw={1.5} /> {texto("entrada.revisao.confirmado")}
                  </span>
                </div>
              </div>

              <div className="auth-terms">
                {texto("entrada.revisao.termos")}
              </div>

              <button className={`auth-btn auth-btn-primary${loading ? " loading" : ""}`}
                onClick={handleFinal} disabled={loading}>
                {loading ? <span className="auth-spinner" /> : texto("entrada.revisao.criarEAcessar")}
              </button>
              <button className="auth-btn auth-btn-ghost" style={{ marginTop: 10 }}
                onClick={() => setStep("register2")}>
                {texto("entrada.revisao.editar")}
              </button>
            </div>
          )}

          {/* ── SUCCESS + PRELOAD ─────────────────────────────────────────── */}
          {step === "success" && (
            <AuthSuccessPreloader
              userName={loginEmail ? undefined : regName}
              onReady={onLogin}
            />
          )}
        </div>

        {/* Footer */}
        <div className="auth-footer">
          {step === "login"
            ? <><span>{texto("entrada.login.novoFuncionario")} </span><span className="auth-footer-link" onClick={() => setStep("register1")}>{texto("entrada.login.criarConta")}</span></>
            : step !== "success" && step !== "2fa"
              ? <><span>{texto("entrada.login.jaTemConta")} </span><span className="auth-footer-link" onClick={() => setStep("login")}>{texto("entrada.login.fazerLogin")}</span></>
              : null}
        </div>
      </div>
    </div>
  );
}