/* Log Aktivitas (izin logs.view; Pemilik otomatis). Satu tempat untuk semua log operasional:
   Audit admin (admin_audit_list), Email (email_log_list/get), Dea (dea_log_baca), Login (admin_login_logs).
   Gerbang sebenarnya ada di database (supabase/admin_perluas.sql); berkas ini hanya tampilan.
   Isi chat antar pengguna dan isi chat Dea sengaja TIDAK ada di sini. */
(function () {
  var view = document.getElementById("v_logs"), body = document.getElementById("logsBody");
  if (!view || !body || !window.sb) return;
  var tab = "all", st = { q: "", flag: false, busy: false };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function when(s) { try { return new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(new Date(s)).replace(/\./g, ":"); } catch (e) { return ""; } }
  function rpc(fn, a) { return window.sb.rpc(fn, a || {}).then(function (r) { if (r.error) throw r.error; return r.data; }); }
  function det(o) { if (o == null) return ""; var t; try { t = typeof o === "string" ? o : JSON.stringify(o); } catch (e) { t = String(o); } return t.length > 240 ? t.slice(0, 240) + "…" : t; }
  function fail(e) { var m = (e && e.message) || "Gagal."; if (/izin|42501/i.test(m)) m = "Akun ini belum punya izin melihat log."; body.querySelector("[data-out]").innerHTML = '<p class="meta">' + esc(m) + "</p>"; }
  function table(head, rows) {
    if (!rows.length) return '<p class="meta">Belum ada data.</p>';
    return '<div style="overflow-x:auto"><table class="tbl" style="width:100%;font-size:13px"><thead><tr>' + head.map(function (h) { return "<th style=\"text-align:left;padding:6px 8px\">" + h + "</th>"; }).join("") + "</tr></thead><tbody>" + rows.join("") + "</tbody></table></div>";
  }
  function td(x) { return '<td style="padding:6px 8px;vertical-align:top;border-top:1px solid var(--line,#eee)">' + x + "</td>"; }

  function shell() {
    var tabs = [["all", "Semua"], ["audit", "Audit admin"], ["login", "Login"], ["words", "Kata terlarang"], ["email", "Email"], ["dea", "Dea"], ["push", "Push"], ["chat_reports", "Laporan chat"]];
    body.innerHTML = '<div class="seg" style="margin-bottom:10px">' + tabs.map(function (t) { return '<button type="button" data-t="' + t[0] + '"' + (t[0] === tab ? ' class="on"' : "") + ">" + t[1] + "</button>"; }).join("") + "</div>" +
      '<div data-bar style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px"></div><div data-out><p class="meta">Memuat…</p></div>';
  }
  function bar() {
    var b = body.querySelector("[data-bar]");
    if (tab === "email" || tab === "all" || tab === "words" || tab === "chat_reports") b.innerHTML = '<input type="search" data-q placeholder="Cari nama, aksi, atau kata kunci" value="' + esc(st.q) + '" style="flex:1;min-width:160px"><button class="btn sm" type="button" data-go>Cari</button>';
    else if (tab === "login") b.innerHTML = '<label><input type="checkbox" data-flag' + (st.flag ? " checked" : "") + '> Hanya yang ditandai mencurigakan</label>';
    else b.innerHTML = '<button class="btn ghost sm" type="button" data-go>Muat ulang</button>';
  }

  function loadAudit() {
    return rpc("admin_audit_list", { p_limit: 200 }).then(function (a) {
      body.querySelector("[data-out]").innerHTML = table(["Waktu", "Pelaku", "Aksi", "Target", "Rincian"], (a || []).map(function (x) {
        return "<tr>" + td(esc(when(x.at))) + td(esc(x.actor || "-")) + td("<code>" + esc(x.action) + "</code>") + td(esc(x.target || "")) + td('<small>' + esc(det(x.detail)) + "</small>") + "</tr>";
      }));
    });
  }
  function loadEmail() {
    return rpc("email_log_list", { p_limit: 50, p_q: st.q || null }).then(function (a) {
      body.querySelector("[data-out]").innerHTML = table(["Waktu", "Jenis", "Ke", "Subjek", "Status", ""], (a || []).map(function (x) {
        return "<tr>" + td(esc(when(x.at))) + td(esc(x.kind)) + td(esc(x.to_email)) + td(esc(x.subject)) + td(esc(x.status) + (x.error ? "<br><small>" + esc(x.error) + "</small>" : "")) +
          td('<button class="btn ghost sm" type="button" data-open="' + esc(x.id) + '">Isi</button>') + "</tr>";
      }));
    });
  }
  function loadDea() {
    return rpc("dea_log_baca", { p_status: null, p_limit: 50, p_offset: 0 }).then(function (d) {
      body.querySelector("[data-out]").innerHTML = table(["Waktu", "Aksi", "Status", "Ringkas", "ms"], ((d && d.rows) || []).map(function (x) {
        return "<tr>" + td(esc(when(x.created_at))) + td("<code>" + esc(x.aksi) + "</code>") + td(esc(x.status)) + td(esc(x.ringkas || "")) + td(esc(x.ms == null ? "" : x.ms)) + "</tr>";
      }));
    });
  }
  function loadLogin() {
    return rpc("admin_login_logs", { p_flagged: st.flag ? true : null, p_limit: 100 }).then(function (a) {
      body.querySelector("[data-out]").innerHTML = '<p class="meta">Lokasi dibulatkan ke tingkat kota; titik GPS persisnya tidak ditampilkan.</p>' + table(["Waktu", "Pengguna", "IP", "Kota", "Perangkat", "Tanda"], (a || []).map(function (x) {
        return "<tr>" + td(esc(when(x.at))) + td(esc(x.nickname || "-")) + td(esc(x.ip || "")) + td(esc(x.ip_city || "")) + td("<small>" + esc((x.device || "").slice(0, 90)) + "</small>") + td(x.flagged ? "⚠️" : "") + "</tr>";
      }));
    });
  }
  var SRC_NAME = { all: "Semua", login: "Login", words: "Kata terlarang", push: "Push", chat_reports: "Laporan chat" };
  function loadUnified() {
    return rpc("admin_logs", { p_source: tab, p_q: st.q || null, p_limit: 150 }).then(function (a) {
      body.querySelector("[data-out]").innerHTML = '<p class="meta">' + (tab === "all" ? "Gabungan semua log, terbaru di atas. " : "") + "Isi chat pribadi antar pengguna tidak ditampilkan.</p>" +
        table(["Waktu", "Jenis", "Pengguna", "Judul", "Rincian"], (a || []).map(function (x) {
          return "<tr>" + td(esc(when(x.at))) + td("<code>" + esc(x.source) + "</code>") + td(esc(x.who || "-")) + td(esc(x.title || "")) + td("<small>" + esc(det(x.detail)) + "</small>") + "</tr>";
        }));
    });
  }
  function load() {
    if (st.busy) return; st.busy = true;
    body.querySelector("[data-out]").innerHTML = '<p class="meta">Memuat…</p>';
    ({ audit: loadAudit, email: loadEmail, dea: loadDea, login: loadLogin, all: loadUnified, words: loadUnified, push: loadUnified, chat_reports: loadUnified })[tab]().catch(fail).then(function () { st.busy = false; });
  }

  body.addEventListener("click", function (e) {
    var t = e.target.closest("[data-t]");
    if (t) { tab = t.dataset.t; [].forEach.call(body.querySelectorAll("[data-t]"), function (b) { b.classList.toggle("on", b === t); }); bar(); load(); return; }
    if (e.target.closest("[data-go]")) { var q = body.querySelector("[data-q]"); if (q) st.q = q.value.trim(); load(); return; }
    var o = e.target.closest("[data-open]");
    if (o) { /* membuka isi surel tercatat di audit (log.email.view) */
      rpc("email_log_get", { p_id: o.dataset.open }).then(function (m) {
        if (!m) return;
        var w = window.open("", "_blank", "noopener"); if (!w) return;
        w.document.title = "Email"; w.document.body.innerHTML = '<pre style="white-space:pre-wrap;font:14px/1.5 system-ui;padding:16px"></pre>';
        w.document.querySelector("pre").textContent = "Ke: " + m.to_email + "\nSubjek: " + m.subject + "\n\n" + (m.body || "(tanpa isi)");
      }).catch(function (er) { if (window.msg) msg(er.message || "Gagal.", "err"); });
    }
  });
  body.addEventListener("change", function (e) { if (e.target.matches("[data-flag]")) { st.flag = e.target.checked; load(); } });
  body.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target.matches("[data-q]")) { st.q = e.target.value.trim(); load(); } });

  function open() { shell(); bar(); load(); }
  new MutationObserver(function () { if (!view.hidden) open(); }).observe(view, { attributes: true, attributeFilter: ["hidden"] });
  if (!view.hidden) open();
})();
