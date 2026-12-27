// Chapter Hub – Visitor Host. Data: chapter-hub Supabase (portal_state RPC, RLS = coordinators only).
// Sign-in: emailed 6-digit code from hello@. Release hands emails to the send-outbox function; hub_settings.send_mode decides
// whether they go nowhere (off), only to the test inbox (test) or to the real people (live).
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ic = (n, cls = '') => `<svg class="${cls}"><use href="#i-${n}"/></svg>`;
const store = { get: (k, d) => JSON.parse(localStorage.getItem('vhp2.' + k) || JSON.stringify(d)), set: (k, v) => localStorage.setItem('vhp2.' + k, JSON.stringify(v)) };
const TITLES = { week: ['Week of 02/12', 'Mission control'], approvals: ['Nothing sends until you release it', 'Approve & release'], guests: ['Registration to membership', 'Guests'],
  followups: ['Thursday call list', 'Follow-up calls'], roster: ['Meeting-day duties', 'Roster'], how: ['Start here', 'How this works'], settings: ['Chapter set-up', 'Settings'] };
let D, tab = decodeURIComponent(location.hash.slice(1)) || 'week', gStage = 'All', gView = store.get('gview', 'board'), gQ = '', sel = null;
const AV = ['#CF2030', '#25272C', '#3E5C76', '#931522', '#5A5E66', '#17834A', '#A85F00'];
const initials = n => n.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const mem = n => D && D.members && D.members[n];
const avatar = (n, size = '') => { const m = mem(n); return m && m.photo ? `<div class="avatar mem ${size}" title="${esc(n)} · BNI member"><img src="${esc(m.photo)}" alt=""></div>`
  : `<div class="avatar ${size}" style="background:${AV[[...n].reduce((a, c) => a + c.charCodeAt(0), 0) % AV.length]}">${esc(initials(n))}</div>`; };
const who = (n, cls = '') => n && n !== '—' ? `<span class="whoc ${cls}">${avatar(n)}${esc(n)}${mem(n) ? ' <span class="bnimem" title="BNI member">BNI</span>' : ''}</span>` : '<span class="s">—</span>';
const toast = m => { const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = ic('check') + esc(m); document.body.appendChild(t); setTimeout(() => t.remove(), Math.max(2800, String(m).length * 60)); };
const pill = (cls, t) => `<span class="pill ${cls}">${esc(t)}</span>`;

const sb = supabase.createClient(HUB.url, HUB.anonKey, { auth: { persistSession: true, autoRefreshToken: true } });
// PRACTICE (?practice=1): visitor tables come from the "practice" schema (dummy guests); emails go only to the test inbox.
const PRACTICE = new URLSearchParams(location.search).has('practice');
const PT = new Set(['meetings', 'guests', 'registrations', 'followups', 'events', 'outbox', 'roster', 'roster_spares']);
const tbl = n => PRACTICE && PT.has(n) ? sb.schema('practice').from(n) : sb.from(n);
let PR = null; // practice status { step, steps, said }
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
  if (PRACTICE && !D.meeting) { await sb.functions.invoke('practice', { body: { action: 'reset' } }); await loadState(); } // first visit: set up the practice week
  const md = (D.send || {}).mode; $("#modebadge").innerHTML = "<i></i>Live data · " + (md === "live" ? "emails sending" : md === "test" ? "test mode: emails go only to " + esc((D.send.test_to || "").split(" ")[0]) : "sending off");
  ME = D.me.name; TITLES.week[0] = 'Week of ' + D.meeting.label.slice(4, 9);
  $('#mename').textContent = ME; $('#merole').textContent = D.me.role === 'owner' ? 'Owner' : 'Coordinator';
  const me = mem(ME); $('#meav').innerHTML = me && me.photo ? `<img src="${me.photo}" alt="">` : esc(initials(ME));
  if (PRACTICE) { document.body.classList.add('practice');
    const bar = document.createElement('div'); bar.className = 'practice-bar';
    document.body.prepend(bar); $('#modebadge').innerHTML = '<i></i>Test mode · emails go only to ' + esc((D.send.test_to || '').split(' ')[0]);
    PR = (await sb.functions.invoke('practice', { body: { action: 'status' } })).data; drawBar(); }
  tick(); setInterval(tick, 30000); render();
}
async function loadState() {
  const m = new URLSearchParams(location.search).get('m');
  const { data, error } = await (PRACTICE ? sb.schema('practice') : sb).rpc('portal_state', m ? { p_meeting: m } : {});
  if (error || !data || data.denied) return false;
  const paths = Object.values(data.members).map(x => x.photo).filter(Boolean);
  if (paths.length) { const { data: urls } = await sb.storage.from('member-photos').createSignedUrls(paths, 3600);
    const U = Object.fromEntries((urls || []).filter(u => u.signedUrl).map(u => [u.path, u.signedUrl])); Object.values(data.members).forEach(x => x.photo = U[x.photo] || ''); }
  data.roster3 = await loadRoster();
  data.links = (await sb.from('site_links').select('key, label, url').order('key')).data || [];
  if (PRACTICE) data.send = { mode: 'test', test_to: (data.send || {}).test_to || '' };
  const cd = D && D._cd; D = data; if (cd) D._cd = cd; else { D._cd = { d: 0, h: 0, m: 0 }; } return true;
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
const status = a => a.status;
const OPEN = ['waiting', 'approved', 'held', 'failed', 'released', 'sending'];
const pending = () => D.approvals.filter(a => OPEN.includes(a.status));
const approvable = a => ['waiting', 'held', 'failed', 'tested'].includes(a.status);
const FU = () => D.fu || (D.fu = {});
async function setStatus(ids, st) {
  ids = ids.map(String); if (!ids.length) return;
  const patch = st === 'approved' ? { status: st, approved_by: ME, approved_at: new Date().toISOString(), error: null } : { status: st };
  const { error } = await tbl('outbox').update(patch).in('id', ids.map(Number));
  if (error) return toast('Couldn’t save: ' + error.message);
  D.approvals.forEach(a => { if (ids.includes(a.id)) a.status = st; }); render(); }
const stPill = st => ({ sent: pill('ok', 'Sent'), tested: pill('info', 'Test sent'), approved: pill('info', 'Approved'), released: pill('info', 'Releasing'),
  sending: pill('info', 'Sending'), failed: pill('no', 'Failed'), held: pill('wait', 'Held') })[st] || pill('wait', 'Waiting');

function render() {
  if (!D) return;
  const base = tab.startsWith('guest/') ? 'guests' : tab;
  $$('#nav a, #tabbar a').forEach(a => a.classList.toggle('on', a.dataset.tab === base));
  $('#cnt-appr').textContent = $('#mcnt-appr').textContent = pending().length || '';
  const f = FU(); $('#cnt-fu').textContent = D.followups.filter(g => !(f[g.name] || {}).called).length || '';
  if (tab.startsWith('guest/')) { const n = tab.slice(6); $('#crumb').textContent = 'Guest profile'; $('#title').textContent = n;
    $('#main').innerHTML = `<div class="fade">${profile(n)}</div>`; wireProfile(n); return; }
  const [k, t] = TITLES[tab] || TITLES.week; $('#crumb').textContent = k; $('#title').textContent = t;
  $('#main').innerHTML = `<div class="fade">${({ week, approvals, guests, followups, roster, how, settings })[tab] ? ({ week, approvals, guests, followups, roster, how, settings })[tab]() : week()}</div>`;
  ({ week: wireWeek, approvals: D.approvals.length ? wireApprovals : null, guests: wireGuests, followups: wireFollowups, roster: wireRoster, settings: wireSettings })[tab]?.();
  if (!store.get('toured', false) && tab === 'week') { store.set('toured', true); setTimeout(startTour, 700); }
}

/* ================= MISSION CONTROL ================= */
function drawBar() {
  const bar = $('.practice-bar'); if (!bar) return; const st = PR || { step: 0, steps: [] }, steps = st.steps || [], n = Math.max(0, st.step);
  const last = n ? steps[n - 1] : 'Start of the week – nothing has run yet', next = steps[n];
  bar.innerHTML = `<b>TEST MODE</b><span class="pb-txt">Dummy guests · emails only to ${esc((D.send.test_to || 'you').split(' ')[0])} · <span class="pb-when">Last ran: ${esc(last)}</span></span>
    ${next ? `<button class="pb-btn" id="pbnext">Run next automation: ${esc(next.split(' · ')[0])} ▸</button>` : '<span class="pb-when">Week finished</span>'}
    <button class="pb-link" id="pbreset">Start again</button><a href="./">Exit</a>`;
  const run = async (action, btn) => { if (btn) { btn.disabled = true; btn.textContent = 'Running…'; }
    const { data, error } = await sb.functions.invoke('practice', { body: { action } });
    if (error || !data || !data.ok) { drawBar(); return toast('That didn’t run. Try again.'); }
    PR = data; await loadState(); drawBar(); render(); if (data.said) toast(data.said); };
  $('#pbnext')?.addEventListener('click', e => run('next', e.currentTarget));
  $('#pbreset').onclick = () => { openModal(`<h3>Start the test week again?</h3><p class="s">This clears the dummy guests and test emails. Real guests are never touched.</p><div class="acts"><button class="btn" id="mcancel">Cancel</button><button class="btn primary" id="mgo">Start again</button></div>`);
    $('#mcancel').onclick = closeModal; $('#mgo').onclick = () => { closeModal(); run('reset'); }; };
}
function practicePanel() {
  if (!PRACTICE) return '';
  const st = PR || { step: -1, steps: [] }, steps = st.steps || [];
  if (st.step < 0) return `<div class="card pad practice-card"><h3>Test mode</h3><p class="s">Play out a whole Visitor Host week with dummy guests – registrations, welcomes, reminders, the meeting, thank-yous and follow-up calls. Every email goes only to you.</p><button class="btn primary lg" id="prstart">${ic('bolt')}Start practice</button></div>`;
  return `<div class="card pad practice-card"><div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><h3 style="margin:0">Practice week · step ${Math.min(st.step, steps.length)} of ${steps.length}</h3>
    <div style="display:flex;gap:8px"><button class="btn" id="prreset">Start again</button>${st.step < steps.length ? `<button class="btn primary" id="prnext">${ic('arrow')}Next step</button>` : ''}</div></div>
    ${st.said ? `<div class="practice-said">${esc(st.said)}</div>` : ''}
    <ol class="practice-steps">${steps.map((t, i) => `<li class="${i < st.step ? 'done' : i === st.step ? 'now' : ''}">${i < st.step ? ic('check') : ''}${esc(t)}</li>`).join('')}</ol>
    <p class="s" style="margin:8px 0 0">After each step, open <b>Approve &amp; release</b> to read, approve and release the emails it queued, then come back for the next step.</p></div>`;
}
function wirePractice() {
  const run = async (action, btn) => { if (btn) btn.disabled = true;
    const { data, error } = await sb.functions.invoke('practice', { body: { action } });
    if (error || !data || !data.ok) { if (btn) btn.disabled = false; return toast('Practice step failed. Try again.'); }
    PR = data; await loadState(); render(); toast(data.said || 'Done'); };
  $('#prstart')?.addEventListener('click', e => run('reset', e.currentTarget));
  $('#prreset')?.addEventListener('click', e => { openModal(`<h3>Start the practice week again?</h3><p class="s">This clears the dummy guests and practice emails. Real guests are never touched.</p><div class="acts"><button class="btn" id="mcancel">Cancel</button><button class="btn primary" id="mgo">Start again</button></div>`);
    $('#mcancel').onclick = closeModal; $('#mgo').onclick = () => { closeModal(); run('reset'); }; });
  $('#prnext')?.addEventListener('click', e => run('next', e.currentTarget));
}
function week() {
  const w = D.week, booked = w.filter(x => x.booked).length, p = pending().length, f = FU();
  const called = D.followups.filter(g => (f[g.name] || {}).called).length;
  const checks = [w.every(x => x.welcome === 'sent'), p === 0, booked === w.length, called >= D.followups.length / 2];
  const pct = Math.round(checks.filter(Boolean).length / checks.length * 100), C = 2 * Math.PI * 26;
  const steps = [['Welcomes', 'Wed–Mon', 'done'], ['Follow-up calls', 'Thursday', called ? 'done' : 'now'], ['Booking cut-off', 'Mon COB', 'done'],
    ['Reminders + venue', 'Tue 12pm', p ? 'now' : 'done'], ['Print pack', 'Tue pm', ''], ['Meeting', 'Wed 6:45am', '']];
  const wk = D.weekly, max = Math.max(1, ...wk.map(x => x.visitors + x.subs)), bw = 700 / wk.length;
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
    ${kpi('users', 'Registered', w.length, `${w.filter(x => x.type === 'Visitor').length} visitors · ${w.filter(x => x.type === 'Sub').length} subs <span class="trend ${diff < 0 ? 'down' : 'up'}">${diff < 0 ? '' : '+'}${diff} vs ${esc((tr.last_label || '').split(' ')[0])}</span>`)}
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
      <div class="tags">${pill(x.type === 'Sub' ? 'info plain' : 'plain', x.type)}${x.booked ? pill('ok', 'Booked') : pill('wait', 'Not booked')}${x.can_join === false ? pill('no', 'Can’t join') : ''}</div></div>`).join('')}</div></div>
    <div class="card chart"><div style="display:flex;justify-content:space-between;align-items:center"><h2 style="margin:0;font-size:17px;font-weight:800">Guests per meeting</h2>
      <div class="legend"><span><i style="background:#CF2030"></i>Visitors</span><span><i style="background:#C9CCD1"></i>Subs</span></div></div>
      <svg viewBox="0 0 700 200" role="img" aria-label="Guests per meeting, last ${wk.length} meetings">${bars}</svg>
      <div class="s">Last ${wk.length} meetings from BNI Connect. Average ${(wk.reduce((a, x) => a + x.visitors, 0) / wk.length).toFixed(1)} visitors a week.</div></div>
  </div>`;
}
const kpi = (i, l, n, sub, frac) => `<div class="card kpi"><div class="top-row"><span class="kicker">${l}</span><span class="ic">${ic(i)}</span></div><div class="n">${n}</div><div class="s">${sub}</div>${frac !== undefined ? `<div class="bar"><i style="width:${Math.round(frac * 100)}%"></i></div>` : ''}</div>`;
function setupSteps() { const s = store.get('setup', {});
  return [{ t: 'Take the tour', go: 'tour', done: store.get('toured', false) }, { t: 'Read How this works', go: 'how', done: !!s.how },
    { t: 'Release your first email', go: 'approvals', done: !!s.released || D.approvals.some(a => ['sent', 'tested'].includes(a.status)) }, { t: 'Log your first call', go: 'followups', done: !!s.called || Object.keys(FU()).length > 0 }]; }
function wireWeek() {
  $$('[data-setup]').forEach(l => l.onclick = () => l.dataset.setup === 'tour' ? startTour() : go(l.dataset.setup));
  $('#hidesetup')?.addEventListener('click', () => { const s = store.get('setup', {}); s.how = true; store.set('setup', s); s.released = true; s.called = true; store.set('setup', s); store.set('toured', true); render(); });
  $$('[data-att-go]').forEach(b => b.onclick = () => b.dataset.attG ? go('guest/' + b.dataset.attG) : go(b.dataset.attGo));
  $$('[data-dismiss]').forEach(b => b.onclick = () => { const d = store.get('dismiss', {}); d[b.dataset.dismiss] = 1; store.set('dismiss', d); render(); });
  $$('.person').forEach(r => r.onclick = () => go('guest/' + r.dataset.g));
}

/* ================= APPROVE & RELEASE ================= */
function approvals() {
  if (!D.approvals.length) return `<div class="card" style="padding:40px;text-align:center"><h3>Nothing waiting</h3><p class="s">When an email is ready (welcome, booking reminder, venue order), it appears here for you to approve. Nothing sends until you press Release.</p></div>`;
  const groups = {}; D.approvals.forEach(a => (groups[a.kind] = groups[a.kind] || []).push(a));
  if (!sel || !D.approvals.find(a => a.id === sel)) sel = (pending()[0] || D.approvals[0]).id;
  const S = D.send || { mode: 'off' }, banner = S.mode === 'live' ? '' : `<div class="card pad" style="margin-bottom:14px;display:flex;gap:12px;align-items:center;border-left:4px solid #E0B400">${ic('alert')}<div><b>${S.mode === 'test' ? 'Test mode' : 'Sending is switched off'}.</b> <span class="s">${S.mode === 'test' ? `Released emails go <b>only to ${esc(S.test_to || 'the test inbox')}</b>, marked [TEST]. Nobody else receives anything.` : 'Released emails wait here and nothing leaves hello@.'}</span></div></div>`;
  const a = D.approvals.find(x => x.id === sel), ap = D.approvals.filter(x => status(x) === 'approved').length, wait = D.approvals.filter(approvable).length;
  return banner + `
  <div class="inbox">
    <div class="card qlist">${(() => { const can = D.approvals.filter(x => approvable(x) || x.status === 'approved'), on = can.length && can.every(x => x.status === 'approved');
      return can.length ? `<label class="qall"><input type="checkbox" class="cb" id="qall" ${on ? 'checked' : ''}><b>${on ? 'Untick all' : 'Select all'}</b><span class="s">${can.length} email${can.length === 1 ? '' : 's'}</span></label>` : ''; })()}${Object.entries(groups).map(([k, list]) => `
      <div class="qgroup"><div><b style="font-size:14px">${esc(k)}</b><div class="kicker">${esc(list[0].when)}</div></div>
        <button class="btn" style="height:30px;padding:0 10px;font-size:12.5px" data-appgrp="${esc(k)}">Approve ${list.length}</button></div>
      ${list.map(m => { const st = status(m); return `<div class="qitem ${m.id === sel ? 'sel' : ''} ${st === 'sent' ? 'sent' : ''}" data-id="${esc(m.id)}">
        <input type="checkbox" class="cb" data-cb="${esc(m.id)}" ${st === 'approved' ? 'checked' : ''} ${['sent', 'released', 'sending'].includes(st) ? 'disabled' : ''} aria-label="Approve email to ${esc(m.person)}">
        <div style="min-width:0;display:flex;gap:10px;align-items:center">${m.kind === 'Roster reminder' ? avatar(m.person) : ''}<div style="min-width:0"><b>${esc(m.person)}</b><span>${esc(m.subject)}</span></div></div>
        ${stPill(st)}</div>`; }).join('')}`).join('')}
    </div>
    <div class="card mailview">
      <div class="mailhead"><div class="kicker">${esc(a.kind)} · added ${esc(a.when)}</div><h3>${esc(a.subject)}</h3>
        <dl class="meta"><dt>From</dt><dd>BNI Business Developers &lt;hello@bnibusinessdevelopers.com.au&gt;</dd><dt>To</dt><dd>${esc(a.to)}</dd>${a.cc ? `<dt>CC</dt><dd>${esc(a.cc)}</dd>` : ''}</dl>
        ${a.status === 'failed' && a.error ? `<div class="s" style="color:#CF2030;margin-top:8px">Didn’t send: ${esc(a.error)}</div>` : ''}
        ${a.attachment ? `<div class="attach">${ic('clip')}${esc(a.attachment)}</div>` : ''}</div>
      <div class="mailbody">${a.html}</div>
      <div class="pad" style="border-top:1px solid var(--line);display:flex;gap:10px;justify-content:flex-end">
                ${approvable(a) ? `<button class="btn primary" data-approve="${esc(a.id)}">${ic('check')}${a.status === 'tested' ? 'Approve again' : 'Approve'}</button>` : status(a) === 'approved' ? `<button class="btn" data-unapprove="${esc(a.id)}">Undo approval</button>` : stPill(a.status)}
      </div>
    </div>
  </div>
  <p class="s noprint" style="margin:10px 2px 0">On your phone: swipe an email right to approve it, tap it to read it.</p>
  <div class="release-bar"><div><b>${ap} approved</b> <span class="s">· ${wait} still waiting · ${D.approvals.filter(x => ['sent', 'tested'].includes(x.status)).length} ${S.mode === 'live' ? 'sent' : 'test-sent'}</span></div>
    <div style="display:flex;gap:8px"><button class="btn ghost" id="appall" ${wait ? '' : 'disabled'}>Approve all</button>
    <button class="btn primary lg" id="release" ${ap ? '' : 'disabled'}>${ic('send')}Release ${ap} email${ap === 1 ? '' : 's'}</button></div></div>`;
}
function wireApprovals() {
  const mobile = matchMedia('(max-width:760px)').matches, byId = id => D.approvals.find(x => x.id === id);
  $$('.qitem').forEach(r => {
    r.onclick = e => { if (e.target.classList.contains('cb')) return; sel = r.dataset.id; if (mobile) { const m = byId(sel);
      openDrawer(`<div class="kicker">${esc(m.kind)} · ${esc(m.when)}</div><h2 style="margin:6px 0 12px;font-size:19px">${esc(m.subject)}</h2><dl class="meta"><dt>To</dt><dd>${esc(m.to)}</dd>${m.cc ? `<dt>CC</dt><dd>${esc(m.cc)}</dd>` : ''}</dl><div class="mailbody" style="padding:16px 0;max-height:none">${m.html}</div>
      ${approvable(m) ? `<button class="btn primary lg" style="width:100%;justify-content:center" id="mapp">${ic('check')}Approve</button>` : ''}`);
      $('#mapp')?.addEventListener('click', async () => { closeDrawer(); await setStatus([m.id], 'approved'); toast('Approved'); }); } else render(); };
    let x0 = null, dx = 0;
    r.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; dx = 0; r.classList.add('swiping'); }, { passive: true });
    r.addEventListener('touchmove', e => { if (x0 === null) return; dx = Math.max(0, e.touches[0].clientX - x0); r.style.transform = `translateX(${Math.min(dx, 120)}px)`; r.classList.toggle('swiped', dx > 80); }, { passive: true });
    r.addEventListener('touchend', async () => { r.classList.remove('swiping'); r.style.transform = ''; if (dx > 80 && approvable(byId(r.dataset.id))) { await setStatus([r.dataset.id], 'approved'); toast('Approved – swipe more or press Release'); } x0 = null; });
  });
  $$('[data-cb]').forEach(c => c.onchange = () => setStatus([c.dataset.cb], c.checked ? 'approved' : 'waiting'));
  $$('[data-approve]').forEach(b => b.onclick = async () => { const nx = D.approvals.find(x => x.id !== b.dataset.approve && approvable(x)); await setStatus([b.dataset.approve], 'approved'); if (nx) { sel = nx.id; render(); } });
  $$('[data-unapprove]').forEach(b => b.onclick = () => setStatus([b.dataset.unapprove], 'waiting'));
  $$('[data-appgrp]').forEach(b => b.onclick = () => setStatus(D.approvals.filter(x => x.kind === b.dataset.appgrp && approvable(x)).map(x => x.id), 'approved'));
  $('#qall')?.addEventListener('change', e => e.target.checked ? setStatus(D.approvals.filter(approvable).map(x => x.id), 'approved')
    : setStatus(D.approvals.filter(x => x.status === 'approved').map(x => x.id), 'waiting'));
  $('#appall').onclick = () => setStatus(D.approvals.filter(approvable).map(x => x.id), 'approved');
  $('#release').onclick = () => {
    const list = D.approvals.filter(x => x.status === 'approved'), kinds = [...new Set(list.map(x => x.kind))], S = D.send || { mode: 'off' };
    const where = S.mode === 'live' ? 'They go out from hello@bnibusinessdevelopers.com.au straight away (8am–7pm Mon–Sat; outside those hours they wait)'
      : S.mode === 'test' ? `<b>Test mode:</b> they go only to ${esc(S.test_to || 'the test inbox')}, marked [TEST]. Nobody else receives anything` : '<b>Sending is switched off:</b> they wait and nothing leaves hello@';
    openModal(`<h3>Release ${list.length} email${list.length === 1 ? '' : 's'}?</h3><p class="s">${where}: ${esc(kinds.join(', '))}.</p>
      <div class="sending" id="sendbar" hidden><i></i></div><div class="acts"><button class="btn" id="mcancel">Cancel</button><button class="btn primary" id="mgo">${ic('send')}Yes, release</button></div>`);
    $('#mcancel').onclick = closeModal;
    $('#mgo').onclick = async () => { $('#mgo').disabled = true; $('#sendbar').hidden = false; requestAnimationFrame(() => $('#sendbar i').style.width = '100%');
      const { error } = await tbl('outbox').update({ status: 'released', released_by: ME, released_at: new Date().toISOString() }).in('id', list.map(x => Number(x.id))).eq('status', 'approved');
      if (error) { closeModal(); return toast('Couldn’t release: ' + error.message); }
      const { data: r, error: e2 } = await sb.functions.invoke('send-outbox', { body: { practice: PRACTICE } });
      closeModal(); await loadState(); render();
      if (e2 || !r) return toast('Released, but the sender didn’t answer. They’ll show as Releasing – try Release again later.');
      toast(r.note ? r.note : r.mode === 'test' ? `${r.sent} test email${r.sent === 1 ? '' : 's'} sent to ${D.send.test_to || 'the test inbox'}${r.failed ? `, ${r.failed} failed` : ''}.`
        : `${r.sent} sent${r.failed ? `, ${r.failed} failed` : ''}${r.held ? `, ${r.held} held (do-not-email list)` : ''}.`); };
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
  const g = D.guests.find(x => x.name === name) || {}, w = D.week.find(x => x.name === name), fu = FU()[name] || {};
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
  const f = FU(), done = D.followups.filter(g => (f[g.name] || {}).called).length, n = D.followups.length;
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
  const f = FU();
  const save = async name => { const g = D.followups.find(x => x.name === name) || D.guests.find(x => x.name === name); if (!g || !g.id) return toast('Couldn’t save: guest not found');
    const r = f[name]; r.by = ME;
    const { error } = await tbl('followups').upsert({ guest_id: g.id, list_date: D.meeting.date, called: !!r.called, interested: !!r.interested, not_interested: !!r.not,
      left_message: !!r.left, note: r.note || null, by_coordinator: ME, updated_at: new Date().toISOString() }, { onConflict: 'guest_id,list_date' });
    if (error) toast('Couldn’t save to the database: ' + error.message); };
  $$('.out').forEach(b => b.onclick = () => { const r = f[b.dataset.n] = f[b.dataset.n] || {}; r[b.dataset.k] = !r[b.dataset.k];
    if (r[b.dataset.k]) logEvent(b.dataset.n, 'call', ({ called: 'Called', interested: 'Called – interested', not: 'Called – not interested', left: 'Called – left a message' })[b.dataset.k]);
    if (['interested', 'not', 'left'].includes(b.dataset.k) && r[b.dataset.k]) r.called = true; if (b.dataset.k === 'interested' && r.interested) r.not = false; if (b.dataset.k === 'not' && r.not) r.interested = false;
    save(b.dataset.n); render(); });
  $$('.note').forEach(t => t.onchange = () => { (f[t.dataset.n] = f[t.dataset.n] || {}).note = t.value; save(t.dataset.n); if (t.value.trim()) logEvent(t.dataset.n, 'note', 'Call note added', t.value.trim()); });
}

/* ================= ROSTER ================= */
const melISO = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Melbourne' });
async function loadRoster() {
  const [{ data: ro }, { data: ri }, { data: sp }] = await Promise.all([
    tbl('roster').select('meeting_date, role, member_name, status, covering_for').order('meeting_date', { ascending: false }).limit(400),
    sb.from('roles_info').select('role, sort, time, icon, what, slots').order('sort'),
    tbl('roster_spares').select('meeting_date, position, member_name').order('position')]);
  const all = [...new Set((ro || []).map(r => r.meeting_date))].sort(), up = all.filter(d => d >= melISO());
  return { rows: ro || [], roles: ri || [], spares: sp || [], weeks: up.length ? up.slice(0, 5) : all.slice(-4), upcoming: up.length > 0 };
}
let rWeek = null;
function roster() {
  const R3 = D.roster3 || { rows: [], roles: [], spares: [], weeks: [] };
  if (!R3.weeks.length) return `<div class="card pad empty"><h3>No roster yet</h3><p class="s">Once the next block is entered, everyone on duty gets a reminder on the Friday before each meeting.</p></div>`;
  if (!R3.weeks.includes(rWeek)) rWeek = R3.weeks[0];
  const wk = R3.rows.filter(r => r.meeting_date === rWeek), live = rWeek >= melISO();
  const on = wk.filter(r => r.status === 'on'), roles = R3.roles.filter(r => wk.some(x => x.role === r.role));
  const spares = R3.spares.filter(x => x.meeting_date === rWeek);
  const wl = d => new Date(d + 'T12:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: '2-digit', month: '2-digit' });
  const chip = r => { const m = mem(r.member_name) || {}, cant = r.status === 'cant';
    return `<button class="pp rp ${cant ? 'cant' : ''}" ${live && !cant ? `data-rp="${esc(r.role)}|${esc(r.member_name)}"` : 'disabled'} title="${live && !cant ? 'Click if they can’t do it' : ''}">${avatar(r.member_name)}<div><b>${esc(r.member_name)}</b>
      <span>${cant ? 'Can’t make it' : r.covering_for ? 'Covering for ' + esc(r.covering_for.split(' ')[0]) : esc(m.specialty || 'Member')}</span></div></button>`; };
  return `
  <div class="card rhead"><div><div class="kicker">Meeting-day team</div><h3>${on.length} people on for ${esc(wl(rWeek))}</h3>
    <div class="stack">${on.slice(0, 12).map(r => avatar(r.member_name)).join('')}${on.length > 12 ? `<div class="more">+${on.length - 12}</div>` : ''}</div></div>
    <div class="wk" role="tablist">${R3.weeks.map(w => `<button class="${w === rWeek ? 'on' : ''}" data-wk="${w}">${esc(wl(w))}</button>`).join('')}</div></div>
  ${live ? '<p class="s" style="margin:4px 2px 14px">Someone can’t make it? Click their name and choose <b>Can’t do it</b> – the next fill-in is put on and both get an email (through Approve &amp; release).</p>' : '<p class="s" style="margin:4px 2px 14px">This block has passed. Swaps are available for upcoming meetings.</p>'}
  <div class="rtl">${roles.map(r => `<div class="rtime"><b>${esc(r.time)}</b></div><div class="rcol"><div class="card rcard"><div class="ric">${ic(r.icon)}</div>
    <div><h4>${esc(r.role)}${r.role === 'Front desk visitor host' ? ' <span class="pill ok plain" style="margin-left:6px">new for 2027</span>' : ''}</h4><div class="what">${esc(r.what)}</div>
    <div class="ppl">${wk.filter(x => x.role === r.role).sort((a, b) => (a.status === 'cant') - (b.status === 'cant')).map(chip).join('')}</div></div></div></div>`).join('')}</div>
  <div class="card fillrow">${ic('swap')}<div style="flex:1;min-width:200px"><b>Fill-in list for ${esc(wl(rWeek))}</b><div class="s">Next in line when someone can’t make it, in this order.</div></div>
    <div class="ppl">${spares.length ? spares.map((x, i) => `<div class="pp">${avatar(x.member_name)}<div><b>${i + 1}. ${esc(x.member_name)}</b><span>${i ? 'then' : 'next up'}</span></div></div>`).join('') : '<span class="s">No fill-ins left for this week – use Swap to pick someone.</span>'}</div></div>
  <div class="card pad" style="margin-top:16px;display:flex;gap:12px;align-items:center">${ic('bolt')}<div><b>Duty reminders go out the Friday before.</b> <span class="s">Everyone on duty gets an email with their role, arrival time and what to do, once you release it in Approve &amp; release. If they reply that they can’t make it, choose Can’t do it on their name here.</span></div></div>`;
}
function wireRoster() { $$('[data-wk]').forEach(b => b.onclick = () => { rWeek = b.dataset.wk; render(); });
  $$('[data-rp]').forEach(b => b.onclick = () => {
    const [role, who] = b.dataset.rp.split('|'), R3 = D.roster3, busy = new Set(R3.rows.filter(r => r.meeting_date === rWeek).map(r => r.member_name));
    const next = R3.spares.find(x => x.meeting_date === rWeek && !busy.has(x.member_name));
    const free = Object.keys(D.members).filter(n => !busy.has(n)).sort();
    openModal(`<h3>${esc(who)} – ${esc(role)}</h3><p class="s">Wednesday ${esc(new Date(rWeek + 'T12:00:00').toLocaleDateString('en-AU', { day: 'numeric', month: 'long' }))}</p>
      <div style="display:grid;gap:10px;margin:14px 0">
        <button class="btn primary" id="rcant" ${next ? '' : 'disabled'}>Can’t do it – ask ${next ? esc(next.member_name) : 'next in line'}</button>
        <div style="display:flex;gap:8px"><select class="inp" id="rpick" style="flex:1"><option value="">Swap with someone else…</option>${free.map(n => `<option>${esc(n)}</option>`).join('')}</select><button class="btn" id="rswap">Swap</button></div></div>
      <p class="s">Both get an email in Approve &amp; release: a thank-you to ${esc(who.split(' ')[0])} naming who’s covering, and the duty details to the new person.</p>
      <div class="acts"><button class="btn" id="mcancel">Cancel</button></div>`);
    $('#mcancel').onclick = closeModal;
    const go = async rep => { const { data, error } = await (PRACTICE ? sb.schema('practice') : sb).rpc('roster_cant', { p_meeting: rWeek, p_role: role, p_member: who, p_replacement: rep || null, p_by: ME });
      if (error || !data?.ok) return toast(error ? 'Couldn’t swap: ' + error.message : data.reason); closeModal();
      await loadState(); render(); toast(`${data.replacement} is now on ${role}. Two emails wait in Approve & release.`); };
    $('#rcant').onclick = () => go(null); $('#rswap').onclick = () => { const v = $('#rpick').value; if (!v) return toast('Pick who’s swapping in'); go(v); };
  });
}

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
  const C = (n, ok, d, lbl) => `<div class="conn"><div><b>${n}</b><div class="s">${d}</div></div>${ok ? pill('ok', lbl || 'Connected') : pill('wait', lbl || 'Set-up needed')}</div>`;
  const owner = D.me.role === 'owner', S = D.send || { mode: 'off' };
  const people = (D.coordinators || []).map(c => `<div class="conn"><div style="display:flex;gap:10px;align-items:center">${avatar(c.name)}<div><b>${esc(c.name)}</b><div class="s">${c.role === 'owner' ? 'Owner' : c.role === 'viewer' ? 'Viewer' : 'Coordinator'} · ${esc(c.email)}</div></div></div>
    ${owner && c.email !== D.me.email ? `<button class="btn" style="height:30px;padding:0 10px;font-size:12.5px" data-rmc="${esc(c.email)}">Remove</button>` : pill('ok', c.email === D.me.email ? 'You' : 'Active')}</div>`).join('');
  const add = owner ? `<form id="addc" style="display:grid;grid-template-columns:1fr 1fr auto auto;gap:8px;margin-top:12px">
      <input class="inp" id="cname" placeholder="Full name" required><input class="inp" id="cemail" type="email" placeholder="Email address" required>
      <select class="inp" id="crole"><option value="coordinator">Coordinator</option><option value="owner">Owner</option></select>
      <button class="btn primary" type="submit">${ic('plus')}Add</button></form>
      <p class="s">They sign in with a code emailed to that address. No passwords, no invite email is sent.</p>` : '<p class="s">Only an owner can add or remove people.</p>';
  return `<div class="grid g2">
    <div class="card set"><h3>People who can log in</h3>${people}${add}</div>
    <div class="card set"><h3>Connections</h3>${C('BNI Connect', true, 'Registrations and attendance')}${C('TryBooking', true, 'Bookings, drinks, dietaries')}
      ${C('Microsoft 365 · hello@', S.mode === 'live', S.mode === 'live' ? 'Sending emails to guests and members' : S.mode === 'test' ? `Test mode: emails go only to ${esc(S.test_to)}` : 'Sending switched off', S.mode === 'live' ? 'Live' : S.mode === 'test' ? 'Test mode' : 'Off')}</div>
    <div class="card set"><h3>Test mode</h3><p class="s" style="margin-top:0">${PRACTICE ? 'You are in practice now.' : 'Role-play a full week with dummy guests. Emails go only to the test inbox. Real guests are never touched.'}</p>${PRACTICE ? '<a class="btn" href="./">Exit practice</a>' : '<a class="btn primary" href="./?practice=1">Open test mode</a>'}</div>
    <div class="card set"><h3>Links in emails</h3>${(D.links || []).map(l => `<div style="margin-bottom:10px"><div class="kicker" style="margin-bottom:4px">${esc(l.label)}</div>
      ${owner ? `<div style="display:flex;gap:8px"><input class="inp" style="flex:1" data-link="${esc(l.key)}" value="${esc(l.url)}"><button class="btn" data-savelink="${esc(l.key)}">Save</button></div>` : `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.url.slice(0, 60))}…</a>`}</div>`).join('')}
      <p class="s" style="margin:0">Used in the welcome emails. When the chapter website is live, point these at our meeting video and member directory.</p></div>
    <div class="card set"><h3>Venue</h3><div>${esc(D.meeting.venue.join(', '))}</div><div class="s" style="margin-top:6px">Booking link ${esc(D.meeting.trybooking)} · venue order Tuesday 12pm</div></div>
    <div class="card set"><h3>Meeting dates</h3><div>Next meeting: <b>${esc(D.meeting.label)}</b></div><div class="s" style="margin-top:6px">No emails go out in break weeks.</div></div>
    <div class="card set" style="grid-column:1/-1"><h3>Email templates</h3><div class="chips">${['Welcome – visitor', 'Welcome – sub', 'Welcome – late registration', 'Booking reminder', 'Last call', 'Day-before reminder', 'Thank-you – visitor', 'Thank-you – sub', 'We missed you', 'Invite back'].map(t => `<span class="chip">${t}</span>`).join('')}</div><p class="s">All emails send from hello@bnibusinessdevelopers.com.au, signed “Visitor Host Team”.</p></div>
  </div>`;
}
function wireSettings() {
  $$('[data-savelink]').forEach(b => b.onclick = async () => { const k = b.dataset.savelink, url = $(`[data-link="${k}"]`).value.trim();
    if (!/^https:\/\/\S+$/.test(url)) return toast('Use a full link starting with https://');
    const { error } = await sb.from('site_links').update({ url, updated_by: ME, updated_at: new Date().toISOString() }).eq('key', k);
    if (error) return toast('Couldn’t save: ' + error.message); await loadState(); render(); toast('Saved. New emails use this link.'); });
  $('#addc')?.addEventListener('submit', async e => { e.preventDefault();
    const name = $('#cname').value.trim(), email = $('#cemail').value.trim().toLowerCase(), role = $('#crole').value;
    if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return toast('Check the name and email.');
    const { error } = await tbl('coordinators').insert({ name, email, role, modules: ['visitors'] });
    if (error) return toast(error.code === '23505' ? 'That email is already on the list.' : 'Couldn’t add: ' + error.message);
    await loadState(); render(); toast(`${name} added. They can sign in now.`); });
  $$('[data-rmc]').forEach(b => b.onclick = () => { const c = D.coordinators.find(x => x.email === b.dataset.rmc);
    openModal(`<h3>Remove ${esc(c.name)}?</h3><p class="s">They lose access straight away. You can add them back any time.</p><div class="acts"><button class="btn" id="mcancel">Cancel</button><button class="btn primary" id="mgo">Remove</button></div>`);
    $('#mcancel').onclick = closeModal;
    $('#mgo').onclick = async () => { const { error } = await tbl('coordinators').delete().eq('email', c.email); closeModal();
      if (error) return toast('Couldn’t remove: ' + error.message); await loadState(); render(); toast(`${c.name} removed.`); }; });
}

/* ================= JOURNEY LOG + GUEST PROFILE ================= */
function logEvent(name, kind, title, detail = '') { const L = store.get('events', {}); const now = new Date(), p = n => String(n).padStart(2, '0');
  (L[name] = L[name] || []).push({ at: `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}T${p(now.getHours())}:${p(now.getMinutes())}`, kind, title, by: ME, detail, src: 'Portal' }); store.set('events', L);
  const g = D.guests.find(x => x.name === name); if (g && g.id) tbl('events').insert({ guest_id: g.id, kind, title, detail, by_who: ME, source: 'Portal' }).then(({ error }) => error && toast('Couldn’t save to the database: ' + error.message)); }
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
      ${w && w.type !== 'Sub' ? `<button class="btn" id="paybtn" title="Ask the treasurer to invoice the member">${ic('mail')}${w.paid_by ? 'Paid by ' + esc(w.paid_by.split(' ')[0]) : 'Member is paying'}</button>` : ''}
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
  const ev = allEvents(name), has = k => ev.some(e => e.kind === k), reg = !!w, f = FU()[name] || {};
  const sent = ev.some(e => e.kind === 'email' && /sent|resent/i.test(e.title) && !/not sent/i.test(e.title));
  const steps = reg ? [['Registered for ' + D.meeting.label.slice(4, 9), true], ['Welcome sent', sent], ['Booked on TryBooking', w.booked], ['At the meeting', false], ['Followed up', false], ['Decision', false]]
    : [['Registered', true], ['Welcome sent', sent || has('visit')], ['Booked', has('visit')], ['Came to a meeting', has('visit')], ['Followed up', has('call') || !!f.called],
    [g.stage === 'Applied' ? 'Applied' : g.stage === 'Joined' ? 'Joined' : 'Decision', ['Applied', 'Joined', 'Not interested'].includes(g.stage)]];
  const now = steps.findIndex(s => !s[1]);
  return `<div class="journey">${steps.map((s, i) => `<div class="jstep ${s[1] ? 'done' : i === now ? 'now' : ''}"><div class="dot">${s[1] ? ic('check') : ''}</div><b>${esc(s[0])}</b></div>`).join('')}</div>`;
}
function wireProfile(name) {
  $('#paybtn')?.addEventListener('click', () => { const w = D.week.find(x => x.name === name) || {}, inv = w.paid_by || w.invited_by || '';
    openModal(`<h3>Who's paying for ${esc(name.split(' ')[0])}?</h3><p class="s">Janine (treasurer) gets an invoice request in Approve &amp; release: who to invoice, for ${esc(new Date(D.meeting.date + 'T12:00:00').toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' }))}, and how many visitors.</p>
      <select class="inp" id="paywho" style="width:100%;margin:12px 0">${Object.keys(D.members).sort().map(n => `<option ${n === inv ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
      <div class="acts"><button class="btn" id="mcancel">Cancel</button><button class="btn primary" id="mpay">Request the invoice</button></div>`);
    $('#mcancel').onclick = closeModal;
    $('#mpay').onclick = async () => { const who = $('#paywho').value;
      const { data, error } = await (PRACTICE ? sb.schema('practice') : sb).rpc('member_pays', { p_meeting: D.meeting.date, p_guest: name, p_member: who, p_by: ME });
      if (error || !data?.ok) return toast(error ? 'Couldn’t do that: ' + error.message : data.reason);
      closeModal(); await loadState(); render(); toast(`Invoice request to ${data.treasurer.split(' ')[0]} for ${who.split(' ')[0]} (${data.count} visitor${data.count > 1 ? 's' : ''}) waits in Approve & release.`); }; });
  $$('[data-lf]').forEach(b => b.onclick = () => { logF = b.dataset.lf; render(); });
  $('#nadd').onclick = () => { const t = $('#ntext').value.trim(); if (!t) return $('#ntext').focus(); const k = $('#nkind').value; logEvent(name, k, k === 'call' ? 'Call logged' : k === 'email' ? 'Email logged' : 'Note added', t); render(); toast('Added to the log'); };
  $('#ntext').onkeydown = e => { if (e.key === 'Enter') $('#nadd').click(); };
  $('#bookbtn').onclick = async () => {
    const g = D.guests.find(x => x.name === name) || {}, w = D.week.find(x => x.name === name) || {}, email = g.email || w.email;
    if (!email) return toast('No email address for ' + name + ' – add it before inviting them back.');
    const { data: nm } = await tbl('meetings').select('meeting_date').gt('meeting_date', new Date().toISOString().slice(0, 10)).eq('is_break', false).order('meeting_date').limit(1).maybeSingle();
    if (!nm) return toast('No upcoming meeting is set up yet.');
    const md = nm.meeting_date, long = new Date(md + 'T12:00:00').toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' });
    const inv = g.inv && g.inv !== '—' ? g.inv : (w.invited_by || ''), invm = mem(inv), cc = invm && invm.email ? invm.email : '';
    const { data: t } = await tbl('templates').select('subject, body_html').eq('key', 'invite_back').single();
    const fill = s => s.replaceAll('{{first}}', esc(name.split(' ')[0])).replaceAll('{{meeting_long}}', long).replaceAll('{{inviter_first}}', esc(inv ? inv.split(' ')[0] : 'us'));
    openModal(`<h3>Invite ${esc(name.split(' ')[0])} back to ${esc(long)}?</h3><p class="s">This adds an invite email to <b>Approve &amp; release</b>, to ${esc(email)}${cc ? ', CC ' + esc(inv) : ''}. Nothing is sent until it's approved and released.</p>
      <div class="acts"><button class="btn" id="mcancel">Cancel</button><button class="btn primary" id="mgo">${ic('cal')}Add to Approve &amp; release</button></div>`);
    $('#mcancel').onclick = closeModal;
    $('#mgo').onclick = async () => {
      const { error } = await tbl('outbox').insert({ template_key: 'invite_back', guest_id: g.id || null, meeting_date: md, to_email: email, cc: cc || null, subject: fill(t.subject), body_html: fill(t.body_html), status: 'waiting' });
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
