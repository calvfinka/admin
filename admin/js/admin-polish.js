/* Panel Admin: pencarian cepat (Ctrl/⌘ K), menu foto profil yang lebih ringkas, dan umpan aktivitas di Beranda.
   Hanya MEMBACA apa yang sudah ada: menu samping (sudah disaring izin), tombol [data-new], dan dua fungsi Supabase
   yang sudah terpasang (admin_search_events, admin_audit_list). Tidak menulis data apa pun.
   Semua aksi memakai handler lama lewat klik, jadi aturan izin (RBAC) tetap berlaku seperti biasa. */
(function () {
  "use strict";
  var panel = document.getElementById("panel"), top = document.querySelector(".adm-top-in");
  if (!panel || !top) return;
  var $ = function (i) { return document.getElementById(i); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var MAC = /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || "");
  var KEY = MAC ? "⌘K" : "Ctrl K";

  var IC = {
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    go: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    plus: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
    cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
    ext: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/>'
  };
  function svg(inner) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + inner + "</svg>"; }
  function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim(); }

  /* ================= Sumber butir pencarian ================= */
  function visible(b) { return b && !b.hidden && !b.closest("[hidden]"); }
  function menuItems() {
    return [].slice.call(document.querySelectorAll("#admSide .adm-sgrp button[data-v]")).filter(visible).map(function (b) {
      var sp = b.querySelector("span"), g = b.closest(".adm-sgrp"), gl = g && g.querySelector(".adm-slbl"), dot = b.querySelector(".sdot"), s = b.querySelector("svg");
      var n = dot && !dot.hidden ? parseInt(dot.textContent, 10) || 0 : 0;
      return {
        g: "Pindah ke", t: (sp ? sp.textContent : b.textContent).trim(),
        h: (gl ? gl.textContent.trim() : "") + (n ? " · " + n + " menunggu" : ""),
        i: s ? s.innerHTML : IC.go, run: function () { b.click(); }
      };
    });
  }
  function createItems() {
    /* Bagian "Mulai cepat" tersembunyi saat admin berada di halaman lain, jadi yang diperiksa hanya tombolnya sendiri
       (izin Buat event sudah menyembunyikan tombol per item lewat admin-access.js). */
    var qs = $("qStart");
    return [].slice.call(document.querySelectorAll("#qStart [data-new]")).filter(function (b) { return !b.hidden && !(qs && qs.hidden); }).map(function (b) {
      var sp = b.querySelector("span:not(.qa-ic)"), s = b.querySelector("svg");
      return { g: "Buat baru", t: "Buat " + (sp ? sp.textContent.trim() : "event"), h: "Event baru", i: s ? s.innerHTML : IC.plus, run: function () { b.click(); } };
    });
  }
  function actionItems() {
    var a = [];
    if ($("theme")) a.push({ g: "Tindakan", t: "Ganti tema terang / gelap", h: "Tampilan", i: IC.moon, k: "dark mode mode gelap", run: function () { $("theme").click(); } });
    a.push({ g: "Tindakan", t: "Lihat situs", h: "Buka gowithdme.com di tab baru", i: IC.ext, run: function () { window.open("https://gowithdme.com/", "_blank", "noopener"); } });
    a.push({ g: "Tindakan", t: "Profil saya", h: "gowithdme.com/profil", i: IC.user, run: function () { location.href = "https://gowithdme.com/profil"; } });
    if ($("admOut")) a.push({ g: "Tindakan", t: "Keluar", h: "Akhiri sesi admin", i: IC.out, k: "logout sign out", run: function () { $("admOut").click(); } });
    return a;
  }
  var CAT = { konser: "Konser", naikgunung: "Naik Gunung", festival: "Festival", pameran: "Pameran", komedi: "Komedi", seminar: "Seminar", meetup: "Meetup", lainnya: "Lainnya" };
  var ST = { published: "Terbit", draft: "Draft", pending: "Menunggu", rejected: "Ditolak" };
  function fd(s) { try { return new Date(s + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }); } catch (e) { return s || ""; } }
  function editEvent(id) {
    var t = document.createElement("button"); t.type = "button"; t.hidden = true; t.dataset.a = "edit"; t.dataset.id = id;
    document.body.appendChild(t); t.click(); t.remove();
  }
  function canSearch() { var a = window.IB_ADMIN; return !!(window.sb && a && (a.owner || (window.RBAC && RBAC.can && RBAC.can(a, "events.view")))); }

  /* ================= Pencarian cepat (UI) ================= */
  var pal, input, list, live, prev, base = [], shown = [], act = -1, evRes = [], evBusy = false, seq = 0, evT = 0;

  function build() {
    if (pal) return;
    pal = document.createElement("div"); pal.className = "pal"; pal.id = "pal"; pal.hidden = true;
    pal.setAttribute("role", "dialog"); pal.setAttribute("aria-modal", "true"); pal.setAttribute("aria-label", "Pencarian cepat");
    pal.innerHTML = '<div class="pal-box"><div class="pal-in">' + svg(IC.search) +
      '<input id="palQ" type="text" role="combobox" aria-expanded="true" aria-controls="palList" aria-autocomplete="list" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="go" placeholder="Cari menu, event, atau tindakan…" aria-label="Cari menu, event, atau tindakan">' +
      '<kbd>Esc</kbd></div><div class="pal-list" id="palList" role="listbox" aria-label="Hasil"></div>' +
      '<div class="pal-ft"><span><kbd>↑</kbd><kbd>↓</kbd>pilih</span><span><kbd>Enter</kbd>buka</span><span><kbd>Esc</kbd>tutup</span></div>' +
      '<div class="pal-live" aria-live="polite" role="status"></div></div>';
    document.body.appendChild(pal);
    input = $("palQ"); list = $("palList"); live = pal.querySelector(".pal-live");
    pal.addEventListener("mousedown", function (e) { if (e.target === pal) { e.preventDefault(); close(true); } });
    input.addEventListener("input", function () { evRes = []; render(); searchEvents(norm(input.value)); });
    input.addEventListener("keydown", onKey);
    list.addEventListener("mousemove", function (e) { var o = e.target.closest(".pal-it"); if (o) setActive(+o.dataset.n, false); });
    list.addEventListener("click", function (e) { var o = e.target.closest(".pal-it"); if (o) run(+o.dataset.n); });
    pal.addEventListener("keydown", function (e) { if (e.key === "Tab") { e.preventDefault(); input.focus(); } });
  }

  function open() {
    if (panel.hidden || document.body.classList.contains("pk-pending") || document.querySelector("dialog[open]")) return;
    build();
    prev = document.activeElement;
    base = menuItems().concat(createItems(), actionItems());
    evRes = []; evBusy = false; input.value = ""; pal.hidden = false;
    document.documentElement.classList.add("pal-open");
    render(); input.focus();
  }
  function close(restore) {
    if (!pal || pal.hidden) return;
    pal.hidden = true; clearTimeout(evT); seq++;
    document.documentElement.classList.remove("pal-open");
    if (restore && prev && prev.focus && document.contains(prev)) { try { prev.focus(); } catch (e) {} }
  }

  function score(it, toks) {
    var hay = norm(it.t + " " + (it.h || "") + " " + (it.k || "")), t = norm(it.t), s = 0;
    for (var i = 0; i < toks.length; i++) {
      var p = hay.indexOf(toks[i]); if (p < 0) return -1;
      s += t.indexOf(toks[i]) === 0 ? 0 : t.indexOf(toks[i]) > 0 ? 1 : 3;
    }
    return s;
  }
  function pick(items, toks, cap) {
    if (!toks.length) return items.slice(0, cap);
    return items.map(function (it, n) { return { it: it, s: score(it, toks), n: n }; })
      .filter(function (x) { return x.s >= 0; })
      .sort(function (a, b) { return a.s - b.s || a.n - b.n; }).slice(0, cap).map(function (x) { return x.it; });
  }

  function render() {
    var q = norm(input.value), toks = q ? q.split(" ") : [], out = [];
    var G = [["Buat baru", toks.length ? 3 : 4], ["Pindah ke", toks.length ? 5 : 40], ["Tindakan", toks.length ? 3 : 4]];
    if (toks.length) G = [["Pindah ke", 5], ["Buat baru", 3], ["Tindakan", 3]];
    G.forEach(function (g) {
      var part = pick(base.filter(function (b) { return b.g === g[0]; }), toks, g[1]);
      if (part.length) out.push({ head: g[0] }), part.forEach(function (p) { out.push(p); });
    });
    if (evRes.length) { out.push({ head: "Event" }); evRes.forEach(function (p) { out.push(p); }); }
    shown = out.filter(function (o) { return !o.head; });
    var html = "", n = 0;
    out.forEach(function (o) {
      if (o.head) { html += '<div class="pal-g" role="presentation">' + esc(o.head) + "</div>"; return; }
      html += '<button type="button" class="pal-it" role="option" tabindex="-1" id="pal-o' + n + '" data-n="' + n + '" aria-selected="false"><span class="pal-ic">' + svg(o.i) +
        '</span><span class="pal-tx"><b>' + esc(o.t) + "</b>" + (o.h ? "<small>" + esc(o.h) + "</small>" : "") + '</span><span class="pal-go">Enter ↵</span></button>';
      n++;
    });
    if (evBusy && !evRes.length) html += '<div class="pal-g" role="presentation">Event</div><div class="pal-empty" style="padding:10px 12px 14px;text-align:left">Mencari event…</div>';
    if (!shown.length && !evBusy) html = '<div class="pal-empty">Tidak ada hasil untuk “' + esc(input.value.trim()) + "”.<br>Coba kata lain, mis. nama event atau menu.</div>";
    list.innerHTML = html;
    act = -1; setActive(shown.length ? 0 : -1, true);
    if (live) live.textContent = shown.length ? shown.length + " hasil" : "Tidak ada hasil";
  }

  function setActive(n, scroll) {
    var all = list.querySelectorAll(".pal-it");
    if (act >= 0 && all[act]) all[act].setAttribute("aria-selected", "false");
    act = n;
    if (n >= 0 && all[n]) {
      all[n].setAttribute("aria-selected", "true"); input.setAttribute("aria-activedescendant", all[n].id);
      if (scroll !== false) all[n].scrollIntoView({ block: "nearest" });
    } else input.removeAttribute("aria-activedescendant");
  }
  function onKey(e) {
    var k = e.key, len = shown.length;
    if (k === "ArrowDown") { e.preventDefault(); if (len) setActive((act + 1) % len); }
    else if (k === "ArrowUp") { e.preventDefault(); if (len) setActive((act - 1 + len) % len); }
    else if (k === "Home" && !input.value) { e.preventDefault(); if (len) setActive(0); }
    else if (k === "End" && !input.value) { e.preventDefault(); if (len) setActive(len - 1); }
    else if (k === "Enter") { e.preventDefault(); if (act >= 0) run(act); }
    else if (k === "Escape") { e.preventDefault(); e.stopPropagation(); close(true); }
  }
  function run(n) {
    var it = shown[n]; if (!it) return;
    close(false);
    setTimeout(function () { try { it.run(); } catch (e) {} }, 30);
  }

  function searchEvents(q) {
    clearTimeout(evT); seq++;
    if (q.length < 2 || !canSearch()) { evBusy = false; return; }
    var my = seq; evBusy = true;
    evT = setTimeout(function () {
      var p; try { p = sb.rpc("admin_search_events", { p_q: q, p_limit: 6 }); } catch (e) { evBusy = false; return render(); }
      p.then(function (r) {
        if (my !== seq || !pal || pal.hidden) return;
        evBusy = false;
        var rows = (r && r.data && r.data.rows) || [];
        evRes = rows.slice(0, 6).map(function (e) {
          return {
            g: "Event", t: e.title || "(tanpa judul)",
            h: [CAT[e.category] || "Event", e.cities && e.cities.name, e.event_date ? fd(e.event_date) : "", ST[e.status] || ""].filter(Boolean).join(" · "),
            i: IC.cal, run: function () { editEvent(e.id); }
          };
        });
        render();
      }, function () { if (my === seq) { evBusy = false; render(); } });
    }, 220);
  }

  /* ================= Tombol pencarian di bilah atas ================= */
  var btn = document.createElement("button");
  btn.type = "button"; btn.id = "palBtn"; btn.className = "pal-btn"; btn.hidden = panel.hidden;
  btn.setAttribute("aria-haspopup", "dialog"); btn.setAttribute("aria-label", "Cari cepat (" + KEY + ")");
  btn.innerHTML = svg(IC.search) + "<span>Cari menu, event, tindakan…</span><kbd>" + KEY + "</kbd>";
  btn.addEventListener("click", function () { pal && !pal.hidden ? close(true) : open(); });
  var mq = window.matchMedia ? matchMedia("(max-width:899px)") : null;
  function place() {
    var crumb = $("admSection"), mob = mq && mq.matches, anchor = $("acTop") || $("theme");
    if (mob && anchor && anchor.parentNode === top) top.insertBefore(btn, anchor);
    else if (crumb && crumb.parentNode === top) top.insertBefore(btn, crumb.nextSibling);
    else top.appendChild(btn);
  }
  place();
  if (mq) (mq.addEventListener ? mq.addEventListener("change", place) : mq.addListener && mq.addListener(place));

  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === "k" || e.key === "K")) {
      if (panel.hidden) return;
      e.preventDefault();
      pal && !pal.hidden ? close(true) : open();
    }
  });

  /* ================= Menu foto profil: Lihat situs / Profil / Keluar ================= */
  var av = $("avBtn"), avm = $("avMenu");
  if (avm && !avm.querySelector(".pol-i")) {
    avm.insertAdjacentHTML("beforeend", '<div class="pol-sep" role="separator"></div>' +
      '<a class="pol-i" href="https://gowithdme.com/" target="_blank" rel="noopener">Lihat situs</a>' +
      '<a class="pol-i" href="https://gowithdme.com/profil">Profil</a>' +
      '<button class="pol-i out" type="button" id="polOut">Keluar</button>');
    $("polOut").addEventListener("click", function () {
      avm.hidden = true; if (av) av.setAttribute("aria-expanded", "false");
      if ($("admOut")) $("admOut").click();
    });
  }
  function sync() {
    btn.hidden = panel.hidden;
    document.body.classList.toggle("pol-av", !!av && !av.hidden && !panel.hidden);
  }
  sync();
  if (window.MutationObserver) {
    var mo = new MutationObserver(sync);
    mo.observe(panel, { attributes: true, attributeFilter: ["hidden"] });
    if (av) mo.observe(av, { attributes: true, attributeFilter: ["hidden"] });
  }

  /* ================= Beranda: aktivitas admin terbaru (khusus Pemilik) ================= */
  var LBL = {
    staff_add: "menambah admin", staff_update: "mengubah akses admin", staff_remove: "mencabut akses admin",
    "event.lengkapi.apply": "menerapkan isian Dea pada event", browser_reports_resolve: "menutup laporan browser",
    "ai.people.list": "membuka daftar pengguna Dea", "ai.sessions.list": "membuka daftar obrolan Dea",
    "ai.chat.view": "membaca obrolan Dea", "ai.chat.delete": "menghapus riwayat obrolan Dea"
  };
  function ago(s) {
    var t = Date.parse(String(s || "").replace(" ", "T").replace(/([+-]\d\d)$/, "$1:00")); if (!t) return "";
    var d = (Date.now() - t) / 1000;
    if (d < 60) return "baru saja"; if (d < 3600) return Math.floor(d / 60) + " menit lalu"; if (d < 86400) return Math.floor(d / 3600) + " jam lalu";
    if (d < 172800) return "kemarin"; if (d < 604800) return Math.floor(d / 86400) + " hari lalu";
    return new Date(t).toLocaleDateString("id-ID", { day: "numeric", month: "short" });
  }
  var feed = null, feedAt = 0;
  function ensureFeed() {
    if (feed) return feed;
    var st = document.querySelector("#v_dash .st5"); if (!st) return null;
    var h = st.previousElementSibling, at = h && h.classList.contains("sh") ? h : st;
    feed = document.createElement("div"); feed.className = "card pol-act"; feed.id = "polAct"; feed.hidden = true;
    feed.innerHTML = '<div class="pa-hd"><h3>Aktivitas admin terbaru</h3><button class="lnk" type="button" data-v="admins">Lihat semua →</button></div><div id="polActBody"></div>';
    at.parentNode.insertBefore(feed, at);
    return feed;
  }
  function loadFeed(force) {
    var a = window.IB_ADMIN; if (!a || !a.owner || !window.sb) return false;
    var c = ensureFeed(); if (!c) return false;
    if (!force && Date.now() - feedAt < 60000) return true;
    feedAt = Date.now();
    var p; try { p = sb.rpc("admin_audit_list", { p_limit: 8 }); } catch (e) { return true; }
    p.then(function (r) {
      if (!r || r.error) { c.hidden = true; return; }
      var L = r.data || [];
      $("polActBody").innerHTML = L.length ? "<ul>" + L.map(function (x) {
        return '<li><span class="pa-dot" aria-hidden="true"></span><div class="pa-tx"><b>' + esc(x.actor || "Sistem") + "</b> " +
          esc(LBL[x.action] || String(x.action || "").replace(/[._]/g, " ")) + (x.target ? " · " + esc(x.target) : "") +
          '</div><span class="pa-tm" title="' + esc(x.at) + '">' + esc(ago(x.at)) + "</span></li>";
      }).join("") + "</ul>" : '<p class="pa-empty">Belum ada aktivitas tercatat.</p>';
      c.hidden = false;
    }, function () { c.hidden = true; });
    return true;
  }
  var tries = 0, tm = 0;
  function startFeed(force) {
    clearInterval(tm); tries = 0;
    var go = function () { if (panel.hidden) return; var d = $("v_dash"); if (d && d.hidden) return; if (loadFeed(force) || ++tries > 25) clearInterval(tm); };
    go(); tm = setInterval(go, 700);
  }
  startFeed(true);
  if (window.MutationObserver) {
    var m2 = new MutationObserver(function () { if (!panel.hidden && $("v_dash") && !$("v_dash").hidden) startFeed(false); });
    m2.observe(panel, { attributes: true, attributeFilter: ["hidden"] });
    if ($("v_dash")) m2.observe($("v_dash"), { attributes: true, attributeFilter: ["hidden"] });
  }
})();
