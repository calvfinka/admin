"""Uji "Dea belajar" di browser nyata (Playwright Python), database & Worker palsu:  python3 tests/dea-belajar-browser.py
Memastikan: pelajaran terkirim ke Worker, kolom yang sering dibuang tidak dicentang otomatis, keputusan (diterima / dibuang) tercatat tepat sekali,
yang gagal atau dilewati tidak dicatat, dan bila pelajaran gagal dibaca Lengkapi tetap jalan seperti biasa."""
import json, os, sys
from playwright.sync_api import sync_playwright

root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
bad = 0
def ok(c, m):
    global bad
    if not c: bad += 1
    print(("ok     " if c else "GAGAL  ") + m)

A = dict(id=7, title="Festival Kopi Bandung", city_id=1, event_date="2099-01-10", end_date=None, status="published", category="festival",
         description="Deskripsi lama yang sudah cukup panjang untuk lolos batas lima puluh huruf minimal.", price_label=None, venue="Venue Lama",
         organizer=None, lineup="Menyusul", genre=None, ticket_url=None, source_ig=None, poster_url="https://p.test/a.jpg", extra_posters=[])

def jalankan(pw, rpc_gagal):
    b = pw.chromium.launch(); p = b.new_page(); posts = []
    p.on("dialog", lambda d: d.accept())
    def worker(route):
        cors = {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*"}
        if route.request.method == "OPTIONS": return route.fulfill(status=204, headers=cors)
        posts.append(json.loads(route.request.post_data))
        body = {"ok": True, "today": "2099-01-01", "hasil": [{"id": 7, "title": A["title"], "catatan": [], "fields": {
            "organizer": {"value": "Komunitas Kopi", "source": "https://www.loket.com/kopi?utm_source=x"},
            "price_label": {"value": "Rp50.000", "source": "https://m.kompas.com/kopi"},
            "lineup": {"value": "Hindia, Perunggu", "source": "https://blogku.blogspot.com/kopi"},
            "source_ig": {"value": "@kopibdg", "source": "https://contoh.id/kopi"}}}]}
        route.fulfill(status=200, headers={**cors, "Content-Type": "application/json"}, body=json.dumps(body))
    p.route("**/event-lengkapi", worker)
    p.set_content('<html><body><section id="v_ai"><div class="adm-hd" id="aiEvtHd"><div></div><div class="row"><button id="flCsv">CSV</button></div></div></section></body></html>')
    p.evaluate("""([A, gagal]) => {
      window.IB_CONFIG = { AI_WORKER_URL: "https://dme-ai.test" }; window.IB_ADMIN = { owner: true }; window.msg = () => {}; window.esc = (s) => String(s).replace(/</g, "&lt;");
      window.__upd = []; window.__catat = []; window.__rpc = [];
      const q = () => { let id = null, upd = null; const o = { select() { if (upd) return Promise.resolve({ data: [Object.assign({ id: id }, upd)], error: null }); return o; }, order() { return o; }, eq(k, v) { id = v; return o; },
        maybeSingle() { return o.single(); }, single() { return Promise.resolve({ data: Object.assign({}, A), error: null }); },
        range() { return Promise.resolve({ data: [A], error: null }); }, insert() { return Promise.resolve({ error: null }); },
        update(x) { window.__upd.push(x); upd = x; return o; }, then(f) { return Promise.resolve({ data: [{ id: 1, name: "Bandung" }], error: null }).then(f); } }; return o; };
      const rpc = (n, a) => { window.__rpc.push(n);
        if (n === "dea_belajar") return Promise.resolve(gagal ? { data: null, error: { message: "function dea_belajar does not exist" } } : { data: { total: 12, hari: 180, blokir: ["spam.com"], andalan: ["kompas.com"], ragu: ["source_ig"], domain: [], kolom: [], diabaikan: [] }, error: null });
        if (n === "dea_keputusan_catat") { window.__catat.push(a.p_rows); return Promise.resolve({ data: a.p_rows.length, error: null }); }
        return Promise.resolve({ data: null, error: null }); };
      window.sb = { auth: { getSession: () => Promise.resolve({ data: { session: { access_token: "t".repeat(40) } } }) }, from: q, rpc: rpc, storage: { from: () => ({}) } };
    }""", [A, rpc_gagal])
    for f in ["event-auto-core.js", "admin-complete.js", "admin-event-auto.js", "dea-belajar.js", "admin-event-lengkapi.js"]:
        p.add_script_tag(path=os.path.join(root, "js", f))
    p.wait_for_selector("#lkBtn", timeout=5000)
    p.click("#lkBtn"); p.wait_for_selector("#lkGo", timeout=5000)
    p.click("#lkGo"); p.wait_for_selector(".lkApply", timeout=15000)
    return b, p, posts

with sync_playwright() as pw:
    # --- A. pelajaran tersedia
    b, p, posts = jalankan(pw, False)
    ok(posts[0].get("belajar", {}).get("blokir") == ["spam.com"] and posts[0]["belajar"]["andalan"] == ["kompas.com"], "pelajaran (blokir + andalan) terkirim ke Worker")
    ok("lkC" in p.inner_html("#lkBox") and p.evaluate("document.querySelector('.lkC[data-k=organizer]').checked") is True, "kolom biasa tetap dicentang")
    ok(p.evaluate("document.querySelector('.lkC[data-k=source_ig]').checked") is False, "kolom yang sering dibuang tidak dicentang otomatis")
    ok("sering kamu buang" in p.text_content("#lkBox"), "alasan tidak dicentang dijelaskan")
    p.evaluate("document.querySelector('.lkC[data-k=lineup]').checked=false")
    p.click(".lkApply"); p.wait_for_selector("#lkRes", timeout=8000); p.wait_for_function("window.__catat.length>0", timeout=5000)
    c = p.evaluate("window.__catat")
    ok(len(c) == 1, "keputusan dicatat dalam satu panggilan")
    rows = {r["kolom"]: r for r in c[0]}
    ok(rows.get("organizer", {}).get("diterima") is True and rows["organizer"]["domain"] == "loket.com", "organizer diterima, domain dari sumber (www dibuang)")
    ok(rows.get("price_label", {}).get("diterima") is True and rows["price_label"]["domain"].endswith("kompas.com"), "harga diterima, domain kompas.com (SQL menyeragamkan m./www.)")
    ok(rows.get("lineup", {}).get("diterima") is False and rows["lineup"]["domain"].endswith("blogspot.com"), "line-up yang tidak dicentang dicatat dibuang")
    ok(rows.get("source_ig", {}).get("diterima") is False, "akun IG yang tidak dicentang dicatat dibuang")
    ok(all(r["aksi"] == "event_lengkapi" and r["ref"] == "7" for r in c[0]), "aksi dan ref event benar")
    ok("description" not in rows, "kolom yang tidak diusulkan tidak dicatat")
    u = p.evaluate("window.__upd")
    ok(len(u) == 1 and set(u[0].keys()) == {"organizer", "price_label"}, "yang tersimpan hanya yang dicentang")
    p.click(".lkApply"); p.wait_for_timeout(600)
    ok(len(p.evaluate("window.__catat")) == 1, "menekan Isi lagi tidak menggandakan catatan")
    b.close()
    # --- B. pelajaran gagal dibaca: Lengkapi tetap jalan seperti biasa
    b, p, posts = jalankan(pw, True)
    ok("belajar" not in posts[0], "tanpa pelajaran, permintaan ke Worker tanpa daftar")
    ok(p.evaluate("document.querySelector('.lkC[data-k=source_ig]').checked") is True, "tanpa pelajaran semua dicentang seperti dulu")
    p.click(".lkApply"); p.wait_for_selector("#lkRes", timeout=8000)
    ok(p.evaluate("window.__upd.length") == 1, "tetap tersimpan")
    b.close()
print("\nAda yang gagal." if bad else "\nSemua lolos."); sys.exit(1 if bad else 0)
