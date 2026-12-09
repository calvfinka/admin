/* Panel Admin > AI > Pelatihan: impor chat (TXT WhatsApp seperti "WhatsApp Chat with Meta AI.txt", atau salin-tempel).
   Alur: baca -> pasangkan tanya-jawab -> bersihkan (nama, telepon, email, tautan, angka panjang) -> PRATINJAU -> Setuju / Batal.
   Setuju = rpc admin_ai_import (supabase/admin_ai_import.sql) -> training_logs dengan approved=false. Tidak ada Worker, tidak ada Service Key.
   Bagian atas (core) logika murni dan diuji di tests/train-import.test.js; bagian bawah antarmuka. */
(function (root) {
  var MODES = { ngobrol: "Ngobrol", gunung: "Gunung", konser: "Konser", trip: "Trip" };
  var MAX_LEN = 4000, BATCH = 50;

  /* ---------- core: baca ---------- */
  function rapikan(t) {
    return String(t == null ? "" : t).replace(/\r\n?/g, "\n").replace(/[\u202f\u00a0]/g, " ").replace(/[\ufeff\u200e\u200f]/g, "");
  }
  var RE_AND = /^(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}),?\s+\d{1,2}[:.]\d{2}(?:[:.]\d{2})?(?:\s?[AaPp]\.?\s?[Mm]\.?)?\s+[-\u2013\u2014]\s+([\s\S]*)$/;
  var RE_IOS = /^\[(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}),?\s+\d{1,2}[:.]\d{2}(?:[:.]\d{2})?(?:\s?[AaPp]\.?\s?[Mm]\.?)?\]\s+([\s\S]*)$/;
  var RE_SYS = /\s(joined|left|added|removed|changed|created|bergabung|keluar|menambahkan|mengeluarkan|mengubah|membuat)(\s|$)|terenkripsi|enkripsi|end-to-end|kode keamanan|security code/i;
  var RE_NOISE = /^(<?(media omitted|media tidak disertakan|(gambar|video|stiker|audio|dokumen|gif|kontak)( yang)? tidak disertakan|(image|video|sticker|audio|document|gif|contact card) omitted)>?|<attached:.*>|.*\(file (attached|terlampir)\)|this message was deleted|pesan ini (telah )?dihapus|you deleted this message|anda menghapus pesan ini|waiting for this message.*|null)\.?$/i;
  var RE_AI = /meta\s*ai/i;
  var LBL_AI = /^(meta ai|meta|ai|asisten|assistant|dea|jawab|a)\s*:\s?([\s\S]*)$/i;
  var LBL_USER = /^(saya|aku|user|pengguna|me|you|tanya|q)\s*:\s?([\s\S]*)$/i;

  function noise(t) { return !t || RE_NOISE.test(t.trim()); }

  /* -> { format, entries:[{sender,text}], senders:[{name,n}], ai } */
  function baca(raw) {
    var lines = rapikan(raw).split("\n"), entries = [], cur = null, ts = 0, i, m, rest, s;
    for (i = 0; i < lines.length; i++) {
      var ln = lines[i];
      m = ln.match(RE_IOS) || ln.match(RE_AND);
      if (m) {
        ts++; rest = m[2]; cur = null;
        s = rest.match(/^([^:\n]{1,60}?):\s([\s\S]*)$/);
        if (!s || RE_SYS.test(s[1])) continue;
        cur = { sender: s[1].trim(), text: s[2] }; entries.push(cur);
      } else if (cur) { cur.text += "\n" + ln; }
    }
    var format = "whatsapp";
    if (!ts) { /* tanpa cap waktu: pakai label "Saya:" / "Meta AI:" */
      format = "label"; cur = null; entries = [];
      for (i = 0; i < lines.length; i++) {
        var l = lines[i].trim(), a = l.match(LBL_AI), u = a ? null : l.match(LBL_USER);
        if (a) { cur = { sender: "Meta AI", text: a[2] }; entries.push(cur); }
        else if (u) { cur = { sender: "Pengguna", text: u[2] }; entries.push(cur); }
        else if (cur) cur.text += "\n" + lines[i];
      }
    }
    entries.forEach(function (e) { e.text = e.text.replace(/\s+$/g, "").replace(/^\s+/g, ""); });
    var cnt = {}; entries.forEach(function (e) { cnt[e.sender] = (cnt[e.sender] || 0) + 1; });
    var senders = Object.keys(cnt).map(function (k) { return { name: k, n: cnt[k] }; }).sort(function (x, y) { return y.n - x.n; });
    var ai = null; senders.forEach(function (x) { if (!ai && RE_AI.test(x.name)) ai = x.name; });
    if (!ai && format === "label") ai = "Meta AI";
    return { format: format, entries: entries, senders: senders, ai: ai };
  }

  /* ---------- core: bersihkan ---------- */
  function esc(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  function daftarNama(str, senders, ai) {
    var out = [], seen = {};
    function add(n) { n = String(n || "").trim(); if (n.length < 3) return; var k = n.toLowerCase(); if (!seen[k]) { seen[k] = 1; out.push(n); } }
    String(str == null ? "" : str).split(/[,\n;]/).forEach(function (n) { add(n); n.split(/\s+/).forEach(function (p) { if (n.trim().indexOf(" ") > 0) add(p); }); });
    return out;
  }
  function nameDefault(senders, ai) {
    return (senders || []).filter(function (s) { return s.name !== ai && !RE_AI.test(s.name); }).map(function (s) { return s.name; }).join(", ");
  }
  function bersihkan(text, names) {
    var c = { tautan: 0, email: 0, telepon: 0, angka: 0, nama: 0 }, t = String(text == null ? "" : text);
    t = t.replace(/(?:https?:\/\/|www\.)[^\s<>")\]]+/gi, function () { c.tautan++; return "[tautan]"; });
    t = t.replace(/[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}/g, function () { c.email++; return "[email]"; });
    t = t.replace(/(?:\+?62|0)[\s.\-]?8\d{1,2}[\s.\-]?\d{3,4}[\s.\-]?\d{3,5}/g, function () { c.telepon++; return "[telepon]"; });
    t = t.replace(/\+\d[\d\s().\-]{7,}\d/g, function () { c.telepon++; return "[telepon]"; });
    t = t.replace(/\d{10,}/g, function () { c.angka++; return "[angka]"; });
    t = t.replace(/@[\p{L}\p{N}_.]{2,}/gu, function () { c.nama++; return "[nama]"; });
    (names || []).slice().sort(function (a, b) { return b.length - a.length; }).forEach(function (n) {
      var re = new RegExp("(?<![\\p{L}\\p{N}])" + esc(n) + "(?![\\p{L}\\p{N}])", "giu");
      t = t.replace(re, function () { c.nama++; return "[nama]"; });
    });
    return { text: t, c: c };
  }

  /* ---------- core: pasangkan + susun ---------- */
  function sisa(t) { return String(t).replace(/\[(tautan|email|telepon|angka|nama)\]/g, "").replace(/\s+/g, ""); }
  function susun(parsed, o) {
    o = o || {};
    var ai = o.ai || parsed.ai, names = o.names || [], maks = Math.max(1, Math.min(+o.maks || 200, 1000)), minJawab = o.minJawab == null ? 20 : +o.minJawab;
    var turns = [];
    (parsed.entries || []).forEach(function (e) {
      if (noise(e.text)) return;
      var isAi = e.sender === ai, last = turns[turns.length - 1];
      if (last && last.sender === e.sender) last.text += "\n" + e.text; else turns.push({ sender: e.sender, ai: isAi, text: e.text });
    });
    var st = { turns: turns.length, pasangan: 0, tanyaKosong: 0, pendek: 0, panjang: 0, dobel: 0, terpotongMaks: 0, bersih: { tautan: 0, email: 0, telepon: 0, angka: 0, nama: 0 } };
    var pairs = [], seen = {};
    for (var i = 1; i < turns.length; i++) {
      if (!turns[i].ai || turns[i - 1].ai) continue;
      st.pasangan++;
      var p = bersihkan(turns[i - 1].text, names), a = bersihkan(turns[i].text, names);
      if (sisa(p.text).length < 2) { st.tanyaKosong++; continue; }
      if (a.text.trim().length < minJawab || sisa(a.text).length < 2) { st.pendek++; continue; }
      if (p.text.length > MAX_LEN || a.text.length > MAX_LEN) { st.panjang++; continue; }
      var k = p.text + "\u0000" + a.text;
      if (seen[k]) { st.dobel++; continue; }
      seen[k] = 1;
      if (pairs.length >= maks) { st.terpotongMaks++; continue; }
      ["tautan", "email", "telepon", "angka", "nama"].forEach(function (f) { st.bersih[f] += p.c[f] + a.c[f]; });
      pairs.push({ p: p.text, a: a.text });
    }
    return { pairs: pairs, stat: st };
  }

  var core = { baca: baca, bersihkan: bersihkan, susun: susun, daftarNama: daftarNama, nameDefault: nameDefault, MODES: MODES, MAX_LEN: MAX_LEN };
  if (typeof module !== "undefined" && module.exports) module.exports = core;
  if (typeof document === "undefined") return;

  /* ---------- antarmuka ---------- */
  var S = { src: "", fname: "", fsize: 0, paste: "", file: "", parsed: null, ai: "", mode: "ngobrol", maks: 200, namesStr: "", res: null, busy: false, prog: "", err: "", done: null };
  function E(s) { return (root.esc || function (x) { return String(x == null ? "" : x).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); })(s); }
  function $(i) { return document.getElementById(i); }
  function nf(x) { return new Intl.NumberFormat("id-ID").format(+x || 0); }
  function mb(b) { return (b / 1048576).toFixed(2).replace(".", ",") + " MB"; }
  function cut(t, n) { t = String(t); return t.length > n ? t.slice(0, n) + "…" : t; }
  function paint() { var el = $("deaImp"); if (el) el.innerHTML = html(); }
  function sumber() { return S.src === "paste" ? S.paste : S.file; }

  function hitung() {
    if (!S.parsed) { S.res = null; return; }
    S.res = susun(S.parsed, { ai: S.ai, names: daftarNama(S.namesStr), maks: S.maks });
  }
  function baru() {
    S.err = ""; S.done = null;
    var raw = sumber();
    if (!raw || raw.trim().length < 5) { S.err = "Pilih file TXT atau tempel isi chat dulu."; S.parsed = null; S.res = null; paint(); return; }
    var p = baca(raw);
    if (!p.entries.length) { S.err = "Format chat tidak dikenali. Pakai ekspor WhatsApp (.txt), atau tulis per baris dengan awalan \"Saya:\" dan \"Meta AI:\"."; S.parsed = null; S.res = null; paint(); return; }
    S.parsed = p; S.ai = p.ai || ""; S.namesStr = nameDefault(p.senders, p.ai); hitung(); paint();
  }
  function batal() { S.done = null; S.parsed = null; S.res = null; S.err = ""; S.prog = ""; S.busy = false; S.file = ""; S.fname = ""; S.fsize = 0; S.paste = ""; S.src = ""; paint(); }

  function kirim() {
    if (S.busy || !S.res || !S.res.pairs.length) return;
    var rows = S.res.pairs, n = rows.length, ok = (root.askConfirm || function (t) { return Promise.resolve(root.confirm(t)); });
    ok("Masukkan " + nf(n) + " contoh ke daftar Menunggu 👍? Belum dipakai Dea sebelum kamu Setujui satu per satu.", "Ya, masukkan").then(function (y) {
      if (!y) return;
      S.busy = true; S.err = ""; var tot = { masuk: 0, dobel: 0, lewat: 0 }, i = 0;
      function next() {
        if (i >= n) { S.busy = false; S.prog = ""; S.done = tot; S.parsed = null; S.res = null; S.file = ""; S.paste = ""; S.fname = ""; S.src = ""; paint(); if (root.toast) root.toast("Selesai: " + nf(tot.masuk) + " contoh masuk."); return; }
        S.prog = "Mengirim " + nf(Math.min(i + BATCH, n)) + " / " + nf(n) + "…"; paint();
        return root.sb.rpc("admin_ai_import", { p_mode: S.mode, p_rows: rows.slice(i, i + BATCH) }).then(function (r) {
          if (r.error) throw r.error;
          var d = r.data || {}; tot.masuk += +d.masuk || 0; tot.dobel += +d.dobel || 0; tot.lewat += +d.lewat || 0; i += BATCH; return next();
        });
      }
      Promise.resolve().then(next).catch(function (er) {
        S.busy = false; S.prog = "";
        var miss = er && /admin_ai_import|function|does not exist|PGRST202/i.test(er.message || "");
        S.err = (miss ? "Fungsi belum dipasang. Jalankan supabase/admin_ai_import.sql di Supabase > SQL Editor, lalu coba lagi." : ((root.friendlyErr ? root.friendlyErr(er) : (er && er.message)) || "Gagal")) +
          (tot.masuk ? " Sebelum gagal sudah masuk " + nf(tot.masuk) + " contoh; mengulang aman (yang sama dilewati)." : "");
        paint();
      });
    });
  }

  function html() {
    var o = '<div class="card sc"><h3>Impor chat (TXT / salin-tempel)</h3>' +
      '<p class="meta">Masuk ke daftar <b>Menunggu 👍</b> (belum disetujui). Dea baru memakainya setelah kamu klik Setujui di tab Tinjau jawaban. Nama, nomor telepon, email, dan tautan disamarkan dulu.</p>';
    if (S.done) o += '<p><b>Selesai.</b> Masuk ' + nf(S.done.masuk) + ', dobel dilewati ' + nf(S.done.dobel) + ', ditolak database ' + nf(S.done.lewat) + '.</p><div class="row"><button class="btn pri sm" data-rk-go="pending" type="button">Buka Tinjau jawaban</button><button class="btn ghost sm" data-imp="reset" type="button">Impor lagi</button></div>';
    if (S.err) o += '<p class="meta" style="color:var(--bad,#e5484d)">' + E(S.err) + '</p>';
    if (!S.parsed) {
      if (S.done) return o + "</div>";
      o += '<p><input id="impFile" type="file" accept=".txt,text/plain" aria-label="File chat TXT"></p>' +
        (S.src === "file" && S.fname ? '<p class="meta">File: ' + E(S.fname) + ' (' + mb(S.fsize) + ')</p>' : "") +
        '<p class="meta">atau tempel isi chat:</p><textarea id="impPaste" rows="5" placeholder="Tempel chat di sini…" style="width:100%">' + E(S.paste) + '</textarea>' +
        '<div class="row"><button class="btn pri" data-imp="baca" type="button">Baca dan bersihkan</button></div></div>';
      return o;
    }
    var P = S.parsed, R = S.res, st = R.stat;
    o += '<p class="meta">Terbaca ' + nf(P.entries.length) + ' pesan dari ' + P.senders.length + ' pengirim (' + (P.format === "label" ? "format label" : "WhatsApp") + ').</p>' +
      '<div class="row" style="gap:8px;flex-wrap:wrap"><label class="meta">Siapa AI-nya <select id="impAi">' + (S.ai ? "" : '<option value="">— pilih —</option>') +
      P.senders.map(function (s) { return '<option value="' + E(s.name) + '"' + (s.name === S.ai ? " selected" : "") + ">" + E(s.name) + " (" + nf(s.n) + ")</option>"; }).join("") + '</select></label>' +
      '<label class="meta">Mode <select id="impMode">' + Object.keys(MODES).map(function (k) { return '<option value="' + k + '"' + (k === S.mode ? " selected" : "") + ">" + MODES[k] + "</option>"; }).join("") + '</select></label>' +
      '<label class="meta">Maks contoh <input id="impMaks" type="number" min="1" max="1000" value="' + S.maks + '" style="width:80px"></label></div>' +
      '<p class="meta" style="margin-top:8px">Nama yang disamarkan (pisahkan koma; tebakan awal dari nama pengirim):</p><input id="impNames" type="text" value="' + E(S.namesStr) + '" style="width:100%">';
    if (!S.ai) { o += '<p class="meta">Pilih dulu siapa yang AI supaya tanya-jawab bisa dipasangkan.</p><div class="row"><button class="btn ghost" data-imp="batal" type="button">Batal</button></div></div>'; return o; }
    var b = st.bersih;
    o += '<div class="kps"><div class="kp"><small>Siap masuk</small><b>' + nf(R.pairs.length) + '</b></div><div class="kp"><small>Pasangan ditemukan</small><b>' + nf(st.pasangan) + '</b></div></div>' +
      '<p class="meta">Disamarkan: ' + nf(b.nama) + ' nama, ' + nf(b.telepon) + ' telepon, ' + nf(b.email) + ' email, ' + nf(b.tautan) + ' tautan, ' + nf(b.angka) + ' angka panjang.' +
      ' Dilewati: ' + nf(st.pendek) + ' jawaban terlalu pendek, ' + nf(st.tanyaKosong) + ' pertanyaan kosong, ' + nf(st.panjang) + ' lebih dari 4000 karakter, ' + nf(st.dobel) + ' dobel' + (st.terpotongMaks ? ", " + nf(st.terpotongMaks) + " melebihi batas maks" : "") + '.</p>';
    o += R.pairs.length ? '<p class="meta"><b>Pratinjau</b> (' + Math.min(8, R.pairs.length) + ' pertama, sudah dibersihkan):</p>' + R.pairs.slice(0, 8).map(function (x) {
      return '<div class="card sc"><p><b>Pengguna:</b> ' + E(cut(x.p, 300)) + '</p><p><b>Dea:</b> ' + E(cut(x.a, 400)) + '</p></div>'; }).join("") : '<p class="meta">Tidak ada pasangan yang lolos. Cek pilihan "Siapa AI-nya".</p>';
    o += '<div class="row" style="gap:8px">' + (S.busy ? '<span class="meta">' + E(S.prog) + '</span>' : (R.pairs.length ? '<button class="btn pri" data-imp="setuju" type="button">Setuju, masukkan ' + nf(R.pairs.length) + ' contoh</button>' : "") + '<button class="btn ghost" data-imp="batal" type="button">Batal</button>') + '</div></div>';
    return o;
  }

  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("button[data-imp]"); if (!b) return;
    var a = b.dataset.imp;
    if (a === "baca") { var ta = $("impPaste"); if (ta) { S.paste = ta.value; if (S.paste.trim()) S.src = "paste"; } baru(); }
    else if (a === "setuju") kirim();
    else if (a === "batal" || a === "reset") batal();
  });
  document.addEventListener("input", function (e) { if (e.target.id === "impPaste") { S.paste = e.target.value; S.src = S.paste.trim() ? "paste" : S.src; } });
  document.addEventListener("change", function (e) {
    var t = e.target, id = t && t.id;
    if (id === "impFile") {
      var f = t.files && t.files[0]; if (!f) return;
      if (f.size > 15 * 1048576) { S.err = "File terlalu besar (maks 15 MB)."; paint(); return; }
      S.err = ""; S.done = null; S.fname = f.name; S.fsize = f.size; S.src = "file";
      (f.text ? f.text() : new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = no; r.readAsText(f); }))
        .then(function (x) { S.file = x; baru(); }).catch(function () { S.err = "File tidak bisa dibaca."; paint(); });
    } else if (id === "impAi") { S.ai = t.value; S.namesStr = nameDefault(S.parsed.senders, S.ai); hitung(); paint(); }
    else if (id === "impMode") { S.mode = MODES[t.value] ? t.value : "ngobrol"; }
    else if (id === "impMaks") { S.maks = Math.max(1, Math.min(+t.value || 200, 1000)); hitung(); paint(); }
    else if (id === "impNames") { S.namesStr = t.value; hitung(); paint(); }
  });

  core.html = html;
  root.DEA_IMPORT = core;
})(typeof window !== "undefined" ? window : globalThis);
