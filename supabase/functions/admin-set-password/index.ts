// Admin → Users → "Temporary password".
// The site's server calls this with the signed-in admin's session. Supabase keeps the service key
// here, inside its own servers, so the website does not need it. The function checks that the caller
// is an admin, gives the chosen person the temporary password, marks it as temporary (the site then
// asks them to pick their own one), confirms their email if they never did, and writes the change
// into the activity log. Deploy with verify_jwt off: the caller is checked below.
import { createClient } from "npm:@supabase/supabase-js@2";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // who is asking?
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: { user: caller } } = await admin.auth.getUser(token);
  if (!caller) return json({ error: "unauthorized" }, 401);
  const { data: me } = await admin.from("profiles").select("role").eq("id", caller.id).single();
  if (me?.role !== "admin") return json({ error: "forbidden" }, 403);

  const body = await req.json().catch(() => ({}));
  const userId = typeof body.user_id === "string" ? body.user_id : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return json({ error: "bad-user" }, 400);
  if (userId === caller.id) return json({ error: "self" }, 400); // your own password: Account page
  if (password.length < 10 || password.length > 72) return json({ error: "bad-password" }, 400);

  const { data: target, error } = await admin.auth.admin.updateUserById(userId, {
    password,
    email_confirm: true,
    user_metadata: { temp_password: true },
  });
  if (error || !target.user) return json({ error: error?.message ?? "not-found" }, 400);

  const { data: profile } = await admin.from("profiles").select("full_name, email").eq("id", userId).single();
  await admin.from("audit_log").insert({
    actor_id: caller.id,
    action: "update",
    entity: "profiles",
    entity_id: userId,
    label: profile?.full_name || profile?.email || target.user.email,
    changes: { password: { to: "temporary" } },
  });

  return json({ ok: true });
});
