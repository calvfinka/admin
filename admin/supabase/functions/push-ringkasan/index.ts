// supabase/functions/push-ringkasan/index.ts
// Notifikasi "Ringkasan pembaruan" ke HP PEMILIK (akun profiles.role = 'admin'), dipicu workflow terjadwal di repo admin
// (.github/workflows/ringkasan.yml) atau tombol "Kirim contoh ringkasan ke HP saya" di panel admin.
//
// Fungsi terpisah dari push-digest supaya (1) push-digest yang sedang jalan tidak disentuh, (2) tidak tertimpa deploy-push-digest.yml
// milik repo situs utama. Memakai VAPID_* yang sama (secret proyek) dan rahasia sendiri: RINGKASAN_SECRET.
//
// Jalur 1 (dari GitHub Actions): header x-cron-secret = RINGKASAN_SECRET.  POST {"ringkasan": {jenis:"langsung"|"gagal"|"harian", ...}, "dry"?:true, "ulang"?:true}
//   "langsung" = satu push ke satu repo, dikirim seketika oleh .github/workflows/notif-push.yml di tiap repo; "gagal" = alur kerja gagal.
//   Penerima SELALU hanya aplikasi admin milik akun Pemilik (tabel push_admin_subs lewat rpc push_owner_subs; langganan situs utama TIDAK dipakai). Alamat tujuan tetap di server (TUJUAN), tidak dari pemanggil.
//   Tanpa perubahan / semua sudah pernah dikabari = tidak ada kiriman (status skip di log).
// Jalur 2 (tes dari panel): Authorization: Bearer <token login Pemilik>.  POST {"ringkasan_tes":true, "ringkasan"?:{...}}
//   Hanya ke aplikasi admin milik pemanggil sendiri (push_admin_subs), judul diawali [TEST], tidak memakai/menandai penanda anti-ganda.
// Tidak ada URL atau tombol terbuka yang bisa memicu pengiriman: tanpa kedua kredensial di atas jawabannya 401.
//
// Secret: RINGKASAN_SECRET, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (opsional), ADMIN_SITE (opsional, bawaan https://admin.gowithdme.com).
// Deploy: supabase functions deploy push-ringkasan --no-verify-jwt   (fungsi memeriksa kredensialnya sendiri)

import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";
import { validasi, kunci, susunTeks, contoh } from "./ringkasan.js";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const VAPID_PUBLIC = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
const VAPID_PRIVATE = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
const VAPID_SUBJECT = Deno.env.get("VAPID_SUBJECT") ?? "mailto:halo@gowithdme.com";
const SECRET = Deno.env.get("RINGKASAN_SECRET") ?? "";
const ADMIN_SITE = Deno.env.get("ADMIN_SITE") ?? "https://admin.gowithdme.com";

const MAX_FAILS = 5;
const TABEL = "push_admin_subs";   // langganan aplikasi admin (supabase/admin_push_langsung.sql), terpisah dari push_subscriptions milik situs utama
const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json", ...CORS } });

function sameSecret(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// Catat log ke push_activity (source 'ringkasan'). Tidak pernah melempar.
async function act(a: { kind: string; actor?: string | null; status: "ok" | "error" | "skip"; subs?: number; sent?: number; dead?: number; failed?: number; codes?: number[]; note?: string }) {
  try {
    await db.rpc("push_activity_add", { p_source: "ringkasan", p_kind: a.kind, p_actor: a.actor ?? null, p_status: a.status,
      p_subs: a.subs ?? 0, p_sent: a.sent ?? 0, p_dead: a.dead ?? 0, p_failed: a.failed ?? 0, p_codes: a.codes ?? [], p_note: a.note ?? null });
  } catch { /* abaikan */ }
}

type Sub = { id: number; endpoint: string; p256dh: string; auth: string };

async function kirim(subs: Sub[], payload: unknown, ttl: number, urgency: "high" | "normal") {
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);
  const dead: number[] = [], failed: number[] = [], codes: number[] = [];
  let sent = 0;
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: ttl, urgency });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode ?? 0;
      if (code === 404 || code === 410) dead.push(s.id); else { failed.push(s.id); if (codes.length < 10 && !codes.includes(code)) codes.push(code); }
    }
  }));
  // langganan mati dihapus, yang gagal menambah fail_count (aturan sama dengan push-digest); last_sent_at tidak disentuh
  if (dead.length) await db.from(TABEL).delete().in("id", dead);
  for (const id of failed) {
    const { data } = await db.from(TABEL).select("fail_count").eq("id", id).maybeSingle();
    const n = ((data as { fail_count?: number } | null)?.fail_count ?? 0) + 1;
    if (n >= MAX_FAILS) await db.from(TABEL).delete().eq("id", id);
    else await db.from(TABEL).update({ fail_count: n }).eq("id", id);
  }
  return { sent, dead: dead.length, failed: failed.length, codes };
}

// ---------- Jalur terjadwal ----------
async function runJadwal(b: Record<string, unknown>) {
  const v = validasi(b.ringkasan);
  if (!v) { await act({ kind: "tidak-valid", status: "skip", note: "data ringkasan kosong atau tidak valid" }); return { status: 200, body: { sent: 0, skip: "tidak ada perubahan atau data tidak valid" } }; }
  const kind = v.jenis;   // "langsung" | "harian" | "gagal"
  const mendesak = kind !== "harian";
  const p = susunTeks(v, ADMIN_SITE);
  if (!p) return { status: 500, body: { error: "ADMIN_SITE tidak valid" } };

  const { data: owners, error: oe } = await db.rpc("push_owner_subs");
  if (oe) { await act({ kind, status: "error", note: "push_owner_subs: " + oe.message }); return { status: 500, body: { error: oe.message } }; }
  const subs = (owners ?? []) as Sub[];

  if (b.dry === true) return { status: 200, body: { dry: true, jenis: kind, subs: subs.length, preview: p.title + " | " + p.body, url: p.url } };
  if (!subs.length) {
    await act({ kind, status: "skip", note: "akun Pemilik belum mengaktifkan notifikasi di aplikasi admin (panel > Notifikasi > Riwayat > Aktifkan)" });
    return { status: 200, body: { sent: 0, subs: 0, skip: "akun Pemilik belum punya langganan" } };
  }

  // anti-ganda: hanya kunci yang BELUM pernah dikabari yang dikirim. Kunci dilepas lagi bila tak satu pun terkirim, supaya putaran berikutnya mencoba lagi.
  let keys = kunci(v), baru = keys;
  if (b.ulang !== true) {
    const { data, error } = await db.rpc("push_ringkasan_klaim", { p_keys: keys });
    if (error) { await act({ kind, status: "error", note: "push_ringkasan_klaim: " + error.message }); return { status: 500, body: { error: error.message } }; }
    baru = (data ?? []) as string[];
    if (!baru.length) return { status: 200, body: { sent: 0, skip: "sudah pernah dikabari" } };
  }
  let vv = v;
  if (v.jenis === "gagal" && b.ulang !== true) {   // kirim hanya kegagalan yang baru diklaim
    vv = { ...v, gagal: v.gagal.filter((g) => baru.includes(`gagal:${g.repo}:${g.run}`)) };
  }
  const pp = susunTeks(vv, ADMIN_SITE)!;
  const r = await kirim(subs, pp, kind === "harian" ? 12 * 3600 : 6 * 3600, mendesak ? "high" : "normal");
  if (r.sent === 0 && b.ulang !== true) await db.rpc("push_ringkasan_lepas", { p_keys: baru });
  await act({ kind, status: r.sent > 0 ? "ok" : "error", subs: subs.length, sent: r.sent, dead: r.dead, failed: r.failed, codes: r.codes, note: pp.title });
  return { status: 200, body: { jenis: kind, subs: subs.length, ...r } };
}

// ---------- Tes dari panel (khusus Pemilik, hanya ke perangkat sendiri) ----------
async function runTes(token: string, b: Record<string, unknown>) {
  const { data: u, error: ue } = await db.auth.getUser(token);
  if (ue || !u?.user) return { status: 401, body: { error: "login tidak valid" } };
  const uid = u.user.id;
  const { data: owner } = await db.rpc("admin_push_is_owner", { p_uid: uid });
  if (owner !== true) return { status: 403, body: { error: "tes ringkasan khusus Pemilik" } };

  const hari = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
  let v = b.ringkasan === undefined ? null : validasi(b.ringkasan);
  if (!v) v = contoh(hari);
  const p = susunTeks(v!, ADMIN_SITE, { test: true });
  if (!p) return { status: 500, body: { error: "ADMIN_SITE tidak valid" } };

  const { data: mine, error } = await db.from(TABEL).select("id, endpoint, p256dh, auth").eq("user_id", uid);
  if (error) return { status: 500, body: { error: error.message } };
  if (!mine?.length) {
    await act({ kind: "tes", actor: uid, status: "skip", note: "akun belum mengaktifkan notifikasi di aplikasi admin" });
    return { status: 200, body: { test: true, subs: 0, sent: 0, dead: 0, failed: 0 } };
  }
  const r = await kirim(mine as Sub[], p, 300, "high");
  await act({ kind: "tes", actor: uid, status: r.sent > 0 ? "ok" : "error", subs: mine.length, sent: r.sent, dead: r.dead, failed: r.failed, codes: r.codes, note: p.title });
  return { status: 200, body: { test: true, subs: mine.length, ...r, preview: p.title + " | " + p.body } };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const cronOk = sameSecret(req.headers.get("x-cron-secret") ?? "", SECRET);
  const bearer = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!cronOk && !bearer) return json({ error: "unauthorized" }, 401);
  if (!SECRET) return json({ error: "RINGKASAN_SECRET belum diatur" }, 500);
  if (!VAPID_PUBLIC || !VAPID_PRIVATE) return json({ error: "VAPID belum diatur" }, 500);

  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { /* body kosong */ }

  if (cronOk) {
    try { const r = await runJadwal(body); return json(r.body, r.status); }
    catch (e) { await act({ kind: "jadwal", status: "error", note: String((e as Error).message).slice(0, 200) }); return json({ error: String((e as Error).message) }, 500); }
  }
  if (body.ringkasan_tes !== true) return json({ error: "unauthorized" }, 401);   // Bearer biasa hanya boleh meminta tes
  const r = await runTes(bearer, body);
  return json(r.body, r.status);
});
