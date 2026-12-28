#!/usr/bin/env python3
"""Telas que faltavam: as 11 abas restantes, no mesmo kit do resto."""
from build import ICONS, ic, page, ava, spark, linechart, donut

ICONS["github"] = ('<circle cx="6" cy="5" r="2.2"/><circle cx="6" cy="19" r="2.2"/><circle cx="18" cy="9" r="2.2"/>'
                   '<path d="M6 7.2v9.6"/><path d="M18 11.4c0 4-3.6 3.4-5.6 5"/>')
ICONS["figma"] = ('<path d="M9 3h3v6H9a3 3 0 0 1 0-6Z"/><path d="M12 3h3a3 3 0 0 1 0 6h-3V3Z"/>'
                  '<path d="M9 9h3v6H9a3 3 0 0 1 0-6Z"/><path d="M9 15h3v3a3 3 0 1 1-3-3Z"/>')

P = "primary"

def bar(p, mute=False):
    return f'<div class="bar"><i class="{"mute" if mute else ""}" style="width:{p}%"></i></div>'

def kpi(label, value, delta, vals, mute=False):
    sp = spark(vals, color="currentColor")
    if mute:
        sp = sp.replace('class="spark"', 'class="spark mute"')
    return f'<div class="card kpi"><div class="label">{label}</div><div class="value">{value}</div><div class="delta">{delta}</div>{sp}</div>'

def who(name):
    return f'<div class="who">{ava(name)}<span>{name}</span></div>'

def rows(items, total=None):
    h = "".join(f'<div class="rl"><span class="k">{k}</span><span class="v">{v}</span></div>' for k, v in items)
    if total:
        h += f'<div class="rl total"><span class="k">{total[0]}</span><span class="v">{total[1]}</span></div>'
    return h

# ══ CAIXA DE ENTRADA ═════════════════════════════════════════════════════════
convs = [("Diego Prado", "Contrato da API", "Subi o esqueleto em Rust com health e version", "08:40", True, True),
         ("Ana Ribeiro", "Revisão do redesign", "Os tokens do ui-kit já estão no package", "09:12", True, False),
         ("Carla Nunes", "Folha de dezembro", "Fechamento confirmado, faltam 2 notas", "ontem", False, False),
         ("Marina Alves", "Onboarding semana 1", "Checklist da primeira semana completo", "ontem", False, False),
         ("Bruno Salles", "CI do monorepo", "Cache do pnpm caiu de 3 min para 40 s", "ontem", False, True),
         ("Rafael Lima", "ADR do monorepo", "Preciso da sua revisão antes do merge", "2 dias", False, False),
         ("Produto", "Kickoff do trimestre", "Pauta do kickoff de 05/01", "3 dias", False, False)]
convs_html = "".join(f'''<div class="ib-item{' on' if on else ''}">{ava(n)}
<div><div class="ib-name">{s}{'<span class="ib-dot"></span>' if dot else ''}</div>
<div class="ib-sub">{p}</div></div><div class="ib-time">{t}</div></div>'''
 for n, s, p, t, on, dot in convs)

msgs = [("DP", "Diego Prado", "08:40", "Subi o esqueleto em Rust com <b>health</b> e <b>version</b>. O tasks ainda está no Nest, migro hoje à noite.", False),
        ("MC", "Você", "08:52", "Boa. Já tem ADR pra escolha do axum?", True),
        ("DP", "Diego Prado", "08:55", "Tenho, deixei em docs/adr/0007-rust-web-framework.md. Quer que eu abra o PR separado?", False),
        ("MC", "Você", "09:02", "Abre separado, mais fácil de revisar. Coloca o benchmark do p99 no corpo do PR.", True),
        ("DP", "Diego Prado", "09:07", "Fechado. Abro até o meio-dia com o benchmark e o critério de aceite.", False)]
msgs_html = "".join(f'''<div class="msg{' me' if me else ''}">{'' if me else ava(n)}
<div><div class="msg-b">{txt}</div><div class="msg-when" style="text-align:{'right' if me else 'left'}">{t}</div></div></div>'''
 for i, (ini, n, t, txt, me) in enumerate(msgs))

body = f'''<div class="filters">
  <button class="chip">{ic("inbox")}Todas as caixas{ic("chevron-down",14)}</button>
  <button class="chip">{ic("filter")}Filtros</button>
  <div class="spacer"></div>
  <button class="btn">{ic("check")}Marcar tudo como lido</button>
  <button class="btn primary">{ic("plus")}Nova mensagem</button>
</div>
<div class="inbox">
  <div class="ib-list">
    <div class="ib-head"><div class="seg"><button class="on">Todas</button><button>Não lidas</button><button>Menções</button></div></div>
    {convs_html}
  </div>
  <div class="ib-pane">
    <div class="ib-phead">{ava("Diego Prado")}
      <div><div class="ib-name">Diego Prado</div><div class="ib-sub">API em Rust · conversa com 2 pessoas</div></div>
      <div class="spacer"></div>
      <button class="btn ghost">{ic("briefcase")}Ver tarefa</button>
      <button class="btn">{ic("more")}</button>
    </div>
    <div class="ib-msgs">{msgs_html}</div>
    <div class="ib-compose">{ava("Você")}<div class="inp grow">Responder para Diego Prado…</div>
      <button class="btn">{ic("at")}</button><button class="btn primary">Enviar</button></div>
  </div>
</div>'''
page("inbox.html", "Caixa de entrada", "Caixa de entrada", "12 não lidas · 48 conversas",
     f'<button class="btn ghost">{ic("check")}Marcar lidas</button>', body)

# ══ PROJETOS ═════════════════════════════════════════════════════════════════
projs = [("Redesign do app", "Ana Ribeiro", 82, "24 de 29 tarefas", "28 dez 2026", "acc", "No prazo"),
         ("API em Rust", "Diego Prado", 46, "11 de 24 tarefas", "30 dez 2026", "risk", "Em risco"),
         ("Onboarding", "Marina Alves", 91, "20 de 22 tarefas", "22 dez 2026", "acc", "No prazo"),
         ("Financeiro 2.0", "Carla Nunes", 34, "7 de 21 tarefas", "15 jan 2027", "late", "Atrasado"),
         ("Contratação", "Rafael Lima", 58, "9 de 16 tarefas", "20 jan 2027", "doing", "Em andamento"),
         ("Pulse", "Bruno Salles", 71, "12 de 17 tarefas", "10 jan 2027", "acc", "No prazo")]
cards = "".join(f'''<div class="card">
  <div class="card-head"><div class="card-title">{n}</div><span class="pill {cls}"><i></i>{st}</span></div>
  <div class="ptop" style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:6px">
    <span style="color:var(--text-2)">{m}</span><span style="font-weight:500">{p}%</span></div>
  {bar(p)}
  <div style="display:flex;align-items:center;gap:8px;margin-top:12px">
    {who(o)}<div class="spacer"></div><span class="muted" style="font-size:11.5px">{d}</span></div>
</div>''' for n, o, p, m, d, cls, st in projs)

allrows = [("Redesign do app", "Ana Ribeiro", 82, "24/29", "28 dez", "acc", "No prazo"),
           ("API em Rust", "Diego Prado", 46, "11/24", "30 dez", "risk", "Em risco"),
           ("Onboarding", "Marina Alves", 91, "20/22", "22 dez", "acc", "No prazo"),
           ("Financeiro 2.0", "Carla Nunes", 34, "7/21", "15 jan", "late", "Atrasado"),
           ("Contratação", "Rafael Lima", 58, "9/16", "20 jan", "doing", "Em andamento"),
           ("Pulse", "Bruno Salles", 71, "12/17", "10 jan", "acc", "No prazo"),
           ("Migração do design system", "Marina Alves", 63, "17/27", "08 fev", "doing", "Em andamento"),
           ("Site institucional", "Bruno Salles", 25, "4/16", "28 fev", "todo", "A fazer")]
trows = "".join(f'''<tr><td><div class="tmain"><span class="tname2">{n}</span></div></td>
<td>{who(o)}</td>
<td style="width:190px"><div style="display:flex;align-items:center;gap:9px">{bar(p)}<span class="muted" style="font-size:11.5px;min-width:30px">{p}%</span></div></td>
<td class="muted nw">{t}</td><td class="muted nw">{d}</td>
<td><span class="pill {cls}"><i></i>{st}</span></td></tr>''' for n, o, p, t, d, cls, st in allrows)

body = f'''<div class="filters">
  <button class="chip">{ic("users")}Toda a empresa{ic("chevron-down",14)}</button>
  <button class="chip">{ic("filter")}Status{ic("chevron-down",14)}</button>
  <div class="spacer"></div>
  <div class="seg"><button class="on">Quadro</button><button>Lista</button><button>Linha do tempo</button></div>
  <button class="btn primary">{ic("plus")}Novo projeto</button>
</div>
<div class="row k3">{cards}</div>
<div class="card flush">
  <div class="card-head" style="padding:14px 16px 0;margin-bottom:10px"><div class="card-title">Todos os projetos</div><a class="card-link">Exportar</a></div>
  <table><thead><tr><th>Projeto</th><th>Dono</th><th>Progresso</th><th>Tarefas</th><th>Prazo</th><th>Status</th></tr></thead>
  <tbody>{trows}</tbody></table>
</div>'''
page("projetos.html", "Projetos", "Projetos", "12 ativos · 4 em revisão",
     f'<button class="btn ghost">{ic("download")}Exportar</button>', body)

# ══ CONTRATAÇÃO ══════════════════════════════════════════════════════════════
def kc(title, sub, tags, foot_left, foot_right):
    tg = "".join(f'<span class="tag">{t}</span>' for t in tags)
    return f'''<div class="kcard"><div class="kn">{title}</div>
<div class="kmeta">{sub}</div><div style="display:flex;gap:5px;flex-wrap:wrap">{tg}</div>
<div class="kfoot">{foot_left}<div class="spacer"></div>{foot_right}</div></div>'''

def kcol(name, n, dot, cards, mute=False):
    return f'''<div class="kcol"><div class="kcol-head"><span class="dot" style="background:{dot}"></span>{name}<span class="n">{n}</span></div>{cards}</div>'''

tri = kc("Backend júnior (Rust)", "12 candidatos · remoto", ["Rust", "júnior"], who("Diego Prado"), '<span class="pill todo"><i></i>Triagem</span>') \
    + kc("Design pleno (produto)", "8 candidatos · híbrido", ["Figma", "pleno"], who("Ana Ribeiro"), '<span class="pill todo"><i></i>Triagem</span>') \
    + kc("QA (automação)", "6 candidatos · remoto", ["Playwright", "pleno"], who("Bruno Salles"), '<span class="pill todo"><i></i>Triagem</span>')
ent = kc("Backend júnior (Rust)", "Entrevista técnica · 28 dez, 14:30", ["Rust", "live code"], who("Diego Prado"), '<span class="pill doing"><i></i>Entrevista</span>') \
    + kc("Design pleno (produto)", "Portfólio · 29 dez, 10:00", ["Case", "portfólio"], who("Marina Alves"), '<span class="pill doing"><i></i>Entrevista</span>')
prop = kc("QA (automação)", "Proposta enviada · 26 dez", ["Proposta", "R$ 9.800"], who("Rafael Lima"), '<span class="pill risk"><i></i>Aguardando</span>')
hired = kc("Frontend pleno", "Começa em 05 jan 2027", ["Contratado", "efetivo"], who("Rafael Lima"), '<span class="pill acc"><i></i>Contratado</span>')

body = f'''<div class="filters">
  <button class="chip">{ic("briefcase")}3 vagas abertas{ic("chevron-down",14)}</button>
  <button class="chip">{ic("users")}Todos os recrutadores{ic("chevron-down",14)}</button>
  <div class="spacer"></div>
  <button class="btn">{ic("download")}Exportar</button>
  <button class="btn primary">{ic("plus")}Nova vaga</button>
</div>
<div class="row k4" style="grid-template-columns:repeat(4,minmax(0,1fr))">
  {kpi("Candidatos ativos", "26", "6 entraram esta semana", [4,6,5,7,6,8,7], True)}
  {kpi("Em entrevista", "2", "1 hoje às 14:30", [1,1,2,2,2,2,2], True)}
  {kpi("Propostas abertas", "1", "resposta até 02 jan", [0,0,1,1,1,1,1], True)}
  {kpi("Tempo médio de fechamento", "18 dias", "▼ 4 dias vs. trimestre", [26,24,22,21,20,19,18])}
</div>
<div class="kanban">
  {kcol("Triagem", 3, "#a1a1aa", tri)}
  {kcol("Entrevista", 2, "#8a8a8a", ent)}
  {kcol("Proposta", 1, "#b45309", prop)}
  {kcol("Contratado", 1, "var(--accent)", hired)}
</div>'''
page("contratacao.html", "Contratação", "Contratação", "6 em processo · 3 vagas abertas",
     f'<button class="btn ghost">{ic("plus")}Convidar recrutador</button>', body)

# ══ FINANCEIRO ═══════════════════════════════════════════════════════════════
fin_chart = linechart([{"vals": [58, 62, 66, 71, 78, 84], "color": "var(--accent)", "w": 2.2, "dots": True},
                       {"vals": [41, 44, 46, 47, 50, 51], "color": "#a1a1aa", "w": 1.8, "dash": True}],
                      ["jul", "ago", "set", "out", "nov", "dez"], ymax=100,
                      yfmt=lambda v: f"{v:,.0f}".replace(",", "."))

lanc = [("28 dez", "Assinatura Render", "Infra", "− R$ 1.240", "done", "Pago"),
        ("27 dez", "Contrato Inserth · mensal", "Receita", "+ R$ 42.000", "acc", "Recebido"),
        ("26 dez", "Figma · 12 assentos", "Ferramentas", "− R$ 3.480", "done", "Pago"),
        ("24 dez", "Consultoria de arquitetura", "Serviços", "− R$ 8.900", "doing", "Agendado"),
        ("22 dez", "Contrato Studio Norte", "Receita", "+ R$ 18.400", "acc", "Recebido"),
        ("20 dez", "Folha de dezembro", "Pessoal", "− R$ 32.700", "done", "Pago")]
lrows = "".join(f'''<tr><td class="muted nw">{d}</td><td><span class="tname2">{t}</span></td>
<td><span class="tag">{c}</span></td>
<td class="num" style="font-weight:500;color:{'var(--accent-ink)' if v.startswith('+') else 'var(--text)'}">{v}</td>
<td><span class="pill {cls}"><i></i>{st}</span></td></tr>''' for d, t, c, v, cls, st in lanc)

cat = [("Pessoal", 64, "R$ 32.700"), ("Ferramentas", 17, "R$ 8.860"),
       ("Infra", 9, "R$ 4.520"), ("Marketing", 7, "R$ 3.400"), ("Impostos", 4, "R$ 2.160")]
cat_html = "".join(f'''<div class="pitem"><div class="ptop"><span class="pname">{n}</span><span class="pmeta">{v}</span></div>
{bar(p, mute=(p < 10))}</div>''' for n, p, v in cat)

body = f'''<div class="filters">
  <button class="chip">{ic("calendar")}Dezembro 2026{ic("chevron-down",14)}</button>
  <button class="chip">{ic("wallet")}Toda a empresa{ic("chevron-down",14)}</button>
  <div class="spacer"></div>
  <button class="btn">{ic("download")}Exportar CSV</button>
  <button class="btn primary">{ic("plus")}Novo lançamento</button>
</div>
<div class="row k4">
  {kpi("Receita do mês", "R$ 84.200", "▲ 8% vs. novembro", [58,62,66,71,78,84])}
  {kpi("Despesas", "R$ 51.480", "▼ 3% vs. novembro", [54,52,55,53,52,51], True)}
  {kpi("Saldo", "R$ 32.720", "43% de margem", [12,14,13,16,15,17])}
  {kpi("A receber", "R$ 9.400", "2 faturas em aberto", [6,8,7,9,8,9], True)}
</div>
<div class="row split">
  <div class="card">
    <div class="card-head"><div class="card-title">Receita e despesa</div><span class="card-sub">últimos 6 meses</span><a class="card-link">Ver relatório</a></div>
    <div class="chart"><div class="big">R$ 84.200</div><div class="bigsub">dezembro · melhor mês do trimestre</div>{fin_chart}</div>
    <div class="legend"><span><i style="background:var(--accent)"></i>Receita</span><span><i class="mute"></i>Despesa</span></div>
  </div>
  <div class="card"><div class="card-head"><div class="card-title">Despesas por categoria</div><span class="card-sub">dezembro</span></div>
    <div class="plist">{cat_html}</div>
    <div class="rows" style="margin-top:14px">{rows([("Total", "R$ 51.480")])}</div>
  </div>
</div>
<div class="card flush">
  <div class="card-head" style="padding:14px 16px 0;margin-bottom:10px"><div class="card-title">Lançamentos recentes</div><a class="card-link">Ver todos</a></div>
  <table><thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th class="num">Valor</th><th>Status</th></tr></thead>
  <tbody>{lrows}</tbody></table>
</div>'''
page("financeiro.html", "Financeiro", "Financeiro", "Dezembro 2026 · dados de demonstração",
     f'<button class="btn ghost">{ic("download")}Fechamento</button>', body)

# ══ OKR ══════════════════════════════════════════════════════════════════════
def obj(title, sub, owner, krs, total):
    krs_html = "".join(f'''<div class="kr"><div><div class="kr-l">{k}</div><div class="kr-m">{m}</div>
      {bar(p)}</div><div class="kr-v">{p}%</div></div>''' for k, m, p in krs)
    return f'''<div class="obj"><div class="obj-head"><div style="flex:1">
      <div class="obj-t">{title}</div><div class="obj-s">{sub}</div></div>
      <span class="pill acc"><i></i>{total}%</span></div>
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:2px">{who(owner)}
      <div class="spacer"></div><span class="muted" style="font-size:11.5px">{len(krs)} resultados-chave</span></div>
      {krs_html}</div>'''

o1 = obj("Publicar o redesign completo", "Objetivo da empresa · trimestre atual", "Ana Ribeiro",
         [("Cobertura do design system", "4 de 5 resultados-chave", 82),
          ("Telas migradas para o kit", "16 de 16 telas", 100),
          ("Contraste AA em todas as telas", "meta 100% · hoje 64%", 64),
          ("i18n em PT, EN e ES", "3 de 3 idiomas", 88)], 82)
o2 = obj("Reduzir o ciclo de entrega para 2 dias", "Objetivo de engenharia", "Diego Prado",
         [("Tempo médio de ciclo", "meta 2,0 dias · hoje 2,4", 64),
          ("PRs com revisão em 24 h", "meta 90% · hoje 76%", 76),
          ("Pipeline verde no primeiro push", "meta 85% · hoje 71%", 71)], 64)
o3 = obj("Migrar a API para Rust", "Objetivo de plataforma", "Rafael Lima",
         [("Módulos migrados", "3 de 8 módulos", 38),
          ("Cobertura de testes do núcleo", "meta 80% · hoje 52%", 52),
          ("p99 abaixo de 120 ms", "meta 120 ms · hoje 168 ms", 28)], 38)

tri_rows = rows([("Redesign completo", "82%"), ("Ciclo de entrega", "64%"), ("Migração para Rust", "38%")],
                ("Média do trimestre", "61%"))
body = f'''<div class="filters">
  <button class="chip">{ic("target")}Q4 2026 · out – dez{ic("chevron-down",14)}</button>
  <button class="chip">{ic("users")}Toda a empresa{ic("chevron-down",14)}</button>
  <div class="spacer"></div>
  <button class="btn">{ic("download")}Exportar</button>
  <button class="btn primary">{ic("plus")}Novo objetivo</button>
</div>
<div class="row k4">
  {kpi("Objetivos ativos", "3", "1 em risco", [3,3,3,3,3,3,3], True)}
  {kpi("Resultados-chave", "10", "6 no caminho", [8,9,9,10,10,10,10], True)}
  {kpi("Progresso médio", "61%", "▲ 9 pts vs. novembro", [38,42,47,51,55,58,61])}
  {kpi("Em risco", "1", "API em Rust · 38%", [0,0,1,1,1,1,1], True)}
</div>
<div class="row split">
  <div style="display:flex;flex-direction:column;gap:12px">{o1}{o2}{o3}</div>
  <div style="display:flex;flex-direction:column;gap:12px">
    <div class="card"><div class="card-head"><div class="card-title">Progresso do trimestre</div></div>
      <div class="rows">{tri_rows}</div></div>
    <div class="card"><div class="card-head"><div class="card-title">Check-in da semana</div><span class="card-sub">27 dez</span></div>
      <div class="ns">6 de 10 resultados-chave atualizados. Faltam os check-ins de Rafael Lima e Carla Nunes.</div>
      <div style="margin-top:12px"><button class="btn primary" style="width:100%;justify-content:center">{ic("check")}Fazer check-in</button></div>
    </div>
  </div>
</div>'''
page("okr.html", "OKR", "OKR", "Trimestre atual · out – dez 2026",
     f'<button class="btn ghost">{ic("clock")}Histórico</button>', body)

# ══ PULSE ════════════════════════════════════════════════════════════════════
perg = [("Reconhecimento", 4.6, 92), ("Clareza de prioridades", 3.9, 78),
        ("Carga de trabalho", 3.4, 68), ("Relação com a liderança", 4.4, 88),
        ("Ferramentas para trabalhar", 4.1, 82)]
perg_html = "".join(f'''<div class="pitem"><div class="ptop"><span class="pname">{n}</span><span class="pmeta">{v:.1f} / 5</span></div>
{bar(p, mute=(p < 70))}</div>''' for n, v, p in perg)

coments = [("Ana Ribeiro", "O trimestre foi pesado, mas o time fechou o redesign dentro do prazo.", "2 h"),
           ("Diego Prado", "Sinto falta de mais contexto nas decisões de arquitetura.", "5 h"),
           ("Carla Nunes", "O fechamento ficou mais leve depois da automação do financeiro.", "ontem"),
           ("Marina Alves", "Onboarding do time novo foi o melhor até agora.", "ontem")]
com_html = "".join(f'''<div class="nrow">{ava(n)}<div><div class="nt">{t}</div>
<div class="ns">{n} · {w}</div></div></div>''' for n, t, w in coments)

body = f'''<div class="filters">
  <button class="chip">{ic("activity")}Ciclo de dezembro{ic("chevron-down",14)}</button>
  <button class="chip">{ic("users")}Toda a empresa{ic("chevron-down",14)}</button>
  <div class="spacer"></div>
  <button class="btn">{ic("download")}Exportar</button>
  <button class="btn primary">{ic("megaphone")}Novo ciclo</button>
</div>
<div class="row k4">
  {kpi("eNPS", "62", "zona de excelência", [48,51,55,58,58,60,62])}
  {kpi("Respostas", "18 de 21", "86% de participação", [4,9,13,16,17,18,18], True)}
  {kpi("Energia", "4,2 / 5", "▲ 0,3 vs. novembro", [3.6,3.7,3.8,4.0,4.0,4.1,4.2])}
  {kpi("Comentários", "7", "3 pedem ação", [2,3,4,5,6,6,7], True)}
</div>
<div class="row split">
  <div class="card"><div class="card-head"><div class="card-title">Resultados por pergunta</div><span class="card-sub">média de 18 respostas</span>
    <a class="card-link">Comparar ciclos</a></div>
    <div class="plist">{perg_html}</div>
    <div class="rows" style="margin-top:14px">{rows([("Promotores", "14"), ("Neutros", "3"), ("Detratores", "1")], ("eNPS", "62"))}</div>
  </div>
  <div class="card"><div class="card-head"><div class="card-title">Comentários recentes</div><span class="card-sub">7 no ciclo</span></div>
    {com_html}
  </div>
</div>
<div class="row k3">
  <div class="card"><div class="card-head"><div class="card-title">Participação por time</div></div>
    <div class="plist">
      <div class="pitem"><div class="ptop"><span class="pname">Produto</span><span class="pmeta">100%</span></div>{bar(100)}</div>
      <div class="pitem"><div class="ptop"><span class="pname">Engenharia</span><span class="pmeta">88%</span></div>{bar(88)}</div>
      <div class="pitem"><div class="ptop"><span class="pname">Design</span><span class="pmeta">80%</span></div>{bar(80)}</div>
      <div class="pitem"><div class="ptop"><span class="pname">Financeiro</span><span class="pmeta">50%</span></div>{bar(50, True)}</div>
    </div>
  </div>
  <div class="card"><div class="card-head"><div class="card-title">Próximo ciclo</div></div>
    <div class="rows">{rows([("Abre em", "05 jan 2027"), ("Perguntas", "5 fixas + 2 novas"), ("Anônimo", "sim")])}</div>
  </div>
  <div class="card"><div class="card-head"><div class="card-title">Ações sugeridas</div></div>
    <div class="rows">{rows([("Revisar carga do time", "3 pedidos"), ("Planejar retrospectiva", "1 pedido"), ("Comunicar prioridades", "2 pedidos")])}</div>
  </div>
</div>'''
page("pulse.html", "Pulse", "Pulse", "Ciclo de dezembro · 18 de 21 respostas",
     f'<button class="btn ghost">{ic("clock")}Histórico</button>', body)

# ══ GESTÃO ═══════════════════════════════════════════════════════════════════
people = [("Ana Ribeiro", "Product Designer", "Design", "Admin", "hoje 09:02", "ativo"),
          ("Diego Prado", "Dev sênior", "Engenharia", "Admin", "hoje 08:41", "ativo"),
          ("Carla Nunes", "Analista financeiro", "Financeiro", "Financeiro", "ontem", "ativo"),
          ("Marina Alves", "Product Manager", "Produto", "Gestor", "hoje 07:55", "ativo"),
          ("Bruno Salles", "Dev pleno", "Engenharia", "Membro", "ontem", "ativo"),
          ("Rafael Lima", "Tech lead", "Engenharia", "Gestor", "ontem", "ausente"),
          ("Luiza Ferraz", "Suporte", "Operações", "Membro", "3 dias", "inativo")]
prow = "".join(f'''<tr><td>{who(n)}</td><td class="muted">{c}</td><td><span class="tag">{t}</span></td>
<td>{a}</td><td class="muted nw">{l}</td>
<td><span class="st" style="margin:0"><i class="{'away' if s != 'ativo' else ''}"></i>{s}</span></td>
<td style="width:36px;text-align:right;color:var(--text-3)">{ic("more",16)}</td></tr>''' for n, c, t, a, l, s in people)

body = f'''<div class="filters">
  <button class="chip">{ic("users")}Todos os times{ic("chevron-down",14)}</button>
  <button class="chip">{ic("settings")}Acesso{ic("chevron-down",14)}</button>
  <div class="spacer"></div>
  <button class="btn">{ic("download")}Exportar</button>
  <button class="btn primary">{ic("userplus")}Convidar pessoa</button>
</div>
<div class="row k4">
  {kpi("Pessoas ativas", "21", "▲ 2 neste mês", [17,18,18,19,20,20,21])}
  {kpi("Administradores", "4", "19 com acesso limitado", [4,4,4,4,4,4,4], True)}
  {kpi("Convites pendentes", "2", "expedidos há 3 dias", [1,1,2,2,2,2,2], True)}
  {kpi("Último acesso", "hoje 09:02", "Ana Ribeiro", [1,1,1,1,1,1,1], True)}
</div>
<div class="row split">
  <div class="card flush">
    <div class="card-head" style="padding:14px 16px 0;margin-bottom:10px"><div class="card-title">Pessoas</div><a class="card-link">Ver todas</a></div>
    <table><thead><tr><th>Pessoa</th><th>Cargo</th><th>Time</th><th>Acesso</th><th>Último login</th><th>Status</th><th></th></tr></thead>
    <tbody>{prow}</tbody></table>
  </div>
  <div style="display:flex;flex-direction:column;gap:12px">
    <div class="card"><div class="card-head"><div class="card-title">Convites pendentes</div></div>
      <div class="rows">{rows([("luiza.ferraz@example.com", "Operações"), ("pedro.mota@example.com", "Engenharia")])}</div>
      <div style="margin-top:12px"><button class="btn" style="width:100%;justify-content:center">{ic("refresh")}Reenviar convites</button></div>
    </div>
    <div class="card"><div class="card-head"><div class="card-title">Permissões por papel</div></div>
      <div class="rows">{rows([("Admin", "tudo"), ("Gestor", "projetos e pessoas"), ("Membro", "próprias tarefas"), ("Financeiro", "valores e notas")])}</div>
    </div>
  </div>
</div>'''
page("gestao.html", "Gestão", "Gestão", "21 pessoas · 4 administradores",
     f'<button class="btn ghost">{ic("settings")}Configurar acessos</button>', body)

# ══ NOTIFICAÇÕES ════════════════════════════════════════════════════════════
def nrow(icon, title, sub, when, acc=False):
    return f'''<div class="nrow"><div class="nico{' acc' if acc else ''}">{ic(icon,15)}</div>
<div><div class="nt">{title}</div><div class="ns">{sub}</div></div>
<div class="ns" style="margin:0">{when}</div></div>'''

body = f'''<div class="filters">
  <div class="seg"><button class="on">Todas</button><button>Não lidas</button><button>Menções</button><button>Atribuídas</button></div>
  <div class="spacer"></div>
  <button class="btn">{ic("check")}Marcar todas como lidas</button>
</div>
<div class="row split">
  <div class="card">
    <div class="nday">Hoje</div>
    {nrow("message", "Ana Ribeiro comentou em <b>Revisar tokens do ui-kit</b>", "Redesign do app · menção a você", "12 min", True)}
    {nrow("check", "Tarefa atribuída a você: <b>Revisar contrato do tema escuro</b>", "Redesign do app · prazo 29 dez", "1 h", True)}
    {nrow("briefcase", "Diego Prado abriu o PR <b>#41 · migra auth para Rust</b>", "API em Rust · revisão pedida", "2 h", True)}
    {nrow("calendar", "Entrevista às 14:30 · <b>Backend júnior (Rust)</b>", "Contratação · Diego Prado", "3 h")}
    <div class="nday">Ontem</div>
    {nrow("wallet", "Fechamento financeiro de dezembro aprovado", "Financeiro 2.0 · Carla Nunes", "18 h")}
    {nrow("users", "Bruno Salles entrou no projeto <b>Pulse</b>", "Equipe · acesso de membro", "ontem")}
    {nrow("target", "Check-in do OKR <b>Migrar a API para Rust</b> pendente", "OKR · Rafael Lima", "ontem")}
  </div>
  <div style="display:flex;flex-direction:column;gap:12px">
    <div class="card"><div class="card-head"><div class="card-title">Resumo</div></div>
      <div class="rows">{rows([("Não lidas", "3"), ("Menções", "1"), ("Atribuídas", "2")], ("Esta semana", "18"))}</div></div>
    <div class="card"><div class="card-head"><div class="card-title">Canais</div></div>
      <div class="rows">{rows([("App", "ligado"), ("E-mail", "resumo diário"), ("WhatsApp", "só menções")])}</div></div>
  </div>
</div>'''
page("notificacoes.html", "Notificações", "Notificações", "3 não lidas",
     f'<button class="btn ghost">{ic("settings")}Preferências</button>', body)

# ══ COMUNICADOS ═════════════════════════════════════════════════════════════
def post(title, who_name, when, body_txt, views, comments, tag):
    return f'''<div class="post"><div class="post-head">{ava(who_name)}
  <div><div class="post-t">{title}</div><div class="ns">{who_name} · {when}</div></div>
  <div class="spacer"></div><span class="pill acc"><i></i>{tag}</span></div>
  <div class="post-b">{body_txt}</div>
  <div class="post-foot"><span>{ic("users",14)} {views} leituras</span><span>{ic("message",14)} {comments} comentários</span></div></div>'''

body = f'''<div class="filters">
  <button class="chip">{ic("megaphone")}Todos os canais{ic("chevron-down",14)}</button>
  <button class="chip">{ic("users")}Toda a empresa{ic("chevron-down",14)}</button>
  <div class="spacer"></div>
  <button class="btn">{ic("download")}Exportar</button>
  <button class="btn primary">{ic("plus")}Novo comunicado</button>
</div>
<div class="row split">
  <div style="display:flex;flex-direction:column;gap:12px">
    {post("Recesso de fim de ano", "Marina Alves", "26 dez · 18:20", "O escritório fica fechado de 24 de dezembro a 4 de janeiro. O suporte continua em plantão das 9h às 13h, com escala publicada no calendário da equipe.", 21, 4, "Publicado")}
    {post("Novo fluxo de aprovação de despesas", "Carla Nunes", "22 dez · 10:05", "A partir de 05 de janeiro, despesas acima de R$ 2.000 passam por duas aprovações: gestor do time e financeiro. O formulário já está no MonitorBoard, em Financeiro → Novo lançamento.", 19, 2, "Publicado")}
    {post("Retrospectiva do trimestre", "Rafael Lima", "20 dez · 16:40", "Fechamos o trimestre com 62 entregas e o redesign completo em produção. A retrospectiva aberta fica até 05 de janeiro, com três perguntas no Pulse.", 17, 6, "Publicado")}
  </div>
  <div style="display:flex;flex-direction:column;gap:12px">
    <div class="card"><div class="card-head"><div class="card-title">Rascunhos e agendados</div></div>
      <div class="rows">{rows([("Kickoff do trimestre", "agendado 05 jan"), ("Metas de 2027", "rascunho")])}</div></div>
    <div class="card"><div class="card-head"><div class="card-title">Leitura</div></div>
      <div class="rows">{rows([("Publicados", "3"), ("Leituras", "57"), ("Comentários", "12")], ("Taxa média", "90%"))}</div></div>
  </div>
</div>'''
page("comunicados.html", "Comunicados", "Comunicados", "3 publicados · 1 agendado",
     f'<button class="btn ghost">{ic("clock")}Agenda</button>', body)

# ══ FEEDBACK ════════════════════════════════════════════════════════════════
fb = [("Filtro de tarefas por pessoa", "sugestão", "aberto", "Ana Ribeiro", "26 dez", 12),
      ("Calendário cortando evento de 30 min", "bug", "andamento", "Diego Prado", "25 dez", 9),
      ("Exportar relatório em CSV", "sugestão", "done", "Carla Nunes", "22 dez", 7),
      ("Tema escuro no login", "bug", "done", "Bruno Salles", "20 dez", 5),
      ("Atalho para criar tarefa em qualquer tela", "sugestão", "aberto", "Marina Alves", "19 dez", 11),
      ("Notificação duplicada ao mencionar duas pessoas", "bug", "aberto", "Rafael Lima", "18 dez", 4)]
fbrows = "".join(f'''<tr><td><span class="tname2">{t}</span></td>
<td><span class="tag">{k}</span></td>
<td><span class="pill {c}"><i></i>{lab}</span></td>
<td>{who(a)}</td><td class="muted nw">{d}</td><td class="num">{v}</td></tr>''' for t, k, s, a, d, v in fb
 for c, lab in [({"aberto": ("todo", "Aberto"), "andamento": ("doing", "Em andamento"),
                  "done": ("acc", "Resolvido")}[s])])

body = f'''<div class="filters">
  <div class="seg"><button class="on">Abertos</button><button>Todos</button><button>Resolvidos</button></div>
  <button class="chip">{ic("filter")}Tipo{ic("chevron-down",14)}</button>
  <div class="spacer"></div>
  <button class="btn">{ic("download")}Exportar</button>
  <button class="btn primary">{ic("plus")}Novo item</button>
</div>
<div class="row k4">
  {kpi("Itens abertos", "4", "2 bugs, 2 sugestões", [6,5,5,4,4,4,4], True)}
  {kpi("Resolvidos no mês", "9", "▲ 3 vs. novembro", [4,5,6,7,8,8,9])}
  {kpi("Tempo médio de resposta", "1,8 dia", "meta 2 dias", [2.6,2.4,2.2,2.0,1.9,1.8,1.8])}
  {kpi("Votos da equipe", "48", "nos últimos 30 dias", [22,28,31,35,40,44,48])}
</div>
<div class="row split">
  <div class="card flush">
    <div class="card-head" style="padding:14px 16px 0;margin-bottom:10px"><div class="card-title">Feedback da equipe</div><a class="card-link">Ver todos</a></div>
    <table><thead><tr><th>Item</th><th>Tipo</th><th>Status</th><th>Autor</th><th>Data</th><th class="num">Votos</th></tr></thead>
    <tbody>{fbrows}</tbody></table>
  </div>
  <div style="display:flex;flex-direction:column;gap:12px">
    <div class="card"><div class="card-head"><div class="card-title">Por tipo</div></div>
      <div class="rows">{rows([("Sugestões", "3"), ("Bugs", "3"), ("Elogios", "2")], ("Total", "8"))}</div></div>
    <div class="card"><div class="card-head"><div class="card-title">Mais votados</div></div>
      <div class="plist">
        <div class="pitem"><div class="ptop"><span class="pname">Filtro de tarefas por pessoa</span><span class="pmeta">12</span></div>{bar(100)}</div>
        <div class="pitem"><div class="ptop"><span class="pname">Atalho para criar tarefa</span><span class="pmeta">11</span></div>{bar(92)}</div>
        <div class="pitem"><div class="ptop"><span class="pname">Calendário cortando evento</span><span class="pmeta">9</span></div>{bar(75)}</div>
      </div>
    </div>
  </div>
</div>'''
page("feedback.html", "Feedback", "Feedback", "4 itens abertos · 8 no mês",
     f'<button class="btn ghost">{ic("check")}Resolver selecionados</button>', body)

# ══ CONFIGURAÇÕES ═══════════════════════════════════════════════════════════
setnav = [("settings", "Conta", True), ("target", "Segurança", False), ("bell", "Notificações", False),
          ("panel", "Aparência", False), ("refresh", "Integrações", False), ("wallet", "Cobrança", False)]
nav_html = "".join(f'<a class="{"on" if on else ""}">{ic(i,15)}{n}</a>' for i, n, on in setnav)

def srow(label, sub, ctl):
    return f'''<div class="srow"><div><div class="sl">{label}</div><div class="ss">{sub}</div></div><div>{ctl}</div></div>'''

body = f'''<div class="filters">
  <button class="chip">{ic("settings")}Preferências da conta</button>
  <div class="spacer"></div>
  <button class="btn ghost">Descartar</button>
  <button class="btn primary">{ic("check")}Salvar alterações</button>
</div>
<div class="setwrap">
  <div class="setnav">{nav_html}</div>
  <div class="setpane">
    <div class="set-title">Conta</div>
    <div class="set-desc">Dados do seu perfil e como o MonitorBoard fala com você.</div>
    {srow("Nome", "aparece para o time inteiro", '<div class="inp val" style="width:280px">Marina Alves</div>')}
    {srow("E-mail", "usado para login e avisos", '<div class="inp val" style="width:280px">marina.alves@example.com</div>')}
    {srow("Cargo", "mostrado no perfil e no diretório", '<div class="inp val" style="width:280px">Product Manager</div>')}
    {srow("Idioma", "interface e notificações", '<div class="seg"><button class="on">PT</button><button>EN</button><button>ES</button></div>')}
    {srow("Fuso horário", "usado em prazos e calendário", '<div class="inp val" style="width:280px">America/Sao_Paulo (GMT-3)</div>')}
    {srow("Início da semana", "calendário e relatórios", '<div class="seg"><button class="on">Segunda</button><button>Domingo</button></div>')}
    {srow("Formato de data", "listas, prazos e exports", '<div class="inp val" style="width:280px">28 dez 2026</div>')}
    <div class="srow" style="border-top:1px solid var(--border)">
      <div><div class="sl">Zona de perigo</div><div class="ss">sair da conta em todos os dispositivos</div></div>
      <div><button class="btn">Sair de todos</button></div>
    </div>
  </div>
</div>'''
page("configuracoes.html", "Configurações", None, "Conta e segurança",
     f'<button class="btn ghost">{ic("globe")}PT · EN · ES</button>', body)


# ══ CONFIGURAÇÕES · INTEGRAÇÕES (popover por clique) ═════════════════════════
setnav2 = [("settings", "Conta", False), ("target", "Segurança", False), ("bell", "Notificações", False),
           ("panel", "Aparência", False), ("refresh", "Integrações", True), ("wallet", "Cobrança", False)]
nav2_html = "".join(f'<a class="{"on" if on else ""}">{ic(i,15)}{n}</a>' for i, n, on in setnav2)

def chanspark(vals, w=42, h=16):
    sp = spark(vals, w=w, h=h, color="currentColor")
    return sp

chans = [("github", "GitHub", "grátis", [4, 6, 5, 8, 7, 9, 8], True),
         ("figma", "Figma", "R$ 240/mês", [2, 3, 3, 4, 3, 4, 4], False),
         ("message", "Slack", "grátis", [6, 7, 6, 8, 7, 7, 8], False),
         ("activity", "Render", "R$ 1.240/mês", [3, 4, 4, 5, 4, 5, 6], False)]

def chan(icon, name, price, vals, on):
    return f'''<div class="chan{' on' if on else ''}" data-pop="pop-{name.lower()}">
  <span class="dot-live"></span>
  <div class="chan-ico">{ic(icon,15)}</div>
  <div class="chan-n">{name}</div>
  <div class="chan-price">{price}</div>
  <div class="chan-spark">{chanspark(vals)}</div>
</div>'''

pop = f'''<div class="popover open" id="pop-github">
  <div class="pop-body">
    <div class="pop-head"><div class="pop-ico">{ic("github",20)}</div>
      <div><div class="pop-t">GitHub</div><div class="pop-s">Ativo</div></div></div>
    <div class="pop-desc">Os repositórios do MonitorBoard ficam ligados aos projetos: PRs, issues e revisões entram sozinhos na linha do tempo.</div>
    <div class="pop-metrics">
      <div class="pm">PRs <b>24</b>{chanspark([3,5,4,6,5,7,6])}<span class="dash">--</span></div>
      <div class="pm">Issues <b>18</b>{chanspark([6,5,6,4,5,4,4])}<span class="dash">--</span></div>
      <div class="pm">Revisões <b>9</b>{chanspark([1,2,2,3,2,3,3])}<span class="dash">--</span></div>
      <div class="pm">Cobertura <b>82%</b>{chanspark([7,7,8,8,8,9,9])}<span class="dash">--</span></div>
    </div>
    <div class="pop-div"></div>
    <div class="pop-toggle"><div class="sw"><i></i></div>Acesso de leitura e escrita</div>
  </div>
  <div class="pop-foot"><div class="pf-ico">{ic("github",13)}</div>
    <div><div class="pf-t">GitHub</div><div class="pf-s">Conectado como carlosabucci</div></div>
    <div class="spacer"></div><button class="btn">Gerenciar</button></div>
</div>'''

rows_html = chan(*chans[0])
body = f'''<div class="filters">
  <button class="chip">{ic("refresh")}Integrações</button>
  <div class="spacer"></div>
  <button class="btn ghost">Descartar</button>
  <button class="btn primary">{ic("check")}Salvar alterações</button>
</div>
<div class="setwrap">
  <div class="setnav">{nav2_html}</div>
  <div class="setpane">
    <div class="set-title">Integrações</div>
    <div class="set-desc">Canais conectados ao MonitorBoard. Clique em um canal para ver os detalhes.</div>
    <div class="intg">
      <div style="display:flex;align-items:center;gap:12px;padding:12px 0;border-top:1px solid var(--border)">
        <div><div class="sl">Inscrever novos canais automaticamente</div>
          <div class="ss">quando um canal novo for conectado</div></div>
        <div class="spacer"></div><div class="sw"><i></i></div>
      </div>
      <div style="border-top:1px solid var(--border);padding-top:10px">
        <div class="popwrap">{rows_html}{pop}</div>
        {chan(*chans[1])}{chan(*chans[2])}{chan(*chans[3])}
      </div>
    </div>
  </div>
</div>
<script>
document.querySelectorAll('[data-pop]').forEach(function (row) {{
  row.addEventListener('click', function () {{
    var pop = document.getElementById(row.dataset.pop);
    var aberto = pop.classList.contains('open');
    document.querySelectorAll('.popover').forEach(function (p) {{ p.classList.remove('open'); }});
    document.querySelectorAll('.chan').forEach(function (c) {{ c.classList.remove('on'); }});
    if (!aberto) {{ pop.classList.add('open'); row.classList.add('on'); }}
  }});
}});
</script>'''
page("configuracoes-integracoes.html", "Configurações", None, "Integrações",
     f'<button class="btn ghost">{ic("globe")}PT · EN · ES</button>', body)

print("telas novas ok")
