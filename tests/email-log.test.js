/* Uji jalur kirim + riwayat email: node tests/email-log.test.js (tanpa dependensi) */
const fs = require("fs"), path = require("path"), vm = require("vm");
const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
let bad = 0;
const ok = (c, m) => { console.log((c ? "ok     " : "GAGAL  ") + m); if (!c) bad++; };

function load(worker, rpcFail) { // worker(body) -> {status, json}
  const calls = { rpc: [], fetch: [] };
  const win = {
    sb: {
      auth: { getSession: () => Promise.resolve({ data: { session: { access_token: "JWT" } } }) },
      rpc: (fn, a) => { calls.rpc.push({ fn, a }); return rpcFail ? Promise.reject(new Error("rpc mati")) : Promise.resolve({ data: "id-1", error: null }); }
    }
  };
  const ctx = { window: win, Promise, JSON, String, Error,
    fetch: (u, o) => { const b = JSON.parse(o.body); calls.fetch.push({ u, o, b });
      const r = worker(b); if (r === "net") return Promise.reject(new TypeError("Failed to fetch"));
      return Promise.resolve({ ok: r.status < 300, status: r.status, json: () => Promise.resolve(r.json) }); } };
  vm.runInNewContext(read("js/mail-client.js"), ctx);
  return { M: win.IBMail, calls };
}
(async () => {
  // 1. Worker lama (tanpa logged): browser mencatat "diserahkan"
  let t = load(() => ({ status: 200, json: { ok: true } }));
  let r = await t.M.send({ kind: "manual", to: "a@b.co", subject: "Hai", text: "Isi" });
  ok(r.ok && r.logged, "kirim manual berhasil dan tercatat");
  ok(t.calls.fetch[0].b.aksi === "kirim" && t.calls.fetch[0].b.kind === "manual", "Worker menerima aksi kirim + kind");
  ok(t.calls.fetch[0].o.headers.authorization === "Bearer JWT", "token Supabase dikirim");
  const a = t.calls.rpc[0];
  ok(a && a.fn === "email_log_add" && a.a.p_status === "diserahkan" && a.a.p_body === "Isi", "log manual menyimpan isi");

  // 2. Resi: isi (kunci lisensi) TIDAK dikirim ke log
  t = load(() => ({ status: 200, json: { ok: true } }));
  await t.M.send({ kind: "resi", ref: "TRX-9", to: "p@b.co", subject: "Tanda terima", text: "Kunci lisensi : ABC" });
  ok(t.calls.rpc[0].a.p_body === null && t.calls.rpc[0].a.p_ref === "TRX-9", "log resi tanpa isi, dengan ref");
  t = load(() => ({ status: 200, json: { ok: true } }));
  await t.M.send({ kind: "undangan", ref: "u1", to: "p@b.co", subject: "Undangan", text: "tautan rahasia" });
  ok(t.calls.rpc[0].a.p_body === null, "log undangan tanpa isi");

  // 3. Worker baru sudah mencatat: browser tidak mencatat ganda
  t = load(() => ({ status: 200, json: { ok: true, logged: true, messageId: "<m1>" } }));
  r = await t.M.send({ to: "a@b.co", subject: "S", text: "T" });
  ok(r.logged && r.id === "<m1>" && t.calls.rpc.length === 0, "Worker logged:true -> tanpa log ganda");

  // 4. Gagal dari Brevo: tercatat "gagal", galat diteruskan
  t = load(() => ({ status: 502, json: { error: "Brevo: kuota habis" } }));
  let err = null; try { await t.M.send({ to: "a@b.co", subject: "S", text: "T" }); } catch (e) { err = e; }
  ok(err && err.message === "Brevo: kuota habis", "galat Brevo diteruskan apa adanya");
  ok(t.calls.rpc[0] && t.calls.rpc[0].a.p_status === "gagal" && t.calls.rpc[0].a.p_error === "Brevo: kuota habis", "kegagalan tercatat");

  // 5. Jaringan putus: pesan jelas + tercatat gagal
  t = load(() => "net");
  err = null; try { await t.M.send({ to: "a@b.co", subject: "S", text: "T" }); } catch (e) { err = e; }
  ok(err && /koneksi/.test(err.message) && t.calls.rpc[0].a.p_status === "gagal", "jaringan putus -> pesan jelas, tercatat");

  // 6. Validasi sebelum kirim: tidak ada fetch
  t = load(() => ({ status: 200, json: {} }));
  for (const [o, m] of [[{ to: "bukan", subject: "S", text: "T" }, "alamat"], [{ to: "a@b.co", subject: "", text: "T" }, "Subjek"],
    [{ to: "a@b.co", subject: "x".repeat(151), text: "T" }, "Subjek"], [{ to: "a@b.co,c@d.co", subject: "S", text: "T" }, "alamat"],
    [{ to: "a@b.co", subject: "S", text: "x".repeat(5001) }, "Pesan"]]) {
    err = null; try { await t.M.send(o); } catch (e) { err = e; }
    ok(err && err.message.includes(m), "validasi: " + m);
  }
  ok(t.calls.fetch.length === 0, "input tidak valid tidak sampai ke Worker");

  // 7. Log gagal tidak menggagalkan kiriman
  t = load(() => ({ status: 200, json: { ok: true } }), true);
  r = await t.M.send({ to: "a@b.co", subject: "S", text: "T" });
  ok(r.ok === true && r.logged === false, "log gagal tidak menggagalkan kiriman");

  // 8. Statis
  const mail = read("js/admin-mail.js"), html = read("index.html"), sql = read("supabase/email_log.sql");
  ok(!/confirm\(/.test(mail), "menu Email tidak memakai confirm() bawaan");
  ok(!/calvfinka@yahoo\.com/.test(mail), "alamat penerusan tidak di-hardcode");
  ok(/email_notif_get/.test(mail), "tujuan penerusan bawaan diambil dari email_notif");
  ok(!/Diterima Brevo/.test(mail) && /Diserahkan ke Brevo/.test(mail), "teks sukses jujur (diserahkan, bukan terkirim)");
  ok(/email_log_list/.test(mail) && /data-t="riwayat"/.test(mail), "tab Riwayat memakai email_log_list");
  const iMC = html.indexOf("js/mail-client.js"), iAcc = html.indexOf("js/admin-access.js"), iTrx = html.indexOf("js/admin-transaksi.js"), iMail = html.indexOf("js/admin-mail.js");
  ok(iMC > 0 && iMC < iAcc && iMC < iTrx && iMC < iMail, "mail-client.js dimuat sebelum pemakainya");
  ["js/admin-transaksi.js", "js/admin-access.js"].forEach((f) => ok(/IBMail\.send/.test(read(f)) && !/gwm-mail\.calvfinka/.test(read(f)), f + " memakai IBMail, tanpa fetch sendiri"));
  ok(/enable row level security/.test(sql) && /revoke all on public\.email_log from anon, authenticated/.test(sql), "email_log tertutup untuk browser");
  ok(/case when p_kind = 'manual' then left\(p_body,5000\) else null end/.test(sql), "database menolak menyimpan isi selain manual");
  ok(!/drop table|drop function|alter table public\.(?!email_log)/i.test(sql), "migrasi aditif");
  console.log(bad ? "\n" + bad + " pemeriksaan GAGAL." : "\nSemua pemeriksaan lolos.");
  process.exit(bad ? 1 : 0);
})();
