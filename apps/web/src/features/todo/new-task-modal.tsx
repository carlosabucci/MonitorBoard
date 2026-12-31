import { useState, type ReactElement } from "react";
import { Button, Field, Modal } from "@monitorboard/ui-kit";
import { PillPicker } from "../../components/PillPicker";
import { MemberPicker } from "../../components/MemberPicker";
import { texto, type ChaveSemVariaveis } from "@monitorboard/i18n";
import { createTask, type Task, type TeamMember } from "../../api";
import { formatarDataDePrazo } from "../../lib/format";

/**
 * O modal de tarefa nova que morava no App.tsx (#1083).
 *
 * Saiu do chunk principal: o formulário é grande e só existe quando alguém abre
 * "Nova tarefa". Os ícones são SVG inline, como no resto do app, para o arquivo
 * não puxar o mapa de ícones da navegação de volta.
 */
// Ícones SVG inline para categorias (sem emojis)
const TAG_ICONS: Record<string, ReactElement> = {
  Dev:     <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>,
  Design:  <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><circle cx="13.5" cy="6.5" r=".5"/><circle cx="17.5" cy="10.5" r=".5"/><circle cx="8.5" cy="7.5" r=".5"/><circle cx="6.5" cy="12.5" r=".5"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>,
  Urgente: <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>,
  Reunião: <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>,
  Mkt:     <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="m3 11 19-9-9 19-2-8-8-2z"/></svg>,
  Geral:   <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>,
};

const IconeAlerta = () => (
  <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <line x1="12" y1="8" x2="12" y2="12.5" />
    <line x1="12" y1="16" x2="12.01" y2="16" />
  </svg>
);

const IconeMais = () => (
  <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

function mensagemDeErro(erro: unknown, padrao: string): string {
  return erro instanceof Error && erro.message ? erro.message : padrao;
}

type PriorityKey = "low" | "medium" | "high" | "urgent";

const TAG_OPTIONS = [
  { label: "Dev",     cls: "tag-dev",     color: "var(--teal)"   },
  { label: "Design",  cls: "tag-design",  color: "var(--purple)" },
  { label: "Urgente", cls: "tag-urgent",  color: "var(--red)"    },
  { label: "Reunião", cls: "tag-meeting", color: "var(--orange)" },
  { label: "Mkt",     cls: "tag-mkt",     color: "var(--indigo)" },
  { label: "Geral",   cls: "tag-default", color: "var(--text3)"  },
];


// Ícones SVG para prioridades
const PRIORITY_ICONS: Record<PriorityKey, React.ReactElement> = {
  low:    <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="m19 9-7 7-7-7"/></svg>,
  medium: <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>,
  high:   <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="m5 15 7-7 7 7"/></svg>,
  urgent: <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>,
};

const PRIORITY_OPTIONS: { key: PriorityKey; label: string; color: string; bg: string }[] = [
  { key: "low",    label: "Baixa",   color: "var(--text3)",  bg: "var(--surface-inset)"  },
  { key: "medium", label: "Normal",  color: "var(--blue)",   bg: "var(--blue-tint)"      },
  { key: "high",   label: "Alta",    color: "var(--orange)", bg: "var(--orange-tint)"    },
  { key: "urgent", label: "Crítica", color: "var(--red)",    bg: "var(--red-tint)"       },
];

// ── Modal principal ───────────────────────────────────────────────────────────
export function NewTaskModal({ open, onClose, onAdd, team }: {
  open: boolean; onClose: () => void;
  onAdd: (task: Task) => void; team: TeamMember[];
}) {
  const [title, setTitle]           = useState("");
  const [description, setDescription] = useState("");
  const [tag, setTag]               = useState<string>("Dev");
  const [date, setDate]             = useState("");
  const [assignee, setAssignee]     = useState("");
  const [priority, setPriority]     = useState<PriorityKey>("medium");
  const [err, setErr]               = useState("");
  const [syncStatus, setSyncStatus] = useState<"idle"|"syncing"|"ok"|"fail">("idle");

  const reset = () => {
    setTitle(""); setDescription(""); setTag("Dev"); setDate("");
    setAssignee(""); setPriority("medium"); setErr(""); setSyncStatus("idle");
  };

  const tagOption  = TAG_OPTIONS.find(t => t.label === tag) || TAG_OPTIONS[0];
  const priorityOpt = PRIORITY_OPTIONS.find(p => p.key === priority)!;
  const selectedMember = team.find(m => m.id === assignee) || null;

  const handleAdd = async () => {
    setErr("");
    if (!title.trim()) { setErr("Informe o título da tarefa."); return; }

    // Sem UI otimista: a API responde com a tarefa real (UUID do banco).
    // Isso evita duplicatas — o front só adiciona quando o banco confirmou.
    setSyncStatus("syncing");
    try {
      const created = await createTask({
        title:       title.trim(),
        tag,
        tagClass:    tagOption.cls,
        priority,
        description: description.trim() || undefined,
        assigneeId:  assignee || undefined,
        dueDate:     date ? new Date(date + "T00:00:00").toISOString() : undefined,
      });
      setSyncStatus("ok");
      onAdd(created);  // tarefa real com UUID do banco — zero duplicata
      reset();
      onClose();
    } catch (e) {
      setSyncStatus("fail");
      setErr("Falha ao criar tarefa. Tente novamente.");
      console.error("[Tasks] Falha ao persistir no banco:", mensagemDeErro(e, "erro desconhecido"));
    }
  };

  // Indicador de sincronização flutuante (aparece após fechar o modal)
  const syncBanner = syncStatus !== "idle" && !open ? (
    <div style={{
      position: "fixed", bottom: 24, left: "50%", transform: "translateX(-50%)",
      zIndex: 9999, padding: "10px 18px",
      background: syncStatus === "fail" ? "var(--red-tint)" : syncStatus === "ok" ? "var(--green-tint)" : "var(--blue-tint)",
      border: `1px solid ${syncStatus === "fail" ? "rgba(255,59,48,.3)" : syncStatus === "ok" ? "rgba(40,205,65,.3)" : "rgba(0,113,227,.2)"}`,
      color: syncStatus === "fail" ? "var(--red)" : syncStatus === "ok" ? "var(--green)" : "var(--blue)",
      borderRadius: 10, fontSize: 12.5, fontWeight: 600,
      display: "flex", alignItems: "center", gap: 7,
      backdropFilter: "blur(20px)", WebkitBackdropFilter: "blur(20px)",
      boxShadow: "0 4px 20px rgba(0,0,0,0.12)",
      animation: "modalIn 0.25s cubic-bezier(0.2,0.8,0.2,1) both",
      whiteSpace: "nowrap",
    }}>
      {syncStatus === "syncing" && (
        <span style={{ width: 11, height: 11, borderRadius: "50%", border: "2px solid currentColor", borderTopColor: "transparent", display: "inline-block", animation: "spin 0.6s linear infinite" }} />
      )}
      {syncStatus === "ok" && (
        <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
      )}
      {syncStatus === "fail" && (
        <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
      )}
      {syncStatus === "syncing" && "Sincronizando com o banco..."}
      {syncStatus === "ok"      && "Tarefa salva no banco"}
      {syncStatus === "fail"    && "Erro ao salvar — dados locais preservados"}
    </div>
  ) : null;

  return (
    <>
      {syncBanner}
      <Modal aberto={open} onFechar={() => { reset(); onClose(); }} titulo="Nova Tarefa" tamanho="md">
        <div className="modal-body" style={{ display: "flex", flexDirection: "column", gap: 0 }}>

          {/* Título, descrição e prazo são o Field do kit: rótulo ligado ao
              campo, altura de 32, halo de foco e o erro anunciado por
              `aria-describedby` já vêm do primitivo. */}
          <div style={{ marginBottom: 14 }}>
            <Field
              rotulo="Título"
              obrigatorio
              placeholder={texto("tarefas.modal.tituloPlaceholder")}
              value={title}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setTitle(e.target.value)}
              onKeyDown={e => e.key === "Enter" && handleAdd()}
              autoFocus
            />
          </div>

          <div style={{ marginBottom: 14 }}>
            <Field
              rotulo="Descrição (opcional)"
              multilinha
              rows={2}
              placeholder={texto("tarefas.modal.descricaoPlaceholder")}
              value={description}
              onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setDescription(e.target.value)}
            />
          </div>

          {/* Categoria — pill picker com SVG */}
          <PillPicker
            label="Categoria"
            options={TAG_OPTIONS.map(t => ({
              key: t.label, label: t.label,
              color: t.color, bg: t.color + "18",
              svgIcon: TAG_ICONS[t.label],
            }))}
            value={tag}
            onChange={v => setTag(v)}
          />

          {/* Prioridade — pill picker com SVG */}
          <PillPicker
            label="Prioridade"
            options={PRIORITY_OPTIONS.map(p => ({
              key: p.key, label: p.label,
              color: p.color, bg: p.bg,
              svgIcon: PRIORITY_ICONS[p.key],
            }))}
            value={priority}
            onChange={v => setPriority(v as PriorityKey)}
          />

          <div style={{ marginBottom: 14 }}>
            <Field
              rotulo="Data de entrega (opcional)"
              type="date"
              value={date}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setDate(e.target.value)}
              min={new Date().toISOString().split("T")[0]}
            />
          </div>

          {/* Responsável — custom picker agrupado por cargo */}
          <MemberPicker team={team} value={assignee} onChange={setAssignee} />

          {/* Resumo rápido */}
          {(tag || priority || date || assignee) && (
            <div style={{
              marginTop: 2, padding: "9px 12px", borderRadius: 8,
              background: "var(--surface-inset)", border: "1px solid var(--divider-subtle)",
              display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center",
            }}>
              <span style={{ fontSize: 11, color: "var(--text4)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", marginRight: 2 }}>{texto("tarefas.modal.resumo")}</span>
              <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11.5, fontWeight: 600, padding: "2px 8px", borderRadius: 20, background: tagOption.color + "18", color: tagOption.color }}>
                {TAG_ICONS[tag]}
                {tag}
              </span>
              <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11.5, fontWeight: 600, padding: "2px 8px", borderRadius: 20, background: priorityOpt.bg, color: priorityOpt.color }}>
                {PRIORITY_ICONS[priority]}
                {priorityOpt.label}
              </span>
              {date && (
                <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11.5, color: "var(--text3)", fontWeight: 500 }}>
                  <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
                  {formatarDataDePrazo(new Date(date + "T00:00:00"), undefined, false)}
                </span>
              )}
              {selectedMember && (
                <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11.5, color: "var(--text3)", fontWeight: 500 }}>
                  <div style={{ width: 16, height: 16, borderRadius: "50%", background: selectedMember.avatarGradient, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 8, fontWeight: 800, color: "#fff" }}>
                    {selectedMember.initials}
                  </div>
                  {selectedMember.name.split(" ")[0]}
                </span>
              )}
            </div>
          )}

          {err && (
            <div className="auth-err-row" style={{ marginTop: 8 }}>
              <IconeAlerta /><span>{err}</span>
            </div>
          )}
        </div>

        <div className="modal-foot">
          <Button variante="secundaria" tamanho="sm" onClick={() => { reset(); onClose(); }} disabled={syncStatus === "syncing"}>
            {texto("comum.cancelar")}
          </Button>
          {/* `carregando` do primitivo já desenha o giro e segura a largura do
              rótulo: nada de spinner inline montado na tela. */}
          <Button
            variante="primaria"
            tamanho="sm"
            onClick={handleAdd}
            disabled={syncStatus === "syncing"}
            carregando={syncStatus === "syncing"}
            icone={<IconeMais />}
          >
            {texto("tarefas.modal.adicionar")}
          </Button>
        </div>
      </Modal>
    </>
  );
}
