/**
 * Prints do app, tela por tela, nos dois temas (#302).
 *
 *   APP_URL=http://localhost:1420 node docs/design/screenshots/app/gerar.mjs
 *
 * Usa `puppeteer-core` e o Chrome do sistema. Roda com o app em modo de
 * demonstração (`VITE_MOCKS=1`) para o conteúdo ser o mesmo a cada geração.
 */
import puppeteer from 'puppeteer-core';

const TELAS = [
  ["01-visao-geral","Visão geral"], ["02-caixa-de-entrada","Caixa de entrada"], ["03-tarefas","Tarefas"],
  ["04-projetos","Projetos"], ["05-calendario","Calendário"], ["06-equipe","Equipe"],
  ["07-contratacao","Contratação"], ["08-relatorios","Relatórios"], ["09-financeiro","Financeiro"],
  ["10-okr","OKR"], ["11-pulse","Pulse"], ["12-gestao","Gestão"],
  ["13-notificacoes","Notificações"], ["14-comunicados","Comunicados"], ["15-feedback","Feedback"],
  ["16-configuracoes","Configurações"],
];
const BASE = new URL(".", import.meta.url).pathname.replace(/\/$/, "");

const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', args:['--no-sandbox'], headless:'new', defaultViewport:{width:1280,height:900, deviceScaleFactor:1}});

for (const tema of ["claro","escuro"]) {
  const p = await b.newPage();
  await p.evaluateOnNewDocument((t)=>{try{localStorage.setItem('inserth:tema',t);localStorage.setItem('inserth:idioma','pt');}catch{}}, tema);
  await p.goto(process.env.APP_URL ?? 'http://localhost:1420/',{waitUntil:'networkidle0',timeout:60000});
  await new Promise(r=>setTimeout(r,3500));
  for (const [arquivo, rotulo] of TELAS) {
    const ok = await p.evaluate((r)=>{
      const b=[...document.querySelectorAll('.sidebar .nav-link')].find(e=>(e.textContent||'').trim().startsWith(r));
      if(!b) return false; b.click(); return true;
    }, rotulo);
    await new Promise(r=>setTimeout(r,1200));
    // tira o foco do clique: anel de foco no print é ruído, não estado do app
    await p.evaluate(()=>{ if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
    await new Promise(r=>setTimeout(r,150));
    await p.screenshot({path:`${BASE}/${tema}/${arquivo}.png`});
    console.log(tema, arquivo, ok ? 'ok' : 'NAO ACHOU');
  }
  await p.close();
}
await b.close();
