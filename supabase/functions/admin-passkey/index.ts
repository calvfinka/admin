// supabase/functions/admin-passkey/index.ts
// Edge Function 2FA Passkey (WebAuthn) untuk panel admin GoWithDME.
// Disesuaikan dengan skema asli admin_passkey.sql dan fungsi passkey_ok().
//
// Endpoint (POST, semua wajib header Authorization: Bearer <JWT Supabase>):
//   /options-register  -> buat challenge pendaftaran passkey
//   /verify-register   -> verifikasi, simpan public key, HANGUSKAN grant
//   /options-login     -> buat challenge login (setelah password berhasil)
//   /verify-login      -> verifikasi tanda tangan, tulis admin_mfa_sessions
//   /delete-passkey    -> hapus passkey milik sendiri
//   /status            -> ringkasan metode langkah kedua akun ini (passkey, PIN, sudah lolos?)
//   /pin-verify        -> login langkah kedua dengan PIN (hash PBKDF2, dibatasi 5 salah = kunci 15 menit)
//   /pin-set           -> buat/ganti PIN (butuh sesi sudah lolos ATAU izin/grant sekali pakai)
//   /pin-remove        -> hapus PIN (butuh sesi sudah lolos)
//   (options-login menerima {discoverable:true}: tanpa daftar kunci, perangkat menampilkan semua passkey akun)
//
// PIN butuh admin_pin.sql dijalankan lebih dulu. Opsional: secret ADMIN_PIN_PEPPER
//   (supabase secrets set ADMIN_PIN_PEPPER=<acak panjang>) menambah rahasia di luar database.
//
// Deploy: supabase functions deploy admin-passkey

import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "npm:@simplewebauthn/server@13";
import { isoBase64URL } from "npm:@simplewebauthn/server@13/helpers";
import { createClient } from "npm:@supabase/supabase-js@2";

// ============================================================
// 1. KONFIGURASI
// ============================================================
const RP_ID = "admin.gowithdme.com";          // domain tempat passkey "terikat"
const RP_NAME = "GoWithDME Admin";
const ORIGIN = "https://admin.gowithdme.com"; // origin yang dicek di clientDataJSON
const CHALLENGE_TTL_MS = 5 * 60 * 1000;       // challenge hangus 5 menit
const MFA_SESSION_TTL_MS = 12 * 60 * 60 * 1000; // lolos 2FA berlaku 12 jam

// Nilai kolom `type` di admin_webauthn_challenges. Kalau tabelmu punya CHECK
// constraint dengan nilai lain, ubah di sini.
const CH_REGISTER = "register";
const CH_LOGIN = "login";

// Skema (sesuai hasil query information_schema):
//  admin_passkeys:            id, user_id, credential_id (unik), public_key (text b64url),
//                             counter, transports (array, NOT NULL), device_type,
//                             backed_up (NOT NULL), name (NOT NULL), created_at, last_used_at
//  admin_webauthn_challenges: PK (session_id, type); user_id, challenge, expires_at
//  admin_mfa_sessions:        PK session_id; user_id, passkey_id, verified_at, expires_at
//  admin_passkey_grants:      PK user_id; expires_at   (ada baris = ada izin)
//  admin_security:            id, require_owner_passkey
const T = {
  passkeys: "admin_passkeys",
  challenges: "admin_webauthn_challenges",
  mfa: "admin_mfa_sessions",
  grants: "admin_passkey_grants",
  security: "admin_security",
  pins: "admin_pins",
};

// PIN
const PIN_RE = /^\d{6,8}$/;
const PIN_ITER = 210_000;                    // iterasi PBKDF2-SHA256
const PIN_MAX_TRIES = 5;                     // harus sama dengan admin_pin.sql
const PIN_PEPPER = Deno.env.get("ADMIN_PIN_PEPPER") ?? "";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

// Client service-role: melewati RLS. HANYA dipakai setelah user terverifikasi.
const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false },
});

// ============================================================
// 2. UTILITAS
// ============================================================
const CORS = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });

// Ambil claim `session_id` dari JWT. Aman membaca payload tanpa verifikasi
// KARENA token sudah divalidasi server lewat auth.getUser() sebelumnya.
// Nilai ini sama dengan auth.jwt()->>'session_id' yang dibaca passkey_ok().
function sessionIdFromJwt(jwt: string): string {
  try {
    const payload = JSON.parse(
      new TextDecoder().decode(isoBase64URL.toBuffer(jwt.split(".")[1])),
    );
    if (payload.session_id) return String(payload.session_id);
  } catch (_) { /* jatuh ke error di bawah */ }
  throw new HttpError(401, "Token tidak memuat session_id.");
}

interface Ctx {
  userId: string;
  email: string;
  sessionId: string;
  userClient: ReturnType<typeof createClient>; // jalan sebagai user (auth.uid() terisi)
}

// ============================================================
// 3. AUTENTIKASI (JWT) + CEK OWNER + GRANT
// ============================================================
async function authenticate(req: Request): Promise<Ctx> {
  const header = req.headers.get("Authorization") ?? "";
  const jwt = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!jwt) throw new HttpError(401, "Authorization header wajib.");

  // getUser(jwt) menanyakan ke server Auth Supabase: token valid, belum
  // kedaluwarsa, dan belum di-logout. Ini yang membuktikan password sudah benar.
  const { data, error } = await admin.auth.getUser(jwt);
  if (error || !data.user) throw new HttpError(401, "Token tidak valid.");

  // Client atas nama user, supaya is_owner() (pakai auth.uid()) dievaluasi
  // untuk user ini, bukan service role.
  const userClient = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${jwt}` } },
    auth: { persistSession: false },
  });

  return {
    userId: data.user.id,
    email: data.user.email ?? data.user.id,
    sessionId: sessionIdFromJwt(jwt),
    userClient,
  };
}

// Anggota panel = Pemilik, atau staf yang aktif dan belum kedaluwarsa.
async function memberKind(ctx: Ctx): Promise<"owner" | "staff" | null> {
  const { data: own, error } = await ctx.userClient.rpc("is_owner");
  if (error) throw new HttpError(500, "Gagal memeriksa peran.");
  if (own === true) return "owner";
  const { data, error: sErr } = await admin.from("admin_staff")
    .select("active, expires_at").eq("user_id", ctx.userId).maybeSingle();
  if (sErr) throw new HttpError(500, "Gagal memeriksa peran staf.");
  const live = data?.active && (!data.expires_at || new Date(data.expires_at).getTime() > Date.now());
  return live ? "staff" : null;
}

async function requireMember(ctx: Ctx) {
  if (!(await memberKind(ctx))) throw new HttpError(403, "Hanya untuk admin panel.");
}

// Cek (tanpa menghabiskan) bahwa grant masih ada dan belum kedaluwarsa.
async function requireGrant(ctx: Ctx) {
  const { data, error } = await admin.from(T.grants)
    .select("expires_at").eq("user_id", ctx.userId)
    .gt("expires_at", new Date().toISOString()).maybeSingle();
  if (error) throw new HttpError(500, "Gagal memeriksa izin passkey.");
  if (!data) throw new HttpError(403, "Belum ada izin (grant) untuk mendaftar passkey.");
}

// ============================================================
// 4. CHALLENGE: simpan & pakai-sekali
// ============================================================
// Challenge = angka acak dari server. Browser menandatanganinya dengan private
// key passkey; server lalu mencocokkan. Ini mencegah replay, maka challenge
// HARUS acak, cepat kedaluwarsa, dan hanya sekali pakai.
// Tabel kunci utamanya (session_id, type): satu challenge aktif per sesi per jenis.
async function saveChallenge(ctx: Ctx, challenge: string, type: string) {
  // upsert = challenge lama di sesi yang sama otomatis tertimpa.
  const { error } = await admin.from(T.challenges).upsert({
    session_id: ctx.sessionId,
    type,
    user_id: ctx.userId,
    challenge,
    expires_at: new Date(Date.now() + CHALLENGE_TTL_MS).toISOString(),
  }, { onConflict: "session_id,type" });
  if (error) throw new HttpError(500, "Gagal menyimpan challenge.");
}

// Ambil challenge lalu HAPUS dalam satu perintah DELETE ... RETURNING (atomik):
// dua request paralel tidak bisa memakai challenge yang sama, dan challenge
// yang sudah dipakai (berhasil maupun gagal) tidak bisa dicoba lagi.
async function consumeChallenge(ctx: Ctx, type: string): Promise<string> {
  const { data, error } = await admin.from(T.challenges).delete()
    .eq("session_id", ctx.sessionId).eq("type", type).eq("user_id", ctx.userId)
    .gt("expires_at", new Date().toISOString())
    .select("challenge");
  if (error) throw new HttpError(500, "Gagal membaca challenge.");
  if (!data || data.length === 0) {
    throw new HttpError(400, "Challenge tidak ada atau kedaluwarsa. Ulangi dari awal.");
  }
  return data[0].challenge as string;
}

// ============================================================
// 5. HANDLER ENDPOINT
// ============================================================

// ---------- /options-register ----------
async function optionsRegister(ctx: Ctx) {
  await requireMember(ctx);
  await requireGrant(ctx);

  // Passkey yang sudah ada dimasukkan ke excludeCredentials agar perangkat
  // yang sama tidak terdaftar dua kali.
  const { data: existing } = await admin.from(T.passkeys)
    .select("credential_id, transports").eq("user_id", ctx.userId);

  const options = await generateRegistrationOptions({
    rpName: RP_NAME,
    rpID: RP_ID,
    userName: ctx.email,
    userID: new TextEncoder().encode(ctx.userId), // v13: wajib Uint8Array
    attestationType: "none",                      // tak perlu bukti merek perangkat
    excludeCredentials: (existing ?? []).map((p: any) => ({
      id: p.credential_id,                        // v13: string base64url
      transports: p.transports?.length ? p.transports : undefined,
    })),
    authenticatorSelection: {
      residentKey: "preferred",      // Samsung Pass / passkey sinkron
      userVerification: "required",  // wajib sidik jari/PIN/wajah
    },
  });

  await saveChallenge(ctx, options.challenge, CH_REGISTER);
  return options;
}

// ---------- /verify-register ----------
async function verifyRegister(ctx: Ctx, body: any) {
  await requireMember(ctx);
  await requireGrant(ctx); // pemeriksaan awal; penghangusan atomik ada di bawah
  if (!body?.response) throw new HttpError(400, "Field 'response' wajib.");

  const expectedChallenge = await consumeChallenge(ctx, CH_REGISTER);

  // Verifikasi kriptografi pendaftaran: library memeriksa bahwa
  //  - challenge di clientDataJSON == challenge yang kita simpan,
  //  - origin == ORIGIN dan hash RP ID di authenticatorData == hash RP_ID,
  //  - flag User Verification aktif.
  let verification;
  try {
    verification = await verifyRegistrationResponse({
      response: body.response,
      expectedChallenge,
      expectedOrigin: ORIGIN,
      expectedRPID: RP_ID,
      requireUserVerification: true,
    });
  } catch (e) {
    throw new HttpError(400, `Verifikasi pendaftaran gagal: ${(e as Error).message}`);
  }
  if (!verification.verified || !verification.registrationInfo) {
    throw new HttpError(400, "Pendaftaran passkey tidak valid.");
  }

  // v13: data kredensial ada di registrationInfo.credential
  const { credential, credentialDeviceType, credentialBackedUp } =
    verification.registrationInfo;

  // GRANT SEKALI PAKAI: hapus baris grant dan cek hasilnya dalam satu perintah
  // atomik. Kalau dua request paralel membawa grant yang sama, hanya satu yang
  // mendapat baris kembali; yang lain ditolak. Dilakukan SESUDAH verifikasi
  // kriptografi lolos, supaya percobaan gagal tidak menghabiskan grant.
  const nowIso = new Date().toISOString();
  const { data: spent, error: gErr } = await admin.from(T.grants).delete()
    .eq("user_id", ctx.userId).gt("expires_at", nowIso).select("expires_at");
  if (gErr) throw new HttpError(500, "Gagal memakai izin passkey.");
  if (!spent || spent.length === 0) {
    throw new HttpError(403, "Izin (grant) sudah terpakai atau kedaluwarsa.");
  }

  // Yang disimpan hanya PUBLIC KEY (aman bocor). Private key tidak pernah
  // keluar dari perangkat. Public key (Uint8Array, format COSE) diubah ke
  // base64url agar muat di kolom text; saat login diubah balik ke Uint8Array.
  const { error } = await admin.from(T.passkeys).insert({
    user_id: ctx.userId,
    credential_id: credential.id,
    public_key: isoBase64URL.fromBuffer(credential.publicKey),
    counter: credential.counter,
    transports: credential.transports ?? [],   // kolom NOT NULL
    device_type: credentialDeviceType,         // 'singleDevice' | 'multiDevice'
    backed_up: credentialBackedUp,             // true = passkey sinkron (Samsung Pass)
    name: String(body.name ?? body.deviceName ?? "Passkey").slice(0, 60),
  });
  if (error) {
    // Penyimpanan gagal: kembalikan grant supaya pemilik bisa mencoba lagi.
    await admin.from(T.grants).upsert(
      { user_id: ctx.userId, expires_at: spent[0].expires_at },
      { onConflict: "user_id" },
    );
    if (error.code === "23505") throw new HttpError(409, "Passkey ini sudah terdaftar.");
    throw new HttpError(500, "Gagal menyimpan passkey.");
  }
  return { ok: true };
}

// ---------- /options-login ----------
async function optionsLogin(ctx: Ctx, body: any = {}) {
  await requireMember(ctx);

  const { data: keys, error } = await admin.from(T.passkeys)
    .select("credential_id, transports").eq("user_id", ctx.userId);
  if (error) throw new HttpError(500, "Gagal membaca passkey.");
  if (!keys || keys.length === 0) throw new HttpError(404, "Belum ada passkey terdaftar.");

  const options = await generateAuthenticationOptions({
    rpID: RP_ID,
    userVerification: "required",
    // discoverable: tanpa daftar kunci, perangkat menampilkan semua passkey untuk domain ini
    // (berguna bila passkey tersimpan di Samsung Pass / Google Password Manager dan pilihan otomatis gagal).
    // verify-login tetap hanya menerima credential_id milik akun ini.
    allowCredentials: body?.discoverable ? undefined : keys.map((k: any) => ({
      id: k.credential_id,
      transports: k.transports?.length ? k.transports : undefined,
    })),
  });

  await saveChallenge(ctx, options.challenge, CH_LOGIN);
  return options;
}

// ---------- /verify-login ----------
async function verifyLogin(ctx: Ctx, body: any) {
  await requireMember(ctx);
  const resp = body?.response;
  if (!resp?.id) throw new HttpError(400, "Field 'response' wajib.");

  // Cari passkey MILIK user ini berdasarkan credential id dari browser.
  // Filter user_id mencegah memakai passkey orang lain.
  const { data: row, error } = await admin.from(T.passkeys)
    .select("id, credential_id, public_key, counter, transports")
    .eq("user_id", ctx.userId).eq("credential_id", resp.id).maybeSingle();
  if (error) throw new HttpError(500, "Gagal membaca passkey.");
  if (!row) throw new HttpError(400, "Passkey tidak dikenali.");

  const expectedChallenge = await consumeChallenge(ctx, CH_LOGIN);

  // Verifikasi kriptografi login: library memeriksa tanda tangan ECDSA/RSA atas
  // (authenticatorData || hash(clientDataJSON)) memakai PUBLIC KEY tersimpan.
  // Hanya pemegang private key yang bisa membuat tanda tangan itu. Challenge,
  // origin, dan RP ID dicocokkan seperti saat pendaftaran.
  let verification;
  try {
    verification = await verifyAuthenticationResponse({
      response: resp,
      expectedChallenge,
      expectedOrigin: ORIGIN,
      expectedRPID: RP_ID,
      requireUserVerification: true,
      credential: {
        id: row.credential_id,
        publicKey: isoBase64URL.toBuffer(row.public_key), // base64url -> Uint8Array
        counter: Number(row.counter),
        transports: row.transports?.length ? row.transports : undefined,
      },
    });
  } catch (e) {
    throw new HttpError(401, `Verifikasi login gagal: ${(e as Error).message}`);
  }
  if (!verification.verified) throw new HttpError(401, "Passkey ditolak.");

  // Counter anti-clone: library menolak bila counter baru <= lama (jika keduanya
  // bukan 0). Passkey sinkron seperti Samsung Pass sering selalu 0, itu wajar.
  const now = new Date();
  await admin.from(T.passkeys).update({
    counter: verification.authenticationInfo.newCounter,
    backed_up: verification.authenticationInfo.credentialBackedUp,
    last_used_at: now.toISOString(),
  }).eq("id", row.id);

  // Tandai session Supabase ini LOLOS 2FA. passkey_ok() membaca baris ini:
  //   session_id::text = auth.jwt()->>'session_id' AND user_id = auth.uid()
  //   AND expires_at > now()
  // PK tabel ini = session_id, jadi login ulang di sesi yang sama menimpa baris.
  const { error: mErr } = await admin.from(T.mfa).upsert({
    session_id: ctx.sessionId,
    user_id: ctx.userId,
    passkey_id: row.id,
    method: "passkey",
    verified_at: now.toISOString(),
    expires_at: new Date(now.getTime() + MFA_SESSION_TTL_MS).toISOString(),
  }, { onConflict: "session_id" });
  if (mErr) throw new HttpError(500, "Gagal menyimpan sesi 2FA.");

  return { ok: true, expires_in: MFA_SESSION_TTL_MS / 1000 };
}

// ---------- /delete-passkey ----------
async function deletePasskey(ctx: Ctx, body: any) {
  await requireMember(ctx);
  const id = String(body?.id ?? "");
  if (!id) throw new HttpError(400, "Field 'id' (id baris passkey) wajib.");

  // Syarat: sesi ini harus SUDAH lolos passkey. Kalau tidak, penyerang yang
  // hanya tahu password bisa menghapus passkey lalu menembus 2FA.
  const { data: mfa } = await admin.from(T.mfa).select("session_id")
    .eq("session_id", ctx.sessionId).eq("user_id", ctx.userId)
    .gt("expires_at", new Date().toISOString()).maybeSingle();
  if (!mfa) throw new HttpError(403, "Verifikasi passkey dulu sebelum menghapus.");

  // Anti-terkunci: bila 2FA wajib menyala, passkey TERAKHIR tidak boleh dihapus.
  const { data: sec } = await admin.from(T.security)
    .select("require_owner_passkey").maybeSingle();
  if (sec?.require_owner_passkey) {
    const { count } = await admin.from(T.passkeys)
      .select("id", { count: "exact", head: true }).eq("user_id", ctx.userId);
    const pinRow = await admin.from(T.pins).select("user_id").eq("user_id", ctx.userId).maybeSingle();
    if ((count ?? 0) + (pinRow.data ? 1 : 0) <= 1) {
      throw new HttpError(409, "Metode terakhir tidak bisa dihapus selama 2FA wajib aktif.");
    }
  }

  // Sesi 2FA yang dibuat dengan passkey ini ikut dicabut (passkey_id mengacu ke sini).
  await admin.from(T.mfa).delete().eq("passkey_id", id).eq("user_id", ctx.userId);

  const { data, error } = await admin.from(T.passkeys).delete()
    .eq("id", id).eq("user_id", ctx.userId).select("id");
  if (error) throw new HttpError(500, "Gagal menghapus passkey.");
  if (!data || data.length === 0) throw new HttpError(404, "Passkey tidak ditemukan.");
  return { ok: true };
}


// ============================================================
// 5b. PIN (langkah kedua alternatif) + status
// ============================================================
function weakPin(pin: string): boolean {
  if (/^(\d)\1+$/.test(pin)) return true; // 111111
  const asc = "0123456789", desc = "9876543210";
  return asc.includes(pin) || desc.includes(pin); // 123456, 654321
}

async function hashPin(pin: string, salt: Uint8Array, iter: number): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(`${pin}|${PIN_PEPPER}`), "PBKDF2", false, ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, key, 256,
  );
  return isoBase64URL.fromBuffer(new Uint8Array(bits));
}

function sameText(a: string, b: string): boolean { // banding waktu-konstan
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return d === 0;
}

function cleanPin(v: unknown): string {
  const pin = String(v ?? "");
  if (!PIN_RE.test(pin)) throw new HttpError(400, "PIN harus 6 sampai 8 angka.");
  return pin;
}

async function sessionVerified(ctx: Ctx): Promise<boolean> {
  const { data } = await admin.from(T.mfa).select("session_id")
    .eq("session_id", ctx.sessionId).eq("user_id", ctx.userId)
    .gt("expires_at", new Date().toISOString()).maybeSingle();
  return !!data;
}

// Habiskan grant sekali pakai secara atomik. false bila tidak ada / sudah dipakai.
async function spendGrant(ctx: Ctx): Promise<{ expires_at: string } | null> {
  const { data, error } = await admin.from(T.grants).delete()
    .eq("user_id", ctx.userId).gt("expires_at", new Date().toISOString()).select("expires_at");
  if (error) throw new HttpError(500, "Gagal memakai izin.");
  return data && data.length ? data[0] as { expires_at: string } : null;
}

// ---------- /status ----------
async function status(ctx: Ctx) {
  const kind = await memberKind(ctx);
  if (!kind) return { owner: false, passkeys: [], pin: { available: true, set: false }, verified: false, can_enroll: false };

  const { data: keys, error } = await admin.from(T.passkeys)
    .select("id, name, created_at, last_used_at, backed_up").eq("user_id", ctx.userId)
    .order("created_at", { ascending: true });
  if (error) throw new HttpError(500, "Gagal membaca passkey.");

  // Tabel PIN belum ada (admin_pin.sql belum dijalankan) -> PIN tidak tersedia, bagian lain tetap jalan.
  let pin: Record<string, unknown> = { available: false, set: false };
  const pr = await admin.from(T.pins).select("locked_until, updated_at").eq("user_id", ctx.userId).maybeSingle();
  if (!pr.error) {
    const lu = pr.data?.locked_until ? new Date(pr.data.locked_until as string) : null;
    pin = {
      available: true, set: !!pr.data, updated_at: pr.data?.updated_at ?? null,
      locked_until: lu && lu.getTime() > Date.now() ? lu.toISOString() : null,
    };
  }

  const { data: g } = await admin.from(T.grants).select("expires_at")
    .eq("user_id", ctx.userId).gt("expires_at", new Date().toISOString()).maybeSingle();

  // "owner: true" dibaca klien sebagai "wajib langkah kedua"; "staff" menandai staf.
  return { owner: true, staff: kind === "staff", passkeys: keys ?? [], pin, verified: await sessionVerified(ctx), can_enroll: !!g };
}

// ---------- /pin-verify ----------
async function pinVerify(ctx: Ctx, body: any) {
  await requireMember(ctx);
  const pin = cleanPin(body?.pin);

  // admin_pin_begin mengunci baris, menambah hitungan salah SEBELUM PIN diperiksa, lalu
  // mengunci 15 menit pada percobaan ke-5. Jadi paralel/berulang pun maksimal 5 tebakan.
  const { data, error } = await admin.rpc("admin_pin_begin", { p_user: ctx.userId });
  if (error) throw new HttpError(500, "Fitur PIN belum dipasang (jalankan admin_pin.sql).");
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || !row.pin_hash) throw new HttpError(404, "Belum ada PIN terdaftar.");

  const wait = row.locked_until ? Math.max(1, Math.ceil((new Date(row.locked_until).getTime() - Date.now()) / 1000)) : 0;
  if (row.was_locked) throw new HttpError(429, `PIN terkunci. Coba lagi ${wait} detik lagi.`);

  const calc = await hashPin(pin, isoBase64URL.toBuffer(row.salt), Number(row.iter) || PIN_ITER);
  if (!sameText(calc, row.pin_hash)) {
    if (wait > 0) throw new HttpError(429, `PIN salah. Terkunci ${wait} detik.`);
    throw new HttpError(401, `PIN salah. Sisa percobaan ${Math.max(0, PIN_MAX_TRIES - Number(row.attempts))}.`);
  }

  await admin.rpc("admin_pin_ok", { p_user: ctx.userId });
  const now = new Date();
  const { error: mErr } = await admin.from(T.mfa).upsert({
    session_id: ctx.sessionId,
    user_id: ctx.userId,
    passkey_id: null,
    method: "pin",
    verified_at: now.toISOString(),
    expires_at: new Date(now.getTime() + MFA_SESSION_TTL_MS).toISOString(),
  }, { onConflict: "session_id" });
  if (mErr) throw new HttpError(500, "Gagal menyimpan sesi 2FA.");
  return { ok: true, expires_in: MFA_SESSION_TTL_MS / 1000 };
}

// ---------- /pin-set ----------
async function pinSet(ctx: Ctx, body: any) {
  await requireMember(ctx);
  const pin = cleanPin(body?.pin);
  if (weakPin(pin)) throw new HttpError(400, "PIN terlalu mudah ditebak (angka sama atau berurutan).");

  // Penyerang yang hanya tahu password TIDAK boleh bisa memasang PIN sendiri:
  // butuh sesi yang sudah lolos 2FA, atau izin (grant) sekali pakai dari database.
  const verified = await sessionVerified(ctx);
  if (!verified) await requireGrant(ctx);

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await hashPin(pin, salt, PIN_ITER);

  let spent: { expires_at: string } | null = null;
  if (!verified) {
    spent = await spendGrant(ctx);
    if (!spent) throw new HttpError(403, "Izin (grant) sudah terpakai atau kedaluwarsa.");
  }
  const { error } = await admin.rpc("admin_pin_save", {
    p_user: ctx.userId, p_hash: hash, p_salt: isoBase64URL.fromBuffer(salt), p_iter: PIN_ITER,
  });
  if (error) {
    if (spent) await admin.from(T.grants).upsert({ user_id: ctx.userId, expires_at: spent.expires_at }, { onConflict: "user_id" });
    throw new HttpError(500, "Gagal menyimpan PIN (admin_pin.sql sudah dijalankan?).");
  }
  // PIN diganti: sesi PIN lain (perangkat lain) dicabut, sesi ini tetap.
  await admin.from(T.mfa).delete().eq("user_id", ctx.userId).eq("method", "pin").neq("session_id", ctx.sessionId);
  return { ok: true };
}

// ---------- /pin-remove ----------
async function pinRemove(ctx: Ctx) {
  await requireMember(ctx);
  if (!(await sessionVerified(ctx))) throw new HttpError(403, "Verifikasi dulu sebelum menghapus PIN.");

  const { data: sec } = await admin.from(T.security).select("require_owner_passkey").maybeSingle();
  if (sec?.require_owner_passkey) {
    const { count } = await admin.from(T.passkeys)
      .select("id", { count: "exact", head: true }).eq("user_id", ctx.userId);
    if ((count ?? 0) < 1) throw new HttpError(409, "PIN adalah satu-satunya metode. Daftarkan passkey dulu sebelum menghapusnya.");
  }
  await admin.from(T.mfa).delete().eq("user_id", ctx.userId).eq("method", "pin");
  const { error } = await admin.from(T.pins).delete().eq("user_id", ctx.userId);
  if (error) throw new HttpError(500, "Gagal menghapus PIN.");
  return { ok: true };
}

// ============================================================
// 6. ROUTER
// ============================================================
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Gunakan POST." }, 405);

  try {
    // Path bisa "/admin-passkey/options-login" atau "/options-login": ambil segmen terakhir.
    const route = new URL(req.url).pathname.split("/").filter(Boolean).pop();

    const ctx = await authenticate(req); // JWT dicek SEBELUM logika WebAuthn apa pun
    const body = await req.json().catch(() => ({}));

    switch (route) {
      case "options-register": return json(await optionsRegister(ctx));
      case "verify-register":  return json(await verifyRegister(ctx, body));
      case "options-login":    return json(await optionsLogin(ctx, body));
      case "status":           return json(await status(ctx));
      case "pin-verify":       return json(await pinVerify(ctx, body));
      case "pin-set":          return json(await pinSet(ctx, body));
      case "pin-remove":       return json(await pinRemove(ctx));
      case "verify-login":     return json(await verifyLogin(ctx, body));
      case "delete-passkey":   return json(await deletePasskey(ctx, body));
      default: return json({ error: "Endpoint tidak dikenal." }, 404);
    }
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error("admin-passkey error:", e);
    return json({ error: "Kesalahan server." }, 500);
  }
});
