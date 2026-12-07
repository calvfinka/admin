"""Uji "Lengkapi dengan Dea" di browser nyata (Playwright Python), database & Worker palsu:  python3 tests/lengkapi-dea-browser.py
Memastikan: kandidat benar, hanya kolom kosong yang disimpan, kolom yang diisi pihak lain saat jeda tidak ditimpa,
judul/status/slug tidak disentuh, dan tidak ada yang tersimpan sebelum disetujui."""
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
LENGKAP = dict(id=8, title="Pameran Seni Lengkap", city_id=1, event_date="2099-02-01", end_date="2099-02-02", status="published", category="pameran",
         description="Deskripsi yang sangat panjang untuk memastikan event ini dianggap lengkap oleh pemindai.", price_label="Gratis", venue="Galeri",
         organizer="Panitia", lineup=None, genre=None, ticket_url="https://t.test", source_ig="panitia", poster_url="https://p.test/b.jpg", extra_posters=[])
LEWAT = dict(id=9, title="Event Lama Lewat", city_id=1, event_date="2001-01-01", end_date=None, status="published", category="festival",
         description="", price_label=None, venue="X", organizer=None, lineup=None, genre=None, ticket_url=None, source_ig=None, poster_url="https://p.test/c.jpg", extra_posters=[])

with sync_playwright() as pw:
    b = pw.chromium.launch(); p = b.new_page(); posts = []
    p.on("dialog", lambda d: d.accept())
    def worker(route):
        cors = {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*"}
        if route.request.method == "OPTIONS": return route.fulfill(status=204, headers=cors)
        posts.append(json.loads(route.request.post_data))
        body = {"ok": True, "today": "2099-01-01", "hasil": [{"id": 7, "title": A["title"], "catatan": ["belum terbukti di sumber: genre"], "fields": {
            "organizer": {"value": "Komunitas Kopi", "source": "https://contoh.id/kopi"},
            "price_label": {"value": "Rp50.000", "source": "https://contoh.id/kopi"},
            "lineup": {"value": "Hindia, Perunggu", "source": "https://contoh.id/kopi"},
            "description": {"value": "Deskripsi baru yang TIDAK boleh menimpa", "source": "https://contoh.id/kopi"},
            "ticket_url": {"value": "https://www.loket.com/event/kopi?utm_source=ig&fbclid=XYZ&id=5", "source": "https://contoh.id/kopi"},
            "source_ig": {"value": "@kopibdg", "source": "https://contoh.id/kopi"}}}]}
        route.fulfill(status=200, headers={**cors, "Content-Type": "application/json"}, body=json.dumps(body))
    p.route("**/event-lengkapi", worker)
    p.set_content('<html><body><section id="v_ai"><div class="adm-hd" id="aiEvtHd"><div></div><div class="row"><button id="flCsv">CSV</button></div></div></section></body></html>')
    p.evaluate("""([A,L,W]) => {
      window.IB_CONFIG = { AI_WORKER_URL: "https://dme-ai.test" }; window.IB_ADMIN = { owner: true }; window.msg = () => {}; window.esc = (s) => String(s).replace(/</g, "&lt;");
      window.__upd = []; window.__ins = []; window.__race = false;
      const all = [A, L, W];
      const q = (t) => { let id = null, upd = null; const o = { select() { if (upd) { const d = [Object.assign({ id: id }, upd)]; return Promise.resolve({ data: window.__rls ? [] : d, error: null }); } return o; }, order() { return o; }, eq(k, v) { id = v; return o; },
        maybeSingle() { return o.single(); },
        single() { const r = all.find(x => String(x.id) === String(id)); const row = Object.assign({}, r); if (window.__race && row.id === 7) row.organizer = "Diisi Pihak Lain"; return Promise.resolve({ data: row, error: null }); },
        range() { return Promise.resolve({ data: t === "events" ? all : [], error: null }); },
        insert(row) { window.__ins.push(row); return Promise.resolve({ error: null }); },
        update(x) { window.__upd.push(x); upd = x; return o; },
        then(f) { return Promise.resolve({ data: [{ id: 1, name: "Bandung" }], error: null }).then(f); } }; return o; };
      window.sb = { auth: { getSession: () => Promise.resolve({ data: { session: { access_token: "t".repeat(40) } } }) }, from: q, storage: { from: () => ({}) } };
    }""", [A, LENGKAP, LEWAT])
    for f in ["event-auto-core.js", "admin-complete.js", "admin-event-auto.js", "admin-event-lengkapi.js"]:
        p.add_script_tag(path=os.path.join(root, "js", f))
    p.wait_for_selector("#lkBtn", timeout=5000)
    p.click("#lkBtn"); p.wait_for_selector("#lkGo", timeout=5000)
    t = p.text_content("#lkBox")
    ok("1</b> event mendatang" in p.inner_html("#lkBox") or " 1 event mendatang" in t or "1 event mendatang" in t, "hanya 1 kandidat (event lengkap dan event yang sudah lewat tidak dihitung)")
    p.click("#lkGo"); p.wait_for_selector(".lkApply", timeout=15000)
    ok(len(posts) == 1 and len(posts[0]["events"]) == 1 and posts[0]["events"][0]["id"] == 7, "Worker menerima tepat 1 event (id 7)")
    ok(posts[0]["events"][0]["city"] == "Bandung" and posts[0]["events"][0]["organizer"] in (None, ""), "kota dikirim sebagai nama; kolom kosong ikut terkirim apa adanya")
    ok(p.evaluate("window.__upd.length") == 0, "belum ada yang tersimpan sebelum disetujui")
    t = p.text_content("#lkBox")
    ok("Komunitas Kopi" in t and "contoh.id" in t, "usulan tampil dengan sumbernya")
    # hapus centang lineup, lalu simulasi pihak lain mengisi penyelenggara saat jeda
    p.evaluate("document.querySelector('.lkC[data-k=lineup]').checked=false; window.__race=true")
    p.click(".lkApply"); p.wait_for_function("window.__upd.length>0", timeout=8000)
    u = p.evaluate("window.__upd")
    ok(len(u) == 1 and u[0].get("price_label") == "Rp50.000", "harga kosong terisi")
    ok(u[0].get("source_ig") == "kopibdg", "akun IG disimpan tanpa @")
    ok(u[0].get("ticket_url") == "https://www.loket.com/event/kopi?id=5", "link tiket disimpan TANPA parameter pelacak (utm/fbclid), parameter lain tetap")
    ok("organizer" not in u[0], "penyelenggara yang sempat diisi pihak lain TIDAK ditimpa")
    ok("description" not in u[0], "deskripsi yang sudah terisi TIDAK ditimpa walau Worker mengusulkannya")
    ok("lineup" not in u[0], "isian yang tidak dicentang tidak disimpan")
    ok(not any(k in u[0] for k in ("title", "status", "slug", "event_date", "city_id", "poster_url")), "judul/status/slug/tanggal/kota/poster tidak disentuh")
    p.wait_for_selector("#lkRes", timeout=5000)
    r = p.text_content("#lkRes")
    ok("3 isian berhasil disimpan" in r and "Harga" in r and "Dilewati" in r and "Penyelenggara" in r, "hasil jelas: apa yang terisi dan apa yang dilewati beserta alasannya")
    ok(p.evaluate("window.__ins.length") == 0, "tidak membuat event baru")
    print("\nAda yang gagal." if bad else "\nSemua lolos."); b.close(); sys.exit(1 if bad else 0)
