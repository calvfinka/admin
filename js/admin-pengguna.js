/* Pengguna & Aktivitas (izin users.view; email/telepon/IP lengkap butuh users.full; Pemilik otomatis).
   Tab Aktivitas = ringkasan angka + arus kegiatan semua pengguna (login, kiriman, ajakan, event, Dea, kata terlarang).
   Tab Daftar = cari pengguna; "Detail" membuka profil lengkap + riwayat masuk + aktivitas satu orang + tombol chat sebagai akun resmi GoWithDME.
   Memakai RPC admin_activity_summary, admin_user_activity, admin_users, admin_user_detail (supabase/admin_perluas.sql + admin_pengguna.sql).
   Gerbang sebenarnya ada di database; berkas ini hanya tampilan. Isi chat pribadi antar pengguna sengaja TIDAK ditampilkan.
   Membuka detail atau aktivitas satu orang tercatat di Log > Audit (user.view, user.activity). */
(function () {
  "use strict";
  var view = document.getElementById("v_users"), body = document.getElementById("usBody");
  if (!view || !body || !window.sb) return;
  var tab = "act", st = { kind: "", q: "", rows: [], off: 0, tot: 0, feed: [], more: true, busy: false };
  var KIND = { login: "Masuk akun", post: "Kiriman forum", reply: "Balasan forum", invite: "Ajakan dibuat", join: "Ikut ajakan", interest: "Tertarik event",
    saved: "Simpan event", words: "Kata terlarang", dea: "Pakai Dea", signup: "Pendaftaran" };
  var ICON = { login: "🔑", post: "📝", reply: "💬", invite: "🏕️", join: "🤝", interest: "⭐", saved: "🔖", words: "⚠️", dea: "✨", signup: "🆕" };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function when(s) { try { return new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(s)).replace(/\./g, ":"); } catch (e) { return ""; } }
  function day(s) { try { return new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", year: "numeric" }).format(new Date(s)); } catch (e) { return ""; } }
  function ago(s) { if (!s) return "belum pernah"; var m = Math.round((Date.now() - new Date(s)) / 60000); if (m < 1) return "baru saja"; if (m < 60) return m + " mnt lalu"; var h = Math.round(m / 60); if (h < 24) return h + " jam lalu"; return Math.round(h / 24) + " hari lalu"; }
  function n(x) { return (+x || 0).toLocaleString("id-ID"); }
  function rpc(fn, a) { return window.sb.rpc(fn, a || {}).then(function (r) { if (r.error) throw r.error; return r.data; }); }
  function fail(e, el) { var m = (e && e.message) || "Gagal."; if (/izin|42501/i.test(m)) m = "Akun ini belum punya izin melihat pengguna."; else if (/does not exist|schema cache|Could not find/i.test(m)) m = "Fungsi database belum terpasang. Jalankan supabase/admin_pengguna.sql di Supabase SQL Editor."; (el || body).innerHTML = '<p class="meta">' + esc(m) + "</p>"; }

  if (!document.getElementById("usCss")) {
    var s = document.createElement("style"); s.id = "usCss";
    s.textContent = ".us-kp{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;margin:0 0 12px}.us-kp div{background:var(--card,#f6f6f8);border:1px solid var(--line,#e5e5ea);border-radius:14px;padding:10px 12px}" +
      ".us-kp b{display:block;font-size:22px;line-height:1.2}.us-kp span{font-size:12px;color:var(--mute,#6e6e73)}" +
      ".us-feed{display:flex;flex-direction:column}.us-it{display:flex;gap:10px;padding:9px 4px;border-top:1px solid var(--line,#eee)}.us-it:first-child{border-top:0}" +
      ".us-ic{flex:none;width:28px;text-align:center}.us-tx{flex:1;min-width:0}.us-tx b{font-size:14px}.us-tx small{display:block;color:var(--mute,#6e6e73);overflow-wrap:anywhere}.us-tm{flex:none;font-size:12px;color:var(--mute,#6e6e73);text-align:right}" +
      ".us-who{border:0;background:none;padding:0;color:var(--acc,#0e5a46);font:inherit;font-weight:600;cursor:pointer;text-decoration:underline}" +
      ".us-row{display:flex;gap:10px;align-items:center;padding:9px 4px;border-top:1px solid var(--line,#eee)}.us-row .ua{flex:none}.us-row>div{flex:1;min-width:0}" +
      ".us-dr{position:fixed;inset:0;z-index:80;display:flex;justify-content:flex-end;background:rgba(0,0,0,.4)}.us-dr[hidden]{display:none}.us-pn{width:min(560px,100%);height:100%;overflow-y:auto;background:var(--bg,#fff);color:var(--ink,#1d1d1f);padding:16px 16px 40px}" +
      ".us-pn h3{margin:0 0 4px}.us-kv{display:grid;grid-template-columns:130px 1fr;gap:4px 10px;font-size:14px;margin:10px 0}.us-kv dt{color:var(--mute,#6e6e73)}.us-kv dd{margin:0;overflow-wrap:anywhere}" +
      ".us-chips{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}.us-chips span{padding:3px 10px;border-radius:99px;background:var(--card,#f2f2f7);font-size:12.5px}";
    document.head.appendChild(s);
  }

  function shell() {
    body.innerHTML = '<div class="seg" style="margin-bottom:10px"><button type="button" data-t="act"' + (tab === "act" ? ' class="on"' : "") + '>Aktivitas</button><button type="button" data-t="list"' + (tab === "list" ? ' class="on"' : "") + '>Daftar pengguna</button></div><div data-out><p class="meta">Memuat…</p></div>';
  }
  function out() { return body.querySelector("[data-out]"); }

  /* ---------- Aktivitas ---------- */
  function feedHtml(rows) {
    if (!rows.length) return '<p class="meta">Belum ada aktivitas.</p>';
    return '<div class="us-feed">' + rows.map(function (x) {
      return '<div class="us-it"><span class="us-ic">' + (ICON[x.kind] || "•") + '</span><div class="us-tx"><b>' + esc(x.title) + "</b>" +
        (x.user_id ? ' · <button type="button" class="us-who" data-u="' + esc(x.user_id) + '">' + esc(x.who || "pengguna") + "</button>" : "") +
        (x.detail ? "<small>" + esc(x.detail) + "</small>" : "") + '</div><span class="us-tm">' + esc(when(x.at)) + "</span></div>";
    }).join("") + "</div>";
  }
  function loadAct(more) {
    if (st.busy) return; st.busy = true;
    var o = out();
    if (!more) { st.feed = []; st.more = true; o.innerHTML = '<p class="meta">Memuat…</p>'; }
    var before = more && st.feed.length ? st.feed[st.feed.length - 1].at : null;
    var sumP = more ? Promise.resolve(null) : rpc("admin_activity_summary");
    return Promise.all([sumP, rpc("admin_user_activity", { p_user: null, p_limit: 60, p_before: before, p_kind: st.kind || null })]).then(function (r) {
      var sm = r[0], rows = r[1] || [];
      st.feed = st.feed.concat(rows); st.more = rows.length >= 60;
      var head = "";
      if (sm) {
        var d1 = sm.d1 || {}, d7 = sm.d7 || {};
        head = '<div class="us-kp"><div><b>' + n(sm.online_now) + "</b><span>Online sekarang (5 mnt)</span></div><div><b>" + n(d1.active) + "</b><span>Aktif 24 jam · " + n(d7.active) + " dalam 7 hari</span></div>" +
          "<div><b>" + n(d1.signups) + "</b><span>Daftar 24 jam · " + n(d7.signups) + " dalam 7 hari</span></div><div><b>" + n(+d1.posts + +d1.replies) + "</b><span>Kiriman + balasan 24 jam</span></div>" +
          "<div><b>" + n(d1.violations) + "</b><span>Kata terlarang 24 jam</span></div><div><b>" + n(d1.flagged_logins) + "</b><span>Login ditandai 24 jam</span></div></div>" +
          '<p class="meta">' + n(sm.users_total) + " pengguna terdaftar, " + n(sm.verified_total) + " terverifikasi.</p>";
        st.head = head;
      }
      var opts = '<option value="">Semua jenis</option>' + Object.keys(KIND).map(function (k) { return '<option value="' + k + '"' + (st.kind === k ? " selected" : "") + ">" + KIND[k] + "</option>"; }).join("");
      o.innerHTML = (st.head || "") + '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0"><select data-kind>' + opts + '</select><button class="btn ghost sm" type="button" data-reload>Muat ulang</button></div>' +
        feedHtml(st.feed) + (st.more ? '<div class="row"><button class="btn ghost sm" type="button" data-more>Tampilkan lebih banyak</button></div>' : "");
    }).catch(function (e) { fail(e, o); }).then(function () { st.busy = false; });
  }

  /* ---------- Daftar ---------- */
  function listHtml() {
    var rows = st.rows.map(function (u) {
      var nm = u.nickname || "(tanpa nama)";
      return '<div class="us-row"><span class="ua"' + (u.avatar_url ? " style=\"background:center/cover url('" + esc(u.avatar_url).replace(/'/g, "%27") + "')\"" : "") + ">" + (u.avatar_url ? "" : esc(nm.charAt(0).toUpperCase())) + "</span><div><b>" + esc(nm) + "</b>" +
        (u.role === "admin" ? ' <span class="badge adm">Admin</span>' : "") + (u.verified ? ' <span class="badge pub">Terverifikasi</span>' : "") +
        '<div class="meta">' + esc([u.city, "gabung " + day(u.joined), "masuk " + ago(u.last_sign_in), u.email].filter(Boolean).join(" · ")) + "</div></div>" +
        '<button class="btn ghost sm" type="button" data-u="' + esc(u.id) + '">Detail</button></div>';
    }).join("");
    return rows || '<p class="meta">Tidak ada pengguna yang cocok.</p>';
  }
  function loadList(more) {
    var o = out();
    if (!more) { st.rows = []; st.off = 0; o.innerHTML = '<p class="meta">Memuat…</p>'; }
    return rpc("admin_users", { p_q: st.q || null, p_limit: 30, p_offset: st.off }).then(function (d) {
      st.rows = st.rows.concat(d.rows || []); st.tot = d.total || 0; st.off = st.rows.length;
      o.innerHTML = '<div style="display:flex;gap:8px;margin-bottom:8px"><input type="search" data-q placeholder="Cari nama atau email…" value="' + esc(st.q) + '" style="flex:1"><button class="btn sm" type="button" data-go>Cari</button></div>' +
        "<div>" + listHtml() + '</div><p class="meta">' + n(st.rows.length) + " dari " + n(st.tot) + "</p>" +
        (st.rows.length < st.tot ? '<div class="row"><button class="btn ghost sm" type="button" data-lmore>Tampilkan lebih banyak</button></div>' : "");
    }).catch(function (e) { fail(e, o); });
  }

  /* ---------- Detail ---------- */
  var dr = document.createElement("div"); dr.className = "us-dr"; dr.hidden = true; dr.setAttribute("role", "dialog"); dr.setAttribute("aria-label", "Detail pengguna");
  dr.innerHTML = '<div class="us-pn" id="usPn"></div>'; document.body.appendChild(dr);
  dr.addEventListener("click", function (e) { if (e.target === dr || e.target.closest("[data-close]")) dr.hidden = true; });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !dr.hidden) dr.hidden = true; });

  function canOfficial() { var a = window.IB_ADMIN, R = window.RBAC; return !!(a && R && R.can(a, "official.chat") && window.ADM_OFFICIAL); }
  function openUser(id) {
    var pn = dr.querySelector("#usPn"); dr.hidden = false; pn.innerHTML = '<button class="btn ghost sm" type="button" data-close>Tutup</button><p class="meta">Memuat…</p>';
    Promise.all([rpc("admin_user_detail", { p_user: id }), rpc("admin_user_activity", { p_user: id, p_limit: 60 }).catch(function () { return []; })]).then(function (r) {
      var u = r[0], act = r[1] || [], c = u.counts || {}, lg = u.logins;
      var chips = [["Kiriman", c.posts], ["Balasan", c.replies], ["Ajakan dibuat", c.hosted], ["Ajakan diikuti", c.joined_n], ["Utas chat", c.chat_threads], ["Strike forum", c.strikes], ["Kata terlarang", c.word_violations], ["Dilaporkan di chat", c.reported_in_chat]]
        .map(function (x) { return "<span>" + x[0] + ": <b>" + n(x[1]) + "</b></span>"; }).join("");
      pn.innerHTML = '<div style="display:flex;justify-content:space-between;gap:8px"><h3>' + esc(u.nickname || "(tanpa nama)") + (u.verified ? ' <span class="badge pub">Terverifikasi</span>' : "") + (u.role === "admin" ? ' <span class="badge adm">Admin</span>' : "") +
        '</h3><button class="btn ghost sm" type="button" data-close>Tutup</button></div>' +
        '<dl class="us-kv"><dt>ID</dt><dd><code>' + esc(u.id) + "</code></dd><dt>Email</dt><dd>" + esc(u.email || "-") + "</dd>" + (u.phone ? "<dt>Telepon</dt><dd>" + esc(u.phone) + "</dd>" : "") +
        "<dt>Kota</dt><dd>" + esc(u.city || "-") + "</dd><dt>Metode masuk</dt><dd>" + esc(u.provider) + "</dd><dt>Bergabung</dt><dd>" + esc(when(u.joined)) + "</dd><dt>Masuk terakhir</dt><dd>" + esc(u.last_sign_in ? when(u.last_sign_in) + " (" + ago(u.last_sign_in) + ")" : "belum pernah") + "</dd></dl>" +
        (u.ban ? '<p class="msg">Sedang dibatasi' + (u.ban.until_at ? " sampai " + esc(when(u.ban.until_at)) : " (permanen)") + (u.ban.reason ? ": " + esc(u.ban.reason) : "") + "</p>" : "") +
        '<div class="us-chips">' + chips + "</div>" +
        (canOfficial() && !u.is_official ? '<div class="row"><button class="btn pri sm" type="button" data-chat="' + esc(u.id) + '" data-name="' + esc(u.nickname || "Pengguna") + '">Chat sebagai GoWithDME ✓</button></div>' : "") +
        (lg ? "<h4>Riwayat masuk (20 terakhir)</h4>" + (lg.length ? '<div class="us-feed">' + lg.map(function (x) { return '<div class="us-it"><span class="us-ic">' + (x.flagged ? "⚠️" : "🔑") + '</span><div class="us-tx"><b>' + esc(x.ip_city || "Masuk") + "</b><small>" + esc([x.ip, (x.device || "").slice(0, 90)].filter(Boolean).join(" · ")) + '</small></div><span class="us-tm">' + esc(when(x.at)) + "</span></div>"; }).join("") + "</div>" : '<p class="meta">Belum ada.</p>') : '<p class="meta">Riwayat masuk butuh izin Log.</p>') +
        "<h4>Aktivitas</h4>" + feedHtml(act.map(function (x) { x.user_id = null; return x; }));
    }).catch(function (e) { fail(e, pn); });
  }

  /* ---------- Peristiwa ---------- */
  function load() { tab === "act" ? loadAct(false) : loadList(false); }
  body.addEventListener("click", function (e) {
    var t = e.target.closest("[data-t]");
    if (t) { tab = t.dataset.t; [].forEach.call(body.querySelectorAll("[data-t]"), function (b) { b.classList.toggle("on", b === t); }); load(); return; }
    var u = e.target.closest("[data-u]"); if (u) { openUser(u.dataset.u); return; }
    if (e.target.closest("[data-reload]")) { loadAct(false); return; }
    if (e.target.closest("[data-more]")) { loadAct(true); return; }
    if (e.target.closest("[data-go]")) { var q = body.querySelector("[data-q]"); st.q = q ? q.value.trim() : ""; loadList(false); return; }
    if (e.target.closest("[data-lmore]")) { loadList(true); }
  });
  body.addEventListener("change", function (e) { if (e.target.matches("[data-kind]")) { st.kind = e.target.value; loadAct(false); } });
  body.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target.matches("[data-q]")) { st.q = e.target.value.trim(); loadList(false); } });
  dr.addEventListener("click", function (e) {
    var c = e.target.closest("[data-chat]");
    if (c && window.ADM_OFFICIAL) { dr.hidden = true; window.ADM_OFFICIAL.open(c.dataset.chat, c.dataset.name); }
  });

  function open() { shell(); load(); }
  new MutationObserver(function () { if (!view.hidden) open(); }).observe(view, { attributes: true, attributeFilter: ["hidden"] });
  if (!view.hidden) open();
})();
