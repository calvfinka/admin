/* Passkey (WebAuthn) sebagai langkah kedua login panel admin.
   Berbicara dengan Edge Function Supabase "admin-passkey" (5 endpoint) memakai JWT sesi yang sedang login.
   Dimuat SESUDAH pustaka @simplewebauthn/browser (global SimpleWebAuthnBrowser) dan SEBELUM admin-login.js.
   Penegakan sebenarnya ada di database (passkey_ok() + RLS). Berkas ini hanya mengurus alur di browser. */
(function () {
  "use strict";

  var CFG = window.IB_CONFIG || {};
  var BASE = (CFG.SUPABASE_URL || "") + "/functions/v1/admin-passkey";

  /* MODE UJI: true = tombol "Lewati" tampil di layar langkah kedua (aman selama require_owner_passkey = false).
     Ubah ke false SEBELUM 2FA dinyalakan di database. */
  var ALLOW_SKIP = false;

  /* DEBUG: true = tampilkan pesan asli dari server di bawah pesan galat (untuk mencari masalah). Ubah ke false bila sudah beres. */
  var DEBUG = false; /* true = tampilkan pesan asli server/browser di bawah pesan galat (untuk diagnosis). */

  var OK_KEY = "adm_pk_ok";     // sesi ini sudah lolos passkey (hanya cache tampilan, per tab)
  var SKIP_KEY = "adm_pk_skip"; // sesi ini memilih lewati (hanya saat ALLOW_SKIP)

  /* ---------- Galat berstatus ---------- */
  function PkError(code, message, status) {
    this.name = "PkError";
    this.code = code;
    this.message = message;
    this.status = status || 0;
  }
  PkError.prototype = Object.create(Error.prototype);

  /* ---------- Pustaka & dukungan perangkat ---------- */
  function lib() { return window.SimpleWebAuthnBrowser || null; }
  function deviceSupported() { return !!window.PublicKeyCredential; }
  function libReady() { return !!(lib() && lib().startAuthentication && lib().startRegistration); }

  /* ---------- Sesi Supabase ---------- */
  function sidFromJwt(token) {
    try {
      var p = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      return String(JSON.parse(atob(p)).session_id || "");
    } catch (e) { return ""; }
  }

  async function session() {
    if (!window.sb) return null;
    var r = await sb.auth.getSession(); // memperbarui token bila sudah kedaluwarsa
    var s = r && r.data && r.data.session;
    if (!s) return null;
    return { token: s.access_token, sid: sidFromJwt(s.access_token) };
  }

  /* ---------- Cache "sudah lolos" ----------
     Disimpan di localStorage (bertahan walau PWA ditutup) dan hanya berlaku bila terakhir dipakai < 15 menit lalu.
     Lewat dari itu, langkah passkey diminta lagi. Hanya untuk tampilan: penegakan sebenarnya tetap di database (passkey_ok(), 12 jam). */
  var IDLE_MS = 15 * 60 * 1000;
  function area(key) { return key === OK_KEY ? localStorage : sessionStorage; }
  function store(key, val) { try { area(key).setItem(key, JSON.stringify(val)); } catch (e) {} }
  function load(key) { try { return JSON.parse(area(key).getItem(key) || "null"); } catch (e) { return null; } }
  function verifiedFor(sid) { var v = load(OK_KEY); return !!(sid && v && v.sid === sid && v.exp > Date.now() && Date.now() - (v.last || 0) < IDLE_MS); }
  function skippedFor(sid) { var v = load(SKIP_KEY); return !!(ALLOW_SKIP && sid && v && v.sid === sid); }
  function remember(sid, seconds) { if (sid) store(OK_KEY, { sid: sid, exp: Date.now() + seconds * 1000, last: Date.now() }); }
  function forget() { try { localStorage.removeItem(OK_KEY); sessionStorage.removeItem(OK_KEY); sessionStorage.removeItem(SKIP_KEY); } catch (e) {} }
  /* Catat "terakhir dipakai" hanya selagi masih dalam batas 15 menit (tidak menghidupkan kembali yang sudah lewat). */
  function touch() { var v = load(OK_KEY); if (v && v.sid && v.exp > Date.now() && Date.now() - (v.last || 0) < IDLE_MS) { v.last = Date.now(); store(OK_KEY, v); } }
  var lastBump = 0;
  function bump() { if (document.hidden) return; var n = Date.now(); if (n - lastBump < 20000) return; lastBump = n; touch(); }
  ["pointerdown", "keydown", "touchstart", "scroll"].forEach(function (ev) { window.addEventListener(ev, bump, { passive: true, capture: true }); });
  document.addEventListener("visibilitychange", function () { if (document.hidden) touch(); });
  window.addEventListener("pagehide", touch);

  /* ---------- Pesan galat dari server -> kode + teks Indonesia ---------- */
  function fromServer(status, raw) {
    var e = fromServer2(status, raw);
    e.detail = status + ": " + String(raw || "(kosong)");
    return e;
  }
  function fromServer2(status, raw) {
    var m = String(raw || "");
    if (status === 401 && /^(Token|Authorization)/i.test(m))
      return new PkError("session", "Sesi berakhir. Silakan masuk lagi.", status);
    if (/\bPIN\b/.test(m) && status !== 500)
      return new PkError(status === 429 ? "pin_locked" : status === 401 ? "pin_wrong" : "pin", m, status);
    if (status === 401)
      return new PkError("rejected", "Passkey ditolak. Coba lagi atau pakai passkey lain.", status);
    if (status === 403 && /owner|pemilik/i.test(m) && !/grant|izin/i.test(m))
      return new PkError("not_owner", "Passkey hanya untuk akun Pemilik.", status);
    if (status === 403)
      return new PkError("no_grant", "Belum ada izin mendaftar passkey, atau izinnya sudah terpakai/kedaluwarsa. Buat izin baru dari database, lalu coba lagi.", status);
    if (status === 404 && /passkey/i.test(m))
      return new PkError("no_passkey", "Belum ada passkey terdaftar untuk akun ini.", status);
    if (status === 400 && /challenge/i.test(m))
      return new PkError("challenge", "Waktu verifikasi habis. Ketuk tombol lagi untuk mengulang.", status);
    if (status === 409)
      return new PkError("duplicate", "Passkey ini sudah terdaftar.", status);
    if (status >= 500)
      return new PkError("server", "Server sedang bermasalah. Coba lagi sebentar lagi.", status);
    return new PkError("bad_request", "Permintaan gagal. Ulangi dari awal.", status);
  }

  /* ---------- Galat dari browser (prompt biometrik) ---------- */
  function fromBrowser(e) {
    var r = fromBrowser2(e);
    r.detail = String((e && e.name) || "") + (e && e.code ? " / " + e.code : "") + ": " + String((e && e.message) || "").slice(0, 160);
    return r;
  }
  function fromBrowser2(e) {
    var name = e && e.name, code = e && e.code;
    if (name === "NotAllowedError" || name === "AbortError" || code === "ERROR_CEREMONY_ABORTED")
      return new PkError("cancelled", "Verifikasi dibatalkan atau waktunya habis. Ketuk tombol untuk mencoba lagi.");
    if (code === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED" || name === "InvalidStateError")
      return new PkError("duplicate", "Perangkat ini sudah punya passkey untuk akun ini.");
    if (name === "SecurityError" || /RP_?ID/i.test(String(code)))
      return new PkError("domain", "Passkey hanya bisa dipakai di admin.gowithdme.com (bukan alamat lain).");
    if (name === "NotSupportedError")
      return new PkError("unsupported", "Perangkat ini tidak mendukung jenis passkey yang diminta.");
    return new PkError("browser", "Passkey gagal dijalankan di perangkat ini. Coba lagi.");
  }

  /* ---------- Panggilan ke Edge Function ---------- */
  async function call(endpoint, body) {
    var s = await session();
    if (!s) throw new PkError("session", "Sesi berakhir. Silakan masuk lagi.", 401);
    var res;
    try {
      res = await fetch(BASE + "/" + endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + s.token,
          "apikey": CFG.SUPABASE_ANON_KEY || ""
        },
        body: JSON.stringify(body || {})
      });
    } catch (e) {
      throw new PkError("network", "Tidak bisa terhubung ke server. Periksa internet lalu coba lagi.");
    }
    var data = await res.json().catch(function () { return {}; });
    if (!res.ok) throw fromServer(res.status, data && data.error);
    return data;
  }

  /* ---------- Alur ---------- */

  /* Ringkasan metode langkah kedua dari server: {owner, passkeys[], pin{available,set,locked_until}, verified, can_enroll}.
     Server lama (belum di-deploy ulang) tidak punya endpoint ini: jatuh ke cara lama lewat options-login. */
  async function status() {
    try { return await call("status"); }
    catch (e) {
      if (e.status !== 404 || !/Endpoint/i.test(String(e.detail || ""))) throw e;
      try { await call("options-login"); return { owner: true, passkeys: [{ id: "?", name: "Passkey" }], pin: { available: false, set: false }, verified: false, legacy: true }; }
      catch (e2) {
        if (e2.code === "not_owner") return { owner: false, passkeys: [], pin: { available: false, set: false } };
        if (e2.code === "no_passkey") return { owner: true, passkeys: [], pin: { available: false, set: false }, legacy: true };
        throw e2;
      }
    }
  }

  /* Dipanggil saat halaman dibuka dan setelah login password. Hasil: {state, st}
     nosession | ok | verify (punya passkey dan/atau PIN) | register (owner belum punya metode apa pun) | error (dengan .error) */
  async function check() {
    var s = await session();
    if (!s) return { state: "nosession" };
    if (verifiedFor(s.sid)) return { state: "ok" };
    if (skippedFor(s.sid)) return { state: "ok", skipped: true };
    var st;
    try { st = await status(); } catch (e) { return { state: "error", error: e }; }
    if (!st.owner) { remember(s.sid, 3600); return { state: "ok" }; } // bukan owner: tak ada langkah kedua
    if (st.verified) { remember(s.sid, 43200); return { state: "ok" }; } // server sudah mencatat sesi ini lolos
    var any = (st.passkeys && st.passkeys.length) || (st.pin && st.pin.set);
    return { state: any ? "verify" : "register", st: st };
  }

  /* Metode terakhir yang dipakai (hanya kenyamanan tampilan, bukan keamanan). */
  var M_KEY = "adm_2fa_method";
  function lastMethod() { try { return localStorage.getItem(M_KEY) || ""; } catch (e) { return ""; } }
  function setMethod(m) { try { localStorage.setItem(M_KEY, m); } catch (e) {} }

  /* Login dengan passkey: options-login -> prompt biometrik -> verify-login. */
  async function verify(opts) {
    opts = opts || {};
    if (!deviceSupported()) throw new PkError("no_webauthn", "Perangkat atau browser ini tidak mendukung passkey.");
    if (!libReady()) throw new PkError("no_lib", "Pustaka passkey gagal dimuat. Muat ulang halaman.");
    var options = await call("options-login", opts.discoverable ? { discoverable: true } : {}); // challenge selalu baru (berlaku 5 menit)
    var assertion;
    try { assertion = await lib().startAuthentication({ optionsJSON: options }); }
    catch (e) {
      var pe = fromBrowser(e);
      /* Untuk diagnosis: alamat halaman vs domain passkey (rp) dan jumlah kunci yang diminta. */
      pe.detail += " | host=" + location.hostname + " rp=" + (options && options.rpId) + " kunci=" + ((options && options.allowCredentials) || []).length;
      throw pe;
    }
    var r = await call("verify-login", { response: assertion });
    var s = await session();
    if (s) { remember(s.sid, r.expires_in || 43200); if (window.AdminSesi) window.AdminSesi.start(s.sid); }
    setMethod("passkey");
    return r;
  }

  /* ---------- PIN ---------- */
  async function verifyPin(pin) {
    var r = await call("pin-verify", { pin: String(pin || "") });
    var s = await session();
    if (s) { remember(s.sid, r.expires_in || 43200); if (window.AdminSesi) window.AdminSesi.start(s.sid); }
    setMethod("pin");
    return r;
  }
  function setPin(pin) { return call("pin-set", { pin: String(pin || "") }); }
  function removePin() { return call("pin-remove"); }

  /* Daftar passkey baru (owner, butuh grant sekali pakai): options-register -> prompt -> verify-register. */
  async function register(name) {
    if (!deviceSupported()) throw new PkError("no_webauthn", "Perangkat atau browser ini tidak mendukung passkey.");
    if (!libReady()) throw new PkError("no_lib", "Pustaka passkey gagal dimuat. Muat ulang halaman.");
    var options = await call("options-register");
    var attestation;
    try { attestation = await lib().startRegistration({ optionsJSON: options }); }
    catch (e) { throw fromBrowser(e); }
    return call("verify-register", { response: attestation, name: String(name || "").trim() || "Perangkat ini" });
  }

  /* Hapus passkey (id = kolom id baris di admin_passkeys). Server mewajibkan sesi sudah lolos passkey. */
  function remove(id) { return call("delete-passkey", { id: id }); }

  async function skip() {
    var s = await session();
    if (ALLOW_SKIP && s) store(SKIP_KEY, { sid: s.sid });
  }

  window.AdminPasskey = {
    deviceSupported: deviceSupported,
    libReady: libReady,
    canSkip: function () { return ALLOW_SKIP; },
    check: check,
    status: status,
    verify: verify,
    verifyPin: verifyPin,
    setPin: setPin,
    removePin: removePin,
    lastMethod: lastMethod,
    markVerified: function (sec) { return session().then(function (s) { if (s) remember(s.sid, sec || 43200); }); },
    register: register,
    remove: remove,
    skip: skip,
    forget: forget,
    friendly: function (e) {
      var t = (e && e.message) || "Terjadi kesalahan. Coba lagi.";
      return DEBUG && e && e.detail ? t + " [" + e.detail + "]" : t;
    }
  };
})();
