// supabase/functions/balas-chat/index.ts
// Balas Obrolan Admin langsung dari notifikasi push (tanpa membuka dashboard). Dipanggil service worker panel admin.
// Keamanan: tanpa login, tapi wajib token bertanda tangan (dibuat push-kejadian, ikut di isi push terenkripsi, berlaku 6 jam).
// Pengirim pesan = admin pemilik perangkat itu (diambil dari token), dan harus masih admin aktif. Dibatasi 10 pesan/menit per admin.
// Secret proyek yang dipakai: VAPID_PRIVATE_KEY (kunci tanda tangan), ADMIN_SITE (opsional, untuk CORS).
// Deploy: supabase functions deploy balas-chat --no-verify-jwt

import { createClient } from "npm:@supabase/supabase-js@2";
import { cekToken, bersihBalasan } from "./balas-token.js";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const RAHASIA = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
const ADMIN_SITE = (Deno.env.get("ADMIN_SITE") ?? "https://admin.gowithdme.com").replace(/\/+$/, "");
const cors = { "Access-Control-Allow-Origin": ADMIN_SITE, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "600", "Vary": "Origin" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json", ...cors } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  if (!RAHASIA) return json({ error: "belum diatur" }, 500);
  let b: { tok?: unknown; text?: unknown } = {};
  try { b = await req.json(); } catch { return json({ error: "body" }, 400); }
  const uid = await cekToken(RAHASIA, b.tok as string);
  if (!uid) return json({ error: "token tidak sah atau kedaluwarsa" }, 401);
  const teks = bersihBalasan(b.text);
  if (!teks) return json({ error: "balasan kosong atau lebih dari 1000 huruf" }, 400);
  const { data: ok } = await db.rpc("push_penerima_ok", { p_uid: uid });
  if (ok !== true) return json({ error: "bukan admin aktif" }, 403);
  const { count } = await db.from("admin_chat_messages").select("id", { count: "exact", head: true })
    .eq("user_id", uid).gte("created_at", new Date(Date.now() - 60_000).toISOString());
  if ((count ?? 0) >= 10) return json({ error: "terlalu cepat, coba sebentar lagi" }, 429);
  const { error } = await db.from("admin_chat_messages").insert({ user_id: uid, body: teks });
  if (error) return json({ error: "gagal menyimpan" }, 500);
  return json({ ok: true });
});
