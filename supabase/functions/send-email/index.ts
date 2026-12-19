// Supabase Auth "Send Email" hook: sends the 6-digit sign-in code from hello@ via Microsoft Graph.
// Fixed template, no Claude. Secrets live in Supabase (GRAPH_*, SEND_EMAIL_HOOK_SECRET), never in code.
import { Webhook } from "https://esm.sh/standardwebhooks@1.0.0";

const env = (k: string) => Deno.env.get(k) ?? "";

async function graphToken(): Promise<string> {
  const r = await fetch(`https://login.microsoftonline.com/${env("GRAPH_TENANT_ID")}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env("GRAPH_CLIENT_ID"), client_secret: env("GRAPH_CLIENT_SECRET"),
      scope: "https://graph.microsoft.com/.default", grant_type: "client_credentials",
    }),
  });
  if (!r.ok) throw new Error(`token ${r.status}`);
  return (await r.json()).access_token;
}

Deno.serve(async (req) => {
  try {
    const payload = await req.text();
    const secret = env("SEND_EMAIL_HOOK_SECRET").replace("v1,whsec_", "");
    const { user, email_data } = new Webhook(secret).verify(payload, Object.fromEntries(req.headers)) as {
      user: { email: string }; email_data: { token: string; email_action_type: string };
    };
    const code = email_data.token;
    const html = `<p>Hi,</p><p>Your sign-in code for the BNI Business Developers chapter hub is:</p>
<p style="font-size:28px;font-weight:700;letter-spacing:6px;font-family:Arial,sans-serif">${code}</p>
<p>It expires in 10 minutes. If you didn't ask for it, you can ignore this email.</p>
<p>BNI Business Developers<br>Visitor Host Team</p>`;
    const tok = await graphToken();
    const sender = env("GRAPH_SENDER");
    const r = await fetch(`https://graph.microsoft.com/v1.0/users/${sender}/sendMail`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tok}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        message: {
          subject: `${code} is your BNI chapter hub sign-in code`,
          body: { contentType: "HTML", content: html },
          toRecipients: [{ emailAddress: { address: user.email } }],
        },
        saveToSentItems: false,
      }),
    });
    if (!r.ok) throw new Error(`sendMail ${r.status}`);
    return new Response("{}", { headers: { "Content-Type": "application/json" } });
  } catch (e) {
    console.error(String(e));
    return new Response(JSON.stringify({ error: { http_code: 500, message: "Could not send the sign-in email" } }),
      { status: 500, headers: { "Content-Type": "application/json" } });
  }
});
