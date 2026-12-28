#!/usr/bin/env python3
"""Prancha com as telas que ainda não tinham mockup, usando o mesmo kit."""
import pathlib
from build import ICONS, ic, CSS, ava

OUT = pathlib.Path(__file__).parent

def tile(icon, name, meta, body, badge=None):
    b = f'<span class="pill acc"><i></i>{badge}</span>' if badge else ''
    return f'''<div class="card flush tile">
  <div class="tile-head">
    <span class="tile-icon">{ic(icon, 15)}</span>
    <span class="tile-title">{name}</span>
    <span class="tile-meta">{meta}</span>
    <span class="spacer"></span>{b}
  </div>
  <div class="tile-body">{body}</div>
</div>'''

rows = lambda items: '<div class="mini-rows">' + ''.join(
    f'<div class="mini-row"><span class="mr-l">{a}</span><span class="mr-r">{b}</span></div>' for a, b in items) + '</div>'

# ── telas ───────────────────────────────────────────────────────────────────
inbox = '''<div class="mini-split">
  <div class="mini-rows">''' + ''.join(
    f'<div class="mini-row{" on" if i==1 else ""}"><div>{ava(n)}</div><div><div class="mr-l">{s}</div><div class="mr-s">{p} · {t}</div></div></div>'
    for i,(n,s,p,t) in enumerate([("Ana Ribeiro","Revisão do redesign","Ana","09:12"),("Diego Prado","Contrato da API","Diego","08:40"),("Carla Nunes","Folha de dezembro","Carla","ontem"),("Marina Alves","Onboarding semana 1","Marina","ontem")])) + '''</div>
  <div class="mini-pane"><div class="mr-l">Contrato da API</div><div class="mr-s">Diego Prado · 08:40</div>
    <div class="mini-text">Subi o esqueleto em Rust com health e version. O tasks ainda está no Nest, migro hoje à noite.</div>
    <div class="mini-text">Pode revisar o ADR antes do merge?</div>
    <div class="mini-input">Responder…</div></div>
</div>'''

notif = rows([("Tarefa atribuída a você","agora"),("Comentário em Contrato da API","12 min"),("Prazo de Entrega do redesign em 1 dia","1 h"),
              ("Pedido de férias aprovado","3 h"),("Novo membro: Bruno Salles","ontem"),("Relatório mensal disponível","ontem")])

team = '<div class="mini-grid">' + ''.join(
    f'<div class="mini-person">{ava(n)}<div class="mr-l">{n}</div><div class="mr-s">{r}</div><div class="st"><i class="{"away" if s=="ausente" else ""}"></i>{s}</div></div>'
    for n,r,s in [("Ana Ribeiro","Design","online"),("Bruno Salles","Engenharia","online"),("Carla Nunes","Financeiro","ausente"),
                  ("Diego Prado","Engenharia","online"),("Marina Alves","Produto","online"),("Rafael Lima","Operações","online")]) + '</div>'

projects = ''.join(f'''<div class="mini-proj"><div class="mr-l">{n}</div><div class="mr-s">{d}</div>
<div class="bar"><i style="width:{p}%"></i></div><div class="ptop" style="margin:5px 0 0"><span class="pmeta">{p}%</span><span class="pmeta">{t}</span></div></div>'''
 for n,d,p,t in [("Redesign do app","Ana · 28 dez",82,"24/29"),("API em Rust","Diego · 30 dez",46,"11/24"),("Onboarding","Marina · 22 dez",91,"20/22"),("Financeiro 2.0","Carla · 15 jan",34,"7/21")])

okr = ''.join(f'''<div class="mini-proj"><div class="ptop"><span class="mr-l">{o}</span><span class="pmeta">{p}%</span></div>
<div class="bar"><i style="width:{p}%"></i></div><div class="mr-s" style="margin-top:5px">{k}</div></div>'''
 for o,p,k in [("Publicar o redesign","82","4 de 5 resultados-chave"),("Reduzir ciclo para 2 dias","64","média atual 2,4 d"),("Migrar a API para Rust","38","3 de 8 domínios")])

ann = ''.join(f'''<div class="mini-ann"><div class="mr-l">{t}</div><div class="mr-s">{a} · {d}</div><div class="mini-text">{x}</div></div>'''
 for t,a,d,x in [("Recesso de fim de ano","Carlos Abucci","hoje","O escritório volta em 5 de janeiro. Fechamento financeiro até 29."),
                 ("Novo fluxo de aprovação","Carla Nunes","ontem","Despesas acima de R$ 2.000 passam por duas aprovações.")])

settings = '''<div class="mini-tabs"><span class="on">Conta</span><span>Segurança</span><span>Notificações</span><span>Aparência</span><span>Integrações</span></div>
<div class="mini-form"><label>Nome</label><div class="mini-input">Carlos Abucci</div>
<label>E-mail</label><div class="mini-input">carlos@inserth.com</div>
<label>Idioma</label><div class="mini-input">Português (Brasil) · EN · ES</div></div>'''

fin = '''<div class="mini-kpis">''' + ''.join(f'<div class="mini-kpi"><span class="mr-s">{l}</span><b>{v}</b></div>' for l,v in
  [("Receita","R$ 84.200"),("Despesas","R$ 51.480"),("Saldo","R$ 32.720")]) + '</div>' + rows(
  [("Folha de dezembro","R$ 38.900"),("Infra e ferramentas","R$ 6.120"),("Marketing","R$ 4.300"),("Impostos","R$ 2.160")])

hiring = '<div class="mini-kanban">' + ''.join(
  f'<div class="mini-col"><div class="mr-s">{c} · {n}</div>' + ''.join(f'<div class="mini-card">{p}<div class="mr-s">{s}</div></div>' for p,s in items) + '</div>'
  for c,n,items in [("Triagem",3,[("Backend júnior","12 candidatos"),("Designer pleno","8 candidatos")]),
                    ("Entrevista",2,[("Backend júnior","Ana · 28 dez")]),
                    ("Proposta",1,[("QA júnior","aguardando")])]) + '</div>'

pulse = '<div class="mini-kpis">' + ''.join(f'<div class="mini-kpi"><span class="mr-s">{l}</span><b>{v}</b></div>' for l,v in
  [("eNPS","62"),("Respostas","18 de 21"),("Energia","4,2/5")]) + '</div>' + rows(
  [("Reconhecimento","4,6"),("Carga de trabalho","3,4"),("Clareza de prioridades","3,9"),("Relação com a liderança","4,4")])

feedback = rows([("Filtro de tarefas por pessoa","sugestão · aberto"),("Calendário cortando evento","bug · em análise"),
                 ("Exportar relatório em CSV","sugestão · concluído"),("Tema escuro no login","bug · concluído")])

mgmt = '''<div class="mini-table"><div class="mt-head"><span>Pessoa</span><span>Cargo</span><span>Acesso</span><span>Último login</span></div>''' + ''.join(
  f'<div class="mt-row"><span>{n}</span><span>{c}</span><span>{a}</span><span>{l}</span></div>'
  for n,c,a,l in [("Ana Ribeiro","Designer sênior","Admin","hoje 09:02"),("Diego Prado","Dev sênior","Admin","hoje 08:41"),
                  ("Carla Nunes","Financeiro","Financeiro","ontem"),("Marina Alves","Produto","Gestor","hoje 07:55")]) + '</div>'

tiles = [
  ("inbox","Caixa de entrada","12 não lidas",inbox,None),
  ("bell","Notificações","6 novas",notif,None),
  ("users","Equipe","8 pessoas",team,None),
  ("folder","Projetos","4 ativos",projects,None),
  ("target","OKR","trimestre atual",okr,None),
  ("megaphone","Comunicados","2 publicados",ann,None),
  ("settings","Configurações","conta e segurança",settings,None),
  ("wallet","Financeiro","dezembro",fin,None),
  ("userplus","Contratação","6 em processo",hiring,None),
  ("activity","Pulse","ciclo de dezembro",pulse,None),
  ("message","Feedback","4 itens",feedback,None),
  ("briefcase","Gestão","21 pessoas",mgmt,None),
]

extra_css = """
.gallery{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.tile{display:flex;flex-direction:column}
.tile-head{display:flex;align-items:center;gap:8px;padding:11px 14px;border-bottom:1px solid var(--border);background:var(--surface-2)}
.tile-icon{color:var(--text-2);display:flex}
.tile-title{font-size:13px;font-weight:600}
.tile-meta{font-size:11.5px;color:var(--text-3)}
.tile-body{padding:12px 14px;min-height:212px;font-size:12px}
.mini-rows{display:flex;flex-direction:column}
.mini-row{display:flex;align-items:center;gap:8px;padding:7px 4px;border-bottom:1px solid var(--border);font-size:12px}
.mini-row:last-child{border-bottom:0}
.mini-row.on{background:var(--accent-tint);border-radius:8px}
.mr-l{font-size:12px;font-weight:500}
.mr-r{margin-left:auto;font-size:11.5px;color:var(--text-3);font-variant-numeric:tabular-nums}
.mr-s{font-size:11px;color:var(--text-3)}
.mini-split{display:grid;grid-template-columns:1.05fr 1fr;gap:12px}
.mini-pane{border-left:1px solid var(--border);padding-left:12px}
.mini-text{font-size:11.5px;color:var(--text-2);margin-top:7px;line-height:1.5}
.mini-input{margin-top:9px;height:26px;border:1px solid var(--border-strong);border-radius:8px;font-size:11px;color:var(--text-3);padding:5px 8px;background:var(--surface)}
.mini-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.mini-person{border:1px solid var(--border);border-radius:10px;padding:9px;text-align:left}
.mini-person .ava{margin-bottom:6px}
.mini-person .st{margin-left:0;margin-top:4px}
.mini-proj{margin-bottom:12px}
.mini-proj .ptop{display:flex;align-items:baseline;justify-content:space-between;gap:8px}
.mini-ann{padding:8px 0;border-bottom:1px solid var(--border)}
.mini-ann:last-child{border-bottom:0}
.mini-tabs{display:flex;gap:14px;border-bottom:1px solid var(--border);padding-bottom:8px;font-size:11.5px;color:var(--text-3)}
.mini-tabs .on{color:var(--text);font-weight:600;border-bottom:2px solid var(--accent);padding-bottom:7px;margin-bottom:-9px}
.mini-form{display:flex;flex-direction:column;gap:5px;margin-top:12px}
.mini-form label{font-size:11px;color:var(--text-3);margin-top:6px}
.mini-kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:10px}
.mini-kpi{border:1px solid var(--border);border-radius:10px;padding:8px}
.mini-kpi b{font-size:15px;font-weight:600;display:block;margin-top:2px;font-variant-numeric:tabular-nums}
.mini-kanban{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.mini-col{background:var(--surface-2);border-radius:10px;padding:8px}
.mini-card{background:var(--surface);border:1px solid var(--border);border-radius:8px;padding:7px;margin-top:6px;font-size:11.5px;font-weight:500}
.mini-table{font-size:11.5px}
.mt-head,.mt-row{display:grid;grid-template-columns:1.3fr 1fr .8fr 1fr;gap:8px;padding:6px 2px;border-bottom:1px solid var(--border)}
.mt-head{font-size:10.5px;color:var(--text-3);text-transform:none}
.mt-row span:last-child{color:var(--text-3)}
"""

body = '<div class="gallery">' + ''.join(tile(i,n,m,b,bd) for i,n,m,b,bd in tiles) + '</div>'
html = f'''<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>Telas restantes — MonitorBoard</title>
<style>{CSS}{extra_css}</style></head>
<body>
<div class="app">
  <div class="frame"><div class="panel">
    <div class="topbar"><div class="tb-line"><span class="tb-icon">{ic("grid",18)}</span>
      <span class="tb-title">As 12 telas restantes com o mesmo kit</span>
      <span class="tb-meta">as 12 telas que faltavam, com os mesmos tokens</span></div></div>
    <div class="content">{body}</div>
  </div></div>
</div></body></html>'''
(OUT/"gallery.html").write_text(html)
print("wrote gallery.html", len(html))
