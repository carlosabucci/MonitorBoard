import React, { useState, useEffect, useCallback } from "react";
import { okrApi, type OKR, type OKRPayload } from "./api";

// (sem tipos locais — usa canManage: boolean como prop)

// ─── COMPONENTES AUXILIARES ───────────────────────────────────────────────────

function Icon({ name, size = 15, sw = 1.5 }: { name: string; size?: number; sw?: number }) {
  const icons: Record<string, React.ReactElement> = {
    "target":  <><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></>,
    "plus":    <><path d="M5 12h14M12 5v14"/></>,
    "trash-2": <><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></>,
    "loader":  <><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="7.76" y2="7.76"/><line x1="16.24" y1="16.24" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/><line x1="4.93" y1="19.07" x2="7.76" y2="16.24"/><line x1="16.24" y1="7.76" x2="19.07" y2="4.93"/></>,
    "check":   <><path d="M20 6 9 17l-5-5"/></>,
    "x":       <><path d="M18 6 6 18M6 6l12 12"/></>,
  };
  const d = icons[name];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
      {d ?? null}
    </svg>
  );
}

function Toast({ msg, onDone }: { msg: { text: string; ok: boolean } | null; onDone: () => void }) {
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(onDone, 3200);
    return () => clearTimeout(t);
  }, [msg, onDone]);
  if (!msg) return null;
  return (
    <div style={{
      position: "fixed", top: 20, right: 22, zIndex: 9999,
      display: "flex", alignItems: "center", gap: 10,
      background: msg.ok ? "var(--green)" : "var(--red)", color: "#fff",
      padding: "11px 18px 11px 14px", borderRadius: 12, fontSize: 13.5, fontWeight: 600,
      boxShadow: `0 8px 32px ${msg.ok ? "rgba(40,205,65,0.35)" : "rgba(255,59,48,0.35)"}`,
      animation: "fadeUp 0.25s var(--ease-spring)",
      letterSpacing: "-0.02em",
    }}>
      <div style={{ width: 22, height: 22, borderRadius: "50%", background: "rgba(255,255,255,0.2)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
        <Icon name={msg.ok ? "check" : "x"} size={12} sw={2.5} />
      </div>
      {msg.text}
    </div>
  );
}

// ─── CONSTANTES ───────────────────────────────────────────────────────────────

const QUARTER_OPTIONS = ["Q1", "Q2", "Q3", "Q4"];

const COLOR_OPTIONS = [
  { value: "okr-blue",   label: "Azul",    color: "var(--blue)"   },
  { value: "okr-green",  label: "Verde",   color: "var(--green)"  },
  { value: "okr-purple", label: "Roxo",    color: "var(--purple)" },
  { value: "okr-orange", label: "Laranja", color: "var(--orange)" },
];

const getColor = (cls: string) =>
  COLOR_OPTIONS.find(c => c.value === cls)?.color ?? "var(--blue)";

// ─── FORM STATE ───────────────────────────────────────────────────────────────

interface OKRFormState {
  title: string;
  description: string;
  progress: number;
  colorClass: string;
  quarter: string;
  year: number;
}

const EMPTY_FORM: OKRFormState = {
  title: "", description: "", progress: 0,
  colorClass: "okr-blue", quarter: "Q1",
  year: new Date().getFullYear(),
};

// ─── MODAL DE OKR ─────────────────────────────────────────────────────────────
// Definido FORA do PageOKR para evitar re-montagem a cada render (piscada)

interface OKRFormModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  form: OKRFormState;
  setForm: React.Dispatch<React.SetStateAction<OKRFormState>>;
  saving: boolean;
  onSave: () => void;
}

function OKRFormModal({ open, onClose, title, form, setForm, saving, onSave }: OKRFormModalProps) {
  useEffect(() => {
    const fn = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    if (open) document.addEventListener("keydown", fn);
    return () => document.removeEventListener("keydown", fn);
  }, [open, onClose]);

  if (!open) return null;

  const accentColor = getColor(form.colorClass);

  return (
    <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-box" style={{ maxWidth: 460 }}>
        <div className="modal-head">
          <div className="modal-title">{title}</div>
          <div className="modal-close" onClick={onClose}><Icon name="x" size={13} sw={2} /></div>
        </div>

        <div className="modal-body">
          {/* Título */}
          <div className="mf">
            <div className="mf-label">Título *</div>
            <input
              className="mf-input"
              placeholder="Ex: Aumentar NPS para 70+"
              value={form.title}
              onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
              autoFocus
            />
          </div>

          {/* Descrição */}
          <div className="mf">
            <div className="mf-label">Descrição</div>
            <textarea
              className="mf-input"
              placeholder="Descreva o objetivo..."
              rows={3}
              value={form.description}
              onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
            />
          </div>

          {/* Trimestre + Ano */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div className="mf">
              <div className="mf-label">Trimestre</div>
              <select
                className="mf-input"
                value={form.quarter}
                onChange={e => setForm(f => ({ ...f, quarter: e.target.value }))}
              >
                {QUARTER_OPTIONS.map(q => <option key={q} value={q}>{q}</option>)}
              </select>
            </div>
            <div className="mf">
              <div className="mf-label">Ano</div>
              <input
                type="number"
                className="mf-input"
                value={form.year}
                min={2020} max={2035}
                onChange={e => setForm(f => ({ ...f, year: Number(e.target.value) }))}
              />
            </div>
          </div>

          {/* Cor */}
          <div className="mf">
            <div className="mf-label">Cor</div>
            <div style={{ display: "flex", gap: 8 }}>
              {COLOR_OPTIONS.map(c => (
                <div
                  key={c.value}
                  onClick={() => setForm(f => ({ ...f, colorClass: c.value }))}
                  style={{
                    flex: 1, padding: "7px 0", borderRadius: 8, cursor: "pointer",
                    textAlign: "center", fontSize: 11.5, fontWeight: 600,
                    color: c.color,
                    background: form.colorClass === c.value ? c.color + "22" : "var(--surface-inset)",
                    border: form.colorClass === c.value ? `1.5px solid ${c.color}` : "1.5px solid transparent",
                    transition: "all 0.15s",
                  }}
                >
                  {c.label}
                </div>
              ))}
            </div>
          </div>

          {/* Progresso */}
          <div className="mf">
            <div className="mf-label" style={{ display: "flex", justifyContent: "space-between" }}>
              <span>Progresso</span>
              <span style={{ color: accentColor, fontWeight: 700 }}>{form.progress}%</span>
            </div>
            <input
              type="range" min={0} max={100}
              value={form.progress}
              onChange={e => setForm(f => ({ ...f, progress: Number(e.target.value) }))}
              style={{ width: "100%", accentColor }}
            />
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10.5, color: "var(--text4)", marginTop: 3 }}>
              <span>0%</span><span>25%</span><span>50%</span><span>75%</span><span>100%</span>
            </div>
          </div>
        </div>

        <div className="modal-foot">
          <button className="btn btn-secondary btn-sm" onClick={onClose} disabled={saving}>
            Cancelar
          </button>
          <button className="btn btn-primary btn-sm" onClick={onSave} disabled={saving}>
            {saving ? "Salvando…" : "Salvar"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── CONFIRM DELETE MODAL ─────────────────────────────────────────────────────

function ConfirmDeleteModal({ open, title, onClose, onConfirm }: {
  open: boolean; title: string; onClose: () => void; onConfirm: () => void;
}) {
  useEffect(() => {
    const fn = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    if (open) document.addEventListener("keydown", fn);
    return () => document.removeEventListener("keydown", fn);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-box" style={{ maxWidth: 420 }}>
        <div className="modal-head">
          <div className="modal-title">Remover OKR</div>
          <div className="modal-close" onClick={onClose}><Icon name="x" size={13} sw={2} /></div>
        </div>
        <div className="modal-body">
          <p style={{ fontSize: 13.5, color: "var(--text3)", lineHeight: 1.65 }}>
            Tem certeza que deseja remover <strong>"{title}"</strong>? Esta ação não pode ser desfeita.
          </p>
        </div>
        <div className="modal-foot">
          <button className="btn btn-secondary btn-sm" onClick={onClose}>Cancelar</button>
          <button
            className="btn btn-sm"
            style={{ background: "var(--red)", color: "#fff", border: "none" }}
            onClick={() => { onConfirm(); onClose(); }}
          >
            Excluir
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── PAGE OKR ─────────────────────────────────────────────────────────────────

export function PageOKR({ canManage }: { canManage: boolean }) {

  const [data, setData]               = useState<OKR[]>([]);
  const [loading, setLoading]         = useState(true);
  const [toast, setToast]             = useState<{ text: string; ok: boolean } | null>(null);
  const [createOpen, setCreateOpen]   = useState(false);
  const [editTarget, setEditTarget]   = useState<OKR | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<OKR | null>(null);
  const [saving, setSaving]           = useState(false);
  const [filterQ, setFilterQ]         = useState<string>("all");
  const [form, setForm]               = useState<OKRFormState>(EMPTY_FORM);

  const showToast = useCallback((text: string, ok = true) => {
    setToast({ text, ok });
    setTimeout(() => setToast(null), 3000);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await okrApi.list();
      setData(res ?? []);
    } catch {
      showToast("Erro ao carregar OKRs", false);
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => { load(); }, [load]);

  // ── Helpers ──────────────────────────────────────────────────────────────────

  const openCreate = useCallback(() => {
    setForm(EMPTY_FORM);
    setCreateOpen(true);
  }, []);

  const openEdit = useCallback((o: OKR) => {
    if (!canManage) return;
    setForm({
      title: o.title,
      description: o.description ?? "",
      progress: o.progress,
      colorClass: o.colorClass,
      quarter: o.quarter,
      year: o.year,
    });
    setEditTarget(o);
  }, [canManage]);

  const handleSave = useCallback(async () => {
    if (!form.title.trim()) { showToast("Título é obrigatório", false); return; }
    setSaving(true);
    try {
      const payload: OKRPayload = {
        title: form.title.trim(),
        description: form.description || undefined,
        progress: form.progress,
        colorClass: form.colorClass,
        quarter: form.quarter,
        year: form.year,
      };
      if (editTarget) {
        const updated = await okrApi.update(editTarget.id, payload);
        setData(p => p.map(x => x.id === editTarget.id ? updated : x));
        showToast("OKR atualizado!");
        setEditTarget(null);
      } else {
        const created = await okrApi.create(payload);
        setData(p => [created, ...p]);
        showToast("OKR criado!");
        setCreateOpen(false);
      }
    } catch (e: any) {
      showToast(e?.userMessage ?? e?.message ?? "Erro ao salvar", false);
    } finally {
      setSaving(false);
    }
  }, [form, editTarget, showToast]);

  const handleDelete = useCallback(async () => {
    if (!deleteTarget) return;
    try {
      await okrApi.remove(deleteTarget.id);
      setData(p => p.filter(x => x.id !== deleteTarget.id));
      showToast("OKR removido!");
    } catch (e: any) {
      showToast(e?.message ?? "Erro ao remover", false);
    } finally {
      setDeleteTarget(null);
    }
  }, [deleteTarget, showToast]);

  // ── Dados filtrados ───────────────────────────────────────────────────────────

  const quarters = ["all", ...Array.from(new Set(data.map(o => `${o.quarter} ${o.year}`)))];
  const filtered  = filterQ === "all" ? data : data.filter(o => `${o.quarter} ${o.year}` === filterQ);
  const avgProgress = filtered.length
    ? Math.round(filtered.reduce((s, o) => s + o.progress, 0) / filtered.length)
    : 0;

  // ── Render ────────────────────────────────────────────────────────────────────

  return (
    <div>
      <Toast msg={toast} onDone={() => setToast(null)} />

      <div className="sec-head">
        <span className="sec-title">OKRs & Metas</span>
        <span className="sec-count">{data.length} objetivo{data.length !== 1 ? "s" : ""}</span>
        {canManage && (
          <button className="btn btn-primary btn-sm" style={{ marginLeft: "auto" }} onClick={openCreate}>
            <Icon name="plus" size={13} />Nova Meta
          </button>
        )}
      </div>

      {/* Card de resumo */}
      {!loading && data.length > 0 && (
        <div className="panel" style={{ marginBottom: 12, padding: "14px 20px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
            <div style={{ flex: 1 }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text2)" }}>Progresso Médio</span>
                <span style={{ fontSize: 13.5, fontWeight: 700, color: "var(--blue)" }}>{avgProgress}%</span>
              </div>
              <div style={{ height: 6, background: "var(--surface-inset)", borderRadius: 6, overflow: "hidden" }}>
                <div style={{
                  height: "100%", width: `${avgProgress}%`,
                  background: "linear-gradient(90deg, var(--blue), var(--purple))",
                  borderRadius: 6, transition: "width 0.8s var(--ease-spring)",
                }} />
              </div>
            </div>
            <div style={{ display: "flex", gap: 16 }}>
              {[
                { label: "No prazo",     val: filtered.filter(o => o.progress >= 50).length, color: "var(--green)"  },
                { label: "Em risco",     val: filtered.filter(o => o.progress > 0 && o.progress < 50).length, color: "var(--orange)" },
                { label: "Não iniciado", val: filtered.filter(o => o.progress === 0).length, color: "var(--text4)"  },
              ].map(s => (
                <div key={s.label} style={{ textAlign: "center" }}>
                  <div style={{ fontSize: 18, fontWeight: 700, color: s.color }}>{s.val}</div>
                  <div style={{ fontSize: 10.5, color: "var(--text4)" }}>{s.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="panel">
        <div className="panel-head">
          <div>
            <div className="panel-title">Metas por Trimestre</div>
            <div className="panel-sub" style={{ marginTop: 0 }}>
              {filterQ === "all" ? "Todos os trimestres" : filterQ}
            </div>
          </div>
          {quarters.length > 1 && (
            <div className="filter-tabs" style={{ marginLeft: "auto" }}>
              {quarters.map(q => (
                <div
                  key={q}
                  className={`f-tab${filterQ === q ? " active" : ""}`}
                  onClick={() => setFilterQ(q)}
                >
                  {q === "all" ? "Todos" : q}
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="panel-divider" />

        {loading ? (
          <div style={{ padding: "32px 20px", textAlign: "center", color: "var(--text4)", fontSize: 13 }}>
            <Icon name="loader" size={18} />
            <div style={{ marginTop: 8 }}>Carregando OKRs…</div>
          </div>
        ) : filtered.length === 0 ? (
          <div style={{ padding: "40px 20px", textAlign: "center", color: "var(--text4)" }}>
            <Icon name="target" size={32} sw={1} />
            <div style={{ marginTop: 10, fontSize: 14, fontWeight: 500 }}>Nenhum OKR encontrado</div>
            {canManage && (
              <div style={{ fontSize: 12.5, marginTop: 4 }}>Defina a primeira meta para este trimestre</div>
            )}
          </div>
        ) : (
          filtered.map((o, i) => (
            <div
              key={o.id}
              className={`goal-item ${o.colorClass}`}
              style={{ animationDelay: `${i * 60}ms`, cursor: canManage ? "pointer" : "default", position: "relative" }}
              onClick={() => canManage && openEdit(o)}
            >
              <div className="goal-head">
                <div style={{ display: "flex", flexDirection: "column", gap: 2, flex: 1, minWidth: 0 }}>
                  <div className="goal-title">{o.title}</div>
                  <div style={{ fontSize: 11, color: "var(--text4)" }}>{o.quarter} {o.year}</div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <div className="goal-pct">{o.progress}%</div>
                  {canManage && (
                    <button
                      className="btn btn-secondary btn-sm"
                      style={{ padding: "4px 6px", color: "var(--text4)", border: "none", background: "transparent" }}
                      onClick={e => { e.stopPropagation(); setDeleteTarget(o); }}
                      onMouseEnter={e => { (e.currentTarget as HTMLElement).style.color = "var(--red)"; (e.currentTarget as HTMLElement).style.background = "var(--red-tint)"; }}
                      onMouseLeave={e => { (e.currentTarget as HTMLElement).style.color = "var(--text4)"; (e.currentTarget as HTMLElement).style.background = "transparent"; }}
                    >
                      <Icon name="trash-2" size={13} sw={1.5} />
                    </button>
                  )}
                </div>
              </div>
              <div className="goal-bar">
                <div className="goal-bar-fill" style={{ width: `${o.progress}%` }} />
              </div>
              {o.description && <div className="goal-desc">{o.description}</div>}
            </div>
          ))
        )}

        {canManage && !loading && (
          <div className="add-row" onClick={openCreate}>
            <Icon name="plus" /><span>Nova meta</span>
          </div>
        )}
      </div>

      {/* Modais — sempre montados, controlados por `open` para evitar piscada */}
      <OKRFormModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Nova Meta / OKR"
        form={form}
        setForm={setForm}
        saving={saving}
        onSave={handleSave}
      />

      <OKRFormModal
        open={!!editTarget}
        onClose={() => setEditTarget(null)}
        title="Editar OKR"
        form={form}
        setForm={setForm}
        saving={saving}
        onSave={handleSave}
      />

      <ConfirmDeleteModal
        open={!!deleteTarget}
        title={deleteTarget?.title ?? ""}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}