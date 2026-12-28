#!/usr/bin/env python3
"""Duas telas 1600x1000 para o portfolio: Kairos e Cadence.

Reaproveita o shell e o CSS do MonitorBoard (build.CSS). Dados de demonstração,
marcados na barra de título, e só fatos reais dos dois projetos.
"""
import build
from build import CSS, ic, spark, tr, MENU_JS

OUT = build.OUT


def sidebar(active, brand, nav, org_name, org_role):
    items = []
    for icon, name, count in nav:
        cls = "nav-item active" if name == active else "nav-item"
        cnt = f'<span class="count">{count}</span>' if count else ""
        items.append(f'<a class="{cls}">{ic(icon)}<span class="lbl">{name}</span>{cnt}</a>')
    return f'''<aside class="sidebar">
  <div class="sb-head">
    <div class="brand"><div class="brand-mark">{brand}</div></div>
    <button class="icon-btn toggle-icon" aria-label="Recolher menu" aria-expanded="true">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
        <rect x="3" y="4.4" width="18" height="15.2" rx="4.6"/>
        <rect class="panel" x="7.2" y="7.8" width="3.6" height="8.4" rx="1.8" fill="currentColor" stroke="none"/>
      </svg>
    </button>
  </div>
  <div class="searchbox">{ic("search", 16)}<span>Buscar</span><span class="kbd">⌘K</span></div>
  <nav class="nav">
{chr(10).join(items)}
  </nav>
  <div class="sb-foot">
    <a class="nav-item">{ic("settings")}Configurações</a>
    <div class="langrow">{ic("globe")}<span class="lbl">Idioma</span><span class="locale"><span class="on">PT</span><span>EN</span><span>ES</span></span></div>
    <div class="org">
      <div class="ava">{org_name[:2].upper()}</div>
      <div class="otext"><div class="oname">{org_name}</div><div class="orole">{org_role}</div></div>
      <div class="bell">{ic("bell", 16)}</div>
    </div>
  </div>
</aside>'''


def page(fname, title, brand, nav, active, meta, right, body, org_name, org_role):
    html = f'''<!doctype html>
<html lang="pt-BR">
<head><meta charset="utf-8"><title>{title}</title>
<style>{CSS}
html,body{{height:100%;overflow:hidden}}
.app{{height:1000px;min-height:0}}
.panel{{min-height:0}}
.content{{height:calc(1000px - 64px);box-sizing:border-box}}
</style></head>
<body>
<div class="app">
{sidebar(active, brand, nav, org_name, org_role)}
<div class="frame"><div class="panel">
<header class="topbar">
  <div class="tb-line"><span class="tb-icon">{ic("grid", 18)}</span><span class="tb-title">{title}</span><span class="tb-meta">{meta}</span></div>
  <div class="tb-right">{right}</div>
</header>
<div class="content">
{body}
</div>
</div></div>
</div>
{MENU_JS}
</body></html>'''
    (OUT / fname).write_text(html)
    print("wrote", fname, len(html))


def kpi(label, value, vals, mute=True):
    sp = spark(vals)
    if mute:
        sp = sp.replace('class="spark"', 'class="spark mute"')
    return f'<div class="card kpi"><div class="label">{label}</div><div class="value">{value}</div>{sp}</div>'


def pill(label, cls=""):
    return f'<span class="pill {cls}"><i></i>{label}</span>'


def rl(k, v):
    return f'<div class="rl"><span class="k">{k}</span><span class="v">{v}</span></div>'


# ── marcas ───────────────────────────────────────────────────────────────────
KAIROS_MARK = ('<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
               'stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'
               '<path d="M12 2.6 18.6 8 12 21.4 5.4 8Z"/><path d="M5.4 8h13.2M12 2.6 9 8l3 13.4 3-13.4-3-5.4Z"/></svg>')
CADENCE_MARK = ('<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
                'stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'
                '<path d="M3 12c0-3.6 2.9-6.5 6.5-6.5h5C18.1 5.5 21 8.4 21 12s-2.9 6.5-6.5 6.5h-5C5.9 18.5 3 15.6 3 12Z"/>'
                '<circle cx="8.2" cy="12" r="1.15" fill="currentColor" stroke="none"/>'
                '<path d="M12 10.4v3.2M15.6 11.2v1.6"/></svg>')

# ══ KAIROS ═══════════════════════════════════════════════════════════════════
k_nav = [("inbox", "Biblioteca", ""), ("filter", "Ofertas", ""), ("target", "Para modelar", ""),
         ("activity", "Funis em teste", ""), ("folder", "Subnichos", ""), ("chart", "Ads Manager", ""),
         ("megaphone", "Criar com IA", ""), ("globe", "Rede", "")]
k_active = "Ofertas"

k_kpis = "".join([
    kpi("Anúncios lidos", "30.412", [8, 11, 10, 14, 13, 17, 16, 19], False),
    kpi("Páginas", "1.208", [6, 7, 7, 9, 8, 10, 9, 11], False),
    kpi("Subnichos", "174", [3, 4, 4, 5, 5, 6, 6, 7]),
    kpi("Score médio", "64", [5, 6, 6, 5, 7, 6, 7, 6]),
])

offers = [
    ("metodo-express.example", "Emagrecimento", "kiwify", "12", 82, "há 4 min", "acc", "Nova"),
    ("rotina-magra.example", "Emagrecimento", "cakto", "9", 74, "há 12 min", "doing", "Vista"),
    ("renda-em-casa.example", "Renda extra", "kiwify", "21", 68, "há 26 min", "acc", "Nova"),
    ("planilha-pro.example", "Finanças", "próprio", "7", 61, "há 38 min", "doing", "Vista"),
    ("ingles-em-30.example", "Idiomas", "cakto", "15", 57, "há 51 min", "doing", "Vista"),
    ("mentoria-dev.example", "Carreira", "kiwify", "18", 49, "há 1 h", "late", "Revisar"),
    ("receita-de-bolo.example", "Culinária", "próprio", "6", 44, "há 1 h", "doing", "Vista"),
    ("treino-em-casa.example", "Fitness", "cakto", "11", 39, "há 2 h", "late", "Revisar"),
]
offer_rows = "".join(f'''<tr>
<td><strong>{p}</strong><div class="pmeta">{c}</div></td>
<td class="muted">{sub}</td>
<td style="width:170px"><div class="bar"><i class="{'mute' if s < 60 else ''}" style="width:{s}%"></i></div>
<div class="pmeta" style="margin-top:4px">{s}</div></td>
<td class="muted">{v}</td>
<td class="muted">{when}</td>
<td>{pill(lab, cls)}</td></tr>''' for p, sub, c, v, s, when, cls, lab in offers)

subs = [("Emagrecimento", "24"), ("Renda extra", "31"), ("Idiomas", "18"),
        ("Finanças", "22"), ("Carreira", "15"), ("Relacionamento", "12")]
subs_html = "".join(rl(n, c) for n, c in subs)

funnels = [("Funil 12 · VSL 4 min", "Coletando", "doing"),
           ("Funil 15 · quiz 6 etapas", "Pronto", "acc"),
           ("Funil 18 · VSL 2 min", "Descartado", "late")]
funnels_html = "".join(f'''<div class="pitem"><div class="ptop"><span class="pname">{n}</span>
{pill(s, c)}</div></div>''' for n, s, c in funnels)

k_body = f'''<div class="filters">
  <button class="chip">{ic("inbox")}Biblioteca de anúncios{ic("chevron-down", 14)}</button>
  <button class="chip">{ic("folder")}Subnicho: todos{ic("chevron-down", 14)}</button>
  <button class="chip">{ic("filter")}Score ≥ 30</button>
  <div class="spacer"></div>
  <button class="btn ghost">{ic("download")}Exportar CSV</button>
  <button class="btn primary">{ic("plus")}Nova varredura</button>
</div>
<div class="row k4">{k_kpis}</div>
<div class="row split" style="height:553px">
  <div class="card" style="min-height:0">
    <div class="card-head"><div class="card-title">Ofertas mineradas</div>
      <span class="card-sub">1.208 páginas · duas etapas por rodada</span></div>
    <table><thead><tr><th>Página</th><th>Subnicho</th><th>Score</th><th>Anúncios</th>
      <th>Última leitura</th><th>Estado</th></tr></thead><tbody>{offer_rows}</tbody></table>
  </div>
  <div class="card" style="min-height:0">
    <div class="card-head"><div class="card-title">Subnichos</div>
      <span class="card-sub">174 no banco</span></div>
    <div class="rows">{subs_html}</div>
    <div class="card-head" style="margin-top:16px"><div class="card-title">Funis em teste</div>
      <span class="card-sub">3 abertos</span></div>
    <div class="plist">{funnels_html}</div>
    <div class="card-head" style="margin-top:16px"><div class="card-title">Para modelar</div>
      <span class="card-sub">fila</span></div>
    <div class="rows">{rl("Funil 21 · página de vendas", "2 criativos")}{rl("Funil 24 · VSL 6 min", "1 criativo")}</div>
  </div>
</div>
<div class="row k3" style="height:168px">
  <div class="card">
    <div class="card-head"><div class="card-title">Rede</div><span class="card-sub">kairos-pixel</span></div>
    <div class="rows">{rl("Ofertas enviadas", "412")}{rl("Chaves ativas", "3")}{rl("Quota diária", "2.000")}</div>
  </div>
  <div class="card">
    <div class="card-head"><div class="card-title">Criar com IA</div><span class="card-sub">prompts guiados</span></div>
    <div class="rows">{rl("Funil", "pronto")}{rl("Criativos", "pronto")}{rl("Checkout", "rascunho")}</div>
  </div>
  <div class="card">
    <div class="card-head"><div class="card-title">Exportação</div><span class="card-sub">CSV</span></div>
    <div class="rows">{rl("Colunas", "6")}{rl("Linhas", "30.412")}{rl("Último arquivo", "22:12")}</div>
  </div>
</div>'''

page("portfolio-kairos.html", "Ofertas", KAIROS_MARK, k_nav, k_active,
     "Varredura de 27 dez, 22:14 · dados de demonstração",
     f'<button class="btn ghost">{ic("clock")}Histórico</button><button class="btn">{ic("refresh")}Atualizar</button>',
     k_body, "Kairos", "Local")

# ══ CADENCE ══════════════════════════════════════════════════════════════════
c_nav = [("grid", "Hoje", ""), ("panel", "Ilha", ""), ("calendar", "Agenda", ""),
         ("refresh", "Sync", ""), ("globe", "Integrações", ""), ("users", "Dispositivos", ""),
         ("target", "Segurança", "")]
c_active = "Hoje"

c_kpis = "".join([
    kpi("Sessões hoje", "6", [3, 4, 4, 5, 5, 6, 5, 6], False),
    kpi("Tempo focado", "3 h 40", [2, 3, 3, 4, 3, 4, 4, 4], False),
    kpi("Eventos sincronizados", "12", [4, 6, 5, 7, 8, 9, 11, 12]),
    kpi("Fontes conectadas", "3", [2, 2, 3, 3, 3, 3, 3, 3]),
])

agenda = [("08:30", "Foco profundo", "Bloco de 90 min · ilha em modo silencioso", True),
          ("10:00", "Revisão do backlog", "12 itens · sem reunião marcada", False),
          ("11:30", "Revisão de arquitetura", "ADR-0029 · E2EE e recuperação de chave", False),
          ("13:00", "Almoço", "notificações pausadas", False),
          ("14:00", "Sincronização", "Google Calendar · 12 eventos, última às 22:31", True),
          ("15:30", "Diagnóstico do backend", "services/diagnostics · rota de erros desligada", False),
          ("16:30", "Bloco de escrita", "60 min · ilha recolhida", True),
          ("18:00", "Fechamento do dia", "Resumo na ilha · 3 pendências", False)]
agenda_html = "".join(f'''<div class="tl-item"><div class="tl-dot"{' style="background:var(--accent)"' if acc else ''}></div>
<div><div>{n}</div><div class="ns">{s}</div></div><div class="tl-when">{t}</div></div>'''
                      for t, n, s, acc in agenda)

island = ('<svg width="100%" height="128" viewBox="0 0 320 128" fill="none" preserveAspectRatio="xMidYMid meet">'
          '<rect x="8" y="34" width="304" height="88" rx="12" fill="#f4f4f4" stroke="#e3e3e3"/>'
          '<rect x="22" y="48" width="48" height="7" rx="3.5" fill="#dedede"/>'
          '<rect x="22" y="61" width="32" height="6" rx="3" fill="#e6e6e6"/>'
          '<rect x="22" y="76" width="126" height="32" rx="8" fill="#eaeaea"/>'
          '<rect x="160" y="76" width="138" height="32" rx="8" fill="#eaeaea"/>'
          # ilha: corpo + duas pontas afiladas, fundida na borda de cima
          '<path d="M198 26h86c7.2 0 13 5.8 13 13s-5.8 13-13 13h-86c-7.2 0-13-5.8-13-13s5.8-13 13-13Z" fill="#0a0a0a"/>'
          '<path d="M188 31c-6 1.2-9 4-10.5 8 1.5 4 4.5 6.8 10.5 8Z" fill="#0a0a0a"/>'
          '<path d="M295 31c6 1.2 9 4 10.5 8-1.5 4-4.5 6.8-10.5 8Z" fill="#0a0a0a"/>'
          '<circle cx="203" cy="39" r="4.2" fill="#3ecfa0"/>'
          '<rect x="214" y="35" width="52" height="5" rx="2.5" fill="#ffffff" opacity=".92"/>'
          '<rect x="214" y="44" width="30" height="4" rx="2" fill="#ffffff" opacity=".4"/>'
          '<rect x="270" y="33" width="26" height="5" rx="2.5" fill="#ffffff" opacity=".28"/>'
          '</svg>')

c_body = f'''<div class="filters">
  <button class="chip">{ic("calendar")}Hoje · 27 dez{ic("chevron-down", 14)}</button>
  <button class="chip">{ic("globe")}Todas as fontes{ic("chevron-down", 14)}</button>
  <div class="spacer"></div>
  <button class="btn ghost">{ic("panel")}Abrir ilha</button>
  <button class="btn primary">{ic("plus")}Novo bloco</button>
</div>
<div class="row k4">{c_kpis}</div>
<div class="row split" style="height:553px">
  <div class="card" style="min-height:0">
    <div class="card-head"><div class="card-title">Agenda de hoje</div>
      <span class="card-sub">domingo, 27 de dezembro</span></div>
    <div class="tl">{agenda_html}</div>
  </div>
  <div class="card" style="min-height:0">
    <div class="card-head"><div class="card-title">Ilha</div><span class="card-sub">fixa na borda</span></div>
    {island}
    <div class="pmeta" style="margin:-2px 0 10px">12 min restantes · modo foco</div>
    <div class="rows" style="margin-top:0">
      {rl("Posição", "borda direita")}{rl("Sempre no topo", "sim")}{rl("Ícone na barra", "não")}
    </div>
    <div class="card-head" style="margin-top:16px"><div class="card-title">Sincronização</div></div>
    <div class="rows">
      {rl("Google Calendar", "12 eventos")}{rl("Stream", "SSE conectado")}{rl("Última sync", "22:31")}
    </div>
  </div>
</div>
<div class="row k3" style="height:168px">
  <div class="card">
    <div class="card-head"><div class="card-title">Dispositivos</div><span class="card-sub">push</span></div>
    <div class="rows">{rl("Desktop Windows", "ativo")}{rl("Navegador", "ativo")}{rl("Push", "planejado")}</div>
  </div>
  <div class="card">
    <div class="card-head"><div class="card-title">Integrações</div><span class="card-sub">provedores</span></div>
    <div class="rows">{rl("Google Calendar", "conectado")}{rl("Spotify", "planejado")}{rl("Google Tasks", "planejado")}</div>
  </div>
  <div class="card">
    <div class="card-head"><div class="card-title">Segurança</div><span class="card-sub">ADR-0029</span></div>
    <div class="rows">{rl("Ponta a ponta", "XChaCha20")}{rl("Derivação", "Argon2id")}{rl("Chaves", "no aparelho")}</div>
  </div>
</div>'''

page("portfolio-cadence.html", "Hoje", CADENCE_MARK, c_nav, c_active,
     "Sincronizado às 22:31 · dados de demonstração",
     f'<button class="btn ghost">{ic("clock")}Histórico</button><button class="btn">{ic("refresh")}Sincronizar</button>',
     c_body, "Cadence", "Desktop")
