/* Mengumpulkan pembaruan semua repo ekosistem lewat GitHub API lalu meminta Edge Function push-ringkasan mengabari HP Pemilik.
   Dijalankan .github/workflows/ringkasan.yml:  node tools/ringkasan.mjs harian|gagal
   Env: GH_TOKEN (token baca; fine-grained Contents+Actions read), FUNCTION_URL, RINGKASAN_SECRET, opsional DRY=1, ULANG=1, JAM=<jam jendela>.
   Rahasia tidak pernah dicetak. Pesan commit dibersihkan di sini dan divalidasi ulang di server. */
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
const R = createRequire(import.meta.url)("./ringkasan-core.js");

const API = "https://api.github.com";
async function gh(path, token) {
  const r = await fetch(API + path, { headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "gwm-ringkasan", ...(token ? { Authorization: "Bearer " + token } : {}) } });
  if (!r.ok) { const e = new Error("HTTP " + r.status); e.status = r.status; throw e; }
  return r.json();
}

/* Satu repo: info (cabang utama, privat?) lalu commit atau run sesuai mode. Galat satu repo tidak menghentikan yang lain. */
export async function kumpul(mode, { token, sejak, ambil = gh, repos = R.REPOS, owner = R.OWNER, log = () => {} }) {
  const hasil = [], tak = [];
  for (const nama of repos) {
    const p = `/repos/${owner}/${nama}`;
    try {
      const info = await ambil(p, token);
      log(`${nama}: ${info.private ? "privat" : "publik"}, cabang ${info.default_branch}`);
      if (mode === "harian") {
        const commits = await ambil(`${p}/commits?sha=${encodeURIComponent(info.default_branch)}&since=${encodeURIComponent(sejak)}&per_page=100`, token);
        const r = R.ringkasRepo(nama, commits);
        if (r) hasil.push(r);
      } else {
        const runs = await ambil(`${p}/actions/runs?branch=${encodeURIComponent(info.default_branch)}&status=completed&per_page=30`, token);
        hasil.push(...R.kegagalan(nama, runs.workflow_runs, sejak, info.default_branch));
      }
    } catch (e) {
      tak.push(nama);
      log(`::warning::${nama}: tidak terbaca (${e.status || "galat"})${e.status === 404 ? ". Repo privat? Pasang token baca di secret GH_PANTAU_TOKEN." : ""}`);
    }
  }
  return { hasil, tak };
}

export async function kirim(body, { url, secret, dry, ulang, fetcher = fetch }) {
  const r = await fetcher(url, { method: "POST", headers: { "Content-Type": "application/json", "x-cron-secret": secret },
    body: JSON.stringify({ ringkasan: body, ...(dry ? { dry: true } : {}), ...(ulang ? { ulang: true } : {}) }) });
  let j = {}; try { j = await r.json(); } catch { /* bukan JSON */ }
  return { ok: r.ok, status: r.status, data: j };
}

async function main() {
  const mode = process.argv[2] === "gagal" ? "gagal" : "harian";
  const { GH_TOKEN, FUNCTION_URL, RINGKASAN_SECRET } = process.env;
  const dry = process.env.DRY === "1", ulang = process.env.ULANG === "1";
  if (!FUNCTION_URL || !RINGKASAN_SECRET) { console.log("::notice::RINGKASAN_SECRET atau FUNCTION_URL belum diisi, dilewati."); return; }
  const jam = Math.max(1, Math.min(Number(process.env.JAM) || (mode === "harian" ? 24 : 3), 72));
  const sejak = new Date(Date.now() - jam * 3600e3).toISOString();
  const { hasil, tak } = await kumpul(mode, { token: GH_TOKEN, sejak, log: (m) => console.log(m) });
  if (tak.length === R.REPOS.length) { console.log("::error::Semua repo gagal dibaca. Periksa token GH_PANTAU_TOKEN."); process.exitCode = 1; return; }
  const body = mode === "harian" ? R.badanHarian(hasil, R.tanggalWIB()) : R.badanGagal(hasil);
  if (!body) { console.log("Tidak ada perubahan yang layak dikabari. Tidak ada kiriman."); return; }
  console.log(mode === "harian" ? `Perubahan: ${body.repos.map((r) => r.nama + " " + r.jumlah).join(", ")}` : `Kegagalan: ${body.gagal.length}`);
  const r = await kirim(body, { url: FUNCTION_URL, secret: RINGKASAN_SECRET, dry, ulang });
  console.log(`Edge Function: HTTP ${r.status}`, JSON.stringify(r.data).slice(0, 300));
  if (!r.ok) process.exitCode = 1;
}
if (import.meta.url === pathToFileURL(process.argv[1] || "").href) main().catch((e) => { console.log("::error::" + e.message); process.exitCode = 1; });
