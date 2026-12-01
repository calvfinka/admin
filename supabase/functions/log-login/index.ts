// supabase/functions/log-login/index.ts
// Mencatat lokasi login pengguna ke tabel login_logs.
// Dipanggil dari js/auth.js: sb.functions.invoke("log-login", { body: { lat, lng, device } })
// verify_jwt = true -> hanya pengguna yang sedang login yang bisa memanggil.
// Insert memakai service role karena login_logs tidak punya kebijakan INSERT (sesuai schema.sql).

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const MIN_GAP_MS = 60 * 1000;              // abaikan catatan ganda dalam 1 menit
const FLAG_WINDOW_MS = 6 * 60 * 60 * 1000; // bandingkan dengan login sebelumnya dalam 6 jam
const FLAG_KM = 300;                       // lompat lokasi > 300 km dalam jendela itu ditandai

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

function km(aLat: number, aLng: number, bLat: number, bLng: number) {
  const r = Math.PI / 180;
  const dLat = (bLat - aLat) * r;
  const dLng = (bLng - aLng) * r;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

function clientIp(req: Request): string | null {
  const raw =
    req.headers.get("cf-connecting-ip") ||
    (req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
  if (!raw) return null;
  const v4 = /^(\d{1,3}\.){3}\d{1,3}$/;
  const v6 = /^[0-9a-fA-F:]+$/;
  return v4.test(raw) || (raw.includes(":") && v6.test(raw)) ? raw : null;
}

async function handle(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "Metode tidak diizinkan." }, 405);

  const auth = req.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return json({ error: "Perlu login." }, 401);

  // Ambil pengguna dari JWT yang dikirim (bukan dari isi body).
  const userClient = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false },
  });
  const { data: u, error: uerr } = await userClient.auth.getUser();
  if (uerr || !u?.user) return json({ error: "Sesi tidak valid." }, 401);
  const uid = u.user.id;

  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    return json({ error: "Isi permintaan tidak valid." }, 400);
  }

  const lat = typeof body.lat === "number" ? body.lat : NaN;
  const lng = typeof body.lng === "number" ? body.lng : NaN;
  const hasGps =
    Number.isFinite(lat) && Number.isFinite(lng) &&
    Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  const device = typeof body.device === "string" ? body.device.slice(0, 300) : null;

  const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

  // Catatan terakhir pengguna ini: cegah dobel dan hitung lompatan lokasi.
  const { data: last } = await db
    .from("login_logs")
    .select("gps_lat,gps_lng,created_at")
    .eq("user_id", uid)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  let flagged = false;
  if (last?.created_at) {
    const age = Date.now() - new Date(last.created_at).getTime();
    if (age < MIN_GAP_MS) return json({ ok: true, skipped: true });
    if (
      hasGps && age < FLAG_WINDOW_MS &&
      typeof last.gps_lat === "number" && typeof last.gps_lng === "number"
    ) {
      flagged = km(lat, lng, last.gps_lat, last.gps_lng) > FLAG_KM;
    }
  }

  const { error } = await db.from("login_logs").insert({
    user_id: uid,
    ip: clientIp(req),
    ip_city: req.headers.get("cf-ipcity") || null,
    gps_lat: hasGps ? lat : null,
    gps_lng: hasGps ? lng : null,
    device,
    flagged,
  });
  if (error) return json({ error: "Gagal mencatat." }, 500);

  return json({ ok: true, flagged });
}

// Semua respons (termasuk preflight) memakai header CORS yang meminta browser.
// Header yang diminta browser dipantulkan, supaya tidak ada yang ditolak.
Deno.serve(async (req: Request) => {
  const res = await handle(req);
  const h = new Headers(res.headers);
  for (const [k, v] of Object.entries(CORS)) h.set(k, v);
  const asked = req.headers.get("access-control-request-headers");
  if (asked) h.set("Access-Control-Allow-Headers", asked);
  return new Response(res.body, { status: res.status, headers: h });
});
