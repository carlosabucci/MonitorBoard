import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { TeamMember } from "../api";
import { texto } from "@monitorboard/i18n";

/**
 * Seletor de responsável do formulário de tarefa (#175).
 *
 * Antes vivia dentro do `App.tsx` como um botão que abria uma lista de botões:
 * o rótulo "Responsável" era um `<label>` solto, o gatilho não dizia se estava
 * aberto (`aria-expanded`) nem que abria uma lista, o campo de busca só tinha
 * `placeholder` e o teclado não alcançava a lista — abria e ficava por isso.
 *
 * Aqui é o combobox de verdade: o gatilho tem nome acessível ("Responsável" +
 * o nome escolhido), anuncia aberto/fechado e controla a lista; a busca é o
 * campo focado quando abre, com `aria-activedescendant` apontando para a opção
 * ativa, então seta para cima/para baixo percorre, Enter escolhe e Esc fecha
 * devolvendo o foco ao gatilho. As opções são `option` com `aria-selected`, e
 * cada grupo de cargo é um `group` nomeado.
 *
 * O desenho é o mesmo: as medidas continuam inline, tiradas do mockup.
 */
export type MemberPickerProps = {
  team: TeamMember[];
  value: string;
  onChange: (id: string) => void;
};

/** Id da opção "Sem responsável", que não é um membro da equipe. */
const SEM_RESPONSAVEL = "__sem-responsavel__";

type Opcao = { id: string; membro: TeamMember | null };

export function MemberPicker({ team, value, onChange }: MemberPickerProps) {
  const idRotulo = useId();
  const idValor = useId();
  const idLista = useId();
  const gatilho = useRef<HTMLButtonElement>(null);

  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState("");
  const [ativo, setAtivo] = useState(0);

  const selecionado = team.find((m) => m.id === value) ?? null;

  /** Grupos por cargo, como no desenho: o cargo é o título de cada bloco. */
  const grupos = useMemo(() => {
    const porCargo = team.reduce<Record<string, TeamMember[]>>((acc, m) => {
      const cargo = m.role || "Outros";
      (acc[cargo] ??= []).push(m);
      return acc;
    }, {});
    return Object.entries(porCargo).sort(([a], [b]) => a.localeCompare(b));
  }, [team]);

  const termo = busca.trim().toLowerCase();
  const filtrados = termo
    ? team.filter(
        (m) =>
          m.name.toLowerCase().includes(termo) ||
          m.role.toLowerCase().includes(termo) ||
          m.dept.toLowerCase().includes(termo),
      )
    : null;

  /**
   * Lista plana na ordem em que aparece na tela: é o que as setas percorrem e o
   * que dá o índice de cada opção. Sem isso, andar entre grupos por cargo
   * exigiria contar posição dentro de posição.
   */
  const opcoes: Opcao[] = useMemo(() => {
    const membros = filtrados ?? grupos.flatMap(([, lista]) => lista);
    return [{ id: SEM_RESPONSAVEL, membro: null }, ...membros.map((m) => ({ id: m.id, membro: m }))];
  }, [filtrados, grupos]);

  const ativa = opcoes[Math.min(ativo, opcoes.length - 1)];
  const idOpcaoAtiva = ativa ? `${idLista}-${ativa.id}` : undefined;

  function abrir() {
    setAberto(true);
    setAtivo(0);
  }

  function fechar({ devolverFoco = false } = {}) {
    setAberto(false);
    setBusca("");
    if (devolverFoco) gatilho.current?.focus();
  }

  function escolher(opcao: Opcao | undefined) {
    if (!opcao) return;
    onChange(opcao.membro?.id ?? "");
    fechar({ devolverFoco: true });
  }

  function aoTeclar(evento: KeyboardEvent<HTMLInputElement>) {
    switch (evento.key) {
      case "ArrowDown":
        evento.preventDefault();
        setAtivo((i) => Math.min(i + 1, opcoes.length - 1));
        break;
      case "ArrowUp":
        evento.preventDefault();
        setAtivo((i) => Math.max(i - 1, 0));
        break;
      case "Home":
        evento.preventDefault();
        setAtivo(0);
        break;
      case "End":
        evento.preventDefault();
        setAtivo(opcoes.length - 1);
        break;
      case "Enter":
        evento.preventDefault();
        escolher(opcoes[ativo]);
        break;
      case "Escape":
        evento.preventDefault();
        fechar({ devolverFoco: true });
        break;
      default:
        break;
    }
  }

  function aoTeclarNoGatilho(evento: KeyboardEvent<HTMLButtonElement>) {
    if (evento.key === "ArrowDown" || evento.key === "ArrowUp") {
      evento.preventDefault();
      abrir();
    }
  }

  function linha(m: TeamMember) {
    const escolhido = value === m.id;
    const emFoco = ativa?.id === m.id;
    return (
      <div
        key={m.id}
        id={`${idLista}-${m.id}`}
        role="option"
        aria-selected={escolhido}
        onClick={() => escolher({ id: m.id, membro: m })}
        onMouseEnter={(e) => {
          if (!escolhido && !emFoco) e.currentTarget.style.background = "var(--hover-tint)";
        }}
        onMouseLeave={(e) => {
          if (!escolhido && !emFoco) e.currentTarget.style.background = "transparent";
        }}
        style={{
          width: "100%", display: "flex", alignItems: "center", gap: 10,
          padding: "8px 12px", border: "none", cursor: "pointer", fontFamily: "var(--font)",
          background: emFoco ? "var(--hover-tint)" : escolhido ? "var(--blue-tint)" : "transparent",
          transition: "background 0.1s",
        }}
      >
        <div style={{ position: "relative", flexShrink: 0, width: 30, height: 30 }}>
          <div style={{
            width: 30, height: 30, borderRadius: "50%", background: m.avatarGradient,
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 11, fontWeight: 800, color: "#fff", overflow: "hidden",
          }}>
            {m.initials}
          </div>
          <div style={{
            position: "absolute", bottom: -1, right: -1,
            width: 9, height: 9, borderRadius: "50%",
            background: m.status === "online" ? "var(--green)" : m.status === "away" ? "var(--orange)" : "var(--text4)",
            border: "1.5px solid var(--glass-bg-heavy)",
          }} />
        </div>
        <div style={{ flex: 1, minWidth: 0, textAlign: "left" }}>
          <div style={{ fontSize: 13, fontWeight: escolhido ? 700 : 600, color: escolhido ? "var(--blue)" : "var(--text)", letterSpacing: "-0.02em" }}>
            {m.name}
          </div>
          <div style={{ fontSize: 11, color: "var(--text3)", marginTop: 1 }}>{m.dept}</div>
        </div>
        <div style={{
          fontSize: 10.5, fontWeight: 700, padding: "2px 7px", borderRadius: 5,
          background: m.roleBg, color: m.roleColor, flexShrink: 0,
        }}>{m.role}</div>
        {escolhido && (
          <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="var(--blue)" strokeWidth={2.5}
            strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }} aria-hidden="true">
            <path d="M20 6 9 17l-5-5"/>
          </svg>
        )}
      </div>
    );
  }

  return (
    <div className="mf" style={{ position: "relative" }}>
      <span className="mf-label" id={idRotulo}>{texto("tarefas.coluna.responsavel")}</span>

      <button
        ref={gatilho}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={aberto}
        aria-controls={aberto ? idLista : undefined}
        aria-labelledby={`${idRotulo} ${idValor}`}
        onClick={() => (aberto ? fechar() : abrir())}
        onKeyDown={aoTeclarNoGatilho}
        style={{
          width: "100%", display: "flex", alignItems: "center", gap: 10,
          padding: selecionado ? "8px 12px" : "10px 14px",
          background: "var(--input-bg)", border: `1.5px solid ${aberto ? "var(--blue)" : "var(--input-border)"}`,
          borderRadius: 8, cursor: "pointer", textAlign: "left",
          boxShadow: aberto ? "0 0 0 3px var(--blue-glow)" : "inset 0 1px 2px rgba(0,0,0,0.04)",
          transition: "all 0.18s cubic-bezier(0.2,0.8,0.2,1)",
        }}
      >
        {selecionado ? (
          <>
            <div style={{
              width: 30, height: 30, borderRadius: "50%", background: selecionado.avatarGradient,
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 11, fontWeight: 800, color: "#fff", flexShrink: 0,
            }}>{selecionado.initials}</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div id={idValor} style={{ fontSize: 13, fontWeight: 600, color: "var(--text)", letterSpacing: "-0.02em" }}>
                {selecionado.name}
              </div>
              <div style={{ fontSize: 11, color: "var(--text3)", marginTop: 1 }}>
                {selecionado.role} · {selecionado.dept}
              </div>
            </div>
            <div style={{
              fontSize: 10.5, fontWeight: 700, padding: "2px 8px", borderRadius: 6,
              background: selecionado.roleBg, color: selecionado.roleColor, flexShrink: 0,
            }}>{selecionado.role}</div>
          </>
        ) : (
          <span id={idValor} style={{ fontSize: 13.5, color: "var(--text4)", flex: 1 }}>
            {texto("tarefas.selecionarResponsavel")}
          </span>
        )}
        <svg width={14} height={14} viewBox="0 0 24 24" fill="none"
          stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
          aria-hidden="true"
          style={{ color: "var(--text4)", flexShrink: 0, transform: aberto ? "rotate(180deg)" : "rotate(0)", transition: "transform 0.2s" }}>
          <path d="m6 9 6 6 6-6"/>
        </svg>
      </button>

      {aberto && (
        <div style={{
          position: "absolute", top: "calc(100% + 6px)", left: 0, right: 0, zIndex: 600,
          background: "var(--glass-bg-heavy)", backdropFilter: "blur(40px) saturate(200%)",
          WebkitBackdropFilter: "blur(40px) saturate(200%)",
          border: "1px solid var(--glass-border)",
          borderRadius: 14, boxShadow: "0 16px 48px rgba(0,0,0,0.18), 0 2px 8px rgba(0,0,0,0.08)",
          overflow: "hidden",
          animation: "modalIn 0.2s cubic-bezier(0.2,0.8,0.2,1) both",
        }}>
          {/* Busca: é o campo que recebe o foco ao abrir e o que anda pela lista. */}
          <div style={{ padding: "10px 10px 6px", borderBottom: "1px solid var(--divider-subtle)" }}>
            <div style={{
              display: "flex", alignItems: "center", gap: 7,
              background: "var(--input-bg)", border: "1px solid var(--input-border)",
              borderRadius: 8, padding: "7px 10px",
            }}>
              <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
                style={{ color: "var(--text4)", flexShrink: 0 }}>
                <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
              </svg>
              <input
                type="text"
                aria-controls={idLista}
                aria-activedescendant={idOpcaoAtiva}
                aria-label={texto("equipe.buscarMembro")}
                placeholder={texto("equipe.buscarMembro")}
                value={busca}
                onChange={(e) => { setBusca(e.target.value); setAtivo(0); }}
                onKeyDown={aoTeclar}
                autoFocus
                style={{
                  flex: 1, border: "none", background: "transparent",
                  font: "13px var(--font)", color: "var(--text)", outline: "none",
                }}
              />
              {busca && (
                <button type="button" aria-label={texto("equipe.limparBusca")} onClick={() => { setBusca(""); setAtivo(0); }}
                  style={{ border: "none", background: "none", color: "var(--text4)", cursor: "pointer", padding: 0, lineHeight: 1 }}>
                  ✕
                </button>
              )}
            </div>
          </div>

          <div
            id={idLista}
            role="listbox"
            aria-labelledby={idRotulo}
            style={{ maxHeight: 260, overflowY: "auto", padding: "4px 0" }}
          >
            {filtrados && filtrados.length === 0 ? (
              <p role="status" style={{ margin: 0, padding: "16px 12px", textAlign: "center", fontSize: 12.5, color: "var(--text4)" }}>
                {texto("equipe.semResultado")}
              </p>
            ) : (
              <>
                <div
                  id={`${idLista}-${SEM_RESPONSAVEL}`}
                  role="option"
                  aria-selected={value === ""}
                  onClick={() => escolher(opcoes[0])}
                  onMouseEnter={(e) => { if (value !== "" && ativa?.id !== SEM_RESPONSAVEL) e.currentTarget.style.background = "var(--hover-tint)"; }}
                  onMouseLeave={(e) => { if (value !== "" && ativa?.id !== SEM_RESPONSAVEL) e.currentTarget.style.background = "transparent"; }}
                  style={{
                    display: "flex", alignItems: "center", gap: 10,
                    padding: "8px 12px", cursor: "pointer",
                    background: ativa?.id === SEM_RESPONSAVEL ? "var(--hover-tint)" : value === "" ? "var(--blue-tint)" : "transparent",
                    transition: "background 0.1s",
                  }}
                >
                  <div style={{
                    width: 30, height: 30, borderRadius: "50%",
                    background: "var(--surface-inset)", border: "1.5px dashed var(--divider)",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: 14, color: "var(--text4)",
                  }} aria-hidden="true">—</div>
                  <span style={{ fontSize: 13, color: "var(--text4)" }}>{texto("tarefas.semResponsavel")}</span>
                </div>

                {filtrados
                  ? filtrados.map(linha)
                  : grupos.map(([cargo, membros]) => (
                      <div key={cargo} role="group" aria-label={cargo}>
                        <div aria-hidden="true" style={{
                          padding: "6px 12px 3px",
                          fontSize: 10, fontWeight: 700, color: "var(--text4)",
                          letterSpacing: "0.07em", textTransform: "uppercase",
                        }}>{cargo}</div>
                        {membros.map(linha)}
                      </div>
                    ))}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
