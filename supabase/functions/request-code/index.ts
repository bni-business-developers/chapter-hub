// Sends a 6-digit sign-in code from hello@ (Microsoft Graph). Replaces Supabase's mailer, which is capped at 2 emails/hour.
// Only emails on the coordinators list get a code; max 5 requests per email per 15 minutes. Fixed template, no Claude.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
const env = (k: string) => Deno.env.get(k) ?? "";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const reply = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

async function graphToken() {
  const r = await fetch(`https://login.microsoftonline.com/${env("GRAPH_TENANT_ID")}/oauth2/v2.0/token`, { method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env("GRAPH_CLIENT_ID"), client_secret: env("GRAPH_CLIENT_SECRET"), scope: "https://graph.microsoft.com/.default", grant_type: "client_credentials" }) });
  if (!r.ok) throw new Error(`token ${r.status}`); return (await r.json()).access_token;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const { email: raw } = await req.json(); const email = String(raw || "").trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return reply({ ok: false, reason: "bad_email" }, 400);
    const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
    const { data: c } = await db.from("coordinators").select("email").eq("email", email).maybeSingle();
    if (!c) return reply({ ok: false, reason: "not_listed" });
    const since = new Date(Date.now() - 15 * 60e3).toISOString();
    const { count } = await db.from("login_requests").select("id", { count: "exact", head: true }).eq("email", email).gte("at", since);
    if ((count ?? 0) >= 5) return reply({ ok: false, reason: "too_many" }, 429);
    await db.from("login_requests").insert({ email });
    let { data, error } = await db.auth.admin.generateLink({ type: "magiclink", email });
    if (error || !data?.properties?.email_otp) {
      // coordinator added in Settings but has never signed in: create their login, then try again
      await db.auth.admin.createUser({ email, email_confirm: true });
      ({ data, error } = await db.auth.admin.generateLink({ type: "magiclink", email }));
    }
    if (error || !data?.properties?.email_otp) throw new Error("generateLink " + (error?.message ?? "no otp"));
    const code = data.properties.email_otp;
    const html = `<p>Hi,</p><p>Your sign-in code for the BNI Business Developers Chapter Hub is:</p>
<p style="font-size:28px;font-weight:700;letter-spacing:6px;font-family:Arial,sans-serif">${code}</p>
<p>It expires in 10 minutes. If you didn't ask for it, you can ignore this email.</p><p>BNI Business Developers<br>Visitor Host Team</p>`;
    const r = await fetch(`https://graph.microsoft.com/v1.0/users/${env("GRAPH_SENDER")}/sendMail`, { method: "POST",
      headers: { Authorization: `Bearer ${await graphToken()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ message: { subject: `${code} is your BNI Chapter Hub sign-in code`, body: { contentType: "HTML", content: html },
        toRecipients: [{ emailAddress: { address: email } }] }, saveToSentItems: false }) });
    if (!r.ok) throw new Error(`sendMail ${r.status}`);
    return reply({ ok: true });
  } catch (e) { console.error(String(e)); return reply({ ok: false, reason: "error" }, 500); }
});
