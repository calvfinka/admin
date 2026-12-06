/* PWA panel admin: daftarkan service worker + tombol "Pasang aplikasi" (muncul hanya bila browser mengizinkan). */
(function () {
  var standalone = (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone;
  /* Di PWA selalu tampilan mobile: abaikan "Situs Desktop" Chrome. Hanya berlaku di HP (layar kecil + sentuh) yang
     membuka aplikasi terpasang; di PC / tab biasa tidak diubah. */
  if (standalone) {
    try {
      var small = Math.min(screen.width, screen.height) <= 820, touch = "ontouchstart" in window || navigator.maxTouchPoints > 0;
      if (small && touch) {
        var vp = document.querySelector('meta[name="viewport"]');
        if (!vp) { vp = document.createElement("meta"); vp.name = "viewport"; document.head.appendChild(vp); }
        vp.setAttribute("content", "width=device-width, initial-scale=1, viewport-fit=cover");
        document.documentElement.classList.add("pwa-app");
      }
    } catch (e) {}
  }
  /* Pembaruan: cek versi baru tiap aplikasi dibuka/dikembalikan ke depan, lalu muat ulang sekali bila service worker diganti. */
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    var hadCtl = !!navigator.serviceWorker.controller, reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", function () {
      if (!hadCtl || reloaded) return; reloaded = true; location.reload();
    });
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(function (reg) {
        window.DME_SW_REG = reg;
        var cek = function () { try { reg.update(); } catch (e) {} };
        document.addEventListener("visibilitychange", function () { if (!document.hidden) cek(); });
        setInterval(cek, 30 * 60 * 1000);
      }).catch(function () {});
    });
  }
  if (standalone) return;
  var ev = null, KEY = "dmeAdminPwaHide";
  function hidden() { try { return localStorage.getItem(KEY) === "1"; } catch (e) { return false; } }
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault(); ev = e; if (hidden()) return;
    var b = document.createElement("div");
    b.setAttribute("role", "region"); b.setAttribute("aria-label", "Pasang aplikasi");
    b.style.cssText = "position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:9999;display:flex;gap:8px;align-items:center;justify-content:space-between;padding:10px 12px;border-radius:12px;background:#0E5A46;color:#fff;font:600 14px/1.3 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35)";
    b.innerHTML = '<span>Pasang panel admin di layar utama</span><span style="display:flex;gap:6px"><button type="button" data-a="ok" style="font:inherit;border:0;border-radius:8px;padding:8px 12px;background:#E4501A;color:#fff">Pasang</button><button type="button" data-a="no" aria-label="Tutup" style="font:inherit;border:0;border-radius:8px;padding:8px 10px;background:rgba(255,255,255,.18);color:#fff">&times;</button></span>';
    b.onclick = function (x) {
      var a = x.target.getAttribute && x.target.getAttribute("data-a"); if (!a) return;
      if (a === "ok" && ev) { ev.prompt(); ev.userChoice.finally(function () { ev = null; }); }
      else { try { localStorage.setItem(KEY, "1"); } catch (e) {} }
      b.remove();
    };
    document.body.appendChild(b);
  });
  window.addEventListener("appinstalled", function () { var n = document.querySelector('[aria-label="Pasang aplikasi"]'); if (n) n.remove(); });
})();
