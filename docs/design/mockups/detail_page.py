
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
<div class="stats">
  <div class="stat"><div class="k">Tarefas abertas</div><div class="v">9</div></div>
  <div class="stat"><div class="k">Concluídas no mês</div><div class="v">24</div></div>
  <div class="stat"><div class="k">Horas esta semana</div><div class="v">32h</div></div>
  <div class="stat"><div class="k">No time desde</div><div class="v">mar 2025</div></div>
  <div class="stat"><div class="k">Carga atual</div><div class="v">88%%</div></div>
</div>
<div class="det-grid">
  <div>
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
        <div class="ava" style="width:30px;height:30px">AR</div>
        <div style="flex:1">
          <div class="comment-top">Deixar um comentário…</div>
          <div class="comment-tools">
            %s%s%s%s
            <button class="post">Comentar</button>
          </div>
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
      <div class="blk-head"><div class="blk-title">Carga de trabalho</div></div>
      <div class="tip-row">
        <span class="tip">Editar carga</span>
        <button class="pencil">%s</button>
      </div>
      <div class="blk-body" style="margin-top:6px">88%% · 9 tarefas abertas</div>
    </div>
    <div class="blk">
      <div class="blk-head"><div class="blk-title">Notas</div><button class="pencil">%s</button></div>
      <div class="blk-body">Nenhuma</div>
    </div>
  </div>
</div>''' % (ic("chevron-left", 17), ic("users", 16), ic("chevron-down", 14), ic("arrow-up", 15), ic("arrow-down", 15),
             ic("chevron-right", 14), ilustra_docs(),
             ic("smile", 17), ic("at", 17), ic("hash", 17), ic("link", 17),
             ic("more", 16), ic("copy", 14), ic("pencil", 15), ic("plus", 14), ic("pencil", 15), ic("pencil", 15))

page("detalhe.html", "Equipe", "Equipe", "5 de 8 online",
     '<button class="btn ghost">%sHistórico</button><button class="btn">%sExportar</button>' % (ic("clock"), ic("download")),
     body_det)
SIDEBAR_SUB = {}
SIDEBAR_GLOW = False
