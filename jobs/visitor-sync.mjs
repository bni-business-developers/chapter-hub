// Chapter Hub cloud job (GitHub Actions). Pulls BNI Connect registrations + TryBooking bookings into chapter-hub,
// then QUEUES emails into Approve & release (outbox status 'waiting'). It never sends anything.
// The logs of this public repo are public: print counts only, never names, emails or phone numbers.
// Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, BNI_CONNECT_USERNAME, BNI_CONNECT_PASSWORD, TRYBOOKING_API_KEY, TRYBOOKING_API_SECRET
// Optional: CHROME (path to Chrome; default = Playwright's own Chromium), DRY=1 (read only, no writes).
import { chromium } from 'playwright';
import fs from 'fs'; import os from 'os'; import path from 'path';
const E = k => { const v = process.env[k]; if (!v) throw new Error('missing env ' + k); return v; };
const DRY = process.env.DRY === '1';
const SB = E('SUPABASE_URL'), KEY = E('SUPABASE_SERVICE_ROLE_KEY');
const H = { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' };
async function db(p, o = {}) {
  const r = await fetch(`${SB}/rest/v1/${p}`, { ...o, headers: { ...H, ...(o.headers || {}) } });
  const t = await r.text(); if (!r.ok) throw new Error(`db ${r.status} on ${p.split('?')[0]}: ${t.slice(0, 160)}`);
  return t ? JSON.parse(t) : null;
}
const write = (p, body, prefer) => DRY ? Promise.resolve([]) : db(p, { method: 'POST', body: JSON.stringify(body), headers: { Prefer: prefer } });
const patch = (p, body) => DRY ? Promise.resolve([]) : db(p, { method: 'PATCH', body: JSON.stringify(body), headers: { Prefer: 'return=minimal' } });

// ---- Melbourne dates ----
const melParts = (d = new Date()) => Object.fromEntries(new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Melbourne', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' }).formatToParts(d).map(x => [x.type, x.value]));
// TEST_TODAY=YYYY-MM-DD pretends it is that day (dry-run testing only)
const mp = melParts(DRY && process.env.TEST_TODAY ? new Date(process.env.TEST_TODAY + "T12:00:00+11:00") : new Date()), TODAY = `${mp.year}-${mp.month}-${mp.day}`, DOW = mp.weekday; // Mon..Sun
const days = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
const longDate = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

// ---- BNI Connect: Visitor Registration Report (SpreadsheetML) ----
async function pullReport() {
  const b = await chromium.launch({ headless: true, ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}) });
  try {
    const ctx = await b.newContext({ viewport: { width: 1400, height: 1000 }, acceptDownloads: true }), p = await ctx.newPage();
    await p.goto('https://www.bniconnectglobal.com/login/', { waitUntil: 'networkidle', timeout: 90000 });
    await p.fill('input[name=username]', E('BNI_CONNECT_USERNAME')); await p.fill('input[name=password]', E('BNI_CONNECT_PASSWORD'));
    await p.click('button[type=submit]');
    await p.waitForURL(u => !String(u).includes('/login'), { timeout: 90000 }); await p.waitForTimeout(5000);
    await p.goto('https://www.bniconnectglobal.com/web/secure/reportsredirect?tab=chapter', { waitUntil: 'networkidle', timeout: 90000 });
    await p.waitForTimeout(5000);
    await p.getByText(/^Visitor Registration Report/i).first().click(); await p.waitForTimeout(4000);
    const opt = p.getByText('EXCEL', { exact: true }); if (await opt.count()) await opt.click();
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 90000 }), p.getByRole('button', { name: 'Go' }).click()]);
    const f = path.join(os.tmpdir(), 'vrr.xls'); await dl.saveAs(f); return fs.readFileSync(f, 'utf8');
  } finally { await b.close(); }
}
const ent = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&amp;/g, '&');
function parseReport(xml) {
  const out = []; let hdr = null;
  for (const row of xml.match(/<(?:ss:)?Row\b[\s\S]*?<\/(?:ss:)?Row>/g) || []) {
    const v = {}; let i = 0, span = 0;
    for (const c of row.match(/<(?:ss:)?Cell\b[^>]*?(?:\/>|>[\s\S]*?<\/(?:ss:)?Cell>)/g) || []) {
      const ix = c.match(/ss:Index="(\d+)"/); i = ix ? +ix[1] : i + 1 + span; const ma = c.match(/ss:MergeAcross="(\d+)"/); span = ma ? +ma[1] : 0;
      const d = c.match(/<(?:ss:)?Data\b[^>]*>([\s\S]*?)<\/(?:ss:)?Data>/); v[i] = d ? ent(d[1].replace(/<[^>]+>/g, '')).trim() : '';
    }
    if (!hdr) { if (Object.values(v).some(s => s === 'First Name')) hdr = v; continue; }
    const r = {}; for (const k in hdr) if (hdr[k]) r[hdr[k].trim().replace(/:$/, '')] = (v[k] || '').trim();
    if (!r['First Name'] && !r['Last Name']) continue;
    out.push({ name: `${r['First Name'] || ''} ${r['Last Name'] || ''}`.replace(/\s+/g, ' ').trim(), email: (r['Email'] || '').toLowerCase() || null,
      company: r['Company Name'] || null, profession: r['Specialty'] || r['Category Description'] || null, phone: r['Mobile'] || r['Phone'] || null,
      type: /sub/i.test(r['Sub-Type'] || '') ? 'Sub' : 'Visitor', invited_by: r['Invited By'] || null, date: (r['Visit Date'] || '').slice(0, 10) });
  }
  return out;
}

// ---- TryBooking ----
const TB = 'Basic ' + Buffer.from(`${E('TRYBOOKING_API_KEY')}:${E('TRYBOOKING_API_SECRET')}`).toString('base64');
const tb = async p => { const r = await fetch('https://api.trybooking.com/au/reporting/v1' + p, { headers: { Authorization: TB } }); if (!r.ok) throw new Error('trybooking ' + r.status); return r.json(); };
async function bookings(eventId, meeting) {
  let ev = await tb(`/event/${eventId}`); ev = Array.isArray(ev) ? ev[0] : ev;
  const s = (ev.sessionList || []).find(x => melDate(x.eventStartDate) === meeting); if (!s) return null;
  return (await tb(`/bookings?sessionId=${s.id}`)).filter(b => !(b.bookingTickets || []).every(t => t.isVoid) || !(b.bookingTickets || []).length).map(b => { // coupon codes sit on each ticket (appliedDiscountCodes)
    const codes = [...(b.bookingDiscounts || []).map(d => d.discountCode), ...(b.bookingTickets || []).flatMap(t => t.appliedDiscountCodes || [])].map(c => String(c || '').toLowerCase());
    return { email: (b.bookingEmail || '').toLowerCase(), name: `${b.bookingFirstName || ''} ${b.bookingLastName || ''}`.trim().toLowerCase(),
      paid: Number(b.totalAmount || 0) - Number(b.totalRefundedAmount || 0) > 0 || codes.includes('sub-busdev') }; });
}
const melDate = iso => { const q = melParts(new Date(iso)); return `${q.year}-${q.month}-${q.day}`; };

// ---- main ----
const VENUES = { 'The Mitcham Hotel': { lines: ['The Mitcham Hotel', '556 Maroondah Highway, Mitcham VIC 3132'], link: 'https://www.trybooking.com/DRCNX', event: 1671433 } };
const run = { job: 'visitor-sync' + (DRY ? ' (dry run)' : ''), started_at: new Date().toISOString() };
const sum = [];
try {
  const meetings = await db(`meetings?select=meeting_date,venue,is_break&meeting_date=gte.${TODAY}&order=meeting_date&limit=12`);
  const real = new Set(meetings.filter(m => !m.is_break).map(m => m.meeting_date));
  const next = meetings.find(m => !m.is_break);
  sum.push(`next meeting ${next ? next.meeting_date : 'none'} (${next ? days(TODAY, next.meeting_date) : '-'} days)`);

  // 1. registrations from BNI Connect
  const rows = parseReport(await pullReport());
  const usable = rows.filter(r => real.has(r.date));
  sum.push(`BNI Connect: ${rows.length} registrations in report, ${usable.length} for listed meetings`);
  const guests = await db('guests?select=id,name,email');
  const byEmail = new Map(guests.filter(g => g.email).map(g => [g.email.toLowerCase(), g])), byName = new Map(guests.map(g => [g.name.toLowerCase(), g]));
  let newG = 0, newR = 0;
  for (const r of usable) {
    let g = (r.email && byEmail.get(r.email)) || (!r.email && byName.get(r.name.toLowerCase()));
    if (!g) { const [ng] = await write('guests', { name: r.name, email: r.email, company: r.company, profession: r.profession, phone: r.phone }, 'return=representation');
      g = ng || { id: null }; newG++; if (ng) { byName.set(r.name.toLowerCase(), ng); if (r.email) byEmail.set(r.email, ng); } }
    if (!g.id) continue;
    const res = await write('registrations?on_conflict=guest_id,meeting_date', { guest_id: g.id, meeting_date: r.date, type: r.type, invited_by: r.invited_by, source: 'BNI Connect' }, 'resolution=ignore-duplicates,return=representation');
    if (res && res.length) newR++;
  }
  sum.push(`${newG} new guests, ${newR} new registrations`);

  if (next) {
    const v = VENUES[next.venue] || VENUES['The Mitcham Hotel'];
    // 2. TryBooking -> booked
    const bk = await bookings(v.event, next.meeting_date);
    const regs = await db(`registrations?select=id,type,invited_by,booked,guest_id,guests(name,email)&meeting_date=eq.${next.meeting_date}`);
    if (bk) { const ok = bk.filter(b => b.paid), em = new Set(ok.map(b => b.email)), nm = new Set(ok.map(b => b.name)); let nb = 0;
      for (const r of regs) { const is = em.has((r.guests.email || '').toLowerCase()) || nm.has(r.guests.name.toLowerCase());
        if (is !== !!r.booked) { await patch(`registrations?id=eq.${r.id}`, { booked: is }); r.booked = is; nb++; } }
      sum.push(`TryBooking: ${bk.length} bookings (${bk.length - ok.length} not paid, so not counted), ${nb} booking changes`);
    } else sum.push('TryBooking: no session for this date yet');

    // 3. queue emails (only when the meeting is close; break weeks are never "next")
    const d = days(TODAY, next.meeting_date);
    const T = Object.fromEntries((await db('templates?select=key,subject,body_html')).map(t => [t.key, t]));
    const members = await db('members?select=name,nickname,email&active=eq.true');
    const memEmail = n => { if (!n) return null; const k = n.toLowerCase().trim(); const m = members.find(x => x.name.toLowerCase() === k || (x.nickname && `${x.nickname} ${x.name.split(' ').slice(-1)}`.toLowerCase() === k)); return m && m.email || null; };
    const supp = new Set((await db('suppression?select=email')).map(s => s.email.toLowerCase()));
    const have = await db(`outbox?select=template_key,to_email&meeting_date=eq.${next.meeting_date}`);
    const had = (k, e) => have.some(o => o.template_key === k && o.to_email.toLowerCase() === e);
    const LK = Object.fromEntries((await db('site_links?select=key,url')).map(x => [x.key, x.url])); // what_to_expect, members_directory (website later)
    const loc = v.lines, fill = (s, x) => s.replace(/\{\{(\w+)\}\}/g, (_, k) => x[k] ?? '');
    const queue = []; const add = (key, r, extra = {}) => { const e = (r.guests.email || '').toLowerCase(); if (!e || supp.has(e) || had(key, e)) return;
      const first = r.guests.name.split(' ')[0], x = { first, meeting_long: longDate(next.meeting_date), trybooking: v.link, location_html: loc.join('<br>'), location_line: loc.join(', '),
        maps: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(loc.join(', ')), what_to_expect: LK.what_to_expect || '', members_directory: LK.members_directory || '', inviter_full: r.invited_by || 'the member', inviter_first: (r.invited_by || 'the member').split(' ')[0], ...extra };
      queue.push({ template_key: key, guest_id: r.guest_id, meeting_date: next.meeting_date, to_email: e, cc: memEmail(r.invited_by), subject: fill(T[key].subject, x), body_html: fill(T[key].body_html, x), status: 'waiting' }); };
    // after the Monday cut-off (Tuesday or meeting day) = late: no booking, coffee order at the registration table (Jose 27/12)
    const late = d <= 1, haveWelcome = e => ['welcome_visitor', 'welcome_sub', 'welcome_late'].some(k => had(k, e));
    if (d >= 0 && d <= 7) for (const r of regs) { if (haveWelcome((r.guests.email || '').toLowerCase())) continue;
      if (!late) add(r.type === 'Sub' ? 'welcome_sub' : 'welcome_visitor', r);
      else add('welcome_late', r, r.type === 'Sub' ? { fee_line: `As you're standing in for ${r.invited_by || 'a member'}, there's no fee. Please get their 45-second presentation and any referral requests from them before the meeting.`, video_line: '' }
        : { fee_line: 'There is a $45 event fee, payable at the door.', video_line: `<p>Here is a short video on what you can expect from the BNI meeting: <a href="${LK.what_to_expect || ''}">What to Expect at a BNI Meeting - Video</a></p>` }); }
    if (d > 0 && d <= 6 && (DOW === 'Fri' || DOW === 'Mon')) for (const r of regs) if (!r.booked && (had('welcome_visitor', (r.guests.email || '').toLowerCase()) || had('welcome_sub', (r.guests.email || '').toLowerCase())))
      add(DOW === 'Mon' ? 'booking_last_call' : 'booking_reminder', r, { cutoff: 'COB Monday' }); // Monday = separate key, so Friday's reminder doesn't block it
    if (d === 1) for (const r of regs) if (r.booked) { const inv = r.invited_by || 'the member who invited you';
      add('day_before', r, r.type === 'Sub' ? { intro_line: `Who you're representing (${inv})`, sub_line: `<p>You'll be representing ${inv.split(' ')[0]} in the room tomorrow, which is a big help, so thank you! Don't forget ${inv.split(' ')[0]}'s 45-second presentation and any referral requests.</p>` }
        : { intro_line: `Who invited you (${inv.split(' ')[0]})`, sub_line: '' }); }
    if (queue.length) await write('outbox?on_conflict=template_key,to_email,meeting_date,dedupe', queue, 'resolution=ignore-duplicates,return=minimal');
    sum.push(`${queue.length} emails queued for approval (none sent)` + (DRY ? ": " + JSON.stringify(queue.reduce((a, q) => (a[q.template_key] = (a[q.template_key] || 0) + 1, a), {})) + ", with CC: " + queue.filter(q => q.cc).length : ""));
    if (DRY && process.env.SHOW_ONE && queue[0]) fs.writeFileSync(process.env.SHOW_ONE, queue[0].subject + "\n\n" + queue[0].body_html);
    // Duty reminders: from the Friday before (d<=5), everyone on the roster for the next meeting, once each (Jose 27/12)
    if (d >= 1 && d <= 5) {
      const ro = await db(`roster?select=member_name&status=eq.on&meeting_date=eq.${next.meeting_date}`);
      if (!ro.length) sum.push(`duty reminders: NO ROSTER entered for ${next.meeting_date}`);
      else if (DRY) sum.push(`duty reminders: ${ro.length} people on the roster (dry run, none queued)`);
      else sum.push(`duty reminders: ${await db("rpc/queue_duty_reminders", { method: "POST", body: JSON.stringify({ p_meeting: next.meeting_date }) })} queued`);
    }
  }
  run.ok = true;
} catch (e) { run.ok = false; sum.push('FAILED: ' + String(e.message || e).split('\n')[0].slice(0, 200)); }
run.finished_at = new Date().toISOString(); run.summary = sum.join(' · ');
console.log(run.summary);
if (!DRY) await db('job_runs', { method: 'POST', body: JSON.stringify(run), headers: { Prefer: 'return=minimal' } }).catch(e => console.log('job_runs write failed'));
process.exit(run.ok ? 0 : 1);
