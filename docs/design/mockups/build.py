#!/usr/bin/env python3
"""Gera os mockups HTML do novo design do MonitorBoard."""
import math, pathlib

OUT = pathlib.Path(__file__).parent
CSS = (OUT / "app.css").read_text()

S = 'stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none"'
S2 = 'stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none"'

from icons_round import ROUND

def ic(name, size=16):
    if name in ROUND:
        return (f'<svg width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
                f'stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{ROUND[name]}</svg>')
    p = ICONS[name]
    return f'<svg width="{size}" height="{size}" viewBox="0 0 24 24" {S}>{p}</svg>'

ICONS = {
 "grid": '<rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/>',
 "inbox": '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.4 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.4-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.8 1.1Z"/>',
 "check": '<path d="m9 11 3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
 "folder": '<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9L9.6 3.9A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/>',
 "calendar": '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
 "users": '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9"/><path d="M16 3.1a4 4 0 0 1 0 7.8"/>',
 "target": '<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="5.5"/><circle cx="12" cy="12" r="1.6"/>',
 "chart": '<path d="M3 3v18h18"/><path d="M7 16v-5M12 16V8M17 16v-3"/>',
 "wallet": '<path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/>',
 "userplus": '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>',
 "activity": '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
 "settings": '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 0 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 0 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 0 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 0 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
 "search": '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
 "chevron-down": '<path d="m6 9 6 6 6-6"/>',
 "chevron-right": '<path d="m9 18 6-6-6-6"/>',
 "chevron-left": '<path d="m15 18-6-6 6-6"/>',
 "plus": '<path d="M12 5v14M5 12h14"/>',
 "more": '<circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.4" fill="currentColor" stroke="none"/>',
 "bell": '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
 "globe": '<circle cx="12" cy="12" r="9.5"/><path d="M2.5 12h19"/><path d="M12 2.5a15 15 0 0 1 4 9.5 15 15 0 0 1-4 9.5 15 15 0 0 1-4-9.5 15 15 0 0 1 4-9.5Z"/>',
 "refresh": '<path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 3v5h-5"/>',
 "filter": '<path d="M22 3H2l8 9.5V19l4 2v-8.5L22 3Z"/>',
 "arrow": '<path d="M7 17 17 7"/><path d="M8 7h9v9"/>',
 "clock": '<circle cx="12" cy="12" r="9.5"/><path d="M12 7v5.2l3.2 1.9"/>',
 "download": '<path d="M12 3v12"/><path d="m7 11 5 5 5-5"/><path d="M4 21h16"/>',
 "briefcase": '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M3 12h18"/>',
 "megaphone": '<path d="m3 11 15-6v14L3 13z"/><path d="M7 12.5V19a2 2 0 0 0 4 0v-5"/>',
 "message": '<path d="M21 15a2 2 0 0 1-2 2H8l-4 4V5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2z"/>',
 "panel": '<rect x="3" y="4.5" width="18" height="15" rx="3.2"/><path d="M9.2 9v6"/>',
 "check-sm": '<path d="m5 12 4 4L19 6"/>',
}

LANG = "pt"
EN = {"Visão geral": "Overview", "Caixa de entrada": "Inbox", "Tarefas": "Tasks", "Projetos": "Projects",
      "Calendário": "Calendar", "Equipe": "Team", "Contratação": "Hiring", "Relatórios": "Reports",
      "Financeiro": "Finance", "OKR": "OKRs", "Pulse": "Pulse", "Gestão": "Operations",
      "Notificações": "Notifications", "Comunicados": "Announcements", "Feedback": "Feedback",
      "Configurações": "Settings", "Idioma": "Language", "Administrador": "Administrator",
      "Buscar": "Search"}

def tr(s):
    return EN.get(s, s) if LANG == "en" else s

NAV_FLAT = [("grid", "Visão geral", None), ("inbox", "Caixa de entrada", "12"), ("check", "Tarefas", None),
            ("folder", "Projetos", None), ("calendar", "Calendário", None), ("users", "Equipe", None),
            ("userplus", "Contratação", None), ("chart", "Relatórios", None), ("wallet", "Financeiro", None),
            ("target", "OKR", None), ("activity", "Pulse", None), ("briefcase", "Gestão", None),
            ("bell", "Notificações", "3"), ("megaphone", "Comunicados", None), ("message", "Feedback", None)]

SIDEBAR_SUB = {}
SIDEBAR_GLOW = False

def sidebar(active):
    out = [f'''<aside class="sidebar">
  <div class="sb-head">
    <div class="brand">
      <div class="brand-mark"><img src="logo.png" alt="MonitorBoard"></div>
    </div>
    <button class="icon-btn toggle-icon" id="sbToggle" aria-label="Recolher menu" aria-expanded="true">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
        <rect x="3" y="4.4" width="18" height="15.2" rx="4.6"/>
        <rect class="panel" x="7.2" y="7.8" width="3.6" height="8.4" rx="1.8" fill="currentColor" stroke="none"/>
      </svg>
    </button>
  </div>
  <div class="searchbox">{ic("search", 16)}<span>{tr("Buscar")}</span><span class="kbd">⌘K</span></div>
  <nav class="nav">''']
    for icon, name, count in NAV_FLAT:
        cls = "nav-item active" if name == active else "nav-item"
        cnt = f'<span class="count">{count}</span>' if count else ""
        out.append(f'<a class="{cls}">{ic(icon)}<span class="lbl">{tr(name)}</span>{cnt}</a>')
        for sub in SIDEBAR_SUB.get(name, []):
            out.append(f'<a class="subnav-item">{tr(sub)}</a>')
    out.append(f'''  </nav>
  <div class="sb-foot">{{glow}}
    <a class="nav-item">{ic("settings")}{tr("Configurações")}</a>
    <div class="org">
      <div class="ava">MC</div>
      <div class="otext"><div class="oname">Inserth</div><div class="orole">{tr("Administrador")}</div></div>
      <div class="bell">{ic("bell", 16)}</div>
    </div>
  </div>
</aside>''')
    return "\n".join(out).replace("{glow}", '<div class="sb-glow"></div>' if SIDEBAR_GLOW else "")

MENU_JS = """<script>
(function(){var b=document.getElementById('mb-more'),m=document.getElementById('mb-menu');if(!b||!m)return;
b.addEventListener('click',function(e){e.stopPropagation();m.classList.toggle('open')});
document.addEventListener('click',function(){m.classList.remove('open')});})();
</script>"""

WIN_SVG = {
 "min": '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 6h8" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
 "max": '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><rect x="2.3" y="2.3" width="7.4" height="7.4" rx="1.6" stroke="currentColor" stroke-width="1.4" fill="none"/></svg>',
 "close": '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.7 2.7l6.6 6.6M9.3 2.7l-6.6 6.6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
}

def window_controls():
    """Janela sem title bar nativa: minimizar, maximizar e fechar desenhados por nós."""
    return ('<div class="winctl">'
            f'<button aria-label="Minimizar">{WIN_SVG["min"]}</button>'
            f'<button aria-label="Maximizar">{WIN_SVG["max"]}</button>'
            f'<button class="close" aria-label="Fechar">{WIN_SVG["close"]}</button>'
            '</div>')

def titlebar():
    """Faixa escura de title bar (34px) acima da sidebar e do conteúdo, com os controles da janela."""
    return f'<div class="titlebar" data-tauri-drag-region>{window_controls()}</div>'

def topbar(title, meta, right="", filtros=""):
    """Faixa do cabeçalho: título e ações na mesma linha, filtros na linha de baixo.

    A referência (Shopify) não tem filete separando as duas linhas nem botão na
    fileira de filtros: o ⋯, o secundário e o primário ficam alinhados à direita
    do título, e a linha de baixo é só pílula de filtro.
    """
    linha_filtros = f'  <div class="tb-row tb-filtros">{filtros}</div>\n' if filtros else ""
    return f'''<header class="topbar">
  <div class="tb-row">
    <div class="tb-line"><span class="tb-icon">{ic("grid", 18)}</span><span class="tb-title">{title}</span><span class="tb-meta">{meta}</span></div>
    <div class="tb-right">{right}</div>
  </div>
{linha_filtros}</header>'''


def separar_filtros(body):
    """Tira a fileira de filtros do corpo e a divide em pílulas e ações.

    Todo corpo de tela começa com `<div class="filters">`; o `<div class="spacer">`
    marca onde acabam os filtros e começam os botões. As pílulas sobem para a
    faixa do cabeçalho e os botões para a linha do título, que é o desenho da
    referência. Sem a fileira, o corpo volta inteiro.
    """
    marca = '<div class="filters">'
    if not body.startswith(marca):
        return "", "", body
    i, profundidade = len(marca), 1
    while profundidade:
        abre = body.find("<div", i)
        fecha = body.find("</div>", i)
        if fecha < 0:
            return "", "", body
        if 0 <= abre < fecha:
            profundidade += 1
            i = abre + 4
        else:
            profundidade -= 1
            i = fecha + 6
    dentro, resto = body[len(marca):i - 6], body[i:]
    filtros, _, acoes = dentro.partition('<div class="spacer"></div>')
    return filtros.strip(), acoes.strip(), resto

MORE_SVG = ('<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">'
            '<circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg>')

def more_menu(items, label="Mais opções"):
    """Botão de mais opções com as ações secundárias da tela (padrão da referência)."""
    rows = "".join(f'<button>{ic(i)}{t}</button>' for i, t in items)
    return (f'<div class="menuwrap"><button class="iconbtn" id="mb-more" aria-haspopup="true" aria-label="{label}">'
            f'{MORE_SVG}</button><div class="menu" id="mb-menu">{rows}</div></div>')

def page(fname, title, active, meta, right, body, theme="", overlay="", topbar_on=True):
    body = body + overlay
    # As ações que estavam na fileira de filtros sobem para a linha do título,
    # depois do ⋯: é o alinhamento da referência.
    filtros, acoes, body = separar_filtros(body) if topbar_on else ("", "", body)
    if acoes:
        right = (right + acoes) if right else acoes
    html = f'''<!doctype html>
<html lang="pt-BR" {f'data-theme="{theme}"' if theme else ''}>
<head><meta charset="utf-8"><title>{title} — MonitorBoard</title>
<style>{CSS}</style></head>
<body>
{titlebar()}
<div class="app">
{sidebar(active)}
<div class="frame"><div class="panel">
{topbar(title, meta, right, filtros) if topbar_on else ""}
<div class="content{" det" if not topbar_on else ""}">
{body}
</div>
{overlay}
</div></div>
</div>
{MENU_JS}
</body></html>'''
    (OUT / fname).write_text(html)
    print("wrote", fname, len(html))

# ── svg helpers ──────────────────────────────────────────────────────────────
def spark(vals, w=64, h=24, color="currentColor"):
    """Sparkline do cartão de KPI: mesma curva suave do grafico grande, nao polilinha."""
    mx, mn = max(vals), min(vals)
    rng = (mx - mn) or 1
    pad = 2.4
    pts = []
    for i, v in enumerate(vals):
        x = 1 + i * (w - 2) / (len(vals) - 1)
        y = h - pad - (v - mn) / rng * (h - pad * 2)
        pts.append((x, y))
    d = smooth(pts)
    return (f'<svg class="spark" width="{w}" height="{h}" viewBox="0 0 {w} {h}">'
            f'<path d="{d}" stroke="{color}" stroke-width="1.8" fill="none" stroke-linecap="round" '
            f'stroke-linejoin="round"/></svg>')

def smooth(pts):
    d = f"M{pts[0][0]:.1f} {pts[0][1]:.1f}"
    for i in range(1, len(pts)):
        x0, y0 = pts[i - 1]; x1, y1 = pts[i]
        cx = (x0 + x1) / 2
        d += f" C{cx:.1f} {y0:.1f} {cx:.1f} {y1:.1f} {x1:.1f} {y1:.1f}"
    return d

def linechart(series, labels, w=700, h=196, ymax=None, yticks=None, yfmt=lambda v: f"{v:,.0f}".replace(",", ".")):
    pl, pr, pt, pb = 40, 10, 10, 24
    iw, ih = w - pl - pr, h - pt - pb
    allv = [v for s in series for v in s["vals"]]
    top = ymax or max(allv) * 1.12
    n = len(labels)
    def X(i): return pl + i * iw / (n - 1)
    def Y(v): return pt + ih - (v / top) * ih
    ticks = yticks or [0, top / 4, top / 2, top * 3 / 4, top]
    g = []
    for t in ticks:
        y = Y(t)
        g.append(f'<line x1="{pl}" y1="{y:.1f}" x2="{w-pr}" y2="{y:.1f}" stroke="currentColor" stroke-width="1" stroke-dasharray="2 4" opacity=".22"/>')
        g.append(f'<text x="{pl-8}" y="{y+3.5:.1f}" text-anchor="end" font-size="10.5" fill="currentColor" opacity=".45">{yfmt(t)}</text>')
    for i, l in enumerate(labels):
        g.append(f'<text x="{X(i):.1f}" y="{h-6}" text-anchor="middle" font-size="10.5" fill="currentColor" opacity=".45">{l}</text>')
    paths = []
    for s in series:
        pts = [(X(i), Y(v)) for i, v in enumerate(s["vals"])]
        dash = ' stroke-dasharray="4 3"' if s.get("dash") else ""
        paths.append(f'<path d="{smooth(pts)}" stroke="{s["color"]}" stroke-width="{s.get("w",2)}" fill="none" stroke-linecap="round"{dash}/>')
        if s.get("dots"):
            for x, y in pts:
                paths.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="2.6" fill="var(--surface)" stroke="{s["color"]}" stroke-width="1.9"/>')
    return f'<svg width="100%" height="{h}" viewBox="0 0 {w} {h}" preserveAspectRatio="none" style="color:var(--text)">{"".join(g)}{"".join(paths)}</svg>'

def donut(parts, total, label):
    r, sw = 54, 14
    c = 2 * math.pi * r
    acc = 0.0
    segs = []
    for p in parts:
        frac = p["v"] / total
        segs.append(f'<circle cx="66" cy="66" r="{r}" fill="none" stroke="{p["c"]}" stroke-width="{sw}" '
                    f'stroke-dasharray="{frac*c-2:.1f} {c-frac*c+2:.1f}" stroke-dashoffset="{-acc*c:.1f}" '
                    f'transform="rotate(-90 66 66)" stroke-linecap="butt"/>')
        acc += frac
    return f'''<div class="donut"><svg width="132" height="132" viewBox="0 0 132 132">{''.join(segs)}</svg>
<div class="ctr"><b>{total}</b><span>{label}</span></div></div>'''

def ava(name):
    ini = "".join(p[0] for p in name.split()[:2]).upper()
    return f'<div class="ava">{ini}</div>'

# ══ 1. VISÃO GERAL ═══════════════════════════════════════════════════════════
kpis = [
    ("Tarefas abertas", "148", "▲ 12 vs. semana passada", [6, 8, 7, 9, 8, 11, 10, 12], ""),
    ("Concluídas na semana", "62", "▲ 14% vs. semana passada", [3, 5, 4, 7, 6, 9, 8, 10], ""),
    ("Projetos ativos", "12", "3 entram em revisão esta semana", [4, 4, 5, 5, 5, 6, 6, 6], "mute"),
    ("Horas registradas", "1.284 h", "de 1.400 h planejadas", [8, 7, 9, 8, 10, 9, 11, 12], "mute"),
]
kpi_html = "".join(f'''<div class="card kpi">
  <div class="label">{l}</div><div class="value">{v}</div>
  {spark(s, color="currentColor") if not cls else spark(s, color="currentColor").replace('class="spark"','class="spark mute"')}
</div>''' for l, v, d, s, cls in kpis)

chart_series = [
    {"vals": [5, 8, 7, 11, 9, 6, 16], "color": "var(--accent)", "w": 2.2, "dots": True},
    {"vals": [4, 6, 6, 8, 7, 5, 11], "color": "#a1a1aa", "w": 1.8, "dash": True},
]
chart = linechart(chart_series, ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"], ymax=20,
                  yticks=[0, 5, 10, 15, 20])

resumo = [("Tarefas criadas", "74"), ("Concluídas", "62"), ("Reabertas", "3"),
          ("Atrasadas", "9"), ("Horas registradas", "1.284 h"), ("Reuniões", "6")]
resumo_html = "".join(f'<div class="rl"><span class="k">{k}</span><span class="v">{v}</span></div>' for k, v in resumo)
resumo_html += '<div class="rl total"><span class="k">Em aberto</span><span class="v">148</span></div>'

projetos = [("Redesign do app", 82, "24 de 29 tarefas"), ("API em Rust", 46, "11 de 24 tarefas"),
            ("Onboarding", 91, "20 de 22 tarefas"), ("Financeiro 2.0", 34, "7 de 21 tarefas")]
projetos_html = "".join(f'''<div class="pitem"><div class="ptop"><span class="pname">{n}</span><span class="pmeta">{p}%</span></div>
<div class="bar"><i style="width:{p}%"></i></div><div class="ptop" style="margin-top:5px;margin-bottom:0"><span class="pmeta">{m}</span></div></div>'''
 for n, p, m in projetos)

prazos = [("28", "DEZ", "Entrega do redesign", "Redesign do app · Ana Ribeiro"),
          ("30", "DEZ", "Revisão de arquitetura", "API em Rust · Diego Prado"),
          ("02", "JAN", "Fechamento financeiro", "Financeiro 2.0 · Carla Nunes"),
          ("05", "JAN", "Kickoff do trimestre", "OKR · Rafael Lima")]
prazos_html = "".join(f'''<div class="ditem"><div class="dchip"><span>{m}</span><b>{d}</b></div>
<div class="dtext"><div class="dtitle">{t}</div><div class="dsub">{s}</div></div></div>''' for d, m, t, s in prazos)

equipe = [("Ana Ribeiro", "Design", "ativo"), ("Bruno Salles", "Engenharia", "ativo"),
          ("Carla Nunes", "Financeiro", "ausente"), ("Diego Prado", "Engenharia", "ativo"),
          ("Marina Alves", "Produto", "ativo")]
equipe_html = "".join(f'''<div class="titem">{ava(n)}<div class="tname">{n}<div class="trole">{r}</div></div>
<div class="st"><i class="{'away' if s=='ausente' else ''}"></i>{'ausente' if s=='ausente' else 'online'}</div></div>''' for n, r, s in equipe)

tarefas = [("Revisar tokens do ui-kit", "Redesign do app", "Ana Ribeiro", "28 dez", "doing", "Em andamento", False),
           ("Migrar auth para Rust", "API em Rust", "Diego Prado", "30 dez", "doing", "Em andamento", False),
           ("Fechar folha de dezembro", "Financeiro 2.0", "Carla Nunes", "29 dez", "late", "Atrasada", False),
           ("Escrever ADR do monorepo", "API em Rust", "Rafael Lima", "27 dez", "done", "Concluída", True),
           ("Testar i18n em espanhol", "Redesign do app", "Marina Alves", "02 jan", "todo", "A fazer", False)]
tarefas_html = "".join(f'''<tr>
<td><div class="tmain"><div class="tick {'done' if done else ''}">{'<svg width="10" height="10" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 4 4L19 6"/></svg>' if done else ''}</div>
<span class="tname2 {'done' if done else ''}">{t}</span></div></td>
<td><span class="tag">{p}</span></td>
<td class="nw"><div class="who">{ava(w)}<span>{w}</span></div></td>
<td class="muted nw">{due}</td>
<td><span class="pill {cls}"><i></i>{label}</span></td>
<td style="width:36px;text-align:right;color:var(--text-3)">{ic("more",16)}</td></tr>''' for t, p, w, due, cls, label, done in tarefas)

carga = [("Ana Ribeiro", 88, "9 tarefas"), ("Diego Prado", 72, "7 tarefas"),
         ("Marina Alves", 54, "5 tarefas"), ("Bruno Salles", 31, "3 tarefas")]
carga_html = "".join(f'''<div class="pitem"><div class="ptop"><span class="pname">{n}</span><span class="pmeta">{p}%</span></div>
<div class="bar"><i class="{'mute' if p<50 else ''}" style="width:{p}%"></i></div>
<div class="ptop" style="margin-top:5px;margin-bottom:0"><span class="pmeta">{m}</span></div></div>''' for n, p, m in carga)

body1 = f'''<div class="filters">
  <button class="chip">{ic("calendar")}Dez 21 – 27, 2026{ic("chevron-down",14)}</button>
  <button class="chip">{ic("users")}Toda a empresa{ic("chevron-down",14)}</button>
  <button class="chip">{ic("filter")}Filtros</button>
  <div class="spacer"></div>
  <button class="btn">{ic("refresh")}Atualizar</button>
  <button class="btn primary">{ic("plus")}Nova tarefa</button>
</div>
<div class="row k4">{kpi_html}</div>
<div class="row split">
  <div class="card">
    <div class="card-head"><div class="card-title">Tarefas concluídas ao longo do tempo</div><a class="card-link">Ver relatório</a></div>
    <div class="chart"><div class="big">62</div><div class="bigsub">esta semana · média de 8,9 por dia</div>{chart}</div>
    <div class="legend"><span><i style="background:var(--accent)"></i>Esta semana</span><span><i class="mute"></i>Semana passada</span></div>
  </div>
  <div class="card">
    <div class="card-head"><div class="card-title">Resumo da semana</div></div>
    <div class="rows">{resumo_html}</div>
  </div>
</div>
<div class="row k3">
  <div class="card"><div class="card-head"><div class="card-title">Tarefas por projeto</div><a class="card-link">Ver todos</a></div><div class="plist">{projetos_html}</div></div>
  <div class="card"><div class="card-head"><div class="card-title">Próximos prazos</div></div><div class="dlist">{prazos_html}</div></div>
  <div class="card"><div class="card-head"><div class="card-title">Equipe</div><span class="card-sub">5 de 8 online</span></div><div class="tlist">{equipe_html}</div></div>
</div>
<div class="row split3">
  <div class="card flush">
    <div class="card-head" style="padding:14px 16px 0;margin-bottom:10px"><div class="card-title">Tarefas recentes</div><a class="card-link">Ver todas</a></div>
    <table><thead><tr><th>Tarefa</th><th>Projeto</th><th>Responsável</th><th>Prazo</th><th>Status</th><th></th></tr></thead>
    <tbody>{tarefas_html}</tbody></table>
  </div>
  <div class="card"><div class="card-head"><div class="card-title">Carga da equipe</div><span class="card-sub">esta semana</span></div><div class="plist">{carga_html}</div></div>
</div>'''

page("overview.html", "Visão geral", "Visão geral",
     "Atualizado hoje às 07:55 · dados de demonstração",
     more_menu([("download", "Exportar CSV"), ("clock", "Histórico"), ("refresh", "Atualizar automaticamente")]),
     body1)

# ══ 2. RELATÓRIOS ════════════════════════════════════════════════════════════
kpis2 = [("Concluídas no mês", "214", "▲ 18% vs. novembro", [12, 15, 14, 18, 17, 21, 19, 24], ""),
         ("Tempo médio de ciclo", "2,4 d", "▼ 0,6 d vs. novembro", [8, 7, 7, 6, 6, 5, 5, 4], "mute"),
         ("Projetos no prazo", "9 de 12", "3 com risco", [6, 6, 7, 7, 8, 8, 9, 9], "mute"),
         ("Horas registradas", "1.284 h", "de 1.400 h planejadas", [8, 7, 9, 8, 10, 9, 11, 12], "mute")]
tip = ('<div class="ktip"><div class="ktip-t">Concluídas no mês</div>'
       '<div class="ktip-b">Tarefas que passaram para concluída desde o dia 1º, de qualquer pessoa do time.</div>'
       '<div class="ktip-f">Fonte: Tarefas · atualiza a cada hora</div></div>')
kpi2_html = "".join(f'''<div class="card kpi"><div class="label">{l}</div>{tip if i == 0 else ""}<div class="value">{v}</div>
{spark(s).replace('class="spark"','class="spark mute"') if cls else spark(s)}</div>''' for i, (l, v, d, s, cls) in enumerate(kpis2))

weeks = ["S1", "S2", "S3", "S4", "S5", "S6", "S7", "S8", "S9", "S10", "S11", "S12"]
chart2 = linechart([
    {"vals": [38, 42, 39, 51, 47, 55, 52, 61, 58, 66, 62, 71], "color": "var(--accent)", "w": 2.2},
    {"vals": [31, 35, 36, 40, 38, 44, 43, 47, 45, 52, 50, 54], "color": "#a1a1aa", "w": 1.8, "dash": True},
], weeks, w=760, h=252, ymax=80, yticks=[0, 20, 40, 60, 80])

areas = [("Produto", "68", 100), ("Engenharia", "54", 79), ("Design", "41", 60),
         ("Marketing", "29", 43), ("Financeiro", "22", 32)]
areas_html = "".join(f'<div class="rl"><span class="k">{k}</span><span class="v">{v}</span></div>' for k, v, _ in areas)
areas_html += '<div class="rl total"><span class="k">Total</span><span class="v">214</span></div>'

status_parts = [{"v": 62, "c": "var(--accent)", "k": "Concluídas"},
                {"v": 32, "c": "#3f3f46", "k": "Em andamento"},
                {"v": 58, "c": "#a1a1aa", "k": "A fazer"},
                {"v": 9, "c": "#d4d4d8", "k": "Atrasadas"}]
donut_html = donut(status_parts, 161, "tarefas")
dlegend = "".join(f'<div class="li"><i style="background:{p["c"]}"></i>{p["k"]}<span class="v">{p["v"]}</span></div>' for p in status_parts)

proj_rows = [("Redesign do app", "Ana Ribeiro", 82, "28 dez", "done", "No prazo"),
             ("API em Rust", "Diego Prado", 46, "30 dez", "risk", "Em risco"),
             ("Onboarding", "Marina Alves", 91, "22 dez", "done", "No prazo"),
             ("Financeiro 2.0", "Carla Nunes", 34, "15 jan", "late", "Atrasado"),
             ("Contratação", "Rafael Lima", 58, "20 jan", "doing", "Em andamento"),
             ("Pulse", "Bruno Salles", 71, "10 jan", "done", "No prazo")]
proj_rows_html = "".join(f'''<tr><td><div class="tname2">{n}</div></td>
<td><div class="who">{ava(o)}<span>{o}</span></div></td>
<td style="width:180px"><div class="bar"><i style="width:{p}%"></i></div><div class="pmeta" style="margin-top:4px">{p}%</div></td>
<td class="muted">{d}</td><td><span class="pill {cls}"><i></i>{lab}</span></td></tr>''' for n, o, p, d, cls, lab in proj_rows)

body2 = f'''<div class="filters">
  <button class="chip">{ic("calendar")}Últimos 90 dias{ic("chevron-down",14)}</button>
  <button class="chip">{ic("users")}Toda a empresa{ic("chevron-down",14)}</button>
  <button class="chip">{ic("folder")}Todos os projetos{ic("chevron-down",14)}</button>
  <div class="spacer"></div>
  <button class="btn">{ic("refresh")}Atualizar</button>
</div>

<div class="row k4">{kpi2_html}</div>
<div class="row split">
  <div class="card">
    <div class="card-head"><div class="card-title">Tarefas concluídas por semana</div><span class="card-sub">últimas 12 semanas</span><a class="card-link">Comparar</a></div>
    <div class="chart"><div class="big">214</div><div class="bigsub">no trimestre · melhor semana: 71 (S12)</div>{chart2}</div>
    <div class="legend"><span><i style="background:var(--accent)"></i>Concluídas</span><span><i class="mute"></i>Semana anterior</span></div>
  </div>
  <div class="card"><div class="card-head"><div class="card-title">Concluídas por área</div></div><div class="rows">{areas_html}</div>
    <div style="border-top:1px solid var(--border);margin-top:12px;padding-top:12px">
      <div class="donutwrap">{donut_html}<div class="dlegend">{dlegend}</div></div>
    </div>
  </div>
</div>
<div class="card flush">
  <div class="card-head" style="padding:14px 16px 0;margin-bottom:10px"><div class="card-title">Projetos</div><span class="card-sub">progresso e prazo</span><a class="card-link">Abrir quadro</a></div>
  <table><thead><tr><th>Projeto</th><th>Dono</th><th>Progresso</th><th>Prazo</th><th>Status</th></tr></thead><tbody>{proj_rows_html}</tbody></table>
</div>'''

page("reports.html", "Relatórios", "Relatórios",
     "Trimestre atual · out – dez 2026",
     more_menu([("download", "Exportar CSV"), ("clock", "Histórico"), ("refresh", "Atualizar automaticamente")]),
     body2)

# ══ 3. CALENDÁRIO ════════════════════════════════════════════════════════════
# Dezembro 2026: 1º de dezembro é terça-feira (semana começa no domingo)
import datetime
first = datetime.date(2026, 12, 1)
start = first - datetime.timedelta(days=(first.weekday() + 1) % 7)  # domingo antes
EVENTS = {
    1: [("Sprint planning", 0)], 2: [("Revisão de design", 1)], 3: [("1:1 com Ana", 0)],
    7: [("Fechamento semanal", 1)], 8: [("Demo do MonitorBoard", 0), ("Retro da sprint", 1)],
    9: [("Planejamento Q1", 0)],
    10: [("Revisão de arquitetura", 0), ("Entrevista — backend", 1), ("Daily", 1)],
    11: [("Pulse de equipe", 1)],
    14: [("Fechamento semanal", 1)],
    15: [("Revisão de contrato", 1)],
    16: [("Demo de dezembro", 0), ("Retro da sprint", 1)],
    17: [("Alinhamento com financeiro", 1)],
    18: [("Último dia útil antes do recesso", 0)],
    21: [("Recesso de fim de ano", 1)],
    22: [("Recesso de fim de ano", 1)], 23: [("Recesso de fim de ano", 1)],
    24: [("Recesso de fim de ano", 1)], 25: [("Feriado", 1)],
    28: [("Entrega do redesign", 0), ("Revisão final", 1), ("Publicação da v1", 1)],
    29: [("Fechamento financeiro", 0)],
    30: [("Revisão de arquitetura", 0), ("Kickoff do trimestre", 1)],
    31: [("Recesso de fim de ano", 1)],
}
cells = []
d = start
for i in range(35):
    out = d.month != 12
    cls = "cell out" if out else "cell"
    if d == datetime.date(2026, 12, 27):
        cls += " today"
    evs = [] if out else EVENTS.get(d.day, [])
    inner = f'<div class="dnum">{d.day}</div>'
    for t, k in evs[:2]:
        inner += f'<div class="ev{" n" if k else ""}">{t}</div>'
    if len(evs) > 2:
        inner += f'<div class="more">+{len(evs)-2} mais</div>'
    cells.append(f'<div class="{cls}">{inner}</div>')
    d += datetime.timedelta(days=1)
cal_grid = "".join(cells)

body3 = f'''<div class="toolbar">
  <button class="btn">Hoje</button>
  <div style="display:flex;gap:2px"><button class="btn icon">{ic("chevron-left")}</button><button class="btn icon">{ic("chevron-right")}</button></div>
  <div style="font-size:14px;font-weight:600;margin-left:4px">Dezembro 2026</div>
  <div class="spacer"></div>
  <div class="seg"><button class="on">Mês</button><button>Semana</button><button>Agenda</button></div>
  <button class="btn">{ic("filter")}Filtrar</button>
  <button class="btn primary">{ic("plus")}Novo evento</button>
</div>
<div class="cal">
  <div class="calhead"><div>dom</div><div>seg</div><div>ter</div><div>qua</div><div>qui</div><div>sex</div><div>sáb</div></div>
  <div class="calgrid">{cal_grid}</div>
</div>
<div class="row k3">
  <div class="card"><div class="card-head"><div class="card-title">Hoje · 27 de dezembro</div><span class="card-sub">3 eventos</span></div>
    <div class="dlist">
      <div class="ditem"><div class="dchip"><span>09</span><b>00</b></div><div class="dtext"><div class="dtitle">Revisão do redesign</div><div class="dsub">09:00 – 10:00 · Ana, Marina</div></div></div>
      <div class="ditem"><div class="dchip"><span>14</span><b>30</b></div><div class="dtext"><div class="dtitle">Sincronização de arquitetura</div><div class="dsub">14:30 – 15:00 · Diego</div></div></div>
      <div class="ditem"><div class="dchip"><span>17</span><b>00</b></div><div class="dtext"><div class="dtitle">Fechamento da semana</div><div class="dsub">17:00 – 17:30 · empresa toda</div></div></div>
    </div>
  </div>
  <div class="card"><div class="card-head"><div class="card-title">Ocupação da equipe</div><span class="card-sub">dezembro</span></div>
    <div class="plist">
      <div class="pitem"><div class="ptop"><span class="pname">Reuniões</span><span class="pmeta">42 h</span></div><div class="bar"><i style="width:62%"></i></div></div>
      <div class="pitem"><div class="ptop"><span class="pname">Foco</span><span class="pmeta">118 h</span></div><div class="bar"><i class="mute" style="width:88%"></i></div></div>
      <div class="pitem"><div class="ptop"><span class="pname">Livre</span><span class="pmeta">36 h</span></div><div class="bar"><i class="mute" style="width:26%"></i></div></div>
    </div>
  </div>
  <div class="card"><div class="card-head"><div class="card-title">Prazos do mês</div></div>
    <div class="tlist">
      <div class="titem"><div class="ava">28</div><div class="tname">Entrega do redesign<div class="trole">Redesign do app</div></div><div class="st">em 1 dia</div></div>
      <div class="titem"><div class="ava">30</div><div class="tname">Revisão de arquitetura<div class="trole">API em Rust</div></div><div class="st">em 3 dias</div></div>
      <div class="titem"><div class="ava">29</div><div class="tname">Fechamento financeiro<div class="trole">Financeiro 2.0</div></div><div class="st">em 2 dias</div></div>
    </div>
  </div>
</div>'''

page("calendar.html", "Calendário", "Calendário",
     "Dezembro 2026 · 42 eventos na empresa",
     more_menu([("globe", "Fuso: America/Sao_Paulo"), ("download", "Exportar agenda")]),
     body3)

# ══ 4. TAREFAS ═══════════════════════════════════════════════════════════════
kpis3 = [("A fazer", "58", "12 sem responsável", [6, 7, 6, 8, 7, 7, 8, 8], "mute"),
         ("Em andamento", "32", "4 acima do limite", [3, 4, 4, 5, 5, 4, 5, 5], "mute"),
         ("Em revisão", "18", "média de 1,2 dia na fila", [1, 2, 2, 3, 2, 3, 3, 3], "mute"),
         ("Concluídas na semana", "62", "▲ 14% vs. semana passada", [3, 5, 4, 7, 6, 9, 8, 10], "")]
kpi3_html = "".join(f'''<div class="card kpi"><div class="label">{l}</div><div class="value">{v}</div>
{spark(s).replace('class="spark"','class="spark mute"') if cls else spark(s)}</div>''' for l, v, d, s, cls in kpis3)

rows3 = [("Revisar tokens do ui-kit", "Redesign do app", "Ana Ribeiro", "28 dez", "doing", "Em andamento", False, "Alta"),
         ("Migrar módulo de auth para Rust", "API em Rust", "Diego Prado", "30 dez", "doing", "Em andamento", False, "Alta"),
         ("Fechar folha de dezembro", "Financeiro 2.0", "Carla Nunes", "29 dez", "late", "Atrasada", False, "Alta"),
         ("Escrever ADR do monorepo", "API em Rust", "Rafael Lima", "27 dez", "done", "Concluída", True, "Média"),
         ("Traduzir telas para espanhol", "Redesign do app", "Marina Alves", "02 jan", "todo", "A fazer", False, "Média"),
         ("Configurar CI do monorepo", "API em Rust", "Bruno Salles", "28 dez", "done", "Concluída", True, "Alta"),
         ("Revisar contraste do tema escuro", "Redesign do app", "Ana Ribeiro", "29 dez", "todo", "A fazer", False, "Baixa"),
         ("Documentar endpoints de relatório", "API em Rust", "Diego Prado", "03 jan", "todo", "A fazer", False, "Baixa"),
         ("Testar exportação em CSV", "Financeiro 2.0", "Carla Nunes", "30 dez", "doing", "Em andamento", False, "Média"),
         ("Onboarding: roteiro da semana 1", "Onboarding", "Marina Alves", "22 dez", "done", "Concluída", True, "Média")]
rows3_html = "".join(f'''<tr>
<td><div class="tmain"><div class="tick {'done' if done else ''}">{'<svg width="10" height="10" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 4 4L19 6"/></svg>' if done else ''}</div>
<span class="tname2 {'done' if done else ''}">{t}</span></div></td>
<td><span class="tag">{p}</span></td>
<td class="nw"><div class="who">{ava(w)}<span>{w}</span></div></td>
<td class="muted nw">{due}</td>
<td><span class="pill {cls}"><i></i>{label}</span></td>
<td class="muted nw">{prio}</td></tr>'''
 for t, p, w, due, cls, label, done, prio in rows3)

body4 = f'''<div class="toolbar">
  <div class="seg"><button class="on">Todas</button><button>Minhas</button><button>Atrasadas</button><button>Sem prazo</button></div>
  <div class="field">{ic("search")}<span>Buscar tarefa, projeto ou pessoa</span></div>
  <div class="spacer"></div>
  <button class="btn">{ic("filter")}Filtros</button>
  <button class="btn primary">{ic("plus")}Nova tarefa</button>
</div>
<div class="row k4">{kpi3_html}</div>
<div class="row split3">
  <div class="card flush">
    <table class="compact"><thead><tr><th>Tarefa</th><th>Projeto</th><th>Responsável</th><th>Prazo</th><th>Status</th><th>Prioridade</th></tr></thead>
    <tbody>{rows3_html}</tbody></table>
    <div class="foot"><span>Mostrando 10 de 148 tarefas</span><span class="spacer"></span><button class="btn">Anterior</button><button class="btn">Próxima</button></div>
  </div>
  <div class="card"><div class="card-head"><div class="card-title">Por projeto</div></div>
    <div class="plist">{projetos_html}</div>
    <div style="border-top:1px solid var(--border);margin-top:14px;padding-top:12px">
      <div class="card-head" style="margin-bottom:10px"><div class="card-title" style="font-size:12.5px">Atrasadas por pessoa</div></div>
      <div class="tlist">
        <div class="titem">{ava("Carla Nunes")}<div class="tname">Carla Nunes</div><div class="st">4</div></div>
        <div class="titem">{ava("Diego Prado")}<div class="tname">Diego Prado</div><div class="st">3</div></div>
        <div class="titem">{ava("Ana Ribeiro")}<div class="tname">Ana Ribeiro</div><div class="st">2</div></div>
      </div>
    </div>
    <div style="border-top:1px solid var(--border);margin-top:14px;padding-top:6px">
      <div class="rl"><span class="k">Sem responsável</span><span class="v">12</span></div>
      <div class="rl"><span class="k">Sem prazo definido</span><span class="v">7</span></div>
      <div class="rl"><span class="k">Concluídas hoje</span><span class="v">9</span></div>
    </div>
  </div>
</div>'''

page("tasks.html", "Tarefas", "Tarefas",
     "148 abertas · 62 concluídas esta semana",
     more_menu([("clock", "Atividade"), ("download", "Exportar tarefas")]),
     body4)

# ══ 5. VISÃO GERAL — TEMA ESCURO ═════════════════════════════════════════════
page("dark.html", "Visão geral", "Visão geral",
     "Atualizado hoje às 07:55 · tema escuro",
     more_menu([("download", "Exportar CSV"), ("clock", "Histórico"), ("refresh", "Atualizar automaticamente")]),
     body1, theme="dark")


# ══ 6. PRÉVIA DO MENU EM INGLÊS ═════════════════════════════════════════════
LANG = "en"
page("overview-en.html", "Overview", "Visão geral",
     "Updated today at 07:55 · sample data",
     more_menu([("download", "Export CSV"), ("clock", "History"), ("refresh", "Turn on auto-refresh")], label="More options"),
     body1)


LANG = "pt"


# ══ 7. MODAL — NOVA TAREFA ═══════════════════════════════════════════════════
def modal_nova_tarefa():
    return f'''<div class="overlay">
  <div class="modal" role="dialog" aria-modal="true" aria-labelledby="mt">
    <div class="modal-head">
      <div class="modal-title" id="mt">Nova tarefa</div>
      <button class="modal-x" aria-label="Fechar">{ic("x", 16)}</button>
    </div>
    <div class="modal-sub">Detalhes</div>
    <div class="mfield"><span class="mlabel">Tarefa</span><div class="minput focus">Revisar tokens do ui-kit</div></div>
    <div class="mfield"><span class="mlabel">Projeto</span><div class="mselect"><span>Redesign do app</span><span class="chev">{ic("chevron-down", 16)}</span></div></div>
    <div class="row2">
      <div class="mfield"><span class="mlabel">Responsável</span><div class="mselect"><span>Ana Ribeiro</span><span class="chev">{ic("chevron-down", 16)}</span></div></div>
      <div class="mfield"><span class="mlabel">Prazo</span><div class="minput">28 dez 2026</div></div>
    </div>
    <div class="row2">
      <div class="mfield"><span class="mlabel">Prioridade</span><div class="mselect"><span>Alta</span><span class="chev">{ic("chevron-down", 16)}</span></div></div>
      <div class="mfield"><span class="mlabel">Esforço</span><div class="mselect"><span>3 pontos</span><span class="chev">{ic("chevron-down", 16)}</span></div></div>
    </div>
    <div class="mfield"><span class="mlabel">Etiquetas</span><div class="tagfield"><span class="tg">redesign<i>×</i></span><span class="tg">ui-kit<i>×</i></span><span class="ph">Adicionar etiqueta</span></div></div>
    <div class="mfield"><span class="mlabel">Descrição</span><div class="minput area">Adicionar contexto, links e critérios de aceite</div></div>
    <div class="modal-foot"><button class="mbtn ghost">Cancelar</button><button class="mbtn primary">Salvar</button></div>
  </div>
</div>'''

page("modal.html", "Visão geral", "Visão geral", "Atualizado hoje às 07:55 · dados de demonstração",
     more_menu([("download", "Exportar CSV"), ("clock", "Histórico"), ("refresh", "Atualizar automaticamente")]),
     body1, overlay=modal_nova_tarefa())
page("modal-dark.html", "Visão geral", "Visão geral", "Atualizado hoje às 07:55 · tema escuro",
     more_menu([("download", "Exportar CSV"), ("clock", "Histórico"), ("refresh", "Atualizar automaticamente")]),
     body1, theme="dark", overlay=modal_nova_tarefa())


# ══ 8. DETALHE — PESSOA (Equipe) ════════════════════════════════════════════
SIDEBAR_SUB = {"Equipe": ["Membros", "Cargas"]}
SIDEBAR_GLOW = True

def ilustra_docs():
    return '''<svg width="112" height="92" viewBox="0 0 112 92" fill="none" aria-hidden="true">
  <rect x="16" y="6" width="52" height="66" rx="10" fill="#f4f4f4" stroke="#e4e4e4"/>
  <rect x="26" y="18" width="26" height="4" rx="2" fill="#dcdcdc"/>
  <rect x="26" y="28" width="18" height="4" rx="2" fill="#e8e8e8"/>
  <rect x="44" y="22" width="52" height="64" rx="10" fill="#fff" stroke="#e4e4e4"/>
  <rect x="54" y="34" width="22" height="4" rx="2" fill="#dcdcdc"/>
  <rect x="54" y="44" width="30" height="4" rx="2" fill="#ededed"/>
  <rect x="54" y="54" width="16" height="4" rx="2" fill="#ededed"/>
  <circle cx="80" cy="68" r="12" fill="#e8f5ee"/>
  <path d="m75 68 3.4 3.4L85 65" stroke="#1f9d55" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
</svg>'''

body_det = '''<div class="det-head">
  <button class="back-btn">%s</button>
  <div class="crumb">%s<span>Equipe</span></div>
  <div class="det-actions">
    <button class="btn ghost">Mais ações %s</button>
    <div class="pager"><button>%s</button><button>%s</button></div>
  </div>
</div>
<h1 class="det-title">Ana Ribeiro</h1>
<div class="det-grid">
  <div>
    <div class="stats">
      <div class="stat"><div class="k">Tarefas abertas</div><div class="v">9</div></div>
      <div class="stat"><div class="k">Concluídas no mês</div><div class="v">24</div></div>
      <div class="stat"><div class="k">Horas esta semana</div><div class="v">32h</div></div>
      <div class="stat"><div class="k">No time desde</div><div class="v">mar 2025</div></div>
      <div class="stat"><div class="k">Carga atual</div><div class="v">88%%</div></div>
    </div>
    <div class="sect-title">Projeto atual</div>
    <div class="card-soft" style="margin-bottom:22px">
      <div class="empty-row">
        <div style="flex:1">
          <div class="empty-txt">Redesign do app · 24 de 29 tarefas concluídas</div>
          <button class="btn ghost">Ver projeto %s</button>
        </div>
        %s
      </div>
    </div>
    <div class="sect-title">Linha do tempo</div>
    <div class="card-soft">
      <div class="comment">
        <div class="comment-top"><div class="ava" style="width:28px;height:28px">AR</div><span>Deixar um comentário…</span></div>
        <div class="comment-tools">
          %s%s%s%s
          <button class="post">Comentar</button>
        </div>
      </div>
      <div class="hint">Só você e o time veem este comentário</div>
      <div class="tl">
        <div class="tl-day">Hoje</div>
        <div class="tl-item"><span class="tl-dot"></span><span>Você moveu 3 tarefas para <b>Concluída</b></span><span class="tl-when">agora</span></div>
        <div class="tl-item"><span class="tl-dot"></span><span>Ana comentou em <b>Revisar tokens do ui-kit</b></span><span class="tl-when">12 min</span></div>
        <div class="tl-day">Ontem</div>
        <div class="tl-item"><span class="tl-dot"></span><span>Ana entrou no projeto <b>Redesign do app</b></span><span class="tl-when">18h</span></div>
      </div>
    </div>
  </div>
  <div>
    <div class="blk">
      <div class="blk-head"><div class="blk-title">Informações de contato</div><button class="pencil">%s</button></div>
      <div class="blk-body"><span style="color:#2b6cb0">ana.ribeiro@example.com</span> <span style="color:var(--text-3)">%s</span><br>Recebe avisos em português<br>Fuso: America/Sao_Paulo</div>
    </div>
    <div class="blk">
      <div class="blk-head"><div class="blk-title">Função</div><button class="pencil">%s</button></div>
      <div class="blk-body">Product Designer<br>Design</div>
    </div>
    <div class="blk">
      <div class="blk-head"><div class="blk-title">Tags</div></div>
      <span class="tags">%s Adicionar tags</span>
    </div>
    <div class="blk">
      <div class="blk-head"><div class="blk-title">Carga de trabalho</div><button class="pencil">%s</button></div>
      <div class="blk-body">88%% · 9 tarefas abertas</div>
    </div>
    <div class="blk">
      <div class="blk-head"><div class="blk-title">Notas</div><button class="pencil">%s</button></div>
      <div class="blk-body">Nenhuma</div>
    </div>
  </div>
</div>''' % (ic("chevron-left", 17), ic("users", 16), ic("chevron-down", 14), ic("chevron-up", 16), ic("chevron-down", 16),
             ic("chevron-right", 14), ilustra_docs(),
             ic("smile", 17), ic("at", 17), ic("hash", 17), ic("link", 17),
             ic("more", 16), ic("copy", 14), ic("pencil", 15), ic("plus", 14), ic("pencil", 15), ic("pencil", 15))

page("detalhe.html", "Equipe", "Equipe", "5 de 8 online", "", body_det, topbar_on=False)
SIDEBAR_SUB = {}
SIDEBAR_GLOW = False
