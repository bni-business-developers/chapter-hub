// Chapter Hub – Visitor Host. Data: chapter-hub Supabase (portal_state RPC, RLS = coordinators only).
// Sign-in: emailed 6-digit code from hello@. Release does NOT send yet (sending switches on in the next build step).
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ic = (n, cls = '') => `<svg class="${cls}"><use href="#i-${n}"/></svg>`;
const store = { get: (k, d) => JSON.parse(localStorage.getItem('vhp2.' + k) || JSON.stringify(d)), set: (k, v) => localStorage.setItem('vhp2.' + k, JSON.stringify(v)) };
const TITLES = { week: ['Week of 02/12', 'Mission control'], approvals: ['Nothing sends until you release it', 'Approve & release'], guests: ['Registration to membership', 'Guests'],
  followups: ['Thursday call list', 'Follow-up calls'], roster: ['Block 02/12 – 16/12', 'Roster'], how: ['Start here', 'How this works'], settings: ['Chapter set-up', 'Settings'] };
let D, tab = decodeURIComponent(location.hash.slice(1)) || 'week', gStage = 'All', gView = store.get('gview', 'board'), gQ = '', sel = null;
const AV = ['#CF2030', '#25272C', '#3E5C76', '#931522', '#5A5E66', '#17834A', '#A85F00'];
const initials = n => n.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const mem = n => D && D.members && D.members[n];
const avatar = (n, size = '') => { const m = mem(n); return m && m.photo ? `<div class="avatar mem ${size}" title="${esc(n)} · BNI member"><img src="${esc(m.photo)}" alt=""></div>`
  : `<div class="avatar ${size}" style="background:${AV[[...n].reduce((a, c) => a + c.charCodeAt(0), 0) % AV.length]}">${esc(initials(n))}</div>`; };
const who = (n, cls = '') => n && n !== '—' ? `<span class="whoc ${cls}">${avatar(n)}${esc(n)}${mem(n) ? ' <span class="bnimem" title="BNI member">BNI</span>' : ''}</span>` : '<span class="s">—</span>';
const toast = m => { const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = ic('check') + esc(m); document.body.appendChild(t); setTimeout(() => t.remove(), 2800); };
const pill = (cls, t) => `<span class="pill ${cls}">${esc(t)}</span>`;

const sb = supabase.createClient(HUB.url, HUB.anonKey, { auth: { persistSession: true, autoRefreshToken: true } });
let ME = '';
const showLogin = (msg = '') => { $('#login').hidden = false; $('#lmsg').textContent = msg; $('#lemail').focus(); };
$('#lf1').onsubmit = async e => { e.preventDefault(); const em = $('#lemail').value.trim().toLowerCase(); $('#lmsg').textContent = 'Sending…';
  const { data: r, error } = await sb.functions.invoke('request-code', { body: { email: em } });
  const why = (r && r.reason) || (error && error.context && (await error.context.json().catch(() => ({}))).reason);
  if (!r || !r.ok) { $('#lmsg').textContent = why === 'not_listed' ? 'That email isn’t set up yet. Ask a chapter owner to add you.'
    : why === 'too_many' ? 'Too many codes asked for. Wait 15 minutes and try again.' : why === 'bad_email' ? 'Check the email address.' : 'Couldn’t send the code. Try again in a minute.'; return; }
  $('#lf1').hidden = true; $('#lf2').hidden = false; $('#lmsg').textContent = 'Code sent. Check your inbox (and junk).'; $('#lcode').focus(); };
$('#lf2').onsubmit = async e => { e.preventDefault(); const { error } = await sb.auth.verifyOtp({ email: $('#lemail').value.trim().toLowerCase(), token: $('#lcode').value.trim(), type: 'email' });
  if (error) { $('#lmsg').textContent = 'That code didn’t work. Check it or ask for a new one.'; return; } $('#login').hidden = true; boot(); };
$('#lback').onclick = e => { e.preventDefault(); $('#lf2').hidden = true; $('#lf1').hidden = false; $('#lmsg').textContent = ''; };
$('#signout').onclick = async e => { e.preventDefault(); await sb.auth.signOut(); location.reload(); };
async function boot() {
  const { data: { session } } = await sb.auth.getSession(); if (!session) return showLogin();
  if (!(await loadState())) { await sb.auth.signOut(); return showLogin('Your email isn’t on the coordinator list. Ask a chapter owner to add you.'); }
  ME = D.me.name; TITLES.week[0] = 'Week of ' + D.meeting.label.slice(4, 9);
  $('#mename').textContent = ME; $('#merole').textContent = D.me.role === 'owner' ? 'Owner' : 'Coordinator';
  const me = mem(ME); $('#meav').innerHTML = me && me.photo ? `<img src="${me.photo}" alt="">` : esc(initials(ME));
  tick(); setInterval(tick, 30000); render();
}
async function loadState() {
  const m = new URLSearchParams(location.search).get('m');
  const { data, error } = await sb.rpc('portal_state', m ? { p_meeting: m } : {});
  if (error || !data || data.denied) return false;
  const paths = Object.values(data.members).map(x => x.photo).filter(Boolean);
  if (paths.length) { const { data: urls } = await sb.storage.from('member-photos').createSignedUrls(paths, 3600);
    const U = Object.fromEntries((urls || []).filter(u => u.signedUrl).map(u => [u.path, u.signedUrl])); Object.values(data.members).forEach(x => x.photo = U[x.photo] || ''); }
  D = data; return true;
}
boot();
$$('#nav a, #tabbar a').forEach(a => a.onclick = () => go(a.dataset.tab));
$('#tourbtn').onclick = () => startTour();
const go = t => { tab = t; location.hash = encodeURIComponent(t); render(); $('#main').focus({ preventScroll: true }); window.scrollTo({ top: 0 }); };
window.addEventListener('hashchange', () => { const t = decodeURIComponent(location.hash.slice(1)) || 'week'; if (t !== tab) { tab = t; render(); window.scrollTo({ top: 0 }); } });
window.addEventListener('scroll', () => $('.top').classList.toggle('scrolled', scrollY > 8));
document.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeDrawer(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeDrawer(); closeModal(); } if (e.key === '/' && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') { e.preventDefault(); $('#qs').focus(); } });
$('#qs').addEventListener('input', e => { gQ = e.target.value; if (tab !== 'guests') { tab = 'guests'; location.hash = 'guests'; } render(); const i = $('#qs'); i.focus(); });
const openDrawer = h => { $('#dbody').innerHTML = h; $('#drawer').classList.add('open'); $('#drawer').setAttribute('aria-hidden', 'false'); };
const closeDrawer = () => { $('#drawer').classList.remove('open'); $('#drawer').setAttribute('aria-hidden', 'true'); };
const openModal = h => { $('#mbody').innerHTML = h; $('#modal').classList.add('open'); };
const closeModal = () => $('#modal').classList.remove('open');

const meetingAt = () => new Date(D.meeting.date + 'T07:00:00+11:00');
function tick() {
  if (!D) return;
  const ms = meetingAt() - Date.now(), d = Math.max(0, Math.floor(ms / 864e5)), h = Math.max(0, Math.floor(ms / 36e5) % 24), m = Math.max(0, Math.floor(ms / 6e4) % 60);
  D._cd = { d, h, m };
  $('#nextmeet').innerHTML = `<div class="kicker">Next meeting</div><div class="t">${esc(D.meeting.label)}</div><div class="cd">${d}d ${h}h ${m}m to go</div>`;
  $$('.cd-live').forEach(el => el.innerHTML = cdBoxes());
}
const cdBoxes = () => [['d', 'Days'], ['h', 'Hours'], ['m', 'Mins']].map(([k, l]) => `<div class="cd-box"><b>${String(D._cd[k]).padStart(2, '0')}</b><small>${l}</small></div>`).join('');
const apprState = () => store.get('appr', {});
const status = a => apprState()[a.id] || a.status;
const pending = () => D.approvals.filter(a => status(a) !== 'sent');

function render() {
  if (!D) return;
  const base = tab.startsWith('guest/') ? 'guests' : tab;
  $$('#nav a, #tabbar a').forEach(a => a.classList.toggle('on', a.dataset.tab === base));
  $('#cnt-appr').textContent = $('#mcnt-appr').textContent = pending().length || '';
  const f = store.get('fu', {}); $('#cnt-fu').textContent = D.followups.filter(g => !(f[g.name] || {}).called).length || '';
  if (tab.startsWith('guest/')) { const n = tab.slice(6); $('#crumb').textContent = 'Guest profile'; $('#title').textContent = n;
    $('#main').innerHTML = `<div class="fade">${profile(n)}</div>`; wireProfile(n); return; }
  const [k, t] = TITLES[tab] || TITLES.week; $('#crumb').textContent = k; $('#title').textContent = t;
  $('#main').innerHTML = `<div class="fade">${({ week, approvals, guests, followups, roster, how, settings })[tab] ? ({ week, approvals, guests, followups, roster, how, settings })[tab]() : week()}</div>`;
  ({ week: wireWeek, approvals: D.approvals.length ? wireApprovals : null, guests: wireGuests, followups: wireFollowups, roster: wireRoster })[tab]?.();
  if (!store.get('toured', false) && tab === 'week') { store.set('toured', true); setTimeout(startTour, 700); }
}

/* ================= MISSION CONTROL ================= */
function week() {
  const w = D.week, booked = w.filter(x => x.booked).length, p = pending().length, f = store.get('fu', {});
  const called = D.followups.filter(g => (f[g.name] || {}).called).length;
  const checks = [w.every(x => x.welcome === 'sent'), p === 0, booked === w.length, called >= D.followups.length / 2];
  const pct = Math.round(checks.filter(Boolean).length / checks.length * 100), C = 2 * Math.PI * 26;
  const steps = [['Welcomes', 'Wed–Mon', 'done'], ['Follow-up calls', 'Thursday', called ? 'done' : 'now'], ['Booking cut-off', 'Mon COB', 'done'],
    ['Reminders + venue', 'Tue 12pm', p ? 'now' : 'done'], ['Print pack', 'Tue pm', ''], ['Meeting', 'Wed 6:45am', '']];
  const wk = D.weekly, max = Math.max(...wk.map(x => x.visitors + x.subs)), bw = 700 / wk.length;
  const bars = wk.map((x, i) => { const hv = x.visitors / max * 135, hs = x.subs / max * 135, X = i * bw + bw * .22, W = bw * .56;
    return `<g><rect x="${X}" y="${170 - hv - hs}" width="${W}" height="${hs}" rx="4" fill="#C9CCD1"/><rect x="${X}" y="${170 - hv}" width="${W}" height="${hv}" rx="4" fill="#CF2030"/>
    <text x="${X + W / 2}" y="${163 - hv - hs}" text-anchor="middle" font-size="20" font-weight="700" fill="#3C4048">${x.visitors + x.subs}</text>
    <text x="${X + W / 2}" y="190" text-anchor="middle" font-size="17" fill="#6B7079" font-family="Space Mono">${x.date.slice(8)}/${x.date.slice(5, 7)}</text></g>`; }).join('');
  const setup = setupSteps(), sdone = setup.filter(x => x.done).length;
  const tr = D.trend, diff = tr.this_week - tr.last_week;
  const A = D.attention.filter(a => !store.get('dismiss', {})[a.title]);
  return `
  <div class="awards-m">${$('.awards').innerHTML}</div>
  ${sdone < setup.length ? `<div class="card setup"><div><div class="kicker">Getting started</div><b style="font-size:16px">${sdone} of ${setup.length} done</b></div>
    <ol>${setup.map(x => `<li class="${x.done ? 'done' : ''}" data-setup="${x.go}">${x.done ? ic('check') : ''}${esc(x.t)}</li>`).join('')}</ol>
    <button class="btn" id="hidesetup">Hide</button></div>` : ''}
  <div class="hero">
    <div class="card meet"><div class="kicker">Next meeting</div><h3>${esc(D.meeting.label)}</h3>
      <div class="row"><span>${ic('pin')}${esc(D.meeting.venue.join(', '))}</span><span>${ic('clock')}6:45am for 7:00am</span></div>
      <div class="cd-row cd-live">${cdBoxes()}</div></div>
    <div class="card next"><div><div class="kicker">Your next step</div>
      <h3>${p ? `${p} emails are ready for you to check and release` : 'You’re all caught up. Nothing is waiting.'}</h3></div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px">
        <div class="ring"><svg viewBox="0 0 64 64"><circle class="bg" cx="32" cy="32" r="26"/><circle class="fg" cx="32" cy="32" r="26" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct / 100)}" stroke-linecap="round"/></svg><div><b>${pct}%</b><div class="s">week ready</div></div></div>
        ${p ? `<button class="btn primary lg" onclick="go('approvals')">Review &amp; release ${ic('arrow')}</button>` : ''}</div></div>
  </div>
  <div class="grid g4" style="margin-top:16px">
    ${kpi('users', 'Registered', w.length, `${w.filter(x => x.type === 'Visitor').length} visitors · ${w.filter(x => x.type === 'Sub').length} subs <span class="trend ${diff < 0 ? 'down' : 'up'}">${diff < 0 ? '' : '+'}${diff} vs ${esc(tr.last_label.split(' ')[0])}</span>`)}
    ${kpi('check', 'Booked', `${booked}/${w.length}`, 'on TryBooking', booked / w.length)}
    ${kpi('send', 'Waiting for you', p, 'emails to release')}
    ${kpi('phone', 'Calls made', `${called}/${D.followups.length}`, 'this week’s follow-ups', called / D.followups.length)}
  </div>
  <div class="sec-h"><h2>Needs attention</h2><span class="s">${A.filter(a => a.level !== 'ok').length} to check · ${A.filter(a => a.level === 'ok').length} fixed</span></div>
  <div class="card attn">${A.map(a => `<div class="att ${a.level}"><div class="ic">${ic(a.level === 'ok' ? 'check' : a.level === 'bad' ? 'alert' : 'flag')}</div>
    <div><b>${esc(a.title)}</b><div class="s">${esc(a.detail)}</div></div>
    <div style="display:flex;gap:6px"><button class="btn" data-att-go="${esc(a.go || '')}" data-att-g="${esc(a.guest || '')}">${esc(a.action)}</button>${a.level === 'ok' ? `<button class="icon-btn" data-dismiss="${esc(a.title)}" aria-label="Dismiss">${ic('x')}</button>` : ''}</div></div>`).join('')}</div>
  <div class="sec-h"><h2>This week at a glance</h2><span class="s">Red = done · ringed = happening now</span></div>
  <div class="card steps">${steps.map(s => `<div class="step ${s[2]}"><div class="dot">${s[2] === 'done' ? ic('check') : s[2] === 'now' ? ic('clock') : ''}</div><b>${s[0]}</b><small>${s[1]}</small></div>`).join('')}</div>
  <div class="grid g2" style="margin-top:16px">
    <div class="card"><div class="sec-h pad" style="margin:0;padding-bottom:6px"><h2>Who’s registered</h2><span class="s">Click for their history</span></div>
      <div class="people">${w.map(x => `<div class="person" data-g="${esc(x.name)}">${avatar(x.name)}<div class="who" style="display:block"><b>${esc(x.name)}</b><span>${esc(x.company)} · invited by ${x.invited_by ? who(x.invited_by) : 'unknown'}</span></div>
      <div class="tags">${pill(x.type === 'Sub' ? 'info plain' : 'plain', x.type)}${x.booked ? pill('ok', 'Booked') : pill('wait', 'Not booked')}${x.can_join ? pill('no', 'Can’t join') : ''}</div></div>`).join('')}</div></div>
    <div class="card chart"><div style="display:flex;justify-content:space-between;align-items:center"><h2 style="margin:0;font-size:17px;font-weight:800">Guests per meeting</h2>
      <div class="legend"><span><i style="background:#CF2030"></i>Visitors</span><span><i style="background:#C9CCD1"></i>Subs</span></div></div>
      <svg viewBox="0 0 700 200" role="img" aria-label="Guests per meeting, last ${wk.length} meetings">${bars}</svg>
      <div class="s">Last ${wk.length} meetings from BNI Connect. Average ${(wk.reduce((a, x) => a + x.visitors, 0) / wk.length).toFixed(1)} visitors a week.</div></div>
  </div>`;
}
const kpi = (i, l, n, sub, frac) => `<div class="card kpi"><div class="top-row"><span class="kicker">${l}</span><span class="ic">${ic(i)}</span></div><div class="n">${n}</div><div class="s">${sub}</div>${frac !== undefined ? `<div class="bar"><i style="width:${Math.round(frac * 100)}%"></i></div>` : ''}</div>`;
function setupSteps() { const s = store.get('setup', {}), a = apprState();
  return [{ t: 'Take the tour', go: 'tour', done: store.get('toured', false) }, { t: 'Read How this works', go: 'how', done: !!s.how },
    { t: 'Release your first email', go: 'approvals', done: Object.values(a).includes('sent') }, { t: 'Log your first call', go: 'followups', done: Object.keys(store.get('fu', {})).length > 0 }]; }
function wireWeek() {
  $$('[data-setup]').forEach(l => l.onclick = () => l.dataset.setup === 'tour' ? startTour() : go(l.dataset.setup));
  $('#hidesetup')?.addEventListener('click', () => { const s = store.get('setup', {}); s.how = true; store.set('setup', s); store.set('toured', true); store.set('fu', Object.assign({ _: {} }, store.get('fu', {}))); render(); });
  $$('[data-att-go]').forEach(b => b.onclick = () => b.dataset.attG ? go('guest/' + b.dataset.attG) : go(b.dataset.attGo));
  $$('[data-dismiss]').forEach(b => b.onclick = () => { const d = store.get('dismiss', {}); d[b.dataset.dismiss] = 1; store.set('dismiss', d); render(); });
  $$('.person').forEach(r => r.onclick = () => go('guest/' + r.dataset.g));
}

/* ================= APPROVE & RELEASE ================= */
function approvals() {
  if (!D.approvals.length) return `<div class="card" style="padding:40px;text-align:center"><h3>Nothing waiting</h3><p class="s">When an email is ready (welcome, booking reminder, venue order), it appears here for you to approve. Nothing sends until you press Release.</p></div>`;
  const groups = {}; D.approvals.forEach(a => (groups[a.kind] = groups[a.kind] || []).push(a));
  if (!sel || !D.approvals.find(a => a.id === sel)) sel = (pending()[0] || D.approvals[0]).id;
  const a = D.approvals.find(x => x.id === sel), ap = D.approvals.filter(x => status(x) === 'approved').length, wait = D.approvals.filter(x => status(x) === 'waiting').length;
  return `
  <div class="inbox">
    <div class="card qlist">${Object.entries(groups).map(([k, list]) => `
      <div class="qgroup"><div><b style="font-size:14px">${esc(k)}</b><div class="kicker">${esc(list[0].when)}</div></div>
        <button class="btn" style="height:30px;padding:0 10px;font-size:12.5px" data-appgrp="${esc(k)}">Approve ${list.length}</button></div>
      ${list.map(m => { const st = status(m); return `<div class="qitem ${m.id === sel ? 'sel' : ''} ${st === 'sent' ? 'sent' : ''}" data-id="${esc(m.id)}">
        <input type="checkbox" class="cb" data-cb="${esc(m.id)}" ${st !== 'waiting' ? 'checked' : ''} ${st === 'sent' ? 'disabled' : ''} aria-label="Approve email to ${esc(m.person)}">
        <div style="min-width:0;display:flex;gap:10px;align-items:center">${m.kind === 'Roster reminder' ? avatar(m.person) : ''}<div style="min-width:0"><b>${esc(m.person)}</b><span>${esc(m.subject)}</span></div></div>
        ${st === 'sent' ? pill('ok', 'Sent') : st === 'approved' ? pill('info', 'Approved') : pill('wait', 'Waiting')}</div>`; }).join('')}`).join('')}
    </div>
    <div class="card mailview">
      <div class="mailhead"><div class="kicker">${esc(a.kind)} · added ${esc(a.when)}</div><h3>${esc(a.subject)}</h3>
        <dl class="meta"><dt>From</dt><dd>BNI Business Developers &lt;hello@bnibusinessdevelopers.com.au&gt;</dd><dt>To</dt><dd>${esc(a.to)}</dd>${a.cc ? `<dt>CC</dt><dd>${esc(a.cc)}</dd>` : ''}</dl>
        ${a.attachment ? `<div class="attach">${ic('clip')}${esc(a.attachment)}</div>` : ''}</div>
      <div class="mailbody">${a.html}</div>
      <div class="pad" style="border-top:1px solid var(--line);display:flex;gap:10px;justify-content:flex-end">
        <button class="btn">Edit this email</button>
        ${status(a) === 'waiting' ? `<button class="btn primary" data-approve="${esc(a.id)}">${ic('check')}Approve</button>` : status(a) === 'approved' ? `<button class="btn" data-unapprove="${esc(a.id)}">Undo approval</button>` : pill('ok', 'Sent')}
      </div>
    </div>
  </div>
  <p class="s noprint" style="margin:10px 2px 0">On your phone: swipe an email right to approve it, tap it to read it.</p>
  <div class="release-bar"><div><b>${ap} approved</b> <span class="s">· ${wait} still waiting · ${D.approvals.length - ap - wait} sent</span></div>
    <div style="display:flex;gap:8px"><button class="btn ghost" id="appall" ${wait ? '' : 'disabled'}>Approve all</button>
    <button class="btn primary lg" id="release" ${ap ? '' : 'disabled'}>${ic('send')}Release ${ap} email${ap === 1 ? '' : 's'}</button></div></div>`;
}
function wireApprovals() {
  const s = apprState(), save = () => { store.set('appr', s); render(); };
  const mobile = matchMedia('(max-width:760px)').matches;
  $$('.qitem').forEach(r => {
    r.onclick = e => { if (e.target.classList.contains('cb')) return; sel = r.dataset.id; if (mobile) { const m = D.approvals.find(x => x.id === sel);
      openDrawer(`<div class="kicker">${esc(m.kind)} · ${esc(m.when)}</div><h2 style="margin:6px 0 12px;font-size:19px">${esc(m.subject)}</h2><dl class="meta"><dt>To</dt><dd>${esc(m.to)}</dd>${m.cc ? `<dt>CC</dt><dd>${esc(m.cc)}</dd>` : ''}</dl><div class="mailbody" style="padding:16px 0;max-height:none">${m.html}</div>
      ${status(m) === 'waiting' ? `<button class="btn primary lg" style="width:100%;justify-content:center" id="mapp">${ic('check')}Approve</button>` : ''}`);
      $('#mapp')?.addEventListener('click', () => { s[m.id] = 'approved'; store.set('appr', s); closeDrawer(); render(); toast('Approved'); }); } else render(); };
    let x0 = null, dx = 0;
    r.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; dx = 0; r.classList.add('swiping'); }, { passive: true });
    r.addEventListener('touchmove', e => { if (x0 === null) return; dx = Math.max(0, e.touches[0].clientX - x0); r.style.transform = `translateX(${Math.min(dx, 120)}px)`; r.classList.toggle('swiped', dx > 80); }, { passive: true });
    r.addEventListener('touchend', () => { r.classList.remove('swiping'); r.style.transform = ''; if (dx > 80 && status(D.approvals.find(x => x.id === r.dataset.id)) === 'waiting') { s[r.dataset.id] = 'approved'; save(); toast('Approved – swipe more or press Release'); } x0 = null; });
  });
  $$('[data-cb]').forEach(c => c.onchange = () => { s[c.dataset.cb] = c.checked ? 'approved' : 'waiting'; save(); });
  $$('[data-approve]').forEach(b => b.onclick = () => { s[b.dataset.approve] = 'approved'; const nx = D.approvals.find(x => (s[x.id] || x.status) === 'waiting'); if (nx) sel = nx.id; save(); });
  $$('[data-unapprove]').forEach(b => b.onclick = () => { s[b.dataset.unapprove] = 'waiting'; save(); });
  $$('[data-appgrp]').forEach(b => b.onclick = () => { D.approvals.filter(x => x.kind === b.dataset.appgrp && (s[x.id] || x.status) === 'waiting').forEach(x => s[x.id] = 'approved'); save(); });
  $('#appall').onclick = () => { D.approvals.forEach(x => { if ((s[x.id] || x.status) === 'waiting') s[x.id] = 'approved'; }); save(); };
  $('#release').onclick = () => {
    const list = D.approvals.filter(x => s[x.id] === 'approved'), kinds = [...new Set(list.map(x => x.kind))];
    openModal(`<h3>Release ${list.length} emails?</h3><p class="s">They go out from hello@bnibusinessdevelopers.com.au straight away: ${esc(kinds.join(', '))}.</p>
      <div class="sending" id="sendbar" hidden><i></i></div><div class="acts"><button class="btn" id="mcancel">Cancel</button><button class="btn primary" id="mgo">${ic('send')}Yes, release</button></div>`);
    $('#mcancel').onclick = closeModal;
    $('#mgo').onclick = () => { $('#sendbar').hidden = false; requestAnimationFrame(() => $('#sendbar i').style.width = '100%');
      sb.from('outbox').update({ status: 'approved', approved_by: ME, approved_at: new Date().toISOString() }).in('id', list.map(x => Number(x.id))).then(({ error }) => {
        closeModal(); if (error) return toast('Couldn’t save: ' + error.message);
        list.forEach(x => s[x.id] = 'approved'); store.set('appr', s); render(); toast(`${list.length} approved. Sending from hello@ switches on in the next build step – nothing has gone out.`); }); };
  };
}

/* ================= GUESTS (CRM) ================= */
const STAGES = ['Registered', 'Follow-up', 'No-show', 'Applied', 'Joined', 'Not interested', "Can't join"];
const stagePill = s => pill(({ Applied: 'ok', Joined: 'ok', Registered: 'info', 'Follow-up': 'wait', 'No-show': 'wait', 'Not interested': 'no', "Can't join": 'no' })[s] || '', s);
function guests() {
  const list = D.guests.filter(g => (gStage === 'All' || g.stage === gStage) && (!gQ || (g.name + g.company + g.inv).toLowerCase().includes(gQ.toLowerCase())));
  const card = g => `<div class="gcard" data-g="${esc(g.name)}"><div style="display:flex;gap:10px;align-items:center">${avatar(g.name)}<div style="min-width:0"><b>${esc(g.name)}</b><div class="s" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(g.company || '—')}</div></div></div>
    <div class="foot"><span>${esc(g.visited || '')}</span>${g.inv ? who(g.inv) : ''}</div>${g.note ? `<div class="s" style="margin-top:6px">${esc(g.note)}</div>` : ''}</div>`;
  return `
  <div class="funnel">${STAGES.map(s => `<div class="card fstage ${gStage === s ? 'on' : ''}" data-st="${esc(s)}"><b>${D.guests.filter(g => g.stage === s).length}</b><span>${esc(s)}</span></div>`).join('')}</div>
  <div class="toolbar"><div class="seg"><button data-v="board" class="${gView === 'board' ? 'on' : ''}">${ic('board')}Board</button><button data-v="table" class="${gView === 'table' ? 'on' : ''}">${ic('list')}Table</button></div>
    ${gStage !== 'All' ? `<button class="btn" data-st="All">Showing ${esc(gStage)} · clear</button>` : ''}${gQ ? `<span class="s">Search: “${esc(gQ)}” · ${list.length} found</span>` : ''}</div>
  ${gView === 'board' ? `<div class="board">${STAGES.filter(s => gStage === 'All' || s === gStage).map(s => { const c = list.filter(g => g.stage === s); return `<div class="col"><div class="col-h"><span>${esc(s)}</span><span class="pill plain">${c.length}</span></div>${c.map(card).join('') || '<div class="s" style="padding:6px">Nobody here</div>'}</div>`; }).join('')}</div>`
  : `<div class="card"><table class="t"><thead><tr><th>Guest</th><th>Stage</th><th>Visits</th><th>Invited by</th><th>Contact</th><th>Notes</th></tr></thead><tbody>
    ${list.map(g => `<tr class="click" data-g="${esc(g.name)}"><td><div class="namecell">${avatar(g.name)}<div><b>${esc(g.name)}</b><span>${esc(g.company)}</span></div></div></td><td>${stagePill(g.stage)}</td><td>${esc(g.visited)}</td><td>${who(g.inv)}</td><td>${esc(g.phone)}<br><span class="s">${esc(g.email)}</span></td><td class="s">${esc(g.note)}</td></tr>`).join('')}</tbody></table></div>`}`;
}
function wireGuests() {
  $$('[data-st]').forEach(c => c.onclick = () => { gStage = gStage === c.dataset.st ? 'All' : c.dataset.st; render(); });
  $$('[data-v]').forEach(b => b.onclick = () => { gView = b.dataset.v; store.set('gview', gView); render(); });
  $$('[data-g]').forEach(r => r.onclick = () => go('guest/' + r.dataset.g));
}
function guestDrawer(name) {
  const g = D.guests.find(x => x.name === name) || {}, w = D.week.find(x => x.name === name), fu = store.get('fu', {})[name] || {};
  const reg = !!w, att = !reg && !['No-show', "Can't join"].includes(g.stage);
  const steps = [['Registered in BNI Connect', true], ['Welcome email', reg ? w.welcome === 'sent' : true], ['Booked on TryBooking', reg ? w.booked : att], ['Tuesday reminder', !reg],
    ['Came to the meeting', att], ['Thank-you email', att], ['Follow-up call', !!fu.called], [g.stage === 'Applied' ? 'Applied to join' : 'Decision', ['Applied', 'Joined', 'Not interested'].includes(g.stage)]];
  const now = steps.findIndex(s => !s[1]);
  openDrawer(`<div class="dh">${avatar(name, '')}<div><h2>${esc(name)}</h2><div class="s">${esc(g.company || w?.company || '')}</div><div style="margin-top:6px">${stagePill(g.stage || 'Registered')}</div></div></div>
  <div class="facts">${[['Invited by', g.inv || w?.invited_by || '—'], ['Visits', g.visited || '—'], ['Phone', g.phone || w?.phone || '—'], ['Email', g.email || w?.email || '—']].map(([k, v]) => `<div class="fact"><div class="kicker">${k}</div><div>${esc(v)}</div></div>`).join('')}</div>
  ${g.note ? `<div class="fact" style="margin-bottom:10px"><div class="kicker">Notes</div><div>${esc(g.note)}</div></div>` : ''}${fu.note ? `<div class="fact" style="margin-bottom:10px"><div class="kicker">Call notes</div><div>${esc(fu.note)}</div></div>` : ''}
  <div class="kicker" style="margin:18px 0 10px">Journey</div><div class="journey">${steps.map((s, i) => `<div class="jstep ${s[1] ? 'done' : i === now ? 'now' : ''}"><div class="dot">${s[1] ? ic('check') : ''}</div><b>${esc(s[0])}</b></div>`).join('')}</div>`);
}

/* ================= FOLLOW-UP CALLS ================= */
function followups() {
  const f = store.get('fu', {}), done = D.followups.filter(g => (f[g.name] || {}).called).length, n = D.followups.length;
  const grp = { Applied: 'Priority – has applied', 'Follow-up': 'Visited – call to book back in', 'No-show': 'Registered but didn’t show' };
  let lastG = '';
  return `
  <div class="card progress"><div><div class="kicker">This week</div><b style="font-size:20px">${done} of ${n} called</b></div><div class="track"><i style="width:${n ? done / n * 100 : 0}%"></i></div>
    <button class="btn noprint" onclick="window.print()">${ic('print')}Print / PDF</button></div>
  <p class="s" style="margin:12px 2px">Only people who <b>can</b> join are listed. Members, people from a member’s business and taken categories are left off automatically. Tap an outcome as you go – it saves to their record.</p>
  <div class="card">${D.followups.map((g, i) => { const x = f[g.name] || {}; const head = grp[g.stage] !== lastG ? (lastG = grp[g.stage], `<div class="callgrp"><b>${esc(lastG)}</b><span class="kicker">${D.followups.filter(y => y.stage === g.stage).length} people</span></div>`) : '';
    return head + `<div class="call ${x.called ? 'done' : ''}">${avatar(g.name)}<div><b>${esc(g.name)}</b><div class="why">${esc(g.company)} · invited by ${who(g.inv)}${g.note ? ' · ' + esc(g.note) : ''}</div></div>
    <div><a href="tel:${esc((g.phone || '').replace(/\s/g, ''))}">${esc(g.phone || '—')}</a><div class="why">${esc(g.email)}</div></div>
    <div class="outs">${[['called', 'Called', ''], ['interested', 'Interested', 'g'], ['not', 'Not interested', 'r'], ['left', 'Left message', '']].map(([k, l, c]) => `<button class="out ${c} ${x[k] ? 'on' : ''}" data-n="${esc(g.name)}" data-k="${k}">${x[k] ? ic('check') : ''}${l}</button>`).join('')}</div>
    <textarea class="note" rows="1" data-n="${esc(g.name)}" placeholder="Add a note – what did they say?">${esc(x.note || '')}</textarea></div>`; }).join('')}</div>`;
}
function wireFollowups() {
  const f = store.get('fu', {}), save = () => store.set('fu', f);
  $$('.out').forEach(b => b.onclick = () => { const r = f[b.dataset.n] = f[b.dataset.n] || {}; r[b.dataset.k] = !r[b.dataset.k];
    if (r[b.dataset.k]) logEvent(b.dataset.n, 'call', ({ called: 'Called', interested: 'Called – interested', not: 'Called – not interested', left: 'Called – left a message' })[b.dataset.k]);
    if (['interested', 'not', 'left'].includes(b.dataset.k) && r[b.dataset.k]) r.called = true; if (b.dataset.k === 'interested' && r.interested) r.not = false; if (b.dataset.k === 'not' && r.not) r.interested = false; save(); render(); });
  $$('.note').forEach(t => t.onchange = () => { (f[t.dataset.n] = f[t.dataset.n] || {}).note = t.value; save(); if (t.value.trim()) logEvent(t.dataset.n, 'note', 'Call note added', t.value.trim()); });
}

/* ================= ROSTER ================= */
let rWeek = null;
function roster() {
  const R2 = D.roster2; rWeek = rWeek || R2.weeks[0];
  const ppl = r => r.people || r.weekly[rWeek] || [];
  const all = [...new Set(R2.roles.flatMap(ppl))];
  const card = n => { const m = mem(n) || {}; return `<div class="pp ${['Andrew Ottewill', 'Jose Chavez'].includes(n) ? 'vh' : ''}">${avatar(n)}<div><b>${esc(n)}</b><span>${esc(m.specialty || (['Andrew Ottewill', 'Jose Chavez'].includes(n) ? 'Visitor Host team' : 'Member'))}</span></div></div>`; };
  const wl = d => new Date(d + 'T12:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: '2-digit', month: '2-digit' });
  return `
  <div class="card rhead"><div><div class="kicker">Meeting-day team · block ${esc(R2.block)}</div><h3>${all.length} people on for ${esc(wl(rWeek))}</h3>
    <div class="stack">${all.slice(0, 12).map(n => avatar(n)).join('')}${all.length > 12 ? `<div class="more">+${all.length - 12}</div>` : ''}</div></div>
    <div class="wk" role="tablist">${R2.weeks.map(w => `<button class="${w === rWeek ? 'on' : ''}" data-wk="${w}">${esc(wl(w))}</button>`).join('')}</div></div>
  <div class="rtl">${R2.roles.map(r => `<div class="rtime"><b>${esc(r.time)}</b></div><div class="rcol"><div class="card rcard"><div class="ric">${ic(r.icon)}</div>
    <div><h4>${esc(r.role)}${r.weekly ? ' <span class="pill wait plain" style="margin-left:6px">changes weekly</span>' : ''}</h4><div class="what">${esc(r.what)}</div><div class="ppl">${ppl(r).map(card).join('')}</div></div></div></div>`).join('')}</div>
  <div class="card fillrow">${ic('swap')}<div style="flex:1;min-width:200px"><b>Fill-ins for ${esc(wl(rWeek))}</b><div class="s">If someone can’t make it, they organise a replacement – these people are first to ask.</div></div>
    <div class="ppl">${(R2.fill_in[rWeek] || []).map(card).join('')}</div></div>
  <div class="card pad" style="margin-top:16px;display:flex;gap:12px;align-items:center">${ic('bolt')}<div><b>Reminders are automatic.</b> <span class="s">Everyone rostered gets a reminder on Tuesday at 11am once you release it.</span></div></div>`;
}
function wireRoster() { $$('[data-wk]').forEach(b => b.onclick = () => { rWeek = b.dataset.wk; render(); }); }

/* ================= HOW THIS WORKS ================= */
function how() { const st = store.get('setup', {}); if (!st.how) { st.how = true; store.set('setup', st); }
  const E = (who, when, t, d = '') => `<div class="ev ${who}"><div class="ic">${ic(who === 'auto' ? 'bolt' : 'user')}</div><div><div class="when">${esc(when)}</div><b>${esc(t)}</b>${d ? `<div class="s">${esc(d)}</div>` : ''}</div></div>`;
  return `
  <div class="how-intro">
    <div class="card"><div class="n">01</div><h3>The portal does the routine work</h3><div class="s">It checks registrations and bookings, writes every email and builds the print pack, on a fixed weekly rhythm.</div></div>
    <div class="card"><div class="n">02</div><h3>You check and press Release</h3><div class="s">Nothing goes out until you approve it. A red number in the menu means something is waiting.</div></div>
    <div class="card"><div class="n">03</div><h3>You make the calls</h3><div class="s">Thursday’s list only holds people who can join. Tap the outcome and add a note – it builds each guest’s history.</div></div>
  </div>
  <div class="sec-h"><h2>What happens when</h2><div class="legend"><span><i style="background:#3E5C76"></i>Automatic</span><span><i style="background:#CF2030"></i>You do this</span></div></div>
  <div class="card pad tl">
    <div class="day"><div class="d"><b>Wednesday</b><span>after the meeting</span></div><div>${E('auto', 'Once the VP marks attendance', 'Attendance pulled from BNI Connect')}${E('auto', 'Straight after', 'Thank-yous, “we missed you” emails and next week’s welcomes are written')}${E('you', 'Wednesday', 'Release thank-yous and welcomes', 'Approve & release → Approve all → Release')}</div></div>
    <div class="day"><div class="d"><b>Thursday</b><span>call day</span></div><div>${E('auto', '9:00am', 'Follow-up call list built', 'Only people who can join')}${E('you', 'Any time this week', 'Make the calls', 'Tap Called / Interested / Not interested / Left message and add notes')}</div></div>
    <div class="day"><div class="d"><b>Fri – Mon</b><span>registrations</span></div><div>${E('auto', 'Every few hours', 'New registrations checked; a welcome is written for each')}${E('auto', 'Monday', 'TryBooking checked: bookings, drinks, dietaries')}${E('you', 'When the red number appears', 'Release new welcomes')}</div></div>
    <div class="day"><div class="d"><b>Tuesday</b><span>pack day</span></div><div>${E('auto', '8:00am', 'Booking reminders written for anyone not booked')}${E('auto', '8:00am', 'Weekly check email: what sent, what bounced, anything stuck')}${E('auto', '11:00am', 'Roster reminders and the venue pack built', 'Seating, sign-in sheet, coffee list, roles')}${E('you', 'By 12:00pm', 'Release reminders and the venue order')}${E('you', 'Afternoon', 'Print the pack', 'Three copies of the sign-in sheet')}${E('auto', '5:00pm', 'One numbers update to the venue – only if numbers changed')}</div></div>
    <div class="day"><div class="d"><b>Wednesday</b><span>meeting day</span></div><div>${E('you', '6:15am', 'Arrive, set up the sign-in table', 'Roster team: set-up 6:00, meet and greet 6:30, mic 6:45')}</div></div>
  </div>
  <div class="grid g2" style="margin-top:16px">
    <div><div class="sec-h" style="margin-top:0"><h2>Your week in 6 steps</h2></div><div class="card">${['Wednesday after the meeting – release thank-yous and welcomes', 'Thursday – make the follow-up calls', 'Whenever the red number shows – release new welcomes', 'Tuesday by 12pm – release reminders and the venue order', 'Tuesday afternoon – print the pack', 'Wednesday 6:15am – arrive and set up'].map((t, i) => `<label class="check"><input type="checkbox" class="cb"><div><span class="kicker">Step ${i + 1}</span><div>${esc(t)}</div></div></label>`).join('')}</div></div>
    <div><div class="sec-h" style="margin-top:0"><h2>The rules</h2></div>
      <details open><summary>Who can join</summary><p>One person per category. Members (any chapter), anyone from a member’s own business, and anyone whose category is taken can visit but aren’t chased to join. Neither are people who said no, or subs.</p></details>
      <details><summary>Who gets credit (“Invited by”)</summary><p>Whoever registered the guest in BNI Connect – subs included. They’re CC’d on the welcome. No name listed? The coordinator’s name is used so the chapter still gets the credit.</p></details>
      <details><summary>Fees and cut-off</summary><p>$45 for visitors via TryBooking or at the door. Subs use coupon SUB-BusDev (free). Orders by COB Monday. Venue order Tuesday 12pm, one update at 5pm only if numbers change.</p></details>
      <details><summary>Seating</summary><p>Tables of 8. Visitors on Tables 1–3 beside their inviter (max 3 a table). Members rotate weekly. Subs take the member’s seat.</p></details>
      <details><summary>Something went wrong?</summary><p>Tuesday’s check email lists anything that bounced or got stuck. A bounced email shows in red on the guest so you can fix the address and resend.</p></details>
    </div>
  </div>`;
}

/* ================= SETTINGS ================= */
function settings() {
  const C = (n, ok, d) => `<div class="conn"><div><b>${n}</b><div class="s">${d}</div></div>${ok ? pill('ok', 'Connected') : pill('wait', 'Set-up needed')}</div>`;
  return `<div class="grid g2">
    <div class="card set"><h3>People who can log in</h3><div class="conn"><div style="display:flex;gap:10px;align-items:center">${avatar('Andrew Ottewill')}<div><b>Andrew Ottewill</b><div class="s">Coordinator</div></div></div>${pill('ok', 'Active')}</div>
      <div class="conn"><div style="display:flex;gap:10px;align-items:center"><div class="avatar" style="background:#C9CCD1">?</div><div><b>Second coordinator</b><div class="s">To be named</div></div></div>${pill('wait', 'Invite')}</div><p class="s">Sign-in is a code emailed to you. No passwords.</p></div>
    <div class="card set"><h3>Connections</h3>${C('BNI Connect', true, 'Registrations and attendance')}${C('TryBooking', true, 'Bookings, drinks, dietaries')}${C('Microsoft 365 · hello@', false, 'Sending emails – waiting on the chapter admin')}</div>
    <div class="card set"><h3>Venue</h3><div>${esc(D.meeting.venue.join(', '))}</div><div class="s" style="margin-top:6px">Booking link ${esc(D.meeting.trybooking)} · venue order Tuesday 12pm</div></div>
    <div class="card set"><h3>Meeting dates</h3><div>Last meeting of 2026: <b>Wed 16/12</b></div><div class="s" style="margin-top:6px">Christmas break from 19/12 · restart date to be confirmed. No emails go out in break weeks.</div></div>
    <div class="card set" style="grid-column:1/-1"><h3>Email templates</h3><div class="chips">${['Welcome – visitor', 'Welcome – sub', 'Booking reminder', 'Day-before reminder', 'Roster reminder', 'Venue order', 'Thank-you – visitor', 'Thank-you – sub', 'We missed you', 'Follow-up list'].map(t => `<span class="chip">${t}</span>`).join('')}</div><p class="s">All emails send from hello@bnibusinessdevelopers.com.au, signed “Visitor Host Team”. Edit a template once and every future email uses it.</p></div>
  </div>`;
}

/* ================= JOURNEY LOG + GUEST PROFILE ================= */
function logEvent(name, kind, title, detail = '') { const L = store.get('events', {}); const now = new Date(), p = n => String(n).padStart(2, '0');
  (L[name] = L[name] || []).push({ at: `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}T${p(now.getHours())}:${p(now.getMinutes())}`, kind, title, by: ME, detail, src: 'Portal' }); store.set('events', L);
  const g = D.guests.find(x => x.name === name); if (g && g.id) sb.from('events').insert({ guest_id: g.id, kind, title, detail, by_who: ME, source: 'Portal' }).then(({ error }) => error && toast('Couldn’t save to the database: ' + error.message)); }
const allEvents = n => [...(D.log[n] || []), ...(store.get('events', {})[n] || [])].sort((a, b) => b.at.localeCompare(a.at));
const KIND = { visit: ['flag', 'Visits'], email: ['mail', 'Emails'], call: ['phone', 'Calls'], note: ['note', 'Notes'], alert: ['alert', 'Alerts'], reg: ['cal', 'Registrations'], list: ['list', 'Lists'] };
const fmtDay = iso => new Date(iso.slice(0, 10) + 'T12:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
const fmtTime = iso => iso.length > 10 ? new Date(iso).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' }).replace(' ', '').toLowerCase() : '';
let logF = 'all';
function profile(name) {
  const g = D.guests.find(x => x.name === name) || { name, stage: 'Registered' }, w = D.week.find(x => x.name === name), ev = allEvents(name);
  const phone = g.phone || w?.phone || '', email = g.email || w?.email || '', inv = g.inv || w?.invited_by || '';
  const visits = ev.filter(e => e.kind === 'visit').length, emails = ev.filter(e => e.kind === 'email' && /sent|resent/i.test(e.title) && !/not sent/i.test(e.title)).length, calls = ev.filter(e => e.kind === 'call').length;
  const last = ev.find(e => ['call', 'email', 'visit'].includes(e.kind));
  const next = g.stage === 'Applied' ? 'Invite back and book for the next meeting' : g.stage === 'No-show' ? 'Call to rebook – they registered but didn’t come' : g.stage === 'Registered' ? (w && !w.booked ? 'Make sure they book on TryBooking before the cut-off' : 'See them at the meeting') : g.stage === 'Follow-up' ? 'Call to invite them back' : g.stage === "Can't join" || g.stage === 'Not interested' ? 'No action – kept for the record' : 'Keep in touch';
  const shown = ev.filter(e => logF === 'all' || e.kind === logF); let lastDay = '';
  return `<button class="back" onclick="go('guests')">${ic('arrow')}All guests</button>
  <div class="card phead">${avatar(name)}<div><h2>${esc(name)}</h2><div class="s" style="margin:2px 0 8px">${esc(g.company || w?.company || '')}${inv ? ' · invited by ' + who(inv, 'lg') : ''}</div>${stagePill(g.stage)} ${g.note ? `<span class="s">· ${esc(g.note)}</span>` : ''}</div>
    <div class="pacts">${phone ? `<a class="btn" href="tel:${esc(phone.replace(/\s/g, ''))}">${ic('phone')}Call</a>` : ''}${email ? `<a class="btn" href="mailto:${esc(email)}">${ic('mail')}Email</a>` : ''}
      <button class="btn primary" id="bookbtn">${ic('cal')}Book for next meeting</button></div></div>
  <div class="pgrid"><div style="display:flex;flex-direction:column;gap:16px">
    <div class="card nextact"><div class="kicker">Next action</div><b>${esc(next)}</b>${phone ? `<a class="btn primary" href="tel:${esc(phone.replace(/\s/g, ''))}">${ic('phone')}Call ${esc(name.split(' ')[0])}</a>` : ''}</div>
    <div class="card pad"><div class="facts" style="margin:0">${[['Phone', phone || '—'], ['Email', email || '—'], ['Visits', visits], ['Emails sent', emails], ['Calls', calls], ['Last contact', last ? fmtDay(last.at) : '—']].map(([k, v]) => `<div class="fact"><div class="kicker">${k}</div><div>${esc(v)}</div></div>`).join('')}</div></div>
    <div class="card pad"><div class="kicker" style="margin-bottom:10px">Journey</div>${journey(name, g, w)}</div></div>
    <div class="card log"><div class="sec-h pad" style="margin:0;padding-bottom:4px"><h2>Activity log</h2><span class="s">${ev.length} entries · who, what, when</span></div>
      <div class="addnote"><select id="nkind"><option value="call">Call</option><option value="note">Note</option><option value="email">Email (sent outside the portal)</option></select><input id="ntext" placeholder="What happened? e.g. Called – will come on 09/12"><button class="btn primary" id="nadd">${ic('plus')}Add</button></div>
      <div class="logf">${['all', ...Object.keys(KIND)].filter(k => k === 'all' || ev.some(e => e.kind === k)).map(k => `<button class="lchip ${logF === k ? 'on' : ''}" data-lf="${k}">${k === 'all' ? 'Everything' : KIND[k][1]} ${k === 'all' ? ev.length : ev.filter(e => e.kind === k).length}</button>`).join('')}</div>
      ${shown.map(e => { const d = e.at.slice(0, 10), head = d !== lastDay ? (lastDay = d, `<div class="lday">${fmtDay(e.at)}</div>`) : '';
        return head + `<div class="lev k-${e.kind}"><div class="ic">${ic((KIND[e.kind] || ['note'])[0])}</div><div><b>${esc(e.title)}</b>${e.by ? `<div class="meta2">by ${mem(e.by) ? who(e.by) : esc(e.by)}</div>` : ''}${e.detail ? `<div class="det">${esc(e.detail)}</div>` : ''}<span class="src">Source: ${esc(e.src)}</span></div><div class="tm">${fmtTime(e.at)}</div></div>`; }).join('') || '<p class="s pad">Nothing logged yet.</p>'}
    </div></div>`;
}
function journey(name, g, w) {
  const ev = allEvents(name), has = k => ev.some(e => e.kind === k), reg = !!w, f = store.get('fu', {})[name] || {};
  const sent = ev.some(e => e.kind === 'email' && /sent|resent/i.test(e.title) && !/not sent/i.test(e.title));
  const steps = reg ? [['Registered for ' + D.meeting.label.slice(4, 9), true], ['Welcome sent', sent], ['Booked on TryBooking', w.booked], ['At the meeting', false], ['Followed up', false], ['Decision', false]]
    : [['Registered', true], ['Welcome sent', sent || has('visit')], ['Booked', has('visit')], ['Came to a meeting', has('visit')], ['Followed up', has('call') || !!f.called],
    [g.stage === 'Applied' ? 'Applied' : g.stage === 'Joined' ? 'Joined' : 'Decision', ['Applied', 'Joined', 'Not interested'].includes(g.stage)]];
  const now = steps.findIndex(s => !s[1]);
  return `<div class="journey">${steps.map((s, i) => `<div class="jstep ${s[1] ? 'done' : i === now ? 'now' : ''}"><div class="dot">${s[1] ? ic('check') : ''}</div><b>${esc(s[0])}</b></div>`).join('')}</div>`;
}
function wireProfile(name) {
  $$('[data-lf]').forEach(b => b.onclick = () => { logF = b.dataset.lf; render(); });
  $('#nadd').onclick = () => { const t = $('#ntext').value.trim(); if (!t) return $('#ntext').focus(); const k = $('#nkind').value; logEvent(name, k, k === 'call' ? 'Call logged' : k === 'email' ? 'Email logged' : 'Note added', t); render(); toast('Added to the log'); };
  $('#ntext').onkeydown = e => { if (e.key === 'Enter') $('#nadd').click(); };
  $('#bookbtn').onclick = async () => {
    const g = D.guests.find(x => x.name === name) || {}, w = D.week.find(x => x.name === name) || {}, email = g.email || w.email;
    if (!email) return toast('No email address for ' + name + ' – add it before inviting them back.');
    const { data: nm } = await sb.from('meetings').select('meeting_date').gt('meeting_date', new Date().toISOString().slice(0, 10)).eq('is_break', false).order('meeting_date').limit(1).maybeSingle();
    if (!nm) return toast('No upcoming meeting is set up yet.');
    const md = nm.meeting_date, long = new Date(md + 'T12:00:00').toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' });
    const inv = g.inv && g.inv !== '—' ? g.inv : (w.invited_by || ''), invm = mem(inv), cc = invm && invm.email ? invm.email : '';
    const { data: t } = await sb.from('templates').select('subject, body_html').eq('key', 'invite_back').single();
    const fill = s => s.replaceAll('{{first}}', esc(name.split(' ')[0])).replaceAll('{{meeting_long}}', long).replaceAll('{{inviter_first}}', esc(inv ? inv.split(' ')[0] : 'us'));
    openModal(`<h3>Invite ${esc(name.split(' ')[0])} back to ${esc(long)}?</h3><p class="s">This adds an invite email to <b>Approve &amp; release</b>, to ${esc(email)}${cc ? ', CC ' + esc(inv) : ''}. Nothing is sent until it's approved and released.</p>
      <div class="acts"><button class="btn" id="mcancel">Cancel</button><button class="btn primary" id="mgo">${ic('cal')}Add to Approve &amp; release</button></div>`);
    $('#mcancel').onclick = closeModal;
    $('#mgo').onclick = async () => {
      const { error } = await sb.from('outbox').insert({ template_key: 'invite_back', guest_id: g.id || null, meeting_date: md, to_email: email, cc: cc || null, subject: fill(t.subject), body_html: fill(t.body_html), status: 'waiting' });
      closeModal();
      if (error) return toast(/duplicate|unique/i.test(error.message) ? name + ' already has an invite waiting for ' + long + '.' : 'Couldn’t add it: ' + error.message);
      logEvent(name, 'email', 'Invite back to ' + long + ' added for approval', cc ? 'CC ' + inv : '');
      await loadState(); render(); toast('Invite added to Approve & release.'); };
  };
}

/* ================= FIRST-LOGIN TOUR ================= */
const TOUR = [
  ['#nav a[data-tab="week"], #tabbar a[data-tab="week"]', 'Mission control', 'Start here every time. It shows the next meeting, what needs your attention, and your one next step.'],
  ['#nav a[data-tab="approvals"], #tabbar a[data-tab="approvals"]', 'Approve & release', 'Every email waits here for you. Read it, approve it, then press Release. The red number shows how many are waiting.'],
  ['#nav a[data-tab="guests"], #tabbar a[data-tab="guests"]', 'Guests', 'Every visitor from registration to joining. Open anyone to see their full history: visits, emails, calls and notes, with who did what and when.'],
  ['#nav a[data-tab="followups"], #tabbar a[data-tab="followups"]', 'Follow-up calls', 'A fresh list every Thursday, only people who can join. Tap the outcome after each call and it saves to their history.'],
  ['#nav a[data-tab="how"], #tabbar a[data-tab="how"]', 'How this works', 'The whole week laid out: what happens automatically and what you do. Come back here any time you’re unsure.'],
  ['.awards, .awards-m', 'Our chapter', 'Chapter of the Year 2024–25, with the highest retention and highest thank-you-for-closed-business in the region. Worth mentioning to visitors.'],
];
function startTour(i = 0) {
  document.querySelector('.tour')?.remove();
  if (i >= TOUR.length) { store.set('toured', true); render(); return toast('You’re ready. Start with Mission control.'); }
  const [sel, h, p] = TOUR[i], el = [...document.querySelectorAll(sel)].find(e => e.offsetParent !== null) || document.body, r = el.getBoundingClientRect();
  const t = document.createElement('div'); t.className = 'tour';
  const tipTop = Math.min(innerHeight - 230, Math.max(16, r.top)), tipLeft = r.right + 18 + 340 < innerWidth ? r.right + 18 : Math.max(16, r.left);
  t.innerHTML = `<div class="hole" style="left:${r.left - 6}px;top:${r.top - 6}px;width:${r.width + 12}px;height:${r.height + 12}px"></div>
    <div class="tip" style="left:${tipLeft}px;top:${r.right + 18 + 340 < innerWidth ? tipTop : Math.min(innerHeight - 230, r.bottom + 14)}px" role="dialog" aria-label="Tour step ${i + 1}">
    <div class="kicker">Step ${i + 1} of ${TOUR.length}</div><h3>${esc(h)}</h3><p>${esc(p)}</p>
    <div class="row2"><div class="dots">${TOUR.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('')}</div>
    <div style="display:flex;gap:8px"><button class="btn" data-t="skip">Skip</button><button class="btn primary" data-t="next">${i === TOUR.length - 1 ? 'Finish' : 'Next'}</button></div></div></div>`;
  document.body.appendChild(t);
  t.querySelector('[data-t="next"]').onclick = () => startTour(i + 1);
  t.querySelector('[data-t="skip"]').onclick = () => startTour(TOUR.length);
}
