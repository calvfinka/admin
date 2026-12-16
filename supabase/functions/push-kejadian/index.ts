// supabase/functions/push-kejadian/index.ts
// Notifikasi push SEKETIKA ke aplikasi admin Pemilik saat ada kejadian di database (pengajuan event, laporan, pesanan, dll).
// Dipanggil trigger database (supabase/kejadian_push.sql) lewat pg_net. Kredensial: header x-kejadian-secret, dicocokkan di database
// lewat rpc kejadian_cek (rahasia hanya ada di database, tidak perlu secret fungsi). Penerima: aplikasi admin milik Pemilik (push_owner_subs).
// Secret proyek yang dipakai: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (opsional), ADMIN_SITE (opsional).
// Deploy: supabase functions deploy push-kejadian --no-verify-jwt

import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";
import { susun, TABEL } from "./kejadian.js";
import { buatToken } from "./balas-token.js";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const VAPID_PUBLIC = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
const VAPID_PRIVATE = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
const VAPID_SUBJECT = Deno.env.get("VAPID_SUBJECT") ?? "mailto:halo@gowithdme.com";
const ADMIN_SITE = (Deno.env.get("ADMIN_SITE") ?? "https://admin.gowithdme.com").replace(/\/+$/, "");
const TABEL_SUBS = "push_admin_subs";
const MAX_FAILS = 5;
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

type Sub = { id: number; endpoint: string; p256dh: string; auth: string };

Deno.serve(async (req) => {
  // GET: kunci PUBLIK VAPID (bukan rahasia) untuk diisi ke js/config.js. Tidak membuka data apa pun.
  if (req.method === "GET") return json({ vapid_public: VAPID_PUBLIC });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const sec = req.headers.get("x-kejadian-secret") ?? "";
  if (!sec) return json({ error: "unauthorized" }, 401);
  const { data: ok } = await db.rpc("kejadian_cek", { p_secret: sec });
  if (ok !== true) return json({ error: "unauthorized" }, 401);
  if (!VAPID_PUBLIC || !VAPID_PRIVATE) return json({ error: "VAPID belum diatur" }, 500);

  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { return json({ error: "body" }, 400); }
  const tabel = String(b.table ?? "");
  if (b.type !== "INSERT" || !TABEL.includes(tabel)) return json({ skip: "bukan kejadian yang dikabari" });
  const p = susun(tabel, b.record as Record<string, unknown>);
  if (!p) return json({ skip: "tidak perlu dikabari" });

  const { data: owners, error: oe } = await db.rpc("push_owner_subs");
  if (oe) return json({ error: oe.message }, 500);
  const subs = (owners ?? []) as Sub[];
  if (!subs.length) return json({ sent: 0, skip: "Pemilik belum mengaktifkan notifikasi di aplikasi admin" });

  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);
  const payload: Record<string, unknown> = { title: p.title, body: p.body, tag: p.tag, kind: p.kind, urgent: p.urgent === true, ts: Date.now(), url: `${ADMIN_SITE}/?buka=${p.buka}` };
  // Obrolan Admin: sertakan token balasan-cepat per perangkat (tombol "Balas" di notifikasi -> Edge Function balas-chat)
  const uidSub = new Map<number, string>();
  if (p.kind === "chat") {
    const { data: us } = await db.from(TABEL_SUBS).select("id, user_id").in("id", subs.map((s) => s.id));
    for (const u of (us ?? []) as { id: number; user_id: string }[]) uidSub.set(u.id, u.user_id);
  }
  const balasApi = `${(Deno.env.get("SUPABASE_URL") ?? "").replace(/\/+$/, "")}/functions/v1/balas-chat`;
  const dead: number[] = [], failed: number[] = [];
  let sent = 0;
  await Promise.all(subs.map(async (s) => {
    try {
      let isi = payload;
      const uid = uidSub.get(s.id);
      if (p.kind === "chat" && uid && VAPID_PRIVATE) isi = { ...payload, reply: { api: balasApi, tok: await buatToken(VAPID_PRIVATE, uid) } };
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(isi), { TTL: 6 * 3600, urgency: "high" });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode ?? 0;
      if (code === 404 || code === 410) dead.push(s.id); else failed.push(s.id);
    }
  }));
  if (dead.length) await db.from(TABEL_SUBS).delete().in("id", dead);
  for (const id of failed) {
    const { data } = await db.from(TABEL_SUBS).select("fail_count").eq("id", id).maybeSingle();
    const n = ((data as { fail_count?: number } | null)?.fail_count ?? 0) + 1;
    if (n >= MAX_FAILS) await db.from(TABEL_SUBS).delete().eq("id", id); else await db.from(TABEL_SUBS).update({ fail_count: n }).eq("id", id);
  }
  try { await db.rpc("push_activity_add", { p_source: "ringkasan", p_kind: "kejadian-" + tabel, p_actor: null, p_status: sent > 0 ? "ok" : "error", p_subs: subs.length, p_sent: sent, p_dead: dead.length, p_failed: failed.length, p_codes: [], p_note: p.title }); } catch { /* abaikan */ }
  return json({ sent, subs: subs.length, dead: dead.length, failed: failed.length });
});
