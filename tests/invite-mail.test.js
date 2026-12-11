/* Uji tautan + isi email undangan admin: node tests/invite-mail.test.js */
const fs = require("fs"), path = require("path"), vm = require("vm");
const root = path.join(__dirname, "..");
let bad = 0; const ok = (c, m) => { console.log((c ? "ok     " : "GAGAL  ") + m); if (!c) bad++; };
const R = require("../js/rbac-core.js");
const win = { RBAC: R, sb: { auth: {}, rpc() { return Promise.resolve({}); } }, IB_CONFIG: {} };
const el = () => ({ addEventListener() {}, classList: { add() {}, remove() {} } });
const ctx = { RBAC: R, sb: win.sb, IB_CONFIG: {}, getMe: () => Promise.resolve(null), friendlyErr: String,  location: { search: "" }, document: { body: { classList: { add() {}, remove() {} } }, addEventListener() {}, readyState: "complete", getElementById: () => null }, esc: (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])), Promise, JSON, String, Date, Error, encodeURIComponent, setTimeout };
ctx.window = ctx; const win2 = ctx; ctx.IBMail = { send() { return Promise.resolve({ ok: true }); } };
vm.runInNewContext(fs.readFileSync(path.join(root, "js/admin-access.js"), "utf8"), ctx);
const M = ctx.IBInviteMail;
ok(!!M, "modul email undangan tersedia");
if (M) {
  const id = "123e4567-e89b-12d3-a456-426614174000";
  const base = { id, email: "tes@gmail.com", label: "Kontributor", desc: "Hanya membuat dan mengubah draft.", exp: "2026-12-18T00:00:00Z", by: "Smartphone Empire" };
  ok(M.url(id, "a+b@gmail.com") === "https://admin.gowithdme.com/?undangan=" + id + "&email=a%2Bb%40gmail.com", "tautan memuat id + email ter-encode");
  const t1 = M.text(Object.assign({ registered: true, link: null }, base));
  ok(t1.includes("?undangan=" + id) && t1.includes("Terima undangan") && t1.includes("Kontributor"), "akun lama: tautan undangan khusus + peran");
  ok(t1.includes("Hanya membuat dan mengubah draft."), "ada penjelasan peran");
  ok(t1.includes("tanpa batas waktu") && !/undefined|null|NaN/.test(t1), "tanpa batas waktu & tanpa sisa placeholder");
  const t2 = M.text(Object.assign({ registered: true, link: "https://x.supabase.co/auth/v1/verify?token=abc" }, base));
  ok(t2.includes("verify?token=abc") && t2.includes("Lupa kata sandi"), "akun baru: tautan kata sandi + cadangan");
  const t3 = M.text(Object.assign({ registered: false, link: null, access: "2027-01-10T00:00:00Z" }, base));
  ok(t3.includes("gowithdme.com/login") && t3.includes("Akses berlaku sampai"), "belum punya akun: arahan daftar + masa akses");
  const h = M.html(Object.assign({}, base, { registered: true, link: null, by: "<b>x</b>" }));
  ok(h.includes('href="https://admin.gowithdme.com/?undangan=' + id) && h.includes("Lihat undangan"), "HTML: tombol ke tautan undangan");
  ok(!h.includes("<b>x</b>") && h.includes("&lt;b&gt;x"), "HTML: nama pengundang di-escape");
  ok(t1.length < 5000 && h.length < 20000, "dalam batas panjang");
}
const login = fs.readFileSync(path.join(root, "js/admin-login.js"), "utf8");
ok(/undangan=\[0-9a-f-\]\{36\}/i.test(login), "login mengenali ?undangan=");
const acc = fs.readFileSync(path.join(root, "js/admin-access.js"), "utf8"), man = fs.readFileSync(path.join(root, "supabase/admin_invite_manage.sql"), "utf8");
ok(/admin_invite_delete/.test(acc) && /admin_user_search/.test(acc), "panel memanggil hapus undangan + cari akun");
ok(/status in \('revoked','declined'\)/.test(man) && !/status\s*=\s*'accepted'/.test(man.split("delete from")[1].split(";")[0]), "SQL hanya menghapus undangan gagal, bukan yang diterima");
ok(/is_owner\(\)/.test(man) && /revoke all on function admin_invite_delete, admin_user_search from public, anon/.test(man), "hapus + cari khusus Pemilik, anon ditutup");
console.log(bad ? "\n" + bad + " GAGAL" : "\nSemua pemeriksaan lolos."); process.exit(bad ? 1 : 0);
