// Sends released emails from hello@ via Microsoft Graph. Fixed content from the outbox row, no Claude.
// Safety switch in hub_settings.send_mode:
//   off  -> nothing is sent; rows stay 'released'.
//   test -> every email goes ONLY to hub_settings.test_recipient, no CC, subject marked [TEST]; row becomes 'tested'.
//   live -> real recipients, only 8am–7pm Mon–Sat Melbourne time; suppressed addresses are held.
// PRACTICE: body { practice: true } works on schema "practice" (dummy guests) and is ALWAYS test mode, whatever send_mode says.
// Caller must be a signed-in coordinator (the app calls this straight after Release).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
const env = (k: string) => Deno.env.get(k) ?? "";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const reply = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

async function graphToken() {
  const r = await fetch(`https://login.microsoftonline.com/${env("GRAPH_TENANT_ID")}/oauth2/v2.0/token`, { method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env("GRAPH_CLIENT_ID"), client_secret: env("GRAPH_CLIENT_SECRET"), scope: "https://graph.microsoft.com/.default", grant_type: "client_credentials" }) });
  if (!r.ok) throw new Error(`token ${r.status}`); return (await r.json()).access_token as string;
}
const inSendingHours = () => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Melbourne", weekday: "short", hour: "numeric", hour12: false })
    .formatToParts(new Date()).map((x) => [x.type, x.value]));
  const h = Number(p.hour) % 24; return p.weekday !== "Sun" && h >= 8 && h < 19;
};
const addrs = (s: string | null) => (s || "").split(/[;,]/).map((x) => x.trim()).filter((x) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
    const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await db.auth.getUser(jwt);
    const email = u?.user?.email?.toLowerCase();
    if (!email) return reply({ ok: false, reason: "not_signed_in" }, 401);
    const { data: me } = await db.from("coordinators").select("name").eq("email", email).maybeSingle();
    if (!me) return reply({ ok: false, reason: "not_coordinator" }, 403);

    const { practice } = await req.json().catch(() => ({ practice: false }));
    const box = practice ? db.schema("practice") : db;
    const { data: hs } = await db.from("hub_settings").select("send_mode, test_recipient").eq("id", 1).single();
    const mode = practice ? "test" : (hs?.send_mode ?? "off");
    const { data: tn } = await db.from("templates").select("key, name");
    const tname = (k: string) => tn?.find((t) => t.key === k)?.name ?? "Email";
    if (mode === "off") return reply({ ok: true, mode, sent: 0, note: "Sending is switched off" });
    if (mode === "test" && !hs?.test_recipient) return reply({ ok: false, reason: "no_test_recipient" }, 500);
    if (mode === "live" && !inSendingHours()) return reply({ ok: true, mode, sent: 0, note: "Outside sending hours (8am–7pm Mon–Sat). Released emails wait." });

    // claim up to 30 released rows so two clicks can't send twice
    const { data: ids } = await box.from("outbox").select("id").eq("status", "released").order("id").limit(30);
    if (!ids?.length) return reply({ ok: true, mode, sent: 0 });
    const { data: rows, error } = await box.from("outbox").update({ status: "sending" }).eq("status", "released").in("id", ids.map((x) => x.id))
      .select("id, template_key, guest_id, to_email, cc, subject, body_html");
    if (error) throw new Error(error.message);
    if (!rows?.length) return reply({ ok: true, mode, sent: 0 });

    const token = await graphToken();
    let sent = 0, failed = 0, held = 0;
    for (const o of rows) {
      try {
        if (mode === "live") {
          const { data: sup } = await db.from("suppression").select("email").eq("email", o.to_email).maybeSingle();
          if (sup) { await box.from("outbox").update({ status: "held", error: "Address is on the do-not-email list" }).eq("id", o.id); held++; continue; }
        }
        const test = mode === "test";
        const to = test ? [String(hs!.test_recipient)] : [String(o.to_email)];
        const cc = test ? [] : addrs(o.cc);
        const subject = test ? `[TEST → ${o.to_email}${o.cc ? " cc " + o.cc : ""}] ${o.subject}` : o.subject;
        const body = test
          ? `<div style="background:#FFF4CC;border:1px solid #E0B400;padding:10px 12px;margin-bottom:16px;font-family:Arial,sans-serif;font-size:13px"><b>TEST EMAIL.</b> Only you received this. In live mode it goes to <b>${esc(String(o.to_email))}</b>${o.cc ? `, CC <b>${esc(o.cc)}</b>` : ""}.</div>${o.body_html}`
          : o.body_html;
        const r = await fetch(`https://graph.microsoft.com/v1.0/users/${env("GRAPH_SENDER")}/sendMail`, { method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ message: { subject, body: { contentType: "HTML", content: body },
            toRecipients: to.map((address) => ({ emailAddress: { address } })), ccRecipients: cc.map((address) => ({ emailAddress: { address } })) },
            saveToSentItems: true }) });
        if (!r.ok) throw new Error(`sendMail ${r.status} ${(await r.text()).slice(0, 200)}`);
        const now = new Date().toISOString();
        if (test) {
          await box.from("outbox").update({ status: "tested", test_sent_at: now, error: null }).eq("id", o.id);
          if (practice && o.guest_id) await box.from("events").insert({ guest_id: o.guest_id, kind: "email", title: `${tname(o.template_key)} sent (practice – went to the test inbox)`, by_who: me.name, source: "hello@" });
        }
        else {
          await box.from("outbox").update({ status: "sent", sent_at: now, error: null }).eq("id", o.id);
          if (o.guest_id) await db.from("events").insert({ guest_id: o.guest_id, kind: "email", title: `${tname(o.template_key)} sent`, detail: o.subject, by_who: me.name, source: "hello@" });
        }
        sent++;
      } catch (e) {
        failed++; await box.from("outbox").update({ status: "failed", error: String(e).slice(0, 300) }).eq("id", o.id);
      }
    }
    await db.from("job_runs").insert({ job: `send-outbox (${practice ? "practice" : mode})`, finished_at: new Date().toISOString(), ok: failed === 0, summary: `${sent} sent, ${failed} failed, ${held} held, by ${me.name}` });
    return reply({ ok: failed === 0, mode, sent, failed, held });
  } catch (e) { console.error(String(e)); return reply({ ok: false, reason: "error" }, 500); }
});
