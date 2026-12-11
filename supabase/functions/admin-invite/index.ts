// supabase/functions/admin-invite/index.ts
// Menyiapkan akun penerima undangan admin (daftar otomatis). TIDAK mengirim email:
// panel yang mengirimnya lewat Worker gwm-mail (pengirim info@gowithdme.com).
//
// POST { invite_id: "<uuid>" }  + header Authorization: Bearer <JWT Pemilik>
//  - Hanya Pemilik (is_owner()) yang boleh memanggil.
//  - Undangan harus berstatus 'pending' dan belum kedaluwarsa (fungsi ini bukan pabrik akun bebas).
//  - Email belum punya akun  -> akun dibuat otomatis (email terverifikasi, tanpa kata sandi).
//  - Akun belum pernah masuk -> dibuatkan tautan "buat kata sandi" (recovery) menuju panel.
//  - Akun sudah pernah masuk -> tanpa tautan (penerima cukup masuk seperti biasa).
// Balasan: { email, user_created, link|null }
//
// Deploy: supabase functions deploy admin-invite   (verify_jwt = true)

import { createClient } from "npm:@supabase/supabase-js@2";

const SITE = "https://admin.gowithdme.com/";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "content-type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Metode tidak didukung." }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const svc = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const auth = req.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return json({ error: "Perlu login." }, 401);

  // 1) Pastikan pemanggil adalah Pemilik (dicek di database dengan JWT pemanggil)
  const asUser = createClient(url, anon, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const own = await asUser.rpc("is_owner");
  if (own.error || own.data !== true) return json({ error: "Hanya Pemilik yang boleh mengundang admin." }, 403);

  let body: { invite_id?: string } = {};
  try { body = await req.json(); } catch { /* kosong */ }
  const id = String(body.invite_id || "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "invite_id tidak valid." }, 400);

  const admin = createClient(url, svc, { auth: { persistSession: false, autoRefreshToken: false } });

  // 2) Undangan harus tertunda dan masih berlaku
  const inv = await admin.from("admin_invites").select("email,status,expires_at").eq("id", id).maybeSingle();
  if (inv.error || !inv.data) return json({ error: "Undangan tidak ditemukan." }, 404);
  if (inv.data.status !== "pending" || new Date(inv.data.expires_at) <= new Date())
    return json({ error: "Undangan sudah tidak berlaku." }, 409);
  const email = String(inv.data.email).toLowerCase();

  // 3) Daftarkan otomatis bila belum punya akun
  const st = await admin.rpc("_invite_user_state", { p_email: email });
  if (st.error) return json({ error: "Gagal memeriksa akun." }, 500);
  let created = false;
  let signedIn = !!st.data?.signed_in;
  if (!st.data?.exists) {
    const c = await admin.auth.admin.createUser({ email, email_confirm: true });
    if (c.error) return json({ error: "Gagal membuat akun: " + c.error.message }, 500);
    created = true;
    signedIn = false;
  }

  // 4) Akun yang belum pernah masuk butuh tautan membuat kata sandi
  let link: string | null = null;
  if (!signedIn) {
    const g = await admin.auth.admin.generateLink({ type: "recovery", email, options: { redirectTo: SITE } });
    if (g.error) return json({ error: "Gagal membuat tautan: " + g.error.message }, 500);
    link = g.data?.properties?.action_link || null;
  }
  return json({ email, user_created: created, link });
});
