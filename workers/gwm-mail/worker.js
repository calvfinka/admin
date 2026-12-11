// Worker gwm-mail (Cloudflare). Salinan sumber di repo; pasang lewat dashboard Cloudflare / wrangler.
// Perubahan dari versi sebelumnya (hanya aksi "kirim"):
//  - membaca messageId dari Brevo dan mengembalikannya ke panel;
//  - mencatat hasil kirim (berhasil/gagal) ke email_log lewat RPC email_log_add memakai JWT Pemilik yang sama
//    (tidak butuh kunci service role); balasan memuat logged:true supaya panel tidak mencatat dua kali;
//  - menerima kind/ref opsional dari panel. Aksi lain tidak berubah.
const ORIGIN = "https://admin.gowithdme.com";
const EMAIL = /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[^@\s,;<>"]+$/;
const OURS = /^[a-z0-9._+-]+@gowithdme\.com$/;
const KINDS = ["manual", "resi", "undangan", "tes"];
const reply = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json", "access-control-allow-origin": ORIGIN, "vary": "origin" } });
const fail = (msg, status = 400, extra) => reply(Object.assign({ error: msg }, extra || {}), status);

// Hanya Pemilik: RPC ini menolak akun lain di database.
async function isOwner(req, env) {
  const auth = req.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return false;
  const r = await fetch(env.SUPABASE_URL + "/rest/v1/rpc/email_notif_get", {
    method: "POST", headers: { apikey: env.SUPABASE_ANON_KEY, authorization: auth, "content-type": "application/json" }, body: "{}" });
  return r.ok;
}

// Catat ke email_log. Tidak pernah melempar: kegagalan log tidak boleh menggagalkan kiriman.
async function logMail(req, env, row) {
  try {
    const r = await fetch(env.SUPABASE_URL + "/rest/v1/rpc/email_log_add", {
      method: "POST",
      headers: { apikey: env.SUPABASE_ANON_KEY, authorization: req.headers.get("authorization"), "content-type": "application/json" },
      body: JSON.stringify(row) });
    return r.ok;
  } catch (e) { console.log("log: " + e.message); return false; }
}

async function cf(env, path, method = "GET", body) {
  if (!env.CF_API_TOKEN || !env.ZONE_ID) throw new Error("Token routing belum dipasang.");
  const r = await fetch("https://api.cloudflare.com/client/v4/zones/" + env.ZONE_ID + "/email/routing/rules" + path, {
    method, headers: { authorization: "Bearer " + env.CF_API_TOKEN, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined });
  const d = await r.json();
  if (!d.success) throw new Error((d.errors && d.errors[0] && d.errors[0].message) || "Cloudflare menolak.");
  return d.result;
}

// Hanya aturan "alamat tertentu -> diteruskan". Catch-all dan aturan Worker tidak disentuh.
const simple = r => r.matchers?.length === 1 && r.matchers[0].type === "literal" && r.actions?.length === 1 && r.actions[0].type === "forward";

export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: {
      "access-control-allow-origin": ORIGIN, "access-control-allow-methods": "POST",
      "access-control-allow-headers": "authorization,content-type" } });
    if (req.method !== "POST" || req.headers.get("origin") !== ORIGIN) return fail("tidak diizinkan", 403);
    try {
      if (!(await isOwner(req, env))) return fail("Hanya pemilik. Coba masuk ulang.", 403);
      const b = await req.json();

      if (b.aksi === "kirim") {
        const to = String(b.to || "").trim(), subject = String(b.subject || "").trim(), text = String(b.text || "").trim();
        const kind = KINDS.includes(b.kind) ? b.kind : "manual", ref = b.ref ? String(b.ref).slice(0, 100) : null;
        if (!EMAIL.test(to)) return fail("Isi satu alamat penerima yang valid.");
        if (!subject || subject.length > 150) return fail("Subjek wajib, maksimal 150 karakter.");
        if (!text || text.length > 5000) return fail("Pesan wajib, maksimal 5000 karakter.");
        const html = typeof b.html === "string" && b.html.trim() && b.html.length <= 20000 ? b.html : null; // opsional: versi HTML (teks tetap dikirim sebagai cadangan)
        const from = { name: "GoWithDME", email: "info@gowithdme.com" };
        const row = { p_kind: kind, p_to: to, p_subject: subject, p_ref: ref, p_body: kind === "manual" ? text : null, p_meta: { via: "worker" } };
        const r = await fetch("https://api.brevo.com/v3/smtp/email", {
          method: "POST", headers: { "api-key": env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify({ sender: from, replyTo: from, to: [{ email: to }], subject, textContent: text, ...(html ? { htmlContent: html } : {}) }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) {
          const msg = "Brevo: " + (d.message || r.status);
          const logged = await logMail(req, env, Object.assign(row, { p_status: "gagal", p_error: msg }));
          return fail(msg, 502, { logged });
        }
        const logged = await logMail(req, env, Object.assign(row, { p_status: "diserahkan", p_provider_id: d.messageId || null }));
        return reply({ ok: true, messageId: d.messageId || null, logged });
      }

      if (b.aksi === "daftar") {
        const all = await cf(env, "?per_page=50");
        return reply({ rules: all.filter(simple).map(r => ({ id: r.id, from: r.matchers[0].value, to: r.actions[0].value[0], enabled: r.enabled })) });
      }
      if (b.aksi === "tambah") {
        const from = String(b.from || "").trim().toLowerCase(), to = String(b.to || "").trim().toLowerCase();
        if (!OURS.test(from)) return fail("Alamat harus berakhiran @gowithdme.com.");
        if (!EMAIL.test(to)) return fail("Alamat tujuan tidak valid.");
        await cf(env, "", "POST", { name: from, enabled: true,
          matchers: [{ type: "literal", field: "to", value: from }], actions: [{ type: "forward", value: [to] }] });
        return reply({ ok: true });
      }
      if (b.aksi === "ubah" || b.aksi === "hapus") {
        if (!/^[a-f0-9-]{16,40}$/i.test(String(b.id))) return fail("Aturan tidak dikenal.");
        const r = await cf(env, "/" + b.id);
        if (!simple(r)) return fail("Aturan ini hanya bisa diubah di Cloudflare.");
        if (b.aksi === "hapus") await cf(env, "/" + b.id, "DELETE");
        else await cf(env, "/" + b.id, "PUT", { name: r.name, priority: r.priority, matchers: r.matchers, actions: r.actions, enabled: !!b.enabled });
        return reply({ ok: true });
      }
      return fail("Aksi tidak dikenal.");
    } catch (e) {
      console.log(e.message);
      return fail(e.message, 500);
    }
  }
};
