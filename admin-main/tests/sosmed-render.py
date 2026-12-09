#!/usr/bin/env python3
"""Uji render Generator Sosmed di Chromium tanpa kepala (hasil: file PNG untuk dilihat mata).

Persiapan sekali:  pip install playwright pillow && playwright install chromium
Pakai (dari folder admin):
  python3 tests/sosmed-render.py --kasus dita --desain berita --keluar /tmp/dita.png
  python3 tests/sosmed-render.py --kasus hari --platform tiktok --ukuran foto --desain penuh
  python3 tests/sosmed-render.py --kasus banyak --desain koran --lineup    # 22 pengisi acara + blok line-up bertingkat
  python3 tests/sosmed-render.py --kasus dita --platform facebook --ukuran lanskap
  python3 tests/sosmed-render.py --kasus dita --poster poster-asli.png     # pakai poster sungguhan
Pilihan: --platform instagram|tiktok|facebook, --ukuran (id ukuran di js/sosmed-platform.js), --desain berita|penuh|koran, --tema hijau|auto|hitam|putih|krem
Catatan: tanpa --online, font Google tidak dimuat (jatuh ke font sistem), jadi ukuran teks sedikit beda dari produksi.
Halaman disajikan lewat http://localhost (bukan file://) agar logo same-origin dan kanvas tidak "tainted".
Memakai pengait uji window.SOSMED_UI (isi/st/render) dari js/sosmed.js; jangan dihapus."""
import argparse, base64, functools, http.server, os, threading, tempfile
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
BASE = {"id": "t", "status": "published", "end_date": None, "cities": {"name": "Jakarta"}, "poster_url": "", "extra_posters": [],
        "ticket_url": "", "genre": "", "source_ig": "", "organizer": "", "description": "", "lineup": "", "rundown": ""}
KASUS = {
    "dita": dict(title="Dita 'LOOK!' Mini Fan-Meeting in Jakarta", category="lainnya", event_date="2026-12-20",
                 venue="Glitz Inclusive, Kuningan City Mall, Jakarta Selatan", price_label="Penjualan tiket segera diumumkan", lineup="Dita Karang",
                 organizer="HIGHBREED Entertainment x OSOWA", source_ig="highbreed.certifie",
                 description='Dita Karang menggelar mini fan-meeting bertajuk "LOOK!" di Jakarta pada Minggu, 20 Desember 2026, pukul 16.00 WIB di Glitz Inclusive, Jakarta.'),
    "hari": dict(title="Pestapora 2026", category="festival", event_date="2026-12-05", end_date="2026-12-06", venue="JIExpo Kemayoran", price_label="Mulai Rp350 rb",
                 lineup="Tulus & Friends, Hindia x Lomba Sihir, JKT48, Nadin Amizah, Sheila On 7, Feast, Kunto Aji, Bernadya",
                 rundown="5 Des | 14:00 | Open gate\n5 Des | 19:30 | JKT48\n5 Des | 21:30 | Sheila On 7\n6 Des | 15:00 | Open gate\n6 Des | 20:00 | Nadin Amizah\n6 Des | 22:00 | Tulus & Friends",
                 description="Festival musik lintas genre kembali hadir di Jakarta dengan puluhan penampil di beberapa panggung."),
    "banyak": dict(title="Pestapora 2026", category="festival", event_date="2026-12-05", end_date="2026-12-06", venue="JIExpo Kemayoran", price_label="Mulai Rp350 rb",
                   lineup=",".join(["Dewa 19", "Sheila On 7", "NOAH", "Padi Reborn", "Kahitna", "Gigi", "Slank", "Ungu", "Dadali", "Naff", "Armada", "Wali", "Hijau Daun", "Letto",
                                    "Ada Band", "Jikustik", "Base Jam", "Andra and The Backbone", "The Rain", "Pasto", "Element", "Radja"]),
                   description="Festival musik lintas genre kembali hadir di Jakarta dengan puluhan penampil di beberapa panggung."),
    "gunung": dict(title="Open Trip Papandayan", category="naikgunung", event_date="2026-12-27", end_date="2026-12-28", venue="", mountain="Gunung Papandayan",
                   altitude_mdpl=2665, difficulty="pemula", duration="2 hari 1 malam", quota=12, contact_wa="6282243562960", price_label="Rp450 rb",
                   cities={"name": "Garut"}, description="Pendakian santai untuk pemula, jalur landai dengan pemandangan kawah."),
}

def poster_sintetis(path):
    from PIL import Image, ImageDraw
    im = Image.new("RGB", (800, 1000)); d = ImageDraw.Draw(im)
    for y in range(1000): d.line([(0, y), (800, y)], fill=(200 - y // 8, 90 + y // 12, 120 + y // 10))
    d.text((300, 480), "POSTER UJI", fill=(255, 255, 255)); im.save(path)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--kasus", default="dita", choices=KASUS); ap.add_argument("--platform", default="instagram", choices=["instagram", "tiktok", "facebook"]); ap.add_argument("--ukuran", default="feed")
    ap.add_argument("--desain", default="berita"); ap.add_argument("--tema", default="hijau", choices=["auto", "hijau", "hitam", "putih", "krem"]); ap.add_argument("--lineup", action="store_true")
    ap.add_argument("--poster"); ap.add_argument("--keluar")
    ap.add_argument("--hari-ini", default="2026-11-20"); ap.add_argument("--online", action="store_true")
    a = ap.parse_args(); out = a.keluar or f"sosmed-{a.kasus}-{a.platform}-{a.ukuran}-{a.desain}.png"
    poster = a.poster or os.path.join(tempfile.gettempdir(), "sosmed-poster-uji.png")
    if not a.poster: poster_sintetis(poster)
    ev = dict(BASE); ev.update(KASUS[a.kasus])
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
    class Q(handler.func):
        def log_message(self, *x): pass
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Q, directory=ROOT)); port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page(viewport={"width": 430, "height": 900}); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        if not a.online: pg.route("**/*", lambda r: r.continue_() if r.request.url.startswith("http://127.0.0.1") else r.abort())
        pg.goto(f"http://127.0.0.1:{port}/sosmed.html"); pg.wait_for_timeout(500)
        pg.evaluate("([ev,t])=>{window.SOSMED_UI.st.today=t;window.SOSMED_UI.isi(ev)}", [ev, a.hari_ini])
        pg.evaluate("([p,u,d,t,l])=>{const U=window.SOSMED_UI;U.pilihPlatform(p);U.pilihUkuran(u);U.pilihDesain(d);const e=document.getElementById('tema');e.value=t;const c=document.getElementById('luOn');c.checked=l;U.render()}", [a.platform, a.ukuran, a.desain, a.tema, a.lineup]); pg.wait_for_timeout(400)
        pg.set_input_files("#up", poster); pg.wait_for_timeout(900)
        open(out, "wb").write(base64.b64decode(pg.evaluate("document.getElementById('cv').toDataURL('image/png')").split(",")[1]))
        print("galat halaman:", errs or "tidak ada"); print("kick:", pg.input_value("#kick")); print("berita:", pg.input_value("#tag")); print("caption:\n" + pg.input_value("#cap")); print("tersimpan:", out)
        b.close()
    srv.shutdown()

if __name__ == "__main__": main()
