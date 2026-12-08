// Validasi dan teks notifikasi "Ringkasan pembaruan" (murni, tanpa jaringan). Diuji di tests/ringkasan.test.js (repo admin).
// Server TIDAK mempercayai pengirim: nama repo harus dari daftar, semua teks dibersihkan dan dipotong ulang di sini.
// Cermin pembersih ada di tools/ringkasan-core.js; tes memastikan hasilnya sama.

export const REPOS = ["admin", "gowithdme", "search", "gowithdme-blog", "template-gowithdme", "dea-statis", "docs", "gowithdme-artis"];
export const TUJUAN = "/?buka=push-riwayat";   // tab Riwayat di panel admin; tidak bisa diubah pemanggil

const EXT = "js|mjs|cjs|ts|tsx|jsx|json|html?|css|scss|sql|ya?ml|py|md|txt|png|jpe?g|webp|svg|gif|ico|xml|csv|env|sh|toml|lock|pdf|zip|patch|map|woff2?|ttf|mp4|webm|mp3";
const RE_URL = /\b(?:https?|ftp):\/\/\S+|\bwww\.\S+/gi;
const RE_EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const RE_SECRET_KV = /\b(?:api[_-]?key|apikey|token|secret|passw(?:or)?d|pwd|bearer|authorization|service[_-]?role)\b\s*[:=]?\s*\S+/gi;
const RE_TOKEN = /\b(?:gh[pousr]_[A-Za-z0-9]{10,}|github_pat_[A-Za-z0-9_]{10,}|sb_(?:secret|publishable)_[A-Za-z0-9_-]{8,}|sk-[A-Za-z0-9_-]{10,}|eyJ[A-Za-z0-9_-]{10,}(?:\.[A-Za-z0-9_-]+)*)/g;
const RE_LONG = /\b[A-Za-z0-9+\/_=-]{24,}\b/g;
const RE_PATH = /(?:[\w.~-]+\/)+[\w.~-]*/g;
const RE_FILE = new RegExp("\\b[\\w-]+(?:\\.[\\w-]+)*\\.(?:" + EXT + ")\\b", "gi");

export function bersih(s, n = 60) {
  let t = String(s ?? "").split(/\r?\n/)[0];
  t = t.replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(RE_URL, "").replace(RE_EMAIL, "").replace(RE_TOKEN, "").replace(RE_SECRET_KV, "")
    .replace(RE_PATH, "").replace(RE_FILE, "").replace(RE_LONG, "")
    .replace(/\(\s*\)|\[\s*\]/g, "").replace(/\s+/g, " ").replace(/^[\s:,;·\-–—]+|[\s:,;·\-–—]+$/g, "").trim();
  if (!t) return "(pembaruan)";
  return t.length > n ? t.slice(0, n - 1).replace(/\s+$/, "") + "…" : t;
}

const cut = (s, n) => {
  s = String(s ?? "").replace(/\s+/g, " ").trim();
  return s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s;
};
const isObj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const nint = (x, lo, hi) => (Number.isInteger(x) && x >= lo && x <= hi ? x : null);

// Hasil: {jenis:"langsung", repo, sha, jumlah, pesan} | {jenis:"harian", tanggal, repos:[{nama,jumlah,terbaru,waktu}]} | {jenis:"gagal", gagal:[{repo,run,alur,cabang,pesan}]} | null
export function validasi(input) {
  if (!isObj(input)) return null;
  if (input.jenis === "harian") {
    if (typeof input.tanggal !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(input.tanggal)) return null;
    const seen = new Set();
    const repos = [];
    for (const r of (Array.isArray(input.repos) ? input.repos : []).slice(0, 20)) {
      if (!isObj(r) || typeof r.nama !== "string" || !REPOS.includes(r.nama) || seen.has(r.nama)) continue;
      const jumlah = nint(r.jumlah, 1, 9999);
      if (jumlah === null) continue;
      seen.add(r.nama);
      repos.push({ nama: r.nama, jumlah, terbaru: bersih(r.terbaru), waktu: typeof r.waktu === "string" && !isNaN(Date.parse(r.waktu)) ? r.waktu : "" });
    }
    return repos.length ? { jenis: "harian", tanggal: input.tanggal, repos } : null;
  }
  if (input.jenis === "langsung") {
    // Satu push ke satu repo (workflow notif-push.yml di tiap repo, jalan seketika). Bot sudah disaring di workflow; server menolak repo asing.
    if (typeof input.repo !== "string" || !REPOS.includes(input.repo)) return null;
    if (typeof input.sha !== "string" || !/^[0-9a-f]{7,40}$/i.test(input.sha)) return null;
    const jumlah = nint(input.jumlah, 1, 999) ?? 1;
    return { jenis: "langsung", repo: input.repo, sha: input.sha.toLowerCase(), jumlah, pesan: bersih(input.pesan) };
  }
  if (input.jenis === "gagal") {
    const gagal = [], seen = new Set();
    for (const g of (Array.isArray(input.gagal) ? input.gagal : []).slice(0, 20)) {
      if (!isObj(g) || typeof g.repo !== "string" || !REPOS.includes(g.repo)) continue;
      const run = nint(g.run, 1, Number.MAX_SAFE_INTEGER);
      if (run === null || seen.has(g.repo + ":" + run)) continue;
      seen.add(g.repo + ":" + run);
      gagal.push({ repo: g.repo, run, alur: bersih(g.alur, 60), cabang: bersih(g.cabang, 40), pesan: bersih(g.pesan) });
    }
    return gagal.length ? { jenis: "gagal", gagal } : null;
  }
  return null;
}

// Kunci untuk mencegah kiriman ganda (disimpan di push_ringkasan_seen).
export function kunci(v) {
  if (v.jenis === "langsung") return [`langsung:${v.repo}:${v.sha}`];
  return v.jenis === "harian" ? ["harian:" + v.tanggal] : v.gagal.map((g) => `gagal:${g.repo}:${g.run}`);
}

// v hasil validasi(); site = alamat panel admin (https). Hasil: {title, body, url, tag} atau null.
export function susunTeks(v, site, opts = {}) {
  const base = String(site ?? "").replace(/\/+$/, "");
  if (!v || !/^https:\/\//i.test(base)) return null;
  const url = base + TUJUAN;
  const pre = opts.test ? "[TEST] " : "";
  if (v.jenis === "langsung") {
    const body = v.jumlah > 1 ? `${v.jumlah} perubahan · ${v.pesan}` : v.pesan;
    return { title: cut(`${pre}Pembaruan di ${v.repo}`, 90), body: cut(body, 230), url, tag: opts.test ? "gwm-test" : "gwm-langsung-" + v.sha.slice(0, 7) };
  }
  if (v.jenis === "harian") {
    const total = v.repos.reduce((a, r) => a + r.jumlah, 0);
    const urut = [...v.repos].sort((a, b) => b.jumlah - a.jumlah || (a.nama < b.nama ? -1 : 1));
    const baru = [...v.repos].sort((a, b) => (Date.parse(b.waktu) || 0) - (Date.parse(a.waktu) || 0))[0];
    const head = urut.map((r) => `${r.nama} ${r.jumlah}`).join(" · ");
    const title = `${pre}Pembaruan hari ini: ${total} perubahan di ${v.repos.length} repo`;
    const body = cut(`${head} — Terbaru: ${baru.terbaru}`, 230);
    return { title: cut(title, 90), body, url, tag: opts.test ? "gwm-test" : "gwm-ringkasan" };
  }
  const n = v.gagal.length, g = v.gagal[0];
  if (n === 1) {
    return { title: cut(`${pre}Deploy gagal: ${g.repo}`, 90), body: cut([g.alur, g.cabang, g.pesan].filter(Boolean).join(" · "), 230), url, tag: opts.test ? "gwm-test" : "gwm-deploy-gagal" };
  }
  const daftar = v.gagal.slice(0, 4).map((x) => `${x.repo} (${x.alur})`).join(" · ");
  const lain = n > 4 ? ` +${n - 4} lainnya` : "";
  return { title: cut(`${pre}${n} deploy gagal`, 90), body: cut(daftar + lain, 230), url, tag: opts.test ? "gwm-test" : "gwm-deploy-gagal" };
}

// Contoh tetap bila panel tidak mengirim data (tombol "Kirim contoh ringkasan ke HP saya").
export function contoh(tanggal) {
  return validasi({ jenis: "harian", tanggal, repos: [
    { nama: "admin", jumlah: 4, terbaru: "Contoh: panel Notifikasi tab Riwayat", waktu: new Date().toISOString() },
    { nama: "gowithdme", jumlah: 2, terbaru: "Contoh: perbaikan tampilan beranda", waktu: new Date(Date.now() - 3600e3).toISOString() },
  ] });
}
