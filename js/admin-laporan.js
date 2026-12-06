/* Laporan Dea: ringkasan "selama Anda pergi" untuk Panel Admin.
   Cara kerja: panel mencatat kapan terakhir dipakai (di perangkat ini). Saat admin kembali setelah jeda yang cukup lama
   (PWA atau browser), Dea menyiapkan laporan di latar belakang lalu menampilkannya sebagai kartu.
   Semua angka dibaca langsung dari database (hitungan, bukan isi data), hanya untuk panel yang BOLEH diakses akun ini.
   Tidak menulis apa pun ke database. Bagian yang gagal dimuat dilewati dan disebut di kaki laporan, tidak ditebak. */
(function () {
  "use strict";
  var KEY = "gwm_dea_laporan_v1", PREF = "gwm_dea_laporan_pref_v1";
  var $ = function (i) { return document.getElementById(i); };
  var NF = new Intl.NumberFormat("id-ID");
  var esc = window.esc || function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var busy = false, dlg = null, lastTouch = 0, built = null;

  /* ---------- penyimpanan lokal (per akun) ---------- */
  function uid() { var d = window.IB_ADMIN_DBG; return (d && d.uid) || "anon"; }
  function load() { try { return JSON.parse(localStorage.getItem(KEY + ":" + uid()) || "{}") || {}; } catch (e) { return {}; } }
  function save(o) { try { localStorage.setItem(KEY + ":" + uid(), JSON.stringify(o)); } catch (e) {} }
  function pref() { var p = {}; try { p = JSON.parse(localStorage.getItem(PREF) || "{}") || {}; } catch (e) {} return { on: p.on !== false, min: [5, 15, 30, 60, 180].indexOf(+p.min) > -1 ? +p.min : 30 }; }
  function setPref(p) { try { localStorage.setItem(PREF, JSON.stringify(p)); } catch (e) {} }
  function touch(force) { var n = Date.now(); if (!force && n - lastTouch < 20000) return; lastTouch = n; var s = load(); s.last = n; save(s); }

  /* ---------- format ---------- */
  function n(x) { return NF.format(+x || 0); }
  function rp(x) { return "Rp " + NF.format(Math.round(+x || 0)); }
  function wib(ms) { try { return new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(ms)).replace(/\./g, ".") + " WIB"; } catch (e) { return ""; } }
  function dur(ms) {
    var m = Math.max(1, Math.round(ms / 60000));
    if (m < 60) return m + " menit";
    var h = Math.floor(m / 60), r = m % 60;
    if (h < 48) return h + " jam" + (r ? " " + r + " menit" : "");
    var d = Math.floor(h / 24); return d + " hari" + (h % 24 ? " " + (h % 24) + " jam" : "");
  }
  function sapa() { var h = +new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", hour12: false }).format(new Date()) % 24; return h < 4 ? "Selamat malam" : h < 11 ? "Selamat pagi" : h < 15 ? "Selamat siang" : h < 18 ? "Selamat sore" : "Selamat malam"; }
  function can(v) { var R = window.RBAC, A = window.IB_ADMIN; return !!(R && A && R.canView(A, v)); }
  function timeout(p, ms) { return Promise.race([Promise.resolve(p), new Promise(function (r) { setTimeout(function () { r(null); }, ms || 15000); })]); }

  /* ---------- pengambilan data ---------- */
  function cnt(table, mod) {
    try {
      var q = window.sb.from(table).select("*", { count: "exact", head: true }); q = (mod && mod(q)) || q;
      return timeout(q.then(function (r) { return r && !r.error ? (r.count || 0) : null; }, function () { return null; }));
    } catch (e) { return Promise.resolve(null); }
  }
  function rpc(fn, args) { try { return timeout(window.sb.rpc(fn, args || {}).then(function (r) { return r && !r.error ? r.data : null; }, function () { return null; })); } catch (e) { return Promise.resolve(null); } }

  /* Satu panel = judul, ikon, nada warna, dan daftar angka. tone "act" = perlu tindakan (dihitung ke "Perlu tindakan"). */
  function spec(since, days) {
    var iso = new Date(since).toISOString();
    var gt = function (c) { return function (q) { return q.gt(c, iso); }; };
    return [
      { id: "review", view: "review", ico: "shield", hue: 18, title: "Pengajuan event", m: [
        { l: "Menunggu tinjauan sekarang", tone: "act", f: function () { return cnt("events", function (q) { return q.eq("status", "pending"); }); } },
        { l: "Pengajuan masuk selama Anda pergi", f: function () { return cnt("events", function (q) { return q.eq("status", "pending").gt("created_at", iso); }); } }] },
      { id: "forum", view: "forum", ico: "chat", hue: 200, title: "Komunitas & forum", m: [
        { l: "Laporan menunggu sekarang", tone: "act", f: function () { return cnt("forum_reports", function (q) { return q.is("handled_at", null); }); } },
        { l: "Laporan baru", f: function () { return cnt("forum_reports", gt("created_at")); } },
        { l: "Kiriman forum baru", f: function () { return cnt("forum_posts", gt("created_at")); } },
        { l: "Balasan baru", f: function () { return cnt("forum_replies", gt("created_at")); } }] },
      { id: "words", view: "words", ico: "ban", hue: 350, title: "Filter kata", m: [
        { l: "Deteksi kata terlarang baru", tone: "act", f: function () { return cnt("word_violations", gt("created_at")); } }] },
      { id: "list", view: "list", ico: "calendar", hue: 150, title: "Event & pendakian", m: [
        { l: "Event baru dibuat", f: function () { return cnt("events", gt("created_at")); } },
        { l: "Event terbit (total)", f: function () { return cnt("events", function (q) { return q.eq("status", "published"); }); } },
        { l: "Masih draft (total)", f: function () { return cnt("events", function (q) { return q.eq("status", "draft"); }); } }] },
      { id: "blog", view: "blog", ico: "pen", hue: 265, title: "Blog", m: [
        { l: "Artikel baru", f: function () { return cnt("blog_posts", gt("created_at")); } },
        { l: "Seluruh artikel", f: function () { return cnt("blog_posts"); } }] },
      { id: "artis", view: "artis", ico: "mic", hue: 310, title: "Artis", m: [
        { l: "Usulan menunggu sekarang", tone: "act", f: function () { return cnt("artist_edits", function (q) { return q.eq("status", "pending"); }); } },
        { l: "Usulan baru", f: function () { return cnt("artist_edits", gt("created_at")); } }] },
      { id: "tpljual", view: "tpljual", ico: "bag", hue: 38, title: "Penjualan template", m: [
        { l: "Bukti bayar perlu dicek", tone: "act", f: function () { return cnt("tpl_orders", function (q) { return q.eq("status", "pending").not("proof_path", "is", null); }); } },
        { l: "Transaksi menunggu bayar", f: function () { return cnt("tpl_transactions", function (q) { return q.eq("status", "menunggu_pembayaran"); }); } },
        { l: "Pesanan baru", f: function () { return cnt("tpl_orders", gt("created_at")); } },
        { l: "Pesanan lunas", f: function () { return cnt("tpl_orders", function (q) { return q.eq("status", "paid").gt("paid_at", iso); }); } },
        { l: "Pendapatan masuk", money: true, f: function () {
          try { return timeout(window.sb.from("tpl_orders").select("total_idr").eq("status", "paid").gt("paid_at", iso).limit(1000).then(function (r) { return r && !r.error ? (r.data || []).reduce(function (a, o) { return a + (+o.total_idr || 0); }, 0) : null; }, function () { return null; })); } catch (e) { return Promise.resolve(null); } } }] },
      { id: "sponsor", view: "sponsor", ico: "megaphone", hue: 95, title: "Sponsor & iklan", m: [
        { l: "Lead sponsor baru", f: function () { return rpc("admin_list_sponsor_leads", { p_status: null, p_limit: 500 }).then(function (d) { return Array.isArray(d) ? d.filter(function (x) { return x.created_at && new Date(x.created_at) > new Date(iso); }).length : null; }); } },
        { l: "Lead belum ditindak", tone: "act", f: function () { return rpc("admin_list_sponsor_leads", { p_status: null, p_limit: 500 }).then(function (d) { return Array.isArray(d) ? d.filter(function (x) { return x.status === "new"; }).length : null; }); } }] },
      { id: "chat", view: "dash", ico: "chat2", hue: 175, title: "Obrolan admin", m: [
        { l: "Pesan baru", f: function () { return cnt("admin_chat_messages", gt("created_at")); } }] },
      { id: "admins", view: "admins", ico: "users", hue: 230, title: "Aktivitas pengelola", m: [
        { l: "Perubahan akses admin", f: function () { return rpc("admin_audit_list", { p_limit: 100 }).then(function (d) { return Array.isArray(d) ? d.filter(function (x) { return x.at && new Date(x.at) > new Date(iso); }).length : null; }); } }] },
      { id: "stats", view: "stats", ico: "chart", hue: 160, title: "Statistik situs", special: "stats" },
      { id: "ai", view: "ai", ico: "spark", hue: 280, title: "Asisten Dea (pemakaian)", special: "ai" },
      { id: "push", view: "push", ico: "bell", hue: 55, title: "Notifikasi push", special: "push" }
    ].filter(function (p) { return can(p.view); });
  }

  function pct(a, b) { return b ? Math.round((a - b) / b * 100) : null; }
  function tr(cur, prev) { var p = pct(cur, prev); return prev ? { t: (p > 0 ? "▲ " : p < 0 ? "▼ " : "") + Math.abs(p) + "% dari periode sebelumnya", up: p >= 0 } : null; }

  function fillSpecial(p, days) {
    if (p.special === "stats") return rpc("admin_stats", { p_days: days }).then(function (D) {
      if (!D) return null; var t = D.traffic || {}, u = (D.users && typeof D.users === "object") ? D.users : { total: +D.users || 0, new: 0 }, c = D.content || {};
      var v = tr(t.views, t.prev_views), q = tr(t.visitors, t.prev_visitors);
      return { m: [{ l: "Tayangan halaman", v: t.views, sub: v }, { l: "Pengunjung unik", v: t.visitors, sub: q }, { l: "Pendaftar baru", v: u.new }, { l: "Pengguna terdaftar (total)", v: u.total }, { l: "Event menunggu persetujuan", v: c.pending }, { l: "Kiriman forum baru", v: c.posts }],
        spark: (t.daily || []).map(function (x) { return +x.views || 0; }), note: "Data " + days + " hari terakhir, sama dengan menu Statistik." };
    });
    if (p.special === "ai") return rpc("admin_ai_stats", { p_days: days }).then(function (D) {
      if (!D) return null; var t = D.totals || {}, e = t.requests ? Math.round((t.failed || 0) / t.requests * 100) : 0;
      return { m: [{ l: "Chat baru dengan Dea", v: t.chats }, { l: "Permintaan ke Dea", v: t.requests }, { l: "Perangkat unik", v: t.devices }, { l: "Gagal menjawab", v: e, suf: "%", tone: e >= 10 ? "act" : "" }], note: "Data " + days + " hari terakhir." };
    });
    if (p.special === "push") return rpc("admin_push_stats", { p_days: 14 }).then(function (D) {
      if (!D || !window.GWM_PushStats) return null; var m = window.GWM_PushStats.summarize(D), t = m.total || {};
      return { m: [{ l: "Notifikasi terkirim", v: t.sent }, { l: "Diketuk", v: t.taps }, { l: "Rasio ketuk", v: m.rate === null ? null : m.rate, suf: "%" }, { l: "Gagal / mati", v: (t.failed || 0) + (t.dead || 0) }], note: "Pengukuran 14 hari terakhir." };
    });
    return Promise.resolve(null);
  }

  /* Bangun seluruh laporan. Setiap angka yang gagal dibaca bernilai null dan dilewati. */
  function build(since) {
    var now = Date.now(), days = Math.min(30, Math.max(1, Math.ceil((now - since) / 864e5)));
    var P = spec(since, days);
    return Promise.all(P.map(function (p) {
      if (p.special) return fillSpecial(p, days).then(function (r) { return { p: p, rows: r ? r.m : null, spark: r && r.spark, note: r && r.note, failed: !r }; });
      return Promise.all(p.m.map(function (x) { return x.f(); })).then(function (vals) {
        var rows = p.m.map(function (x, i) { return { l: x.l, v: vals[i], tone: x.tone, money: x.money }; });
        var ok = rows.filter(function (r) { return r.v !== null; });
        return { p: p, rows: ok, failed: !ok.length, partial: ok.length < rows.length };
      });
    })).then(function (S) {
      return { since: since, now: now, days: days, S: S };
    });
  }

  /* ---------- kalimat Dea ---------- */
  function actions(R) {
    var A = []; R.S.forEach(function (s) { (s.rows || []).forEach(function (r) { if (r.tone === "act" && r.v > 0) A.push({ view: s.p.view, ico: s.p.ico, hue: s.p.hue, panel: s.p.title, l: r.l, v: r.v }); }); });
    return A.sort(function (a, b) { return b.v - a.v; });
  }
  function findV(R, id, label) { var s = R.S.filter(function (x) { return x.p.id === id; })[0]; if (!s || !s.rows) return null; var r = s.rows.filter(function (x) { return x.l === label; })[0]; return r ? r.v : null; }
  function headline(R) {
    var A = actions(R), tot = A.reduce(function (a, x) { return a + x.v; }, 0);
    var t = [sapa() + ". Panel tidak dibuka selama " + dur(R.now - R.since) + " (sejak " + wib(R.since) + ")."];
    t.push(A.length ? "Ada " + n(tot) + " hal yang menunggu tindakan Anda, paling banyak di " + A[0].panel.toLowerCase() + "." : "Tidak ada yang mendesak. Semua antrean yang bisa Anda tangani sudah bersih.");
    var bits = [], ev = findV(R, "list", "Event baru dibuat"), us = findV(R, "stats", "Pendaftar baru"), rev = findV(R, "tpljual", "Pendapatan masuk"), vis = findV(R, "stats", "Pengunjung unik");
    if (ev) bits.push(n(ev) + " event baru"); if (us) bits.push(n(us) + " pendaftar baru"); if (rev) bits.push(rp(rev) + " pendapatan"); if (vis) bits.push(n(vis) + " pengunjung");
    if (bits.length) t.push("Sementara itu: " + bits.join(", ") + ".");
    return { text: t, tot: tot, A: A };
  }
  function plain(R) {
    var H = headline(R), o = ["LAPORAN DEA", H.text.join(" "), ""];
    R.S.forEach(function (s) { if (!s.rows || !s.rows.length) return; o.push(s.p.title.toUpperCase()); s.rows.forEach(function (r) { if (r.v !== null && r.v !== undefined) o.push("- " + r.l + ": " + (r.money ? rp(r.v) : n(r.v)) + (r.suf || "")); }); o.push(""); });
    o.push("Dibaca dari database pukul " + wib(R.now)); return o.join("\n");
  }

  /* ---------- tampilan ---------- */
  var IC = {
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>', chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    ban: '<circle cx="12" cy="12" r="9"/><path d="m5.7 5.7 12.6 12.6"/>', calendar: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M8 2v4M16 2v4M3 10h18"/>',
    pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>', mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/>',
    bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18M16 10a4 4 0 0 1-8 0"/>', megaphone: '<path d="M3 11v2a1 1 0 0 0 1 1h3l5 4V6L7 10H4a1 1 0 0 0-1 1z"/><path d="M16 9a4 4 0 0 1 0 6"/>',
    chat2: '<path d="M8 9h8M8 13h5"/><path d="M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-5.4A8 8 0 1 1 21 12z"/>', users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
    chart: '<path d="M3 3v18h18"/><path d="m7 14 4-4 4 3 5-6"/>', spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>', go: '<path d="m9 6 6 6-6 6"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'
  };
  function svg(k, c) { return '<svg class="' + (c || "dl-i") + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (IC[k] || "") + "</svg>"; }
  function spark(a) { if (!a || a.length < 2) return ""; var mx = Math.max.apply(null, a.concat([1])), w = 100 / a.length; return '<svg class="dl-spark" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true">' + a.map(function (v, i) { var h = Math.max(2, v / mx * 26); return '<rect x="' + (i * w + w * .12).toFixed(2) + '" y="' + (28 - h).toFixed(2) + '" width="' + (w * .76).toFixed(2) + '" height="' + h.toFixed(2) + '" rx="1"/>'; }).join("") + "</svg>"; }
  function val(r) { return r.money ? rp(r.v) : (r.v === null || r.v === undefined ? "-" : n(r.v) + (r.suf || "")); }

  function html(R) {
    var H = headline(R), ok = R.S.filter(function (s) { return s.rows && s.rows.length; }), fail = R.S.filter(function (s) { return s.failed || s.partial; });
    var newN = 0; ["list", "blog", "artis"].forEach(function (id) { var s = R.S.filter(function (x) { return x.p.id === id; })[0]; if (s && s.rows && s.rows[0] && /baru|usulan/i.test(s.rows[0].l)) newN += s.rows[0].v || 0; });
    var vis = findV(R, "stats", "Pengunjung unik"), rev = findV(R, "tpljual", "Pendapatan masuk");
    var p = pref();
    return '<header class="dl-hero"><div class="dl-av" aria-hidden="true">' + svg("spark", "dl-avi") + '</div><div class="dl-hd"><p class="dl-k">Laporan Dea</p><h2 id="dlTitle">Selama Anda pergi</h2><p class="dl-sum">' + esc(H.text.join(" ")) + '</p></div>'
      + '<button class="dl-x" type="button" data-dl="close" aria-label="Tutup laporan">' + svg("x") + '</button>'
      + '<div class="dl-kpi"><div class="dl-kp ' + (H.tot ? "warn" : "ok") + '"><b data-n="' + H.tot + '">' + n(H.tot) + '</b><span>Perlu tindakan</span></div>'
      + '<div class="dl-kp"><b data-n="' + newN + '">' + n(newN) + '</b><span>Konten baru</span></div>'
      + (vis !== null ? '<div class="dl-kp"><b data-n="' + vis + '">' + n(vis) + '</b><span>Pengunjung</span></div>' : rev !== null ? '<div class="dl-kp"><b>' + rp(rev) + '</b><span>Pendapatan</span></div>' : '<div class="dl-kp"><b>' + ok.length + '</b><span>Panel dipantau</span></div>') + '</div></header>'
      + '<div class="dl-body">'
      + (H.A.length ? '<section class="dl-sec"><h3>Perlu Anda tangani</h3><ul class="dl-act">' + H.A.map(function (a) { return '<li><button type="button" data-dl="go" data-v="' + esc(a.view) + '" style="--h:' + a.hue + '"><span class="dl-ic">' + svg(a.ico) + '</span><span class="dl-tx"><b>' + n(a.v) + " " + esc(a.l.replace(/ sekarang$/, "").toLowerCase()) + '</b><small>' + esc(a.panel) + '</small></span>' + svg("go", "dl-go") + "</button></li>"; }).join("") + "</ul></section>"
        : '<section class="dl-sec"><div class="dl-clear">' + svg("shield", "dl-ci") + '<div><b>Semua aman</b><p>Tidak ada antrean yang menunggu Anda.</p></div></div></section>')
      + '<section class="dl-sec"><h3>Rincian per panel</h3><div class="dl-grid">' + ok.map(function (s, i) {
        return '<details class="dl-card" style="--h:' + s.p.hue + ';--i:' + i + '"' + (i < 3 ? " open" : "") + '><summary><span class="dl-ic">' + svg(s.p.ico) + '</span><span class="dl-t">' + esc(s.p.title) + '</span>'
          + (s.rows.some(function (r) { return r.tone === "act" && r.v > 0; }) ? '<em class="dl-pill">perlu tindakan</em>' : "") + svg("go", "dl-chev") + '</summary>'
          + '<div class="dl-rows">' + (s.spark ? spark(s.spark) : "") + s.rows.map(function (r) { return '<div class="dl-r' + (r.tone === "act" && r.v > 0 ? " hot" : "") + '"><span>' + esc(r.l) + '</span><b>' + esc(val(r)) + '</b>' + (r.sub ? '<small class="' + (r.sub.up ? "up" : "down") + '">' + esc(r.sub.t) + "</small>" : "") + "</div>"; }).join("")
          + (s.note ? '<p class="dl-note">' + esc(s.note) + "</p>" : "") + '<button class="dl-open" type="button" data-dl="go" data-v="' + esc(s.p.view) + '">Buka panel ' + svg("go", "dl-go") + "</button></div></details>";
      }).join("") + "</div></section>"
      + '<details class="dl-set"><summary>' + svg("gear") + " Pengaturan laporan</summary><div class=\"dl-setb\"><label class=\"dl-sw\"><input type=\"checkbox\" data-dl=\"on\"" + (p.on ? " checked" : "") + "><span></span>Tampilkan laporan otomatis saat saya kembali</label>"
      + '<label class="dl-sel">Munculkan bila panel tidak dibuka lebih dari <select data-dl="min">' + [[5, "5 menit"], [15, "15 menit"], [30, "30 menit"], [60, "1 jam"], [180, "3 jam"]].map(function (o) { return '<option value="' + o[0] + '"' + (p.min === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></label></div></details>"
      + '<p class="dl-foot">Dibaca langsung dari database pukul ' + esc(wib(R.now)) + ". Hanya panel yang boleh Anda akses yang tampil." + (fail.length ? " Belum bisa dimuat: " + esc(fail.map(function (s) { return s.p.title; }).join(", ")) + "." : "") + "</p></div>"
      + '<footer class="dl-ft"><button class="btn ghost sm" type="button" data-dl="copy">Salin ringkasan</button><button class="btn ghost sm" type="button" data-dl="refresh">Muat ulang</button><button class="btn pri sm" type="button" data-dl="close">Mengerti</button></footer>';
  }
  function countUp(root) {
    if (matchMedia("(prefers-reduced-motion:reduce)").matches) return;
    [].forEach.call(root.querySelectorAll("[data-n]"), function (el) { var to = +el.dataset.n || 0, t0 = performance.now(); if (to < 2) return; (function f(t) { var k = Math.min(1, (t - t0) / 700), e = 1 - Math.pow(1 - k, 3); el.textContent = n(Math.round(to * e)); if (k < 1) requestAnimationFrame(f); })(t0); });
  }
  function ensure() {
    if (dlg) return dlg;
    dlg = document.createElement("dialog"); dlg.className = "dl-sheet"; dlg.setAttribute("aria-labelledby", "dlTitle"); document.body.appendChild(dlg);
    dlg.addEventListener("click", function (ev) {
      if (ev.target === dlg) return close();
      var b = ev.target.closest("[data-dl]"); if (!b) return; var a = b.dataset.dl;
      if (a === "close") return close();
      if (a === "go") { var v = b.dataset.v; close(); var t = document.querySelector('#admSide button[data-v="' + v + '"],#bnav button[data-v="' + v + '"],.seg button[data-v="' + v + '"]'); if (t) t.click(); return; }
      if (a === "copy" && built) { var tx = plain(built); (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(tx) : Promise.reject()).then(function () { b.textContent = "Tersalin ✓"; }, function () { b.textContent = "Gagal menyalin"; }); return; }
      if (a === "refresh" && built) { open(built.since, true); }
    });
    dlg.addEventListener("change", function (ev) { var t = ev.target, p = pref(); if (t.dataset.dl === "on") p.on = t.checked; if (t.dataset.dl === "min") p.min = +t.value; setPref(p); });
    dlg.addEventListener("close", function () { var s = load(); s.seen = Date.now(); s.last = Date.now(); save(s); busy = false; });
    return dlg;
  }
  function close() { if (dlg && dlg.open) dlg.close(); }
  function chip(on) { var c = $("dlChip"); if (!c) { c = document.createElement("div"); c.id = "dlChip"; c.setAttribute("role", "status"); c.innerHTML = '<i></i><span>Dea sedang menyiapkan laporan…</span>'; document.body.appendChild(c); } c.className = on ? "on" : ""; }
  function open(since, manual) {
    if (busy && !manual) return; busy = true; chip(true);
    return build(since).then(function (R) {
      built = R; chip(false); var d = ensure(); d.innerHTML = html(R);
      if (!d.open) { try { d.showModal(); } catch (e) { d.setAttribute("open", ""); } }
      countUp(d); var b = d.querySelector(".dl-body"); if (b) b.scrollTop = 0;
    }, function () { chip(false); busy = false; });
  }

  /* ---------- pemicu: kembali setelah jeda ---------- */
  function check(reason) {
    var p = pref(), s = load(), now = Date.now();
    if (!window.IB_ADMIN || busy || (dlg && dlg.open)) return;
    if (!s.last) { touch(true); return; }
    if (!p.on) { touch(true); return; }
    if (now - s.last >= p.min * 60000) open(s.last);
  }
  function addButton() {
    if ($("dlBtn")) return; var host = $("theme"); if (!host || !host.parentNode) return;
    var b = document.createElement("button"); b.id = "dlBtn"; b.type = "button"; b.className = "ico-btn"; b.setAttribute("aria-label", "Buka laporan Dea"); b.title = "Laporan Dea"; b.innerHTML = svg("spark", "i");
    b.addEventListener("click", function () { var s = load(); open(Math.max(s.seen || 0, Date.now() - 864e5) || Date.now() - 864e5, true); });
    host.parentNode.insertBefore(b, host);
  }
  function init() {
    var tries = 0, t = setInterval(function () {
      if (window.IB_ADMIN && window.sb) { clearInterval(t); addButton(); check("boot"); }
      else if (++tries > 80) clearInterval(t);
    }, 250);
    document.addEventListener("visibilitychange", function () { if (document.hidden) touch(true); else check("visible"); });
    window.addEventListener("pagehide", function () { touch(true); });
    window.addEventListener("pageshow", function (e) { if (e.persisted) check("pageshow"); });
    ["pointerdown", "keydown", "scroll"].forEach(function (ev) { window.addEventListener(ev, function () { var s = load(), p = pref(); if (s.last && p.on && Date.now() - s.last >= p.min * 60000 && !busy && !(dlg && dlg.open)) check("aktif"); else touch(false); }, { passive: true, capture: true }); });
  }
  window.DEA_LAPORAN = { open: function () { var s = load(); return open(Math.max(s.seen || 0, Date.now() - 864e5), true); }, build: build, headline: headline, plain: plain };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
