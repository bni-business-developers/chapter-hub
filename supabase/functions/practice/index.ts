// PRACTICE week for the Chapter Hub. Works only on schema "practice" (dummy guests, @example.com addresses).
// Each call moves the pretend week on one step and queues the same emails the real cloud job would, into the
// practice Approve & release. Nothing is sent from here; send-outbox sends practice emails only to the test inbox.
// Actions: { action: "reset" } | { action: "next" } | { action: "status" }. Caller must be a signed-in coordinator.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
const env = (k: string) => Deno.env.get(k) ?? "";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const reply = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

export const STEPS = [
  "Wed 5pm · BNI Connect sync – new registrations, welcomes queued",
  "Fri 9am · TryBooking check, duty reminders, and a member says they're paying for their visitor",
  "Mon 9am · TryBooking last call + a rostered member replies they can't make it",
  "Tue 9am · Day-before reminders queued",
  "Tue 5pm · BNI Connect sync – a late registration",
  "Wed 9am · Attendance from BNI Connect – thank-yous and “we missed you” queued",
  "Thu 9am · Follow-up call list ready",
];
const PEOPLE = [ // dummy guests only
  { name: "Sarah Nguyen", company: "Nguyen Bookkeeping", profession: "Bookkeeper", type: "Visitor", step: 1 },
  { name: "Tom Barker", company: "Barker Electrical", profession: "Electrician", type: "Visitor", step: 1 },
  { name: "Priya Shah", company: "Shah Legal", profession: "Family lawyer", type: "Visitor", step: 1 },
  { name: "Ben Walsh", company: "Walsh Plumbing", profession: "Plumber", type: "Sub", step: 1 },
  { name: "Lucy Fraser", company: "Fraser Interiors", profession: "Interior designer", type: "Sub", step: 1 },
  { name: "Mark Ellis", company: "Ellis Car Detailing", profession: "Car detailer", type: "Visitor", step: 5 },
];
const BOOKS = { 2: ["Sarah Nguyen", "Ben Walsh"], 3: ["Tom Barker", "Lucy Fraser"] } as Record<number, string[]>;
const ATTENDED = ["Sarah Nguyen", "Tom Barker", "Priya Shah", "Ben Walsh", "Lucy Fraser"]; // Priya walks in without booking; Mark doesn't come
const LOC = ["The Mitcham Hotel", "556 Maroondah Highway, Mitcham VIC 3132"], LINK = "https://www.trybooking.com/DRCNX";

const melToday = () => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Melbourne", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date()).map((x) => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}`; };
const addDays = (iso: string, n: number) => new Date(Date.parse(iso + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const longDate = (iso: string) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
    const { data: u } = await admin.auth.getUser((req.headers.get("authorization") || "").replace(/^Bearer\s+/i, ""));
    const email = u?.user?.email?.toLowerCase(); if (!email) return reply({ ok: false, reason: "not_signed_in" }, 401);
    const { data: me } = await admin.from("coordinators").select("name").eq("email", email).maybeSingle();
    if (!me) return reply({ ok: false, reason: "not_coordinator" }, 403);
    const db = admin.schema("practice");
    const { action } = await req.json().catch(() => ({ action: "status" }));

    const meeting = async () => (await db.from("meetings").select("meeting_date, notes").order("meeting_date").limit(1).maybeSingle()).data;
    const stepOf = (m: { notes: string } | null) => m ? Number((m.notes || "").match(/step:(\d+)/)?.[1] ?? 0) : -1;

    if (action === "reset") {
      for (const t of ["outbox", "events", "followups", "registrations", "guests"]) await db.from(t).delete().gte("id", 0).throwOnError();
      await db.from("meetings").delete().gte("meeting_date", "1900-01-01").throwOnError(); // meetings has no id column
      let d = addDays(melToday(), 7); while (new Date(d + "T12:00:00Z").getUTCDay() !== 3) d = addDays(d, 1);
      await db.from("meetings").insert([{ meeting_date: d, venue: "The Mitcham Hotel", notes: "PRACTICE step:0" }, { meeting_date: addDays(d, 7), venue: "The Mitcham Hotel", notes: "PRACTICE next week" }]).throwOnError();
      // practice roster from real member names (emails still only go to the tester)
      const { data: ri } = await admin.from("roles_info").select("role, slots").not("slots", "is", null).lt("sort", 50).order("sort");
      const { data: ms } = await admin.from("members").select("name").eq("active", true).not("email", "is", null).order("name");
      const pool = (ms || []).map((x) => x.name); let k = 0; const rows: any[] = [];
      for (const r of ri || []) for (let i = 0; i < r.slots; i++) rows.push({ meeting_date: d, role: r.role, member_name: pool[k++] });
      await db.from("roster").insert(rows).throwOnError();
      await db.from("roster_spares").insert(pool.slice(k, k + 4).map((member_name, i) => ({ meeting_date: d, position: i + 1, member_name }))).throwOnError();
      return reply({ ok: true, step: 0, steps: STEPS, meeting: d, said: `Practice reset. Pretend meeting: Wednesday ${longDate(d)}. Press "Next step" to start the week.` });
    }
    const m = await meeting();
    if (!m) return reply({ ok: true, step: -1, steps: STEPS, said: "No practice set up yet. Press Start practice." });
    const step = stepOf(m);
    if (action !== "next") return reply({ ok: true, step, steps: STEPS, meeting: m.meeting_date });
    if (step >= STEPS.length) return reply({ ok: true, step, steps: STEPS, said: "That's the whole week. Press Start again to replay it." });
    const n = step + 1, md = m.meeting_date;

    // ---- helpers ----
    const { data: T } = await admin.from("templates").select("key, subject, body_html");
    const tpl = Object.fromEntries((T || []).map((t) => [t.key, t]));
    const { data: mem } = await admin.from("members").select("name, email").eq("active", true).order("name").limit(6);
    const inviterFor = (i: number) => mem?.[i % (mem?.length || 1)]?.name ?? null;
    const memEmail = (nm: string | null) => mem?.find((x) => x.name === nm)?.email ?? null;
    const regs = async () => (await db.from("registrations").select("id, type, invited_by, booked, attended, guest_id, guests(name, email)").eq("meeting_date", md)).data || [];
    const { data: L } = await admin.from("site_links").select("key, url");
    const link = (k: string) => L?.find((x) => x.key === k)?.url ?? "";
    const fill = (s: string, x: Record<string, string>) => s.replace(/\{\{(\w+)\}\}/g, (_, k) => x[k] ?? "");
    const queue = async (key: string, list: any[], extra: (r: any) => Record<string, string> = () => ({})) => {
      const rows = list.map((r) => { const inv = r.invited_by || ""; const x = { first: r.guests.name.split(" ")[0], meeting_long: longDate(md), trybooking: LINK,
        location_html: LOC.join("<br>"), location_line: LOC.join(", "), maps: "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(LOC.join(", ")),
        inviter_first: inv.split(" ")[0], inviter_full: inv || "the member", what_to_expect: link("what_to_expect"), members_directory: link("members_directory"), ...extra(r) };
        return { template_key: key, guest_id: r.guest_id, meeting_date: md, to_email: r.guests.email, cc: memEmail(r.invited_by), subject: fill(tpl[key].subject, x), body_html: fill(tpl[key].body_html, x), status: "waiting" }; });
      if (rows.length) await db.from("outbox").upsert(rows, { onConflict: "template_key,to_email,meeting_date,dedupe", ignoreDuplicates: true }).throwOnError();
      return rows.length;
    };
    const ev = (guest_id: number, kind: string, title: string, source: string) => db.from("events").insert({ guest_id, kind, title, by_who: "Practice", source });
    let said = "";

    if (n === 1 || n === 5) {
      const ppl = PEOPLE.filter((p) => p.step === n);
      for (const [i, p] of ppl.entries()) {
        const { data: g } = await db.from("guests").insert({ name: p.name, email: `practice.${p.name.split(" ")[0].toLowerCase()}@example.com`, company: p.company, profession: p.profession, phone: "0400 000 000" }).select("id").single().throwOnError();
        await db.from("registrations").insert({ guest_id: g!.id, meeting_date: md, type: p.type, invited_by: inviterFor(i + (n === 5 ? 5 : 0)), source: "Practice" }).throwOnError();
        await ev(g!.id, "reg", `Registered for ${longDate(md)}`, "BNI Connect (practice)");
      }
      const rs = (await regs()).filter((r) => ppl.some((p) => p.name === r.guests.name));
      const late = n === 5;
      const q = late
        ? await queue("welcome_late", rs, (r) => r.type === "Sub"
            ? { fee_line: `As you're standing in for ${r.invited_by || "a member"}, there's no fee. Please get their 45-second presentation and any referral requests from them before the meeting.`, video_line: "" }
            : { fee_line: "There is a $45 event fee, payable at the door.", video_line: `<p>Here is a short video on what you can expect from the BNI meeting: <a href="${link("what_to_expect")}">What to Expect at a BNI Meeting - Video</a></p>` })
        : await queue("welcome_visitor", rs.filter((r) => r.type !== "Sub")) + await queue("welcome_sub", rs.filter((r) => r.type === "Sub"));
      said = late ? `Mark registered after bookings closed, so he gets the late welcome: no need to book, give your coffee order at the registration table when you sign in, $45 at the door. ${q} email waits in Approve & release.` : `${ppl.length} registration${ppl.length === 1 ? "" : "s"} came in. ${q} welcome email${q === 1 ? " waits" : "s wait"} in Approve & release – read them, approve, then Release (they go only to you).`;
    }
    if (n === 2 || n === 3) {
      const rs = await regs();
      for (const r of rs) if (BOOKS[n].includes(r.guests.name)) { await db.from("registrations").update({ booked: true }).eq("id", r.id); r.booked = true; await ev(r.guest_id, "reg", "Booked on TryBooking", "TryBooking (practice)"); }
      const unbooked = rs.filter((r) => !r.booked);
      const q = await queue(n === 2 ? "booking_reminder" : "booking_last_call", unbooked, () => ({ cutoff: "COB Monday" }));
      said = `${BOOKS[n].join(" and ")} booked and paid on TryBooking (subs with code SUB-BusDev). ${q} ${n === 2 ? "booking reminder" : "last-call reminder"}${q === 1 ? "" : "s"} queued for the people still not booked.`;
      if (n === 2) { const { data: dq } = await db.rpc("queue_duty_reminders", { p_meeting: md }).throwOnError();
        said += ` ${dq} duty reminders queued for everyone on the roster (the front desk team's explains the new role).`; }
      if (n === 2) { const sr = (await regs()).find((r) => r.guests.name === "Sarah Nguyen");
        if (sr?.invited_by) { const { data: ip } = await db.rpc("member_pays", { p_meeting: md, p_guest: "Sarah Nguyen", p_member: sr.invited_by, p_by: "Inbox check (practice)" }).throwOnError();
          said += ip?.ok ? ` ${sr.invited_by} emailed to say they're paying for Sarah, so an invoice request to ${ip.treasurer.split(" ")[0]} (the treasurer) is queued.` : ` (Invoice request didn't run: ${ip?.reason})`; } }
      if (n === 3) { const { data: fd } = await db.from("roster").select("member_name").eq("meeting_date", md).eq("role", "Front desk visitor host").eq("status", "on").order("member_name").limit(1);
        const who = fd?.[0]?.member_name;
        if (who) { const { data: sw } = await db.rpc("roster_cant", { p_meeting: md, p_role: "Front desk visitor host", p_member: who, p_by: "Inbox check (practice)" }).throwOnError();
          said += sw?.ok ? ` ${who} replied that they can't make it, so the system put ${sw.replacement} (next on the fill-in list) on front desk and queued two emails: thanks to ${who.split(" ")[0]}, and a cover request to ${sw.replacement.split(" ")[0]}. Open Roster to see the swap – you can also click anyone there and choose Can't do it.` : ` (Swap didn't run: ${sw?.reason})`; } }
    }
    if (n === 4) {
      const booked = (await regs()).filter((r) => r.booked);
      const q = await queue("day_before", booked, (r) => r.type === "Sub"
        ? { intro_line: `Who you're representing (${r.invited_by || "the member"})`, sub_line: `<p>You'll be representing ${(r.invited_by || "the member").split(" ")[0]} in the room tomorrow, which is a big help, so thank you! Don't forget ${(r.invited_by || "the member").split(" ")[0]}'s 45-second presentation and any referral requests.</p>` }
        : { intro_line: `Who invited you (${(r.invited_by || "").split(" ")[0]})`, sub_line: "" });
      said = `${q} day-before reminders queued for everyone booked. (In the real week the venue order also goes to the Mitcham by 12pm today – not in the portal yet.)`;
    }
    if (n === 6) {
      const rs = await regs();
      for (const r of rs) { const att = ATTENDED.includes(r.guests.name);
        await db.from("registrations").update({ attended: att }).eq("id", r.id); r.attended = att;
        await ev(r.guest_id, att ? "visit" : "alert", att ? `Attended ${longDate(md)}` : `Didn't come on ${longDate(md)}`, "BNI Connect (practice)");
        if (r.type !== "Sub") await db.from("guests").update({ stage: att ? "Follow-up" : "No-show" }).eq("id", r.guest_id); }
      const q = await queue("thank_you_visitor", rs.filter((r) => r.attended && r.type !== "Sub")) + await queue("thank_you_sub", rs.filter((r) => r.attended && r.type === "Sub"))
        + await queue("missed_you", rs.filter((r) => !r.attended));
      said = `Meeting done. Priya walked in without booking; Mark didn't come. ${q} after-meeting emails queued: thank-yous to visitors and subs, and a “sorry we missed you” to Mark.`;
    }
    if (n === 7) said = "Open Follow-up calls: the visitors who came are on the list. Tick each outcome as you call. On a guest's profile, “Book for next meeting” queues an invite back.";

    await db.from("meetings").update({ notes: `PRACTICE step:${n}` }).eq("meeting_date", md);
    return reply({ ok: true, step: n, steps: STEPS, meeting: md, said });
  } catch (e) { console.error(String(e)); return reply({ ok: false, reason: "error", detail: String(e).slice(0, 200) }, 500); }
});
