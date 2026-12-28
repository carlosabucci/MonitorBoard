import { useState, useEffect, type JSX } from "react";
import type { Task, Project, CalendarEvent as ApiCalendarEvent, CreateCalendarEventPayload } from "./api";

// ─── TYPES ─────────────────────────────────────────────────────────────────────

export interface CalendarEvent {
  id: string;
  title: string;
  description?: string;
  date: string;
  time?: string;
  endTime?: string;
  color: string;
  type: "event" | "task" | "project_deadline" | "meeting";
  taskId?: string;
  projectId?: string;
  projectName?: string;
  priority?: string;
  status?: string;
  attendees?: string[];
  notified?: boolean;
  cancelled?: boolean;
}

type CalendarView = "month" | "week" | "agenda";

export interface PageCalendarProps {
  tasks: Task[];
  projects: Project[];
  calendarEvents: ApiCalendarEvent[];
  onCreateEvent: (payload: CreateCalendarEventPayload) => Promise<ApiCalendarEvent | null>;
  onUpdateEvent: (id: string, payload: Partial<CreateCalendarEventPayload>) => Promise<ApiCalendarEvent | null>;
  onDeleteEvent: (id: string) => Promise<boolean>;
}

// ─── HELPERS ───────────────────────────────────────────────────────────────────

const MONTHS_PT = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
const DAYS_PT   = ["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"];
const DAYS_FULL = ["Domingo","Segunda","Terça","Quarta","Quinta","Sexta","Sábado"];

function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}
function todayStr(): string { return toDateStr(new Date()); }

function formatHour(t: string): string {
  const [h, m] = t.split(":");
  const hour = parseInt(h);
  return hour >= 12
    ? `${hour === 12 ? 12 : hour - 12}:${m} PM`
    : `${hour === 0 ? 12 : hour}:${m} AM`;
}
function getDaysInMonth(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate();
}
function getFirstDay(year: number, month: number) {
  return new Date(year, month, 1).getDay();
}
function getPriorityColor(priority?: string): string {
  if (priority === "urgent") return "var(--red)";
  if (priority === "high")   return "var(--orange)";
  if (priority === "medium") return "var(--blue)";
  return "var(--text4)";
}
function getWeekDays(base: Date): Date[] {
  const d = new Date(base);
  d.setDate(d.getDate() - d.getDay());
  return Array.from({ length: 7 }, (_, i) => {
    const x = new Date(d);
    x.setDate(d.getDate() + i);
    return x;
  });
}

// ─── ICON ──────────────────────────────────────────────────────────────────────

function Icon({ name, size = 16, sw = 1.5 }: { name: string; size?: number; sw?: number }) {
  const icons: Record<string, JSX.Element> = {
    chevron_left:  <polyline points="15 18 9 12 15 6"/>,
    chevron_right: <polyline points="9 18 15 12 9 6"/>,
    plus:          <><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></>,
    x:             <><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></>,
    calendar:      <><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></>,
    clock:         <><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></>,
    check:         <polyline points="20 6 9 17 4 12"/>,
    folder:        <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>,
    trash:         <><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></>,
    bell:          <><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></>,
    users:         <><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></>,
    zap:           <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>,
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
      {icons[name] ?? null}
    </svg>
  );
}

// ─── TOAST ─────────────────────────────────────────────────────────────────────

function Toast({ message, onClose }: { message: string; onClose: () => void }) {
  useEffect(() => {
    const t = setTimeout(onClose, 3500);
    return () => clearTimeout(t);
  }, [onClose]);
  return (
    <div style={{
      position: "fixed", bottom: 28, right: 28, zIndex: 9999,
      padding: "13px 18px", borderRadius: 12,
      background: "var(--glass-bg-heavy)", backdropFilter: "var(--glass-blur)",
      border: "1.5px solid var(--glass-border)", color: "var(--text)",
      fontSize: 13, fontWeight: 500,
      display: "flex", alignItems: "center", gap: 10,
      boxShadow: "0 8px 32px rgba(0,0,0,0.14)",
      animation: "calIn 0.22s cubic-bezier(0.2,0.8,0.2,1) both",
      maxWidth: 360,
    }}>
      <Icon name="bell" size={14} />
      <span>{message}</span>
      <button onClick={onClose} style={{
        marginLeft: "auto", background: "none", border: "none",
        cursor: "pointer", color: "var(--text3)", padding: 2, display: "flex",
      }}>
        <Icon name="x" size={12} />
      </button>
    </div>
  );
}

// ─── EVENT MODAL ───────────────────────────────────────────────────────────────

function EventModal({ event, onClose, onDelete, onSave, saving }: {
  event: CalendarEvent | null;
  onClose: () => void;
  onDelete?: (id: string) => void;
  onSave?: (ev: CalendarEvent) => void;
  saving?: boolean;
}) {
  const [form, setForm] = useState<Partial<CalendarEvent>>(
    event ?? { type: "event", color: "var(--blue)", date: todayStr() }
  );
  const isNew      = !event?.id;
  const isReadOnly = event?.type === "task" || event?.type === "project_deadline";
  const typeColors: Record<string, string> = {
    event: "var(--blue)", meeting: "var(--purple)",
  };

  function handleSave() {
    if (!form.title?.trim() || !form.date) return;
    onSave?.({
      id: event?.id ?? `ev-${Date.now()}`,
      title: form.title!, description: form.description,
      date: form.date!, time: form.time, endTime: form.endTime,
      color: form.color ?? "var(--blue)",
      type: (form.type as any) ?? "event",
      attendees: form.attendees ?? [], notified: true,
    });
    onClose();
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" style={{ maxWidth: 480 }} onClick={e => e.stopPropagation()}>

        {/* Head */}
        <div className="modal-head">
          <span className="modal-title">
            {isNew ? "Novo Evento" : isReadOnly ? "Detalhes" : "Editar Evento"}
          </span>
          <div className="modal-close" onClick={onClose}>
            <Icon name="x" size={12} sw={2} />
          </div>
        </div>

        {/* Body */}
        <div className="modal-body">
          {isReadOnly && event ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{
                display: "flex", alignItems: "flex-start", gap: 12,
                background: "var(--surface-inset)", borderRadius: 12, padding: "14px 16px",
              }}>
                <div style={{
                  width: 10, height: 10, borderRadius: "50%", flexShrink: 0, marginTop: 4,
                  background: event.type === "task" ? getPriorityColor(event.priority) : "var(--orange)",
                }} />
                <div>
                  <div style={{ fontWeight: 600, color: "var(--text)", fontSize: 15 }}>{event.title}</div>
                  {event.description && (
                    <div style={{ color: "var(--text3)", fontSize: 12.5, marginTop: 4 }}>{event.description}</div>
                  )}
                </div>
              </div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                {event.time && (
                  <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, color: "var(--text3)" }}>
                    <Icon name="clock" size={13} />{formatHour(event.time)}
                  </div>
                )}
                {event.projectName && (
                  <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, color: "var(--text3)" }}>
                    <Icon name="folder" size={13} />{event.projectName}
                  </div>
                )}
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                <span style={{
                  padding: "4px 10px", borderRadius: 6, fontSize: 11.5, fontWeight: 600,
                  background: event.type === "task" ? "var(--green-tint)" : "var(--orange-tint)",
                  color: event.type === "task" ? "var(--green)" : "var(--orange)",
                }}>
                  {event.type === "task" ? "Tarefa" : "Deadline de Projeto"}
                </span>
                {event.priority && (
                  <span style={{ padding: "4px 10px", borderRadius: 6, fontSize: 11.5, fontWeight: 600, background: "var(--surface-inset)", color: getPriorityColor(event.priority) }}>
                    {event.priority.charAt(0).toUpperCase() + event.priority.slice(1)}
                  </span>
                )}
                {event.status && (
                  <span style={{ padding: "4px 10px", borderRadius: 6, fontSize: 11.5, fontWeight: 600, background: "var(--surface-inset)", color: "var(--text3)" }}>
                    {event.status.replace("_", " ")}
                  </span>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="mf">
                <label className="mf-label">Título *</label>
                <input className="mf-input" value={form.title ?? ""} placeholder="Nome do evento"
                  onChange={e => setForm(f => ({ ...f, title: e.target.value }))} />
              </div>
              <div className="mf">
                <label className="mf-label">Descrição</label>
                <textarea className="mf-input" value={form.description ?? ""} placeholder="Detalhes opcionais..." rows={2}
                  onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div className="mf">
                  <label className="mf-label">Data *</label>
                  <input type="date" className="mf-input" value={form.date ?? ""}
                    onChange={e => setForm(f => ({ ...f, date: e.target.value }))} />
                </div>
                <div className="mf">
                  <label className="mf-label">Horário</label>
                  <input type="time" className="mf-input" value={form.time ?? ""}
                    onChange={e => setForm(f => ({ ...f, time: e.target.value }))} />
                </div>
              </div>
              <div className="mf">
                <label className="mf-label">Tipo</label>
                <div style={{ display: "flex", gap: 8 }}>
                  {(["event","meeting"] as const).map(t => (
                    <button key={t}
                      onClick={() => setForm(f => ({ ...f, type: t, color: typeColors[t] }))}
                      style={{
                        padding: "7px 16px", borderRadius: 8, border: "1.5px solid",
                        borderColor: form.type === t ? typeColors[t] : "var(--input-border)",
                        background: form.type === t ? (t === "event" ? "var(--blue-tint)" : "var(--purple-tint)") : "transparent",
                        color: form.type === t ? typeColors[t] : "var(--text3)",
                        fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "var(--font)",
                      }}>
                      {t === "event" ? "Evento" : "Reunião"}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="modal-foot">
          {!isNew && event && !isReadOnly && onDelete && (
            <button className="btn btn-secondary btn-sm"
              style={{ color: "var(--red)", marginRight: "auto" }}
              onClick={() => { onDelete(event.id); onClose(); }}>
              <Icon name="trash" size={13} /> Excluir
            </button>
          )}
          <button className="btn btn-secondary btn-sm" onClick={onClose}>
            {isReadOnly ? "Fechar" : "Cancelar"}
          </button>
          {(isNew || (!isReadOnly && event)) && (
            <button className="btn btn-primary btn-sm" onClick={handleSave}
              disabled={saving || !form.title?.trim()}>
              {saving ? "Salvando..." : isNew ? "Criar Evento" : "Salvar"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── DAY CELL ──────────────────────────────────────────────────────────────────

function DayCell({ date, isCurrentMonth, isToday, isSelected, events, onClick, onNewEvent }: {
  date: Date; isCurrentMonth: boolean; isToday: boolean; isSelected: boolean;
  events: CalendarEvent[]; onClick: () => void; onNewEvent: (date: string) => void;
}) {
  const ds = toDateStr(date);
  const visible  = events.slice(0, 3);
  const overflow = events.length - 3;

  return (
    <div
      onClick={onClick}
      onDoubleClick={e => { e.stopPropagation(); onNewEvent(ds); }}
      style={{
        minHeight: 100, padding: "8px 6px 6px",
        background: isSelected ? "var(--blue-tint)" : isToday ? "rgba(0,113,227,0.05)" : "transparent",
        borderRadius: 10, cursor: "pointer", transition: "background 0.15s",
        border: isSelected
          ? "1.5px solid rgba(0,113,227,0.4)"
          : isToday ? "1.5px solid rgba(0,113,227,0.2)"
          : "1.5px solid transparent",
        opacity: isCurrentMonth ? 1 : 0.35,
        position: "relative",
      }}
    >
      <div style={{ marginBottom: 4, textAlign: "right" }}>
        <span style={{
          display: "inline-flex", alignItems: "center", justifyContent: "center",
          width: 24, height: 24, borderRadius: "50%",
          background: isToday ? "var(--blue)" : "transparent",
          fontWeight: isToday ? 700 : 500, fontSize: 13,
          color: isToday ? "#fff" : isCurrentMonth ? "var(--text2)" : "var(--text4)",
        }}>
          {date.getDate()}
        </span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        {visible.map(ev => (
          <div key={ev.id} style={{
            fontSize: 10.5, fontWeight: 500, padding: "2px 6px", borderRadius: 4,
            background: ev.color + "22", color: ev.color,
            overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
            borderLeft: `2px solid ${ev.color}`,
            display: "flex", alignItems: "center", gap: 3,
          }}>
            {ev.time && <span style={{ opacity: 0.7, fontSize: 10 }}>{ev.time}</span>}
            <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{ev.title}</span>
          </div>
        ))}
        {overflow > 0 && (
          <div style={{ fontSize: 10, color: "var(--text4)", textAlign: "right", paddingRight: 4 }}>
            +{overflow} mais
          </div>
        )}
      </div>
    </div>
  );
}

// ─── MINI CALENDAR ─────────────────────────────────────────────────────────────

function MiniCalendar({ year, month, selectedDate, onDateClick, eventDates }: {
  year: number; month: number; selectedDate: string;
  onDateClick: (d: string) => void; eventDates: Set<string>;
}) {
  const daysInMonth = getDaysInMonth(year, month);
  const firstDay    = getFirstDay(year, month);
  const t           = todayStr();
  const cells = [...Array(firstDay).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];

  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", marginBottom: 4 }}>
        {DAYS_PT.map(d => (
          <div key={d} style={{ textAlign: "center", fontSize: 10, fontWeight: 600, color: "var(--text4)", padding: "3px 0", textTransform: "uppercase" }}>
            {d[0]}
          </div>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 1 }}>
        {cells.map((day, i) => {
          if (!day) return <div key={i} />;
          const ds = `${year}-${String(month+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
          const isToday    = ds === t;
          const isSelected = ds === selectedDate;
          const hasEvent   = eventDates.has(ds);
          return (
            <div key={i} onClick={() => onDateClick(ds)} style={{
              textAlign: "center", padding: "4px 0", borderRadius: 6, cursor: "pointer",
              background: isSelected ? "var(--blue)" : isToday ? "var(--blue-tint)" : "transparent",
              color: isSelected ? "#fff" : isToday ? "var(--blue)" : "var(--text2)",
              fontSize: 11.5, fontWeight: isToday || isSelected ? 700 : 400,
              position: "relative",
            }}>
              {day}
              {hasEvent && !isSelected && (
                <div style={{
                  position: "absolute", bottom: 1, left: "50%", transform: "translateX(-50%)",
                  width: 3, height: 3, borderRadius: "50%",
                  background: isToday ? "var(--blue)" : "var(--text4)",
                }} />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── WEEK VIEW ─────────────────────────────────────────────────────────────────

function WeekView({ weekDays, events, onEventClick, onNewEvent }: {
  weekDays: Date[];
  events: CalendarEvent[];
  onEventClick: (ev: CalendarEvent) => void;
  onNewEvent: (date: string) => void;
}) {
  const t     = todayStr();
  const hours = Array.from({ length: 16 }, (_, i) => i + 7);

  const eventsFor = (date: Date, hour: number) => {
    const ds = toDateStr(date);
    return events.filter(ev => ev.date === ds && ev.time && parseInt(ev.time.split(":")[0]) === hour);
  };
  const allDayFor = (date: Date) => {
    const ds = toDateStr(date);
    return events.filter(ev => ev.date === ds && !ev.time);
  };

  return (
    <div style={{ flex: 1, overflow: "auto", display: "flex", flexDirection: "column" }}>
      {/* Column headers */}
      <div style={{
        display: "grid", gridTemplateColumns: "50px repeat(7,1fr)",
        borderBottom: "1px solid var(--divider)",
        position: "sticky", top: 0,
        background: "var(--glass-bg-heavy)", backdropFilter: "var(--glass-blur)", zIndex: 10,
      }}>
        <div />
        {weekDays.map((d, i) => {
          const isToday = toDateStr(d) === t;
          return (
            <div key={i} style={{ textAlign: "center", padding: "12px 0 10px", borderLeft: "1px solid var(--divider)" }}>
              <div style={{ fontSize: 11, color: "var(--text4)", textTransform: "uppercase", letterSpacing: "0.05em" }}>{DAYS_PT[d.getDay()]}</div>
              <div style={{
                fontSize: 18, fontWeight: 700, width: 34, height: 34, borderRadius: "50%",
                margin: "2px auto 0", background: isToday ? "var(--blue)" : "transparent",
                color: isToday ? "#fff" : "var(--text)",
                display: "flex", alignItems: "center", justifyContent: "center",
              }}>{d.getDate()}</div>
            </div>
          );
        })}
      </div>
      {/* All-day row */}
      <div style={{ display: "grid", gridTemplateColumns: "50px repeat(7,1fr)", borderBottom: "1px solid var(--divider)", minHeight: 36 }}>
        <div style={{ padding: "10px 8px 0 0", fontSize: 10, color: "var(--text4)", textAlign: "right" }}>all day</div>
        {weekDays.map((d, i) => (
          <div key={i} style={{ borderLeft: "1px solid var(--divider)", padding: 4, display: "flex", flexDirection: "column", gap: 2 }}>
            {allDayFor(d).map(ev => (
              <div key={ev.id} onClick={() => onEventClick(ev)} style={{
                fontSize: 11, fontWeight: 500, padding: "2px 6px", borderRadius: 4,
                background: ev.color + "22", color: ev.color, cursor: "pointer",
                borderLeft: `2px solid ${ev.color}`, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
              }}>{ev.title}</div>
            ))}
          </div>
        ))}
      </div>
      {/* Hours */}
      <div style={{ flex: 1 }}>
        {hours.map(hour => (
          <div key={hour} style={{ display: "grid", gridTemplateColumns: "50px repeat(7,1fr)", minHeight: 56, borderBottom: "1px solid var(--divider-subtle)" }}>
            <div style={{ padding: "6px 8px 0 0", fontSize: 10.5, color: "var(--text4)", textAlign: "right" }}>
              {hour.toString().padStart(2,"0")}:00
            </div>
            {weekDays.map((d, i) => (
              <div key={i} onDoubleClick={() => onNewEvent(toDateStr(d))}
                style={{ borderLeft: "1px solid var(--divider-subtle)", padding: "2px 3px" }}>
                {eventsFor(d, hour).map(ev => (
                  <div key={ev.id} onClick={() => onEventClick(ev)} style={{
                    fontSize: 11, fontWeight: 500, padding: "3px 6px", borderRadius: 5,
                    background: ev.color + "22", color: ev.color, cursor: "pointer",
                    borderLeft: `2px solid ${ev.color}`, marginBottom: 2,
                  }}>
                    <div style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{ev.title}</div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── AGENDA VIEW ───────────────────────────────────────────────────────────────

function AgendaView({ events, onEventClick }: {
  events: CalendarEvent[];
  onEventClick: (ev: CalendarEvent) => void;
}) {
  const t = todayStr();
  const upcoming = events
    .filter(ev => ev.date >= t)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? ""));

  const grouped = upcoming.reduce<Record<string, CalendarEvent[]>>((acc, ev) => {
    (acc[ev.date] ??= []).push(ev);
    return acc;
  }, {});

  if (Object.keys(grouped).length === 0) {
    return (
      <div className="empty-state" style={{ padding: "60px 24px" }}>
        <Icon name="calendar" size={32} sw={1.2} />
        <div style={{ marginTop: 10, fontSize: 14, fontWeight: 600, color: "var(--text2)" }}>Nenhum evento próximo</div>
        <div>Você não tem eventos agendados nos próximos dias.</div>
      </div>
    );
  }

  return (
    <div style={{ flex: 1, overflow: "auto", padding: "8px 0" }}>
      {Object.entries(grouped).map(([dateStr, dayEvents]) => {
        const d       = new Date(dateStr + "T12:00:00");
        const isToday = dateStr === t;
        return (
          <div key={dateStr} style={{
            display: "flex", gap: 20, padding: "12px 20px",
            borderBottom: "1px solid var(--divider-subtle)",
          }}>
            <div style={{ minWidth: 68, textAlign: "center", paddingTop: 4 }}>
              <div style={{ fontSize: 11, color: "var(--text4)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                {DAYS_FULL[d.getDay()].slice(0,3)}
              </div>
              <div style={{ fontSize: 26, fontWeight: 700, lineHeight: 1.1, color: isToday ? "var(--blue)" : "var(--text)" }}>
                {d.getDate()}
              </div>
              <div style={{ fontSize: 11, color: "var(--text4)" }}>{MONTHS_PT[d.getMonth()].slice(0,3)}</div>
              {isToday && <div style={{ fontSize: 10, color: "var(--blue)", fontWeight: 600, marginTop: 2 }}>Hoje</div>}
            </div>
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8 }}>
              {dayEvents.map(ev => (
                <div key={ev.id} onClick={() => onEventClick(ev)} style={{
                  background: "var(--glass-bg)", border: "1px solid var(--glass-border)",
                  borderRadius: 12, padding: "12px 16px", cursor: "pointer",
                  borderLeft: `3px solid ${ev.color}`,
                  transition: "transform 0.15s, box-shadow 0.15s",
                  display: "flex", alignItems: "flex-start", gap: 12,
                }}
                  onMouseEnter={e => { (e.currentTarget as HTMLDivElement).style.transform = "translateX(3px)"; (e.currentTarget as HTMLDivElement).style.boxShadow = "var(--glass-shadow-hover)"; }}
                  onMouseLeave={e => { (e.currentTarget as HTMLDivElement).style.transform = "none"; (e.currentTarget as HTMLDivElement).style.boxShadow = "none"; }}
                >
                  <div style={{ width: 8, height: 8, borderRadius: "50%", background: ev.color, marginTop: 5, flexShrink: 0 }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, color: "var(--text)", fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{ev.title}</div>
                    {ev.description && (
                      <div style={{ fontSize: 12, color: "var(--text3)", marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{ev.description}</div>
                    )}
                    <div style={{ display: "flex", gap: 10, marginTop: 6, flexWrap: "wrap" }}>
                      {ev.time && (
                        <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11.5, color: "var(--text4)" }}>
                          <Icon name="clock" size={11} />
                          {formatHour(ev.time)}{ev.endTime ? ` — ${formatHour(ev.endTime)}` : ""}
                        </span>
                      )}
                      {ev.projectName && (
                        <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11.5, color: "var(--text4)" }}>
                          <Icon name="folder" size={11} />{ev.projectName}
                        </span>
                      )}
                      <span style={{
                        padding: "2px 8px", borderRadius: 5, fontSize: 10.5, fontWeight: 600,
                        background: ev.color + "20", color: ev.color,
                      }}>
                        {ev.type === "task" ? "Tarefa" : ev.type === "project_deadline" ? "Deadline" : ev.type === "meeting" ? "Reunião" : "Evento"}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─── MAIN COMPONENT ────────────────────────────────────────────────────────────

export function PageCalendar({
  tasks,
  projects,
  calendarEvents: apiCalendarEvents,
  onCreateEvent,
  onUpdateEvent,
  onDeleteEvent,
}: PageCalendarProps) {
  const now = new Date();
  const [year, setYear]                   = useState(now.getFullYear());
  const [month, setMonth]                 = useState(now.getMonth());
  const [view, setView]                   = useState<CalendarView>("month");
  const [selectedDate, setSelectedDate]   = useState(todayStr());
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [showNewModal, setShowNewModal]   = useState(false);
  const [newEventDate, setNewEventDate]   = useState(todayStr());
  const [toast, setToast]                 = useState<string | null>(null);
  const [filterType, setFilterType]       = useState<string>("all");
  const [saving, setSaving]               = useState(false);
  const [weekBase, setWeekBase]           = useState(() => new Date());

  // ── Build event lists ──

  const apiEvents: CalendarEvent[] = (apiCalendarEvents ?? []).map(e => ({
    id: e.id, title: e.title, description: e.description ?? undefined,
    date: e.date, time: e.time ?? undefined, endTime: e.endTime ?? undefined,
    color: e.color, type: (e.type as "event" | "meeting"),
  }));

  const taskEvents: CalendarEvent[] = tasks
    .filter(t => t.dueDate && !t.done)
    .map(t => ({
      id: `task-${t.id}`, title: t.title, description: t.description,
      date: t.dueDate!.slice(0, 10), color: getPriorityColor(t.priority),
      type: "task" as const, taskId: t.id, priority: t.priority, status: t.status,
      projectId: t.projectId ?? undefined, projectName: t.projectName ?? undefined,
    }));

  const projectEvents: CalendarEvent[] = projects
    .filter((p: any) => p.deadline || (p as any).rawDeadline)
    .map((p: any) => {
      const raw = (p as any).rawDeadline ?? p.deadline;
      if (!raw) return null;
      let dateStr = "";
      try { const d = new Date(raw); if (!isNaN(d.getTime())) dateStr = toDateStr(d); } catch { return null; }
      if (!dateStr) return null;
      return {
        id: `proj-${p.id}`, title: `Deadline: ${p.name}`, date: dateStr,
        color: p.color ?? "var(--orange)", type: "project_deadline" as const,
        projectId: p.id, projectName: p.name,
      };
    }).filter(Boolean) as CalendarEvent[];

  const allEvents: CalendarEvent[] = [...apiEvents, ...taskEvents, ...projectEvents]
    .filter(ev => filterType === "all" || ev.type === filterType);

  const eventDates = new Set(allEvents.map(e => e.date));

  // ── Navigation ──

  function prevMonth() { month === 0 ? (setMonth(11), setYear(y => y - 1)) : setMonth(m => m - 1); }
  function nextMonth() { month === 11 ? (setMonth(0), setYear(y => y + 1)) : setMonth(m => m + 1); }
  function prevWeek()  { const d = new Date(weekBase); d.setDate(d.getDate() - 7); setWeekBase(d); }
  function nextWeek()  { const d = new Date(weekBase); d.setDate(d.getDate() + 7); setWeekBase(d); }
  function goToday()   {
    const n = new Date();
    setYear(n.getFullYear()); setMonth(n.getMonth());
    setWeekBase(n); setSelectedDate(todayStr());
  }

  // ── Month grid cells ──

  const daysInMonth   = getDaysInMonth(year, month);
  const firstDay      = getFirstDay(year, month);
  const prevMonthDays = getDaysInMonth(year, month === 0 ? 11 : month - 1);
  const cells: Date[] = [];
  for (let i = firstDay - 1; i >= 0; i--)
    cells.push(new Date(year, month === 0 ? 11 : month - 1, prevMonthDays - i));
  for (let i = 1; i <= daysInMonth; i++)
    cells.push(new Date(year, month, i));
  for (let i = 1; i <= 42 - cells.length; i++)
    cells.push(new Date(year, month + 1, i));

  function getEventsForDate(ds: string) { return allEvents.filter(ev => ev.date === ds); }
  function handleNewEvent(date?: string) { setNewEventDate(date ?? selectedDate); setShowNewModal(true); }

  async function handleSaveEvent(ev: CalendarEvent) {
    setSaving(true);
    try {
      const raw = {
        title: ev.title, description: ev.description, date: ev.date,
        time: ev.time, endTime: ev.endTime, color: ev.color,
        type: ev.type as "event" | "meeting",
      };
      // Strip undefined fields — Zod .strict() rejects keys present but undefined
      const payload = Object.fromEntries(
        Object.entries(raw).filter(([, v]) => v !== undefined && v !== null && v !== "")
      ) as unknown as CreateCalendarEventPayload;
      if (apiCalendarEvents.some(e => e.id === ev.id)) {
        await onUpdateEvent(ev.id, payload);
        setToast(`✏️ Evento "${ev.title}" atualizado`);
      } else {
        await onCreateEvent(payload);
        setToast(`📅 Evento "${ev.title}" criado`);
      }
    } catch { setToast("❌ Erro ao salvar evento"); }
    finally { setSaving(false); }
  }

  async function handleDeleteEvent(id: string) {
    const title = apiCalendarEvents.find(e => e.id === id)?.title ?? "evento";
    setSaving(true);
    try {
      if (await onDeleteEvent(id)) setToast(`🗑 Evento "${title}" removido`);
    } catch { setToast("❌ Erro ao remover evento"); }
    finally { setSaving(false); }
  }

  // ── Stats ──

  const totalThisMonth = allEvents.filter(ev => {
    const [y, m2] = ev.date.split("-").map(Number);
    return y === year && m2 - 1 === month;
  }).length;
  const upcomingCount = allEvents.filter(ev => ev.date >= todayStr()).length;
  const urgentCount   = allEvents.filter(ev => ev.type === "task" && ev.priority === "urgent").length;
  const meetingCount  = allEvents.filter(ev => ev.type === "meeting").length;

  const weekDays = getWeekDays(weekBase);
  const selectedDayEvents = getEventsForDate(selectedDate);

  const FILTER_TYPES = [
    { id: "all",              label: "Todos",    color: "var(--text2)"   },
    { id: "event",            label: "Eventos",  color: "var(--blue)"   },
    { id: "meeting",          label: "Reuniões", color: "var(--purple)" },
    { id: "task",             label: "Tarefas",  color: "var(--green)"  },
    { id: "project_deadline", label: "Deadlines",color: "var(--orange)" },
  ];

  return (
    <>
      <style>{`
        @keyframes calIn {
          from { opacity: 0; transform: scale(0.95) translateY(8px); }
          to   { opacity: 1; transform: none; }
        }
        @keyframes spin { to { transform: rotate(360deg); } }
        .cal-filter-btn {
          display: flex; align-items: center; gap: 8px;
          padding: 6px 10px; border-radius: 8px; border: none;
          font-size: 12.5px; cursor: pointer; text-align: left; width: 100%;
          font-family: var(--font); transition: background 0.15s, color 0.15s;
          letter-spacing: -0.01em;
        }
      `}</style>

      {/* ══ PAGE HEADER ══════════════════════════════════════════════════ */}
      <div className="sec-head" style={{ marginBottom: 16 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span className="sec-title">Calendário</span>
          <span style={{ fontSize: 12.5, color: "var(--text4)", fontWeight: 500 }}>
            {totalThisMonth} evento{totalThisMonth !== 1 ? "s" : ""} em {MONTHS_PT[month]}
          </span>
        </div>
        <button className="btn btn-primary btn-sm" style={{ marginLeft: "auto" }}
          onClick={() => handleNewEvent()}>
          <Icon name="plus" size={13} /> Novo Evento
        </button>
      </div>

      {/* ══ STAT CARDS ═══════════════════════════════════════════════════ */}
      <div className="stat-grid" style={{ marginBottom: 16 }}>
        {([
          { label: "Este mês", value: totalThisMonth, color: "c-blue",   icon: "calendar" },
          { label: "Próximos", value: upcomingCount,  color: "c-green",  icon: "zap"      },
          { label: "Reuniões", value: meetingCount,   color: "c-purple", icon: "users"    },
          { label: "Urgentes", value: urgentCount,    color: "c-orange", icon: "bell"     },
        ] as { label: string; value: number; color: string; icon: string }[]).map(s => (
          <div key={s.label} className={`stat-card ${s.color}`}>
            <div className={`stat-icon ${s.color}`}><Icon name={s.icon} size={18} /></div>
            <div className={`stat-num ${s.color}`}>{s.value}</div>
            <div className="stat-label">{s.label}</div>
          </div>
        ))}
      </div>

      {/* ══ CAL LAYOUT (main + sidebar) ══════════════════════════════════ */}
      <div className="cal-layout">

        {/* ── MAIN CALENDAR PANEL ─────────────────────────────────────── */}
        <div className="panel" style={{ overflow: "hidden", display: "flex", flexDirection: "column", minHeight: 520 }}>
          {/* Toolbar */}
          <div className="cal-toolbar">
            {/* Left: nav group + period label */}
            <div className="cal-toolbar-left">
              <div className="cal-nav-group">
                <button className="cal-nav-btn cal-nav-arrow"
                  onClick={view === "month" ? prevMonth : view === "week" ? prevWeek : prevWeek}
                  title="Anterior">
                  <Icon name="chevron_left" size={15} />
                </button>
                <button className="cal-nav-btn cal-nav-today" onClick={goToday} title="Ir para hoje">
                  Hoje
                </button>
                <button className="cal-nav-btn cal-nav-arrow"
                  onClick={view === "month" ? nextMonth : view === "week" ? nextWeek : nextWeek}
                  title="Próximo">
                  <Icon name="chevron_right" size={15} />
                </button>
              </div>
              <h2 className="cal-period-label">
                {view === "month"
                  ? `${MONTHS_PT[month]} ${year}`
                  : view === "week"
                  ? (() => {
                      const s = weekDays[0], e = weekDays[6];
                      return s.getMonth() === e.getMonth()
                        ? `${s.getDate()}–${e.getDate()} ${MONTHS_PT[s.getMonth()]} ${s.getFullYear()}`
                        : `${s.getDate()} ${MONTHS_PT[s.getMonth()]} – ${e.getDate()} ${MONTHS_PT[e.getMonth()]} ${e.getFullYear()}`;
                    })()
                  : `Agenda · ${MONTHS_PT[month]} ${year}`}
              </h2>
            </div>

            {/* Right: segmented view switcher */}
            <div className="cal-view-seg">
              {(["month","week","agenda"] as CalendarView[]).map(v => (
                <button key={v} className={`cal-seg-btn${view === v ? " active" : ""}`} onClick={() => setView(v)}>
                  {v === "month" ? "Mês" : v === "week" ? "Semana" : "Agenda"}
                </button>
              ))}
            </div>
          </div>

          {/* Saving bar */}
          {saving && (
            <div style={{
              padding: "6px 20px", fontSize: 12, color: "var(--text4)",
              display: "flex", alignItems: "center", gap: 6,
              borderBottom: "1px solid var(--divider-subtle)", background: "var(--surface-inset)",
            }}>
              <div style={{
                width: 12, height: 12, borderRadius: "50%",
                border: "2px solid var(--blue)", borderTopColor: "transparent",
                animation: "spin 0.7s linear infinite", flexShrink: 0,
              }} />
              Salvando...
            </div>
          )}

          {/* Calendar body */}
          {view === "month" ? (
            <div style={{ flex: 1, overflow: "auto", padding: "0 12px 12px" }}>
              {/* Day names */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 4, padding: "10px 0 6px" }}>
                {DAYS_PT.map(d => (
                  <div key={d} style={{ textAlign: "center", fontSize: 11, fontWeight: 700, color: "var(--text4)", textTransform: "uppercase", letterSpacing: "0.06em" }}>{d}</div>
                ))}
              </div>
              {/* Grid */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 4 }}>
                {cells.map((d, i) => {
                  const ds = toDateStr(d);
                  return (
                    <DayCell
                      key={i} date={d}
                      isCurrentMonth={d.getMonth() === month}
                      isToday={ds === todayStr()} isSelected={ds === selectedDate}
                      events={getEventsForDate(ds)}
                      onClick={() => setSelectedDate(toDateStr(d))}
                      onNewEvent={handleNewEvent}
                    />
                  );
                })}
              </div>
            </div>
          ) : view === "week" ? (
            <WeekView
              weekDays={weekDays} events={allEvents}
              onEventClick={ev => setSelectedEvent(ev)}
              onNewEvent={handleNewEvent}
            />
          ) : (
            <AgendaView events={allEvents} onEventClick={ev => setSelectedEvent(ev)} />
          )}
        </div>

        {/* ── RIGHT SIDEBAR ───────────────────────────────────────────── */}
        <div className="cal-side" style={{ display: "flex", flexDirection: "column", gap: 12 }}>

          {/* Mini calendar */}
          <div className="panel" style={{ padding: "14px 16px 16px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
              <span className="panel-title" style={{ fontSize: 13 }}>{MONTHS_PT[month].slice(0,3)} {year}</span>
              <div style={{ display: "flex", gap: 2 }}>
                <button className="tb-btn" style={{ width: 26, height: 26 }} onClick={prevMonth}>
                  <Icon name="chevron_left" size={12} />
                </button>
                <button className="tb-btn" style={{ width: 26, height: 26 }} onClick={nextMonth}>
                  <Icon name="chevron_right" size={12} />
                </button>
              </div>
            </div>
            <MiniCalendar
              year={year} month={month}
              selectedDate={selectedDate}
              onDateClick={ds => {
                setSelectedDate(ds);
                const d = new Date(ds + "T12:00:00");
                setYear(d.getFullYear()); setMonth(d.getMonth());
              }}
              eventDates={eventDates}
            />
          </div>

          {/* Selected day events */}
          {selectedDayEvents.length > 0 && (
            <div className="panel" style={{ overflow: "hidden" }}>
              <div className="panel-head">
                <div>
                  <div className="panel-title" style={{ fontSize: 13 }}>
                    {new Date(selectedDate + "T12:00:00").toLocaleDateString("pt-BR", { day: "numeric", month: "short" })}
                  </div>
                  <div className="panel-sub">{selectedDayEvents.length} evento{selectedDayEvents.length !== 1 ? "s" : ""}</div>
                </div>
              </div>
              <div className="panel-divider" />
              <div style={{ padding: "8px 14px 12px", display: "flex", flexDirection: "column", gap: 5 }}>
                {selectedDayEvents.map(ev => (
                  <div key={ev.id} onClick={() => setSelectedEvent(ev)} style={{
                    padding: "8px 10px", borderRadius: 8, cursor: "pointer",
                    background: "var(--surface-inset)", borderLeft: `3px solid ${ev.color}`,
                    fontSize: 12, transition: "background 0.15s",
                  }}
                    onMouseEnter={e => (e.currentTarget as HTMLDivElement).style.background = "var(--hover-tint)"}
                    onMouseLeave={e => (e.currentTarget as HTMLDivElement).style.background = "var(--surface-inset)"}
                  >
                    <div style={{ fontWeight: 600, color: "var(--text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{ev.title}</div>
                    {ev.time && <div style={{ color: "var(--text4)", fontSize: 11, marginTop: 2 }}>{formatHour(ev.time)}</div>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Filters */}
          <div className="panel" style={{ overflow: "hidden" }}>
            <div className="panel-head">
              <span className="panel-title" style={{ fontSize: 13 }}>Filtrar por tipo</span>
            </div>
            <div className="panel-divider" />
            <div style={{ padding: "8px 10px 10px", display: "flex", flexDirection: "column", gap: 2 }}>
              {FILTER_TYPES.map(f => (
                <button key={f.id}
                  className="cal-filter-btn"
                  onClick={() => setFilterType(f.id)}
                  style={{
                    background: filterType === f.id ? f.color + "18" : "transparent",
                    color: filterType === f.id ? f.color : "var(--text3)",
                    fontWeight: filterType === f.id ? 600 : 400,
                  }}>
                  <div style={{
                    width: 8, height: 8, borderRadius: "50%", background: f.color,
                    opacity: filterType === f.id ? 1 : 0.4, flexShrink: 0,
                  }} />
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ══ MODALS ═══════════════════════════════════════════════════════ */}
      {selectedEvent && (
        <EventModal
          event={selectedEvent}
          onClose={() => setSelectedEvent(null)}
          onDelete={handleDeleteEvent}
          onSave={handleSaveEvent}
          saving={saving}
        />
      )}
      {showNewModal && (
        <EventModal
          event={{ id: "", title: "", date: newEventDate, color: "var(--blue)", type: "event" }}
          onClose={() => setShowNewModal(false)}
          onSave={handleSaveEvent}
          saving={saving}
        />
      )}

      {/* ══ TOAST ════════════════════════════════════════════════════════ */}
      {toast && <Toast message={toast} onClose={() => setToast(null)} />}
    </>
  );
}