// script do painel (antes embutido no index.html; a CSP passou a recusar script embutido — varredura de 21/11/2026)
(function(){
'use strict';
const $ = (s) => document.querySelector(s);
const REPO = 'iaclicheart/monitor';
const TOKEN_KEY = 'monitor-gh-token';

const store = { get(k){ try { return localStorage.getItem(k); } catch { return null; } }, set(k,v){ try { localStorage.setItem(k,v); } catch {} }, del(k){ try { localStorage.removeItem(k); } catch {} } };

const ICON = {
  up: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6.2 5 8.6l4.5-5"/></svg>',
  warn: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 2.5v4.2"/><circle cx="6" cy="9.3" r=".4" fill="currentColor"/></svg>',
  down: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="m3 3 6 6m0-6-6 6"/></svg>',
  none: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="6" cy="6" r="3.5" stroke-dasharray="1.6 1.6"/></svg>',
  sun: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="8" cy="8" r="3"/><path d="M8 1.5v1.3M8 13.2v1.3M1.5 8h1.3M13.2 8h1.3M3.4 3.4l.9.9M11.7 11.7l.9.9M3.4 12.6l.9-.9M11.7 4.3l.9-.9"/></svg>',
  moon: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M13.5 9.6A5.8 5.8 0 0 1 6.4 2.5a5.8 5.8 0 1 0 7.1 7.1Z"/></svg>',
  mac: '<svg viewBox="0 0 16 16" fill="none" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"><rect x="2" y="3" width="12" height="8" rx="1.2"/><path d="M5.5 13.5h5"/></svg>',
  cloud: '<svg viewBox="0 0 16 16" fill="none" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"><path d="M4.5 12.5h7a3 3 0 0 0 .4-6A4.2 4.2 0 0 0 3.8 7.4 2.6 2.6 0 0 0 4.5 12.5Z"/></svg>',
  alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3 2.5 20h19L12 3Z"/><path d="M12 10v4.5" stroke-linecap="round"/><circle cx="12" cy="17.2" r=".6" fill="currentColor"/></svg>',
};
const LABEL = { up: 'No ar', warn: 'Atenção', down: 'Fora', unknown: 'Sem visão', none: 'Sem dados' };
const TAGC = { up: 't-ok', warn: 't-warn', down: 't-bad', unknown: 't-pend', none: 't-pend' };
const BARC = { up: 'b-ok', warn: 'b-warn', down: 'b-bad', unknown: 'b-pend', none: 'b-pend' };
ICON.unknown = ICON.none;
const RANK = { up: 0, warn: 1, down: 2 };
const worst = (l) => l.reduce((a, b) => (RANK[b] > RANK[a] ? b : a), 'up');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = (u) => /^https:\/\//.test(u || '') ? u : null;
const ago = (iso) => {
  if (!iso) return '—';
  const s = Math.round((Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return 'agora';
  if (s < 3600) return `há ${Math.round(s / 60)} min`;
  if (s < 86400) return `há ${Math.round(s / 3600)} h`;
  return `há ${Math.round(s / 86400)} d`;
};
function toast(msg){ const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), msg.length > 80 ? 12000 : 3200); }

// ── TEMA ──
function paintTheme(){ const dark = document.documentElement.getAttribute('data-theme') !== 'light'; $('#themeBtn').innerHTML = dark ? ICON.sun : ICON.moon; }
$('#themeBtn').onclick = () => {
  const cur = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', cur); store.set('clicheart-theme', cur); paintTheme();
};
paintTheme();

// ── TELAS ──
function show(s){
  $('#loginScreen').style.display = s === 'login' ? '' : 'none';
  $('#appScreen').style.display = s === 'app' ? '' : 'none';
  $('.bg-mesh').classList.toggle('login-mode', s === 'login');
}
// ── DADOS: dois modos, um modelo só ──
// item = { id, name, what, url, deps, kind, status, detail, ms, since, upPct, spark, sparkLabel, sparkStep }
async function ghFile(path, ref){
  const r = await fetch(`https://api.github.com/repos/${REPO}/contents/${path}${ref ? '?ref=' + ref : ''}`, {
    headers: { authorization: `Bearer ${store.get(TOKEN_KEY)}`, accept: 'application/vnd.github.raw+json' }, cache: 'no-store' });
  if (r.status === 401 || r.status === 403) { const e = new Error('chave'); e.auth = true; throw e; }
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`GitHub respondeu ${r.status}`);
  return r.json();
}
async function loadGithub(){
  const [targets, status, projetos] = await Promise.all([ghFile('targets.json'), ghFile('status.json', 'status'), ghFile('projetos.json').catch(() => null)]);
  if (!targets) { const e = new Error('chave'); e.auth = true; throw e; }
  const HIST_N = 48;
  const conv = (kind) => (t) => {
    const gh = status?.items?.[t.id];
    const st = gh?.status || 'none';
    let detail = gh?.detail || 'Aguardando a primeira notícia do vigia da Cloudflare.';
    if (gh?.divergencia) detail += ` · ${gh.divergencia}`;
    const hist = gh?.hist || [];
    const seen = hist.filter((v) => v !== 3);
    const pct = seen.length ? Math.round(seen.filter((v) => v < 2).length / seen.length * 1000) / 10 : null;
    return { id: t.id, name: t.name, what: t.what, deps: t.deps || [], kind, status: st, detail, ms: gh?.ms, since: gh?.since,
      upPct: pct, upLabel: 'última semana', spark: hist.slice(-HIST_N), sparkLabel: `últimas ${Math.min(HIST_N, hist.length) || HIST_N} horas`, sparkStep: 60 };
  };
  const inc = status?.incidents && !Array.isArray(status.incidents) ? Object.entries(status.incidents).map(([id, i]) => ({ id, ...i })) : [];
  // Modelos do Power BI: não estão no targets.json, o monitor acha sozinho e grava no status.json.
  const pbi = Object.entries(status?.items || {}).filter(([, v]) => v.kind === 'powerbi').map(([id, v]) => {
    const hist = v.hist || [];
    const seen = hist.filter((x) => x !== 3);
    return { id, name: v.name, what: v.ws ? `Workspace ${v.ws}` : '', deps: [], kind: 'powerbi', status: v.status || 'none', detail: v.detail || '', since: v.since,
      upPct: seen.length ? Math.round(seen.filter((x) => x < 2).length / seen.length * 1000) / 10 : null, upLabel: 'última semana',
      spark: hist.slice(-HIST_N), sparkLabel: `últimas ${Math.min(HIST_N, hist.length) || HIST_N} horas`, sparkStep: 60 };
  });
  // Domínios (validade no registro, conferida pelo GitHub 1x/dia — lib/dominios.mjs, 26/11/2026)
  const dom = Object.entries(status?.items || {}).filter(([, v]) => v.kind === 'dominio').map(([id, v]) => ({ id, name: v.name, kind: 'dominio',
    status: v.status || 'none', detail: v.detail || '', vence: v.vence || null, dias: v.dias ?? null, afeta: v.afeta || '', renovar: v.renovar || '', since: v.since, deps: [] }));
  return { items: [...targets.softwares.map(conv('software')), ...targets.fornecedores.map(conv('fornecedor')), ...pbi, ...dom],
    updatedAt: status?.updatedAt, incidents: inc, closed: status?.closed || [], cfBeat: status?.vigias?.cloudflare?.updatedAt || null,
    ghRun: status ? { at: status.updatedAt, ok: true, url: status.runUrl } : null,
    projetos: projetos?.projetos || [], fases: projetos?.fases || [], testadoresIssue: projetos?.testadoresIssue || null,
    testers: projetos?.testadoresIssue ? await lerTestadores(projetos.testadoresIssue).catch(() => null) : null };
}

// Quem está testando: guardado numa issue do repositório (#N em projetos.json → testadoresIssue). A chave do site
// só precisa de "Issues: Read and write" para editar — isso não dá acesso ao código nem aos segredos do monitor.
const ghApi = (path, opts = {}) => fetch(`https://api.github.com/repos/${REPO}${path}`, { cache: 'no-store', ...opts,
  headers: { authorization: `Bearer ${store.get(TOKEN_KEY)}`, accept: 'application/vnd.github+json', ...(opts.body ? { 'content-type': 'application/json' } : {}) } });
const blocoTestadores = (body) => { const m = /```json\s*([\s\S]*?)```/.exec(body || ''); try { return m ? JSON.parse(m[1]) : null; } catch { return null; } };
async function lerTestadores(n){
  const r = await ghApi(`/issues/${n}`);
  if (!r.ok) return null; // chave sem permissão de issues: usa o projetos.json
  return blocoTestadores((await r.json()).body) || {};
}
async function salvarTestadores(id, texto){
  const nomes = texto.split(',').map((x) => x.trim().slice(0, 80)).filter(Boolean).slice(0, 10);
  const semPerm = new Error('Sua chave ainda não pode editar. No GitHub: Settings › Developer settings › Fine-grained tokens › a chave do monitor › Edit › Permissions › Issues: Read and write › Update. Depois é só salvar de novo.');
  const r = await ghApi(`/issues/${data.testadoresIssue}`); // relê na hora para não apagar a edição de outra pessoa
  if (r.status === 401 || r.status === 403 || r.status === 404) throw semPerm;
  if (!r.ok) throw new Error(`GitHub respondeu ${r.status}`);
  const issue = await r.json();
  const atual = blocoTestadores(issue.body) || {};
  if (nomes.length) atual[id] = nomes; else delete atual[id];
  const novo = /```json[\s\S]*?```/.test(issue.body) ? issue.body.replace(/```json[\s\S]*?```/, '```json\n' + JSON.stringify(atual, null, 1) + '\n```')
    : `${issue.body || ''}\n\n\`\`\`json\n${JSON.stringify(atual, null, 1)}\n\`\`\`\n`;
  const w = await ghApi(`/issues/${data.testadoresIssue}`, { method: 'PATCH', body: JSON.stringify({ body: novo }) });
  if (w.status === 401 || w.status === 403 || w.status === 404) throw semPerm;
  if (!w.ok) throw new Error(`GitHub respondeu ${w.status}`);
  data.testers = atual;
}
let editando = null; // id do projeto cujos testadores estão sendo editados (pausa a atualização automática)

// Fase do projeto (Alpha, Beta, Homologado...) e quem está testando — vem do projetos.json.
function faseTag(p){
  const f = (data.fases || []).find((x) => x.id === p?.fase);
  const tag = f ? `<span class="fase f-${esc(f.id)}" data-tip="${esc(f.explica)}">${esc(f.nome)}</span>` : '<span class="fase f-nada">fase a definir</span>';
  return tag + (p && p.confirmado === false ? '<span class="a-confirmar">a confirmar</span>' : '');
}
const listaTestadores = (p) => (data.testers && p ? (data.testers[p.id] || []) : (p?.testando || []));
const testando = (p) => { const l = listaTestadores(p); return l.length ? l.map(esc).join(', ') : '—'; };
function projetoDo(it){
  const ps = (data.projetos || []).filter((p) => p.monitor === it.id);
  return ps.find((p) => p.id === it.id) || ps[0] || null;
}

// ── RENDER ──
let view = 'geral', data = null;
function strip(it){
  const n = 48;
  const sp = it.spark || [];
  const pad = Array(Math.max(0, n - sp.length)).fill(null);
  const names = it.kind === 'powerbi' ? ['em dia', 'atenção', 'não atualizou', 'sem visão'] : ['no ar', 'atenção', 'fora', 'sem visão'];
  const cells = [...pad, ...sp.slice(-n)].map((v, i) => {
    const mins = (n - 1 - i) * it.sparkStep;
    const when = !it.sparkStep ? (i === n - 1 ? 'última ronda' : `${n - 1 - i} ronda(s) antes`) : mins === 0 ? 'agora' : mins < 60 ? `${mins} min atrás` : `${Math.round(mins / 60 * 10) / 10} h atrás`;
    return `<i class="${v == null ? '' : 's' + v}" data-tip="${v == null ? 'sem dado' : `${when}: ${names[v]}`}"></i>`;
  }).join('');
  return `<div class="strip">${cells}</div><div class="strip-lbl"><span>${it.sparkLabel}</span><span>agora</span></div>`;
}
function card(it, ctx){
  const st = it.status;
  const deps = it.deps.map((d) => ctx.byId[d]).filter(Boolean);
  const depsDown = deps.filter((d) => d.status === 'down');
  const usedBy = ctx.usedBy[it.id] || [];
  // O site mostra só o nome dos sistemas, sem link: ninguém chega a eles por aqui.
  const url = null;
  const title = url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(it.name)}</a>` : esc(it.name);
  return `<div class="panel ${st}"><div class="kbar ${BARC[st]}"></div>
    <div class="it-top"><div class="it-name" title="${esc(it.name)}">${title}</div><span class="tag ${TAGC[st]}">${ICON[st]}${(it.kind === 'powerbi' && { up: 'Em dia', down: 'Não atualizou' }[st]) || LABEL[st]}</span></div>
    ${it.what ? `<div class="it-what">${esc(it.what)}</div>` : ''}
    ${(() => { const p = it.kind === 'software' ? projetoDo(it) : null; return p ? `<div class="proj-fase">${faseTag(p)}<span>testando: ${testando(p)}</span></div>` : ''; })()}
    <div class="it-detail">${esc(it.detail)}</div>
    ${depsDown.length && st !== 'down' ? `<div class="affected">Pode ser afetado: ${depsDown.map((d) => esc(d.name)).join(', ')} com problema</div>` : ''}
    ${strip(it)}
    <div class="it-stats">
      <span>${it.upPct == null ? '—' : String(it.upPct).replace('.', ',') + '%'} ${it.kind === 'powerbi' ? 'em dia' : 'no ar'} (${it.upLabel || '24 h'})</span>
      ${it.ms ? `<span>${it.ms} ms</span>` : ''}
      ${st !== 'none' && st !== 'unknown' && it.since ? `<span>${st === 'up' ? 'estável' : 'assim'} ${ago(it.since)}</span>` : ''}
    </div>
    ${deps.length ? `<div class="chips">${deps.map((d) => `<span class="chip ${d.status}">${esc(d.name.replace(/ \(.*\)$/, ''))}</span>`).join('')}</div>` : ''}
    ${usedBy.length ? `<div class="used">Usado por: ${usedBy.map(esc).join(', ')}</div>` : ''}
  </div>`;
}
function render(){
  if (!data) return;
  const items = data.items;
  const byId = Object.fromEntries(items.map((i) => [i.id, i]));
  const usedBy = {};
  for (const it of items) if (it.kind === 'software') for (const d of it.deps) (usedBy[d] ||= []).push(it.name);
  const ctx = { byId, usedBy };
  const order = { down: 0, warn: 1, unknown: 2, none: 3, up: 4 };
  const sorted = (kind) => items.filter((i) => i.kind === kind).sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name, 'pt-BR'));
  const sw = sorted('software'), fn = sorted('fornecedor'), pb = sorted('powerbi');
  const dm = items.filter((i) => i.kind === 'dominio').sort((a, b) => (a.dias ?? 1e9) - (b.dias ?? 1e9) || a.name.localeCompare(b.name, 'pt-BR'));
  const dmDown = dm.filter((i) => i.status === 'down');
  const sistemas = items.filter((i) => i.kind !== 'powerbi' && i.kind !== 'dominio');
  const down = sistemas.filter((i) => i.status === 'down'), warn = sistemas.filter((i) => i.status === 'warn');
  const pbDown = pb.filter((i) => i.status === 'down');
  const count = (l, s) => l.filter((i) => i.status === s).length;

  document.title = down.length ? `(${down.length}) FORA — Monitor | Clicheart` : pbDown.length ? `(${pbDown.length}) Power BI — Monitor | Clicheart` : dmDown.length ? `(${dmDown.length}) Domínio — Monitor | Clicheart` : 'Monitor de Sistemas | Clicheart';
  document.querySelectorAll('.v-tab').forEach((b) => {
    b.classList.toggle('on', b.dataset.view === view);
    const n = b.dataset.view === 'softwares' ? count(sw, 'down') : b.dataset.view === 'fornecedores' ? count(fn, 'down') : b.dataset.view === 'powerbi' ? pbDown.length : b.dataset.view === 'dominios' ? dmDown.length : b.dataset.view === 'incidentes' ? data.incidents.length : 0;
    const base = b.textContent.replace(/\d+$/, '').trim();
    b.innerHTML = esc(base) + (n ? `<span class="cnt">${n}</span>` : '');
  });

  const gr = data.ghRun;
  const cfAge = data.cfBeat ? Date.now() - Date.parse(data.cfBeat) : null;
  const cfCls = cfAge == null ? 'warn' : cfAge <= 2 * 3600e3 ? 'ok' : 'bad';
  const cfVal = cfAge == null ? 'Sem notícia' : cfCls === 'ok' ? 'Ativo' : 'Calado';
  const kpis = `<div class="kgrid">
    <div class="kc"><div class="kbar ${count(sw, 'down') ? 'b-bad' : count(sw, 'up') === sw.length ? 'b-ok' : 'b-warn'}"></div><div class="klbl">Softwares no ar</div><div class="kval">${count(sw, 'up')}<span style="font-size:1rem;color:var(--m);font-weight:600"> / ${sw.length}</span></div><div class="kfoot">sites, agentes e contêineres</div></div>
    <div class="kc"><div class="kbar ${count(fn, 'down') ? 'b-bad' : count(fn, 'warn') ? 'b-warn' : 'b-ok'}"></div><div class="klbl">Fornecedores operacionais</div><div class="kval">${count(fn, 'up')}<span style="font-size:1rem;color:var(--m);font-weight:600"> / ${fn.length}</span></div><div class="kfoot">${count(fn, 'warn')} com atenção</div></div>
    ${pb.length ? `<div class="kc"><div class="kbar ${pbDown.length ? 'b-bad' : count(pb, 'up') === pb.length ? 'b-ok' : 'b-warn'}"></div><div class="klbl">Power BI em dia</div><div class="kval">${count(pb, 'up')}<span style="font-size:1rem;color:var(--m);font-weight:600"> / ${pb.length}</span></div><div class="kfoot">atualizações agendadas no horário</div></div>` : ''}
    <div class="kc"><div class="kbar ${down.length ? 'b-bad' : 'b-ok'}"></div><div class="klbl">Fora do ar</div><div class="kval ${down.length ? 'bad' : 'ok'}">${down.length}</div><div class="kfoot">${data.incidents.length} incidente(s) aberto(s)</div></div>
    <div class="kc"><div class="kbar ${warn.length ? 'b-warn' : 'b-ok'}"></div><div class="klbl">Atenção</div><div class="kval ${warn.length ? 'warn' : 'ok'}">${warn.length}</div><div class="kfoot">lento ou problema parcial</div></div>
    <div class="kc"><div class="kbar b-${cfCls === 'ok' ? 'ok' : cfCls === 'warn' ? 'warn' : 'bad'}"></div><div class="klbl">Vigia da Cloudflare</div><div class="kval sm ${cfCls}">${cfVal}</div><div class="kfoot">confere a cada 5 min${data.cfBeat ? ` · notícia ${ago(data.cfBeat)}` : ''}</div></div>
    <div class="kc"><div class="kbar b-ok"></div><div class="klbl">Confirmação e e-mail</div><div class="kval sm">GitHub</div><div class="kfoot">${gr ? `última ${ago(gr.at)}${safeUrl(gr.url) ? ` · <a href="${esc(gr.url)}" target="_blank" rel="noopener noreferrer">ver</a>` : ''}` : 'aguardando'}</div></div>
  </div>`;
  const alert = (down.length ? `<div class="alert">${ICON.alert}<div><b>${down.length === 1 ? '1 item fora do ar' : down.length + ' itens fora do ar'}</b><div>${down.map((d) => esc(d.name)).join(' · ')}</div></div></div>` : '')
    + (pbDown.length ? `<div class="alert">${ICON.alert}<div><b>Power BI: ${pbDown.length === 1 ? '1 modelo não atualizou' : pbDown.length + ' modelos não atualizaram'}</b><div>${pbDown.map((d) => esc(d.name)).join(' · ')}</div></div></div>` : '')
    + (dmDown.length ? `<div class="alert">${ICON.alert}<div><b>${dmDown.length === 1 ? '1 domínio para renovar' : dmDown.length + ' domínios para renovar'}</b><div>${dmDown.map((d) => `${esc(d.name)} (${esc(d.detail.split(' · ')[0])})`).join(' · ')}</div></div></div>` : '');
  const dataBR = (iso) => (iso ? new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : '—');
  const rotDom = { up: 'Em dia', warn: 'Atenção', down: 'Renovar', unknown: 'Sem visão', none: 'Sem dados' };
  const secDom = `<div class="sec-h"><h3>Domínios</h3><small>${count(dm, 'up')} de ${dm.length} em dia · consultado no registro uma vez por dia</small></div>
    <div class="panel"><div class="scroll"><table><thead><tr><th>Domínio</th><th>Vence em</th><th>Faltam</th><th>Situação</th><th>Se vencer, para</th><th>Onde renovar</th></tr></thead><tbody>${dm.map((d) =>
      `<tr><td><b>${esc(d.name)}</b></td><td>${dataBR(d.vence)}</td><td>${d.dias == null ? '—' : d.dias < 0 ? 'venceu' : `${d.dias} dia${d.dias === 1 ? '' : 's'}`}</td><td><span class="tag ${TAGC[d.status]}">${ICON[d.status] || ICON.none}${rotDom[d.status]}</span></td><td class="muted" style="white-space:normal;min-width:10rem">${esc(d.afeta || '')}</td><td class="muted" style="white-space:normal;min-width:10rem">${esc(d.renovar || '')}${d.status === 'unknown' || /não consigo consultar/.test(d.detail) ? `<div>${esc(d.detail)}</div>` : ''}</td></tr>`).join('')}</tbody></table></div></div>
    <div class="panel" style="margin-top:.7rem"><div class="it-what" style="font-size:.78rem;line-height:1.6">
      <b>Como funciona:</b> uma vez por dia o monitor consulta a data de vencimento no registro de cada domínio
      (registro.br para os .br; o registro do .me para o axonapp.me). Com <b>60 dias ou menos</b> fica em atenção aqui;
      com <b>30 dias ou menos</b> sai e-mail, com lembrete por semana e, na última semana, por dia, até renovar.
      Quando a data muda (renovou), chega um e-mail confirmando. Domínio .br vencido sai do ar: site e e-mail param.
    </div></div>`;
  const notaPbi = `<div class="panel" style="margin-top:.7rem"><div class="it-what" style="font-size:.78rem;line-height:1.6">
      <b>Como o monitor confere o Power BI:</b> ele aprende sozinho os horários agendados de cada modelo (últimas 2 semanas)
      e avisa quando um horário passa 1h30 sem a atualização rodar. Ele vê <b>se rodou</b>, pelo registro de atividades da
      Microsoft, mas não o resultado: se rodar e der erro, isso só aparece no ESKO_BI - Nordeste, o único modelo em que o
      acesso do monitor pode ler o histórico. Modelo novo entra aqui sozinho.
    </div></div>`;
  const sec = (title, sub, list) => `<div class="sec-h"><h3>${title}</h3><small>${sub}</small></div><div class="igrid">${list.map((i) => card(i, ctx)).join('')}</div>`;
  const dur = (a, b) => { const m = Math.round((Date.parse(b) - Date.parse(a)) / 60000); return m < 60 ? `${m} min` : m < 1440 ? `${Math.round(m / 6) / 10} h` : `${Math.round(m / 144) / 10} dias`; };
  const incid = `<div class="sec-h"><h3>Incidentes abertos</h3><small>cada um gerou um e-mail; fecham sozinhos quando o item volta</small></div>
    <div class="panel"><div class="scroll">${data.incidents.length ? `<table><thead><tr><th>Incidente</th><th>Desde</th><th>Motivo</th></tr></thead><tbody>${data.incidents.map((i) =>
      `<tr><td><b>${esc(i.name)}</b>${i.members?.length ? `<div class="it-what">${esc(i.members.join(', '))}</div>` : ''}</td><td class="muted">${ago(i.openedAt)}</td><td class="muted" style="white-space:normal">${esc(i.detail || '')}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Nenhum incidente aberto.</div>'}</div></div>
    <div class="sec-h"><h3>Resolvidos</h3><small>os últimos ${Math.min(20, (data.closed || []).length)}</small></div>
    <div class="panel"><div class="scroll">${(data.closed || []).length ? `<table><thead><tr><th>Incidente</th><th>Quando</th><th>Durou</th></tr></thead><tbody>${data.closed.slice(0, 20).map((i) =>
      `<tr><td>${esc(i.name)}</td><td class="muted">${ago(i.openedAt)}</td><td class="muted">${dur(i.openedAt, i.closedAt)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Nada resolvido ainda.</div>'}</div></div>
    <div class="panel" style="margin-top:.7rem"><div class="it-what" style="font-size:.78rem;line-height:1.6">
      <b>Quem vigia:</b> o vigia da Cloudflare, a cada 5 minutos. <b>Quando sai e-mail:</b> só quando o item fica fora pelo
      tempo mínimo (5 min nos nossos sistemas, 20 min nos fornecedores) e o GitHub confirma a queda de fora. Se só um dos
      dois não abre, é a rede dele: aparece como divergência, sem e-mail. <b>Sem visão</b> (cinza) é quando quem confere
      não consegue olhar: não é queda. Três ou mais sistemas da VPS fora juntos viram um aviso só, "Servidor da VPS".
      Lembrete de "continua fora": uma vez por dia. Este painel é atualizado de hora em hora (e na hora, quando algo muda).
      <b>Power BI:</b> vira incidente quando uma atualização agendada passa 1h30 do horário sem rodar.
    </div></div>`;

  const ordemFase = ['homologacao', 'beta', 'alpha', 'desenvolvimento', 'ideia', 'homologado', 'pausado', 'descontinuado'];
  const projs = [...(data.projetos || [])].sort((a, b) => {
    const oa = ordemFase.indexOf(a.fase), ob = ordemFase.indexOf(b.fase);
    return (oa < 0 ? 99 : oa) - (ob < 0 ? 99 : ob) || a.nome.localeCompare(b.nome, 'pt-BR');
  });
  const noAr = (p) => { const m = p.monitor && byId[p.monitor]; return m ? `<span class="tag ${TAGC[m.status]}">${ICON[m.status]}${LABEL[m.status]}</span>` : '<span class="muted">—</span>'; };
  const resumoFases = (data.fases || []).map((f) => ({ f, n: projs.filter((p) => p.fase === f.id).length })).filter((x) => x.n)
    .map((x) => `<span class="fase f-${esc(x.f.id)}" data-tip="${esc(x.f.explica)}">${esc(x.f.nome)} · ${x.n}</span>`).join('');
  const aConfirmar = projs.filter((p) => p.confirmado === false).length;
  const secProj = `<div class="sec-h"><h3>Projetos</h3><small>${projs.length} projetos, publicados ou não${aConfirmar ? ` · ${aConfirmar} com fase a confirmar` : ''}</small></div>
    <div class="fases-resumo">${resumoFases}</div>
    <div class="panel"><div class="scroll"><table><thead><tr><th>Projeto</th><th>Fase</th><th>Quem está testando</th><th>Onde está</th><th>No ar</th><th>Observação</th></tr></thead><tbody>${projs.map((p) =>
      `<tr><td style="white-space:normal;min-width:12rem"><b>${esc(p.nome)}</b></td><td>${faseTag(p)}</td><td style="white-space:normal;min-width:11rem">${editando === p.id
        ? `<div class="testers-edit"><input id="testersInput" maxlength="300" value="${esc(listaTestadores(p).join(', '))}" placeholder="nomes separados por vírgula"><button class="btn-mini pri" data-salvar-testers="${esc(p.id)}">Salvar</button><button class="btn-mini" data-cancelar-testers>Cancelar</button></div>`
        : `${testando(p)}${data.testadoresIssue ? `<button class="btn-mini" data-editar-testers="${esc(p.id)}">editar</button>` : ''}`}</td><td class="muted" style="white-space:normal">${esc(p.onde || '—')}</td><td>${noAr(p)}</td><td class="muted" style="white-space:normal;min-width:10rem">${esc(p.obs || '')}</td></tr>`).join('')}</tbody></table></div></div>
    <div class="panel" style="margin-top:.7rem"><div class="it-what" style="font-size:.78rem;line-height:1.6">
      <b>Fases:</b> ${(data.fases || []).map((f) => `<b>${esc(f.nome)}</b> = ${esc(f.explica)}`).join(' · ')}.
      "A confirmar" = fase e testadores sugeridos pelo histórico, ainda não confirmados pelo dono.
    </div></div>`;
  let body = '';
  const secPb = pb.length ? sec('Power BI', `${count(pb, 'up')} de ${pb.length} em dia`, pb) : '';
  if (view === 'geral') body = kpis + alert + sec('Softwares', `${count(sw, 'up')} de ${sw.length} no ar`, sw) + secPb + sec('Fornecedores', `${count(fn, 'up')} de ${fn.length} operacionais`, fn);
  else if (view === 'dominios') body = dm.length ? secDom : '<div class="empty">Aguardando a primeira consulta dos domínios.</div>';
  else if (view === 'powerbi') body = (pb.length ? secPb : '<div class="empty">Aguardando a primeira conferência do Power BI.</div>') + notaPbi;
  else if (view === 'softwares') body = alert + sec('Softwares', `${count(sw, 'up')} de ${sw.length} no ar`, sw);
  else if (view === 'fornecedores') body = sec('Fornecedores', `${count(fn, 'up')} de ${fn.length} operacionais`, fn);
  else if (view === 'projetos') body = projs.length ? secProj : '<div class="empty">Lista de projetos ainda não publicada.</div>';
  else body = incid;
  $('#main').innerHTML = `<div class="wrap">${body}</div>`;
  $('#hDate').textContent = data.updatedAt ? `atualizado ${ago(data.updatedAt)}` : 'aguardando o vigia';
}

let busy = false;
async function refresh(){
  if (busy || editando) return;
  try {
    data = await loadGithub();
    show('app'); render();
  } catch (e) {
    if (e.auth) { store.del(TOKEN_KEY); show('login'); loginErr('Chave inválida ou sem permissão de leitura no repositório monitor.'); shake(); return; }
    if ($('#loginScreen').style.display !== 'none') { loginErr('Sem conexão com o GitHub agora. Tente novamente.'); return; }
    toast('Sem conexão com o GitHub agora.');
  }
}

// ── LOGIN (site) ──
// erro e tremida no padrão do kit (cl-login/login.js); o olho da chave é ligado pelo próprio kit (data-cl-olho)
function loginErr(msg){ clLogin.erro($('#loginErr'), msg); if (msg) $('#tokInp').setAttribute('aria-invalid', 'true'); else $('#tokInp').removeAttribute('aria-invalid'); }
function shake(){ clLogin.treme($('#loginCard')); }
$('#loginForm').onsubmit = async (ev) => {
  ev.preventDefault();
  const tok = $('#tokInp').value.trim();
  loginErr('');
  if (!tok) { loginErr('Cole a sua chave de acesso.'); shake(); $('#tokInp').focus(); return; }
  if (!/^(github_pat_|ghp_)[A-Za-z0-9_]{20,}$/.test(tok)) { loginErr('Isso não parece uma chave do GitHub. Ela começa com github_pat_.'); shake(); $('#tokInp').focus(); return; }
  const btn = $('#loginBtn');
  btn.disabled = true; btn.innerHTML = '<span class="cl-giro" aria-hidden="true"></span>Entrando…';
  store.set(TOKEN_KEY, tok);
  await refresh();
  btn.disabled = false; btn.textContent = 'Entrar'; $('#tokInp').value = '';
  if ($('#loginScreen').style.display !== 'none') $('#tokInp').focus();
};
// Sair: apaga a chave deste navegador e volta para a entrada (o botão sumiu por engano em d1e5fee, junto com o modo do Mac)
$('#btnOut').onclick = () => {
  store.del(TOKEN_KEY); data = null; loginErr(''); show('login');
  if ($('#tokInp').type === 'text') document.querySelector('[data-cl-olho="tokInp"]').click();   // chave volta escondida, olho em sincronia
  setTimeout(() => $('#tokInp').focus(), 80);
};

document.querySelectorAll('.v-tab').forEach((b) => b.onclick = () => { editando = null; view = b.dataset.view; render(); $('#main').scrollTop = 0; });
// Editar "quem está testando" (aba Projetos)
$('#main').addEventListener('click', async (e) => {
  const ed = e.target.closest('[data-editar-testers]'), sv = e.target.closest('[data-salvar-testers]'), cc = e.target.closest('[data-cancelar-testers]');
  if (ed) { editando = ed.dataset.editarTesters; render(); const i = $('#testersInput'); if (i) { i.focus(); i.select(); } }
  else if (cc) { editando = null; render(); }
  else if (sv) {
    sv.disabled = true; sv.textContent = 'Salvando…';
    try { await salvarTestadores(sv.dataset.salvarTesters, $('#testersInput').value); editando = null; render(); toast('Salvo.'); }
    catch (err) { sv.disabled = false; sv.textContent = 'Salvar'; toast(err.message); }
  }
});
$('#main').addEventListener('keydown', (e) => {
  if (e.target.id !== 'testersInput') return;
  if (e.key === 'Enter') { e.preventDefault(); $('[data-salvar-testers]')?.click(); }
  if (e.key === 'Escape') { editando = null; render(); }
});
const tip = $('#tip');
document.addEventListener('mousemove', (e) => {
  const t = e.target.closest && e.target.closest('[data-tip]');
  if (!t) { tip.style.display = 'none'; return; }
  tip.textContent = t.dataset.tip; tip.style.display = 'block';
  tip.style.left = Math.min(e.clientX + 12, innerWidth - tip.offsetWidth - 8) + 'px';
  tip.style.top = e.clientY + 14 + 'px';
});

// ── INÍCIO ──
$('#modeChip').innerHTML = `<span class="chip-av">${ICON.cloud}</span><span>Cloudflare</span>`;
if (store.get(TOKEN_KEY)) refresh(); else { show('login'); setTimeout(() => $('#tokInp').focus(), 80); }
setInterval(() => { if (store.get(TOKEN_KEY)) refresh(); }, 60000);
})();
