import React, { useState, useEffect, useCallback } from "react";
import {
  projectsApi,
  type ProjectFull,
  type ProjectPayload,
} from "./api";

// (sem tipos locais — usa canManage: boolean como prop)

// ─── COMPONENTES AUXILIARES (re-exportados do App para uso local) ─────────────

function Icon({ name, size = 15, sw = 1.5 }: { name: string; size?: number; sw?: number }) {
  const icons: Record<string, React.ReactElement> = {
    "folder":    <><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></>,
    "plus":      <><path d="M5 12h14M12 5v14"/></>,
    "trash-2":   <><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></>,
    "sort-desc": <><path d="M11 11h4M11 15h7M11 19h10"/><path d="M9 7 6 4 3 7"/><path d="M6 4v16"/></>,
    "loader":    <><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="7.76" y2="7.76"/><line x1="16.24" y1="16.24" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/><line x1="4.93" y1="19.07" x2="7.76" y2="16.24"/><line x1="16.24" y1="7.76" x2="19.07" y2="4.93"/></>,
    "check":     <><path d="M20 6 9 17l-5-5"/></>,
    "x":         <><path d="M18 6 6 18M6 6l12 12"/></>,
    "edit":      <><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></>,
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

const STATUS_OPTIONS = [
  { value: "planning",  label: "Planejamento", bg: "var(--blue-tint)",   color: "var(--blue)"   },
  { value: "active",    label: "Ativo",        bg: "var(--green-tint)",  color: "var(--green)"  },
  { value: "on_hold",   label: "Pausado",      bg: "var(--orange-tint)", color: "var(--orange)" },
  { value: "completed", label: "Concluído",    bg: "var(--teal-tint)",   color: "var(--teal)"   },
  { value: "cancelled", label: "Cancelado",    bg: "var(--red-tint)",    color: "var(--red)"    },
];

const COLOR_OPTIONS = [
  "#0071e3", "#5856d6", "#af52de", "#28cd41", "#ff9500", "#ff3b30",
];

const getStatusMeta = (s: string) =>
  STATUS_OPTIONS.find(o => o.value === s) ?? STATUS_OPTIONS[0];

// ─── MODAL DE PROJETO ─────────────────────────────────────────────────────────
// Definido FORA do PageProjects para evitar re-montagem a cada render (piscada)

interface ProjectFormState {
  name: string;
  description: string;
  color: string;
  deadline: string; // "YYYY-MM-DD"
  status: string;
  progress: number;
}

interface ProjectFormModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  form: ProjectFormState;
  setForm: React.Dispatch<React.SetStateAction<ProjectFormState>>;
  saving: boolean;
  onSave: () => void;
  isEdit: boolean;
}

function ProjectFormModal({ open, onClose, title, form, setForm, saving, onSave, isEdit }: ProjectFormModalProps) {
  // Fecha com Escape
  useEffect(() => {
    const fn = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    if (open) document.addEventListener("keydown", fn);
    return () => document.removeEventListener("keydown", fn);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-box" style={{ maxWidth: 480 }}>
        <div className="modal-head">
          <div className="modal-title">{title}</div>
          <div className="modal-close" onClick={onClose}><Icon name="x" size={13} sw={2} /></div>
        </div>

        <div className="modal-body">
          {/* Nome */}
          <div className="mf">
            <div className="mf-label">Nome do Projeto *</div>
            <input
              className="mf-input"
              placeholder="Ex: Redesign do App"
              value={form.name}
              onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              autoFocus
            />
          </div>

          {/* Descrição */}
          <div className="mf">
            <div className="mf-label">Descrição</div>
            <textarea
              className="mf-input"
              placeholder="Descreva o objetivo do projeto..."
              rows={3}
              value={form.description}
              onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
            />
          </div>

          {/* Prazo — apenas date, sem hora, enviado como ISO string */}
          <div className="mf">
            <div className="mf-label">Prazo</div>
            <input
              type="date"
              className="mf-input"
              value={form.deadline}
              onChange={e => setForm(f => ({ ...f, deadline: e.target.value }))}
            />
          </div>

          {/* Cor */}
          <div className="mf">
            <div className="mf-label">Cor</div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {COLOR_OPTIONS.map(c => (
                <div
                  key={c}
                  onClick={() => setForm(f => ({ ...f, color: c }))}
                  style={{
                    width: 28, height: 28, borderRadius: "50%", background: c, cursor: "pointer",
                    border: form.color === c ? "2px solid var(--text)" : "2px solid transparent",
                    transition: "transform 0.15s",
                    transform: form.color === c ? "scale(1.2)" : "scale(1)",
                  }}
                />
              ))}
            </div>
          </div>

          {/* Status + Progresso — só no modo edição */}
          {isEdit && (
            <>
              <div className="mf">
                <div className="mf-label">Status</div>
                <select
                  className="mf-input"
                  value={form.status}
                  onChange={e => setForm(f => ({ ...f, status: e.target.value }))}
                >
                  {STATUS_OPTIONS.map(o => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
              </div>

              <div className="mf">
                <div className="mf-label" style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>Progresso</span>
                  <span style={{ color: form.color, fontWeight: 700 }}>{form.progress}%</span>
                </div>
                <input
                  type="range" min={0} max={100}
                  value={form.progress}
                  onChange={e => setForm(f => ({ ...f, progress: Number(e.target.value) }))}
                  style={{ width: "100%", accentColor: form.color }}
                />
              </div>
            </>
          )}
        </div>

        <div className="modal-foot">
          <button className="btn btn-secondary btn-sm" onClick={onClose} disabled={saving}>
            Cancelar
          </button>
          <button className="btn btn-primary btn-sm" onClick={onSave} disabled={saving}>
            {saving ? "Salvando…" : (isEdit ? "Salvar" : "Criar Projeto")}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── CONFIRM MODAL ────────────────────────────────────────────────────────────

function ConfirmDeleteModal({ open, name, onClose, onConfirm }: {
  open: boolean; name: string; onClose: () => void; onConfirm: () => void;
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
          <div className="modal-title">Remover Projeto</div>
          <div className="modal-close" onClick={onClose}><Icon name="x" size={13} sw={2} /></div>
        </div>
        <div className="modal-body">
          <p style={{ fontSize: 13.5, color: "var(--text3)", lineHeight: 1.65 }}>
            Tem certeza que deseja remover o projeto <strong>"{name}"</strong>? Esta ação não pode ser desfeita.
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

// ─── FORM VAZIO ───────────────────────────────────────────────────────────────

const EMPTY_FORM: ProjectFormState = {
  name: "", description: "", color: "#0071e3",
  deadline: "", status: "planning", progress: 0,
};

// ─── PAGE PROJECTS ────────────────────────────────────────────────────────────

export function PageProjects({ canManage }: { canManage: boolean }) {

  const [data, setData]               = useState<ProjectFull[]>([]);
  const [loading, setLoading]         = useState(true);
  const [sort, setSort]               = useState("nome");
  const [toast, setToast]             = useState<{ text: string; ok: boolean } | null>(null);
  const [createOpen, setCreateOpen]   = useState(false);
  const [editTarget, setEditTarget]   = useState<ProjectFull | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProjectFull | null>(null);
  const [saving, setSaving]           = useState(false);
  const [form, setForm]               = useState<ProjectFormState>(EMPTY_FORM);

  const showToast = useCallback((text: string, ok = true) => {
    setToast({ text, ok });
    setTimeout(() => setToast(null), 3000);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await projectsApi.list();
      setData(res ?? []);
    } catch {
      showToast("Erro ao carregar projetos", false);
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

  const openEdit = useCallback((p: ProjectFull) => {
    if (!canManage) return;
    setForm({
      name: p.name,
      description: p.description ?? "",
      color: p.color,
      deadline: "",          // não pré-preenchemos a data (formato pode variar)
      status: p.status,
      progress: p.progress,
    });
    setEditTarget(p);
  }, [canManage]);

  const handleSave = useCallback(async () => {
    if (!form.name.trim()) { showToast("Nome é obrigatório", false); return; }
    setSaving(true);
    try {
      // Converte "YYYY-MM-DD" → "YYYY-MM-DDTHH:mm:ssZ" (ISO 8601 completo)
      // O backend valida `datetime` no Zod, então precisa de hora + Z
      const deadlineISO = form.deadline
        ? `${form.deadline}T00:00:00.000Z`
        : undefined;

      const payload: ProjectPayload = {
        name: form.name.trim(),
        description: form.description || undefined,
        color: form.color,
        deadline: deadlineISO,
        status:   editTarget ? form.status   : undefined,
        progress: editTarget ? form.progress : undefined,
      };

      if (editTarget) {
        const updated = await projectsApi.update(editTarget.id, payload);
        setData(p => p.map(x => x.id === editTarget.id ? updated : x));
        showToast("Projeto atualizado!");
        setEditTarget(null);
      } else {
        const created = await projectsApi.create(payload);
        setData(p => [created, ...p]);
        showToast("Projeto criado!");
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
      await projectsApi.remove(deleteTarget.id);
      setData(p => p.filter(x => x.id !== deleteTarget.id));
      showToast("Projeto removido!");
    } catch (e: any) {
      showToast(e?.message ?? "Erro ao remover", false);
    } finally {
      setDeleteTarget(null);
    }
  }, [deleteTarget, showToast]);

  // ── Sorting ───────────────────────────────────────────────────────────────────

  const sorted = [...data].sort((a, b) =>
    sort === "progresso" ? b.progress - a.progress :
    sort === "prazo"     ? (a.deadline ?? "").localeCompare(b.deadline ?? "") :
    a.name.localeCompare(b.name)
  );

  // ── Render ────────────────────────────────────────────────────────────────────

  return (
    <div>
      <Toast msg={toast} onDone={() => setToast(null)} />

      <div className="sec-head">
        <span className="sec-title">Projetos</span>
        <span className="sec-count">{data.length} projeto{data.length !== 1 ? "s" : ""}</span>
      </div>

      <div className="panel">
        <div className="filter-bar">
          <div className="filter-tabs" />
          <div style={{ display: "flex", gap: 8, marginLeft: "auto" }}>
            <div className="filter-sort">
              <Icon name="sort-desc" size={13} sw={1.5} />
              <select className="sort-select" value={sort} onChange={e => setSort(e.target.value)}>
                <option value="nome">Por nome</option>
                <option value="progresso">Por progresso</option>
                <option value="prazo">Por prazo</option>
              </select>
            </div>
            {canManage && (
              <button className="btn btn-primary btn-sm" onClick={openCreate}>
                <Icon name="plus" size={13} />Novo Projeto
              </button>
            )}
          </div>
        </div>
        <div className="panel-divider" />

        {loading ? (
          <div style={{ padding: "32px 20px", textAlign: "center", color: "var(--text4)", fontSize: 13 }}>
            <Icon name="loader" size={18} />
            <div style={{ marginTop: 8 }}>Carregando projetos…</div>
          </div>
        ) : sorted.length === 0 ? (
          <div style={{ padding: "40px 20px", textAlign: "center", color: "var(--text4)" }}>
            <Icon name="folder" size={32} sw={1} />
            <div style={{ marginTop: 10, fontSize: 14, fontWeight: 500 }}>Nenhum projeto ainda</div>
            {canManage && (
              <div style={{ fontSize: 12.5, marginTop: 4 }}>Crie o primeiro projeto para começar</div>
            )}
          </div>
        ) : (
          sorted.map((p, i) => {
            const sm = getStatusMeta(p.status);
            return (
              <div
                key={p.id}
                className="project-row"
                style={{ animationDelay: `${i * 50}ms`, cursor: canManage ? "pointer" : "default" }}
                onClick={() => canManage && openEdit(p)}
              >
                {/* Dot de cor */}
                <div style={{
                  width: 10, height: 10, borderRadius: "50%",
                  background: p.color, flexShrink: 0,
                }} />

                <div className="project-info">
                  <div className="project-name">{p.name}</div>
                  <div className="project-meta">
                    {p.teamFull && p.teamFull.length > 0 && (
                      <div className="project-team">
                        {p.teamFull.slice(0, 4).map((m, idx) => (
                          <div
                            key={m.id ?? idx}
                            className="project-av"
                            style={{ background: m.avatarGradient ?? p.color }}
                            title={m.name}
                          >
                            {m.initials}
                          </div>
                        ))}
                        {p.teamFull.length > 4 && (
                          <div className="project-av" style={{ background: "var(--surface-inset)", color: "var(--text3)", fontSize: 9 }}>
                            +{p.teamFull.length - 4}
                          </div>
                        )}
                      </div>
                    )}
                    {p.deadline && (
                      <span className="project-deadline">Prazo: {p.deadline}</span>
                    )}
                    {p.taskCount !== undefined && (
                      <span className="project-deadline">
                        {p.taskCount} tarefa{p.taskCount !== 1 ? "s" : ""}
                      </span>
                    )}
                  </div>

                  {/* Barra de progresso */}
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6 }}>
                    <div style={{ flex: 1, height: 4, background: "var(--surface-inset)", borderRadius: 4, overflow: "hidden" }}>
                      <div style={{
                        height: "100%", width: `${p.progress}%`, background: p.color,
                        borderRadius: 4, transition: "width 0.7s var(--ease-spring)",
                      }} />
                    </div>
                    <span style={{ fontSize: 11, fontWeight: 600, color: "var(--text3)", minWidth: 30 }}>
                      {p.progress}%
                    </span>
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <div className="project-status" style={{ background: sm.bg, color: sm.color }}>
                    {sm.label}
                  </div>
                  {canManage && (
                    <button
                      className="btn btn-secondary btn-sm"
                      style={{ padding: "4px 6px", color: "var(--text4)", border: "none", background: "transparent" }}
                      onClick={e => { e.stopPropagation(); setDeleteTarget(p); }}
                      onMouseEnter={e => { (e.currentTarget as HTMLElement).style.color = "var(--red)"; (e.currentTarget as HTMLElement).style.background = "var(--red-tint)"; }}
                      onMouseLeave={e => { (e.currentTarget as HTMLElement).style.color = "var(--text4)"; (e.currentTarget as HTMLElement).style.background = "transparent"; }}
                    >
                      <Icon name="trash-2" size={14} sw={1.5} />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}

        {canManage && !loading && (
          <div className="add-row" onClick={openCreate}>
            <Icon name="plus" /><span>Novo projeto</span>
          </div>
        )}
      </div>

      {/* Modais — sempre montados, controlados por `open` para evitar piscada */}
      <ProjectFormModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Novo Projeto"
        form={form}
        setForm={setForm}
        saving={saving}
        onSave={handleSave}
        isEdit={false}
      />

      <ProjectFormModal
        open={!!editTarget}
        onClose={() => setEditTarget(null)}
        title="Editar Projeto"
        form={form}
        setForm={setForm}
        saving={saving}
        onSave={handleSave}
        isEdit={true}
      />

      <ConfirmDeleteModal
        open={!!deleteTarget}
        name={deleteTarget?.name ?? ""}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}