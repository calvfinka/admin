/* Generator Sosmed (khusus dipakai sendiri). Halaman: sosmed.html. Inti pemilih poin: js/sosmed-core.js.
   Alur: ambil event dari Supabase (butuh sesi login panel yang sama) -> algoritma menyusun judul, tagline, poin ->
   kanvas menggambar poster di atas + info di bawah + kredit gowithdme.com / email di pojok bawah -> unduh PNG/JPG.
   Tidak menulis apa pun ke database. Tanpa Supabase pun bisa dipakai lewat "Mulai manual". */
(function () {
  "use strict";
  var S = window.SOSMED, sbc = window.sb;
  var $ = function (i) { return document.getElementById(i); };
  var esc = window.esc || function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var FORMAT = {
    feed: { w: 1080, h: 1350, poster: 0.58, safe: 0 },
    kotak: { w: 1080, h: 1080, poster: 0.5, safe: 0 },
    story: { w: 1080, h: 1920, poster: 0.55, safe: 110 }
  };
  var FH = "'Bricolage Grotesque','Plus Jakarta Sans',system-ui,sans-serif", FB = "'Plus Jakarta Sans',system-ui,sans-serif";
  var PREF = "gwm_sosmed_pref_v1";
  var st = { events: [], ev: null, posters: [], img: null, autoBg: "#0A3326", logo: null, taglines: [], poin: [], token: 0, today: S.hariIniWIB(), kota: "" };

  function say(t, warn) { var e = $("st"); e.textContent = t || ""; e.className = "meta" + (warn ? " w" : ""); }
  function pref(v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(PREF) || "{}") || {}; localStorage.setItem(PREF, JSON.stringify(v)); } catch (e) { return {}; } }
  function savePref() { pref({ fmt: $("fmt").value, tema: $("tema").value, fit: $("fit").value, fl: $("fl").value, fr: $("fr").value, logo: $("logo").checked, ext: $("ext").value, maks: $("maks").value }); }
  function loadPref() {
    var p = pref() || {};
    ["fmt", "tema", "fit", "fl", "fr", "ext", "maks"].forEach(function (k) { if (p[k] != null && $(k)) $(k).value = p[k]; });
    if (p.logo === false) $("logo").checked = false;
  }

  /* ---------- gambar ---------- */
  function loadImg(url, cors) {
    return new Promise(function (ok, no) {
      var im = new Image(); if (cors) im.crossOrigin = "anonymous";
      im.onload = function () { ok(im); }; im.onerror = function () { no(new Error("img")); }; im.src = url;
    });
  }
  /* Poster dari Supabase Storage biasanya mengizinkan CORS. Bila tidak, coba ambil sebagai blob; bila tetap gagal, gambar tampil tetapi tidak bisa diekspor. */
  function loadPoster(url) {
    if (/^(blob|data):/.test(url)) return loadImg(url, false).then(function (im) { return { im: im, aman: true }; });
    return loadImg(url, true).then(function (im) { return { im: im, aman: true }; }, function () {
      return fetch(url, { mode: "cors" }).then(function (r) { if (!r.ok) throw new Error("http"); return r.blob(); })
        .then(function (b) { return loadImg(URL.createObjectURL(b), false); }).then(function (im) { return { im: im, aman: true }; })
        .catch(function () { return loadImg(url, false).then(function (im) { return { im: im, aman: false }; }); });
    });
  }
  function setPoster(url) {
    var tk = ++st.token; $("posterWarn").hidden = true; say("Memuat poster…");
    Array.prototype.forEach.call($("posters").children, function (b) { b.classList.toggle("on", b.dataset.u === url); });
    loadPoster(url).then(function (r) {
      if (tk !== st.token) return; st.img = r.im; st.aman = r.aman; warna(r.im); say("");
      if (!r.aman) { $("posterWarn").hidden = false; $("posterWarn").textContent = "Poster ini tidak mengizinkan diekspor dari browser (CORS). Pratinjau tampil, tetapi unduhan akan gagal. Unggah file posternya lewat tombol di atas."; }
      render();
    }, function () { if (tk !== st.token) return; st.img = null; say("Poster gagal dimuat. Coba poster lain atau unggah sendiri.", true); render(); });
  }
  function drawPosters() {
    $("posters").innerHTML = st.posters.map(function (u, i) { return '<button type="button" data-u="' + esc(u) + '" title="Poster ' + (i + 1) + '" style="background-image:url(\'' + esc(u).replace(/'/g, "%27") + '\')"></button>'; }).join("");
  }
  /* Warna dominan poster -> warna panel yang selaras (gelap). */
  function warna(im) {
    try {
      var c = document.createElement("canvas"); c.width = c.height = 24; var g = c.getContext("2d"); g.drawImage(im, 0, 0, 24, 24);
      var d = g.getImageData(0, 0, 24, 24).data, R = 0, G = 0, B = 0, Wt = 0, i;
      for (i = 0; i < d.length; i += 4) {
        var r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 2;
        var s = mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1)), w = s * (1 - Math.abs(2 * l - 1)) + 0.02;
        R += r * w; G += gg * w; B += b * w; Wt += w;
      }
      var r2 = R / Wt, g2 = G / Wt, b2 = B / Wt, mx2 = Math.max(r2, g2, b2), mn2 = Math.min(r2, g2, b2), h = 0, dl = mx2 - mn2;
      if (dl) { if (mx2 === r2) h = ((g2 - b2) / dl) % 6; else if (mx2 === g2) h = (b2 - r2) / dl + 2; else h = (r2 - g2) / dl + 4; h = Math.round(h * 60); if (h < 0) h += 360; }
      var sat = Math.min(0.5, dl / (1 - Math.abs(mx2 + mn2 - 1) + 0.001)); if (Wt < 1) sat = 0.06;
      st.autoBg = "hsl(" + h + "," + Math.round(sat * 100) + "%,13%)";
    } catch (e) { st.autoBg = "#0A3326"; }
  }

  /* ---------- gambar kanvas ---------- */
  function theme() {
    var t = $("tema").value;
    if (t === "putih") return { bg: "#FFFFFF", ink: "#0D1110", sub: "rgba(13,17,16,.82)", mute: "rgba(13,17,16,.62)", accent: "#E4501A", card: "rgba(13,17,16,.06)", line: "rgba(13,17,16,.16)" };
    var bg = t === "hitam" ? "#0D1110" : t === "hijau" ? "#0A3326" : st.autoBg;
    return { bg: bg, ink: "#FFFFFF", sub: "rgba(255,255,255,.88)", mute: "rgba(255,255,255,.7)", accent: "#FF6A33", card: "rgba(255,255,255,.08)", line: "rgba(255,255,255,.18)" };
  }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function wrap(g, text, maxW) {
    var out = [];
    String(text || "").split("\n").forEach(function (par) {
      var words = par.split(/ +/).filter(Boolean), cur = "";
      if (!words.length) { return; }
      words.forEach(function (w) { var t = cur ? cur + " " + w : w; if (!cur || g.measureText(t).width <= maxW) cur = t; else { out.push(cur); cur = w; } });
      if (cur) out.push(cur);
    });
    return out;
  }
  function clamp(g, lines, max, maxW) {
    if (lines.length <= max) return lines;
    lines = lines.slice(0, max); var l = lines[max - 1].replace(/[\s,.;:–-]+$/, "");
    while (l && g.measureText(l + "…").width > maxW) l = l.slice(0, -1).replace(/\s+$/, "");
    lines[max - 1] = l + "…"; return lines;
  }
  function cover(g, im, x, y, w, h) {
    var s = Math.max(w / im.width, h / im.height), sw = w / s, sh = h / s;
    g.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, x, y, w, h);
  }
  /* Latar buram tanpa ctx.filter (iOS Safari belum mendukung): kecilkan lalu perbesar dengan smoothing. */
  function blurFill(g, im, w, h) {
    var tw = 36, th = Math.max(8, Math.round(36 * h / w)), t = document.createElement("canvas"); t.width = tw; t.height = th;
    var tg = t.getContext("2d"); tg.imageSmoothingQuality = "high"; cover(tg, im, 0, 0, tw, th);
    var t2 = document.createElement("canvas"); t2.width = 120; t2.height = Math.round(120 * h / w); var g2 = t2.getContext("2d"); g2.imageSmoothingQuality = "high"; g2.drawImage(t, 0, 0, t2.width, t2.height);
    g.imageSmoothingQuality = "high"; g.drawImage(t2, 0, 0, w, h);
  }
  /* Kartu line-up: tiap nama utuh (tidak terpotong di tengah), pemisah • menempel di nama sebelumnya, dan tidak ada • di ujung baris. */
  function atomik(text) {
    return String(text || "").split("\n").map(function (line) {
      var parts = line.split(" • "), last = parts.length - 1;
      return parts.map(function (p, i) { return p.replace(/ /g, "\u00A0") + (i < last ? "\u00A0•" : ""); }).join(" ");
    }).join("\n");
  }
  function rapi(lines) { return lines.map(function (l) { return l.replace(/[\u00A0 ]•$/, "").replace(/\u00A0/g, " "); }); }
  function aktif() { return st.poin.filter(function (p) { return p.pilih && S.bersih(p.value); }); }

  function draw(g, f) {
    var W = f.w, H = f.h, M = 60, th = theme(), safe = f.safe;
    /* Ada kartu line-up lebar (banyak nama): panel info diberi ruang lebih, poster sedikit lebih pendek. */
    var PH = Math.round(H * (f.poster - (aktif().some(function (p) { return p.penuh; }) ? 0.06 : 0)));
    g.clearRect(0, 0, W, H); g.fillStyle = th.bg; g.fillRect(0, 0, W, H);

    /* --- poster di atas --- */
    g.save(); g.beginPath(); g.rect(0, 0, W, PH); g.clip();
    if (st.img) {
      if ($("fit").value === "penuh") cover(g, st.img, 0, 0, W, PH);
      else {
        blurFill(g, st.img, W, PH); g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(0, 0, W, PH);
        var sc = Math.min(W / st.img.width, PH / st.img.height), pw = st.img.width * sc, ph = st.img.height * sc;
        g.shadowColor = "rgba(0,0,0,.5)"; g.shadowBlur = 40; g.drawImage(st.img, (W - pw) / 2, (PH - ph) / 2, pw, ph); g.shadowBlur = 0;
      }
    } else {
      var gr = g.createLinearGradient(0, 0, W, PH); gr.addColorStop(0, "#1c2a25"); gr.addColorStop(1, "#0b1411"); g.fillStyle = gr; g.fillRect(0, 0, W, PH);
      g.fillStyle = "rgba(255,255,255,.55)"; g.font = "600 34px " + FB; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("Pilih event atau unggah poster", W / 2, PH / 2);
    }
    g.restore();
    g.fillStyle = th.accent; g.fillRect(0, PH, W, 6);

    /* --- panel bawah --- */
    var top = PH + 6, bottom = H - safe, FOOT = 84, avail = bottom - FOOT - top;
    var kick = S.bersih($("kick").value), head = S.bersih($("judul").value), tag = ($("tag").value || "").trim(), pts = aktif();
    g.textAlign = "left"; g.textBaseline = "alphabetic";

    function plan(s, tm) {
      var P = { s: s, parts: [], total: 0 }, y = 0, gap = [20 * s, 16 * s, 24 * s];
      P.pad = 30 * s; y += P.pad;
      if (kick) { g.font = "700 " + 24 * s + "px " + FB; if ("letterSpacing" in g) g.letterSpacing = "1.5px";
        P.kick = { w: g.measureText(kick).width + 44 * s + (("letterSpacing" in g) ? 0 : kick.length * 1.5 * s), h: 44 * s }; if ("letterSpacing" in g) g.letterSpacing = "0px"; y += P.kick.h + gap[0]; }
      if (head) {
        P.hs = 68 * s; g.font = "700 " + P.hs + "px " + FH; P.head = clamp(g, wrap(g, head, W - 2 * M), 2, W - 2 * M); P.hl = P.hs * 1.1; y += P.head.length * P.hl + gap[1];
      }
      if (tag && tm > 0) {
        P.ts = 30 * s; g.font = "500 " + P.ts + "px " + FB; P.tag = clamp(g, wrap(g, tag, W - 2 * M), tm, W - 2 * M); P.tl = P.ts * 1.38; y += P.tag.length * P.tl + gap[2];
      }
      if (pts.length) {
        var gp = 16 * s, pad = 16 * s, vs0 = 29 * s, rows = [], ord = pts.filter(function (p) { return !p.penuh; }).concat(pts.filter(function (p) { return p.penuh; })), i, r, FULL = W - 2 * M, HALF = (FULL - gp) / 2;
        /* baris: kartu biasa berpasangan; kartu "penuh" (banyak nama line-up) satu baris sendiri; sisa ganjil melebar */
        var kecil = ord.filter(function (p) { return !p.penuh; }), besar = ord.filter(function (p) { return p.penuh; });
        for (i = 0; i < kecil.length; i += 2) rows.push(kecil.slice(i, i + 2));
        besar.forEach(function (p) { rows.push([p]); });
        rows = rows.map(function (row) {
          var w2 = row.length === 1 ? FULL : HALF, mh = 0;
          row.forEach(function (p) {
            var vs = p.penuh ? vs0 * 0.86 : vs0, vl = vs * 1.22, mx = p.penuh ? (p.maks || 4) : 2, tx = w2 - 2 * pad - 10 * s;
            g.font = "700 " + vs + "px " + FB;
            var lines = clamp(g, wrap(g, p.penuh ? atomik(p.value) : p.value, tx), mx, tx); if (p.penuh) lines = rapi(lines);
            p._l = lines; p._vs = vs; p._vl = vl; mh = Math.max(mh, pad * 2 + 20 * s + 8 * s + lines.length * vl);
          });
          return { items: row, w: w2, h: mh };
        });
        P.rows = rows; P.pad2 = pad; P.gp = gp; P.rg = 14 * s;
        y += rows.reduce(function (a2, r2) { return a2 + r2.h; }, 0) + (rows.length - 1) * P.rg;
      }
      P.total = y + 18 * s; P.gap = gap; return P;
    }
    var P, s;
    /* Muat dulu dengan tagline 3 baris; bila panel penuh (mis. line-up panjang), kecilkan huruf, lalu kurangi baris tagline. */
    var tms = [3, 2, 1], ti, fit = false;
    for (ti = 0; ti < tms.length && !fit; ti++) for (s = 1; s >= 0.6; s -= 0.03) { P = plan(s, tms[ti]); if (P.total <= avail) { fit = true; break; } }
    var slack = Math.max(0, avail - P.total), yy = top + Math.min(slack * 0.35, 30), extra = slack > 0 ? Math.min(slack * 0.65 / 3, 22) : 0;
    yy += P.pad;
    if (P.kick) {
      g.fillStyle = th.accent; rr(g, M, yy, P.kick.w, P.kick.h, P.kick.h / 2); g.fill();
      g.fillStyle = "#fff"; g.font = "700 " + 24 * s + "px " + FB; g.textBaseline = "middle"; if ("letterSpacing" in g) g.letterSpacing = "1.5px";
      g.fillText(kick, M + 22 * s, yy + P.kick.h / 2 + 1); if ("letterSpacing" in g) g.letterSpacing = "0px"; g.textBaseline = "alphabetic";
      yy += P.kick.h + P.gap[0] + extra;
    }
    if (P.head) {
      g.fillStyle = th.ink; g.font = "700 " + P.hs + "px " + FH;
      P.head.forEach(function (l, i) { g.fillText(l, M, yy + P.hs * 0.88 + i * P.hl); });
      yy += P.head.length * P.hl + P.gap[1] + extra;
    }
    if (P.tag) {
      g.fillStyle = th.sub; g.font = "500 " + P.ts + "px " + FB;
      P.tag.forEach(function (l, i) { g.fillText(l, M, yy + P.ts * 0.95 + i * P.tl); });
      yy += P.tag.length * P.tl + P.gap[2] + extra;
    }
    if (P.rows) {
      P.rows.forEach(function (row) {
        var x = M;
        row.items.forEach(function (p) {
          g.fillStyle = th.card; rr(g, x, yy, row.w, row.h, 16 * s); g.fill();
          g.fillStyle = th.accent; rr(g, x, yy + 12 * s, 6 * s, row.h - 24 * s, 3 * s); g.fill();
          var tx = x + P.pad2 + 8 * s;
          g.fillStyle = th.accent; g.font = "700 " + 18 * s + "px " + FB; if ("letterSpacing" in g) g.letterSpacing = "1.5px";
          g.fillText(String(p.label || "").toUpperCase(), tx, yy + P.pad2 + 16 * s); if ("letterSpacing" in g) g.letterSpacing = "0px";
          g.fillStyle = th.ink; g.font = "700 " + p._vs + "px " + FB;
          p._l.forEach(function (l, i) { g.fillText(l, tx, yy + P.pad2 + 20 * s + 8 * s + p._vs * 0.92 + i * p._vl); });
          x += row.w + P.gp;
        });
        yy += row.h + P.rg;
      });
    }

    /* --- footer: kredit kiri & kanan paling bawah --- */
    var fy = bottom - FOOT;
    g.fillStyle = th.line; g.fillRect(M, fy, W - 2 * M, 2);
    var L = S.bersih($("fl").value), Rt = S.bersih($("fr").value), fs = 28, logoW = $("logo").checked && st.logo && L ? 46 : 0;
    function wd(t) { g.font = "700 " + fs + "px " + FB; return g.measureText(t).width; }
    while (fs > 16 && wd(L) + wd(Rt) + logoW + 40 > W - 2 * M) fs--;
    g.textBaseline = "middle"; var cy = fy + FOOT / 2 + 1;
    if (logoW) { g.save(); rr(g, M, cy - 18, 36, 36, 9); g.clip(); g.drawImage(st.logo, M, cy - 18, 36, 36); g.restore(); }
    g.font = "700 " + fs + "px " + FB; g.fillStyle = th.ink; g.textAlign = "left"; g.fillText(L, M + logoW, cy);
    g.fillStyle = th.mute; g.textAlign = "right"; g.fillText(Rt, W - M, cy);
    g.textAlign = "left"; g.textBaseline = "alphabetic";
    if (safe) { g.fillStyle = th.bg; g.fillRect(0, bottom, W, safe); }
  }

  var pending = false;
  function render() {
    if (pending) return; pending = true;
    requestAnimationFrame(function () {
      pending = false; var f = FORMAT[$("fmt").value] || FORMAT.feed, c = $("cv");
      if (c.width !== f.w || c.height !== f.h) { c.width = f.w; c.height = f.h; }
      draw(c.getContext("2d"), f); $("pvInfo").textContent = f.w + "×" + f.h + " px. Ketuk gambar untuk memperbesar.";
    });
  }

  /* ---------- daftar event (Supabase) ---------- */
  function fd(iso) { return iso ? S.rentang(iso, null, false) : ""; }
  function filtered() {
    var q = ($("q").value || "").toLowerCase().trim(), mode = $("mode").value, t = st.today;
    var l = st.events.filter(function (e) {
      if (mode === "draft" && e.status !== "draft") return false;
      if (mode === "depan" && (e.end_date || e.event_date) < t) return false;
      if (q && ((e.title || "") + " " + (e.venue || "") + " " + ((e.cities && e.cities.name) || "")).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    l.sort(function (a, b) { return mode === "depan" ? (a.event_date < b.event_date ? -1 : 1) : (a.event_date < b.event_date ? 1 : -1); });
    return l.slice(0, 60);
  }
  function drawList() {
    var l = filtered();
    $("evList").innerHTML = l.map(function (e) {
      return '<button type="button" class="ev' + (st.ev && st.ev.id === e.id ? " on" : "") + '" data-id="' + esc(e.id) + '"><span class="th" style="background-image:url(\'' + esc(e.poster_url || "").replace(/'/g, "%27") + '\')"></span><span><b>' + esc(e.title) + "</b><span>" + esc(fd(e.event_date)) + " · " + esc((e.cities && e.cities.name) || "-") + (e.status === "draft" ? " · draft" : "") + "</span></span></button>";
    }).join("") || '<p class="meta">Tidak ada event yang cocok.</p>';
  }
  function muat() {
    if (!sbc) { $("evSt").textContent = "Supabase belum terhubung (cek js/config.js). Pakai \"Mulai manual\"."; return; }
    sbc.auth.getSession().then(function (r) {
      if (!(r && r.data && r.data.session)) { $("evSt").innerHTML = 'Belum masuk. <a href="./">Masuk di panel admin</a> lalu buka halaman ini lagi, atau pakai "Mulai manual".'; return null; }
      return sbc.from("events").select("*,cities(name)").order("event_date", { ascending: false }).limit(500).then(function (r2) {
        if (r2.error) { $("evSt").textContent = "Gagal memuat event: " + (window.friendlyErr ? friendlyErr(r2.error) : r2.error.message); return; }
        st.events = r2.data || []; $("evSt").textContent = st.events.length + " event dimuat dari Supabase. Pilih satu."; drawList();
      });
    }).catch(function (e) { $("evSt").textContent = "Gagal terhubung: " + (e && e.message || e); });
  }

  /* ---------- isi form dari event ---------- */
  function drawTagChips(idx) {
    $("tagChips").innerHTML = st.taglines.map(function (t, i) { return '<button type="button" class="chip' + (i === idx ? " on" : "") + '" data-i="' + i + '">' + esc(t.gaya) + "</button>"; }).join("") + '<button type="button" class="chip" data-i="-1">Kosongkan</button>';
  }
  function drawPoin() {
    $("poin").innerHTML = st.poin.map(function (p, i) {
      return '<div class="pt' + (p.pilih ? "" : " off") + '" data-i="' + i + '"><div class="h"><input type="checkbox" data-f="pilih"' + (p.pilih ? " checked" : "") + ' aria-label="Tampilkan"><input type="text" data-f="label" value="' + esc(p.label) + '" maxlength="24" aria-label="Label"><span class="sk' + (p.skor >= 80 ? " hi" : "") + '">' + (p.custom ? "manual" : "skor " + p.skor) + '</span></div>' + (p.penuh ? '<textarea class="v" data-f="value" rows="3" maxlength="600" aria-label="Isi">' + esc(p.value) + "</textarea>" : '<input type="text" class="v" data-f="value" value="' + esc(p.value) + '" maxlength="160" aria-label="Isi">') + '' + (p.alasan ? '<p class="al">' + esc(p.alasan) + "</p>" : "") + "</div>";
    }).join("") || '<p class="meta">Belum ada poin. Pilih event atau tambah poin sendiri.</p>';
  }
  function isi(e) {
    st.ev = e; st.kota = (e.cities && e.cities.name) || "";
    var r = S.susun(e, { today: st.today, kota: st.kota }, +$("maks").value);
    $("kick").value = r.penanda.teks; $("judul").value = r.judul; st.taglines = r.tagline; $("tag").value = r.tagline[0] ? r.tagline[0].teks : "";
    drawTagChips(0); st.poin = r.poin; drawPoin(); $("cap").value = r.caption;
    var ps = [e.poster_url].concat(Array.isArray(e.extra_posters) ? e.extra_posters : []).filter(function (u) { return typeof u === "string" && /^https?:/.test(u); });
    st.posters = ps; drawPosters(); drawList();
    if (ps.length) setPoster(ps[0]); else { st.img = null; say("Event ini belum punya poster. Unggah posternya di langkah 2.", true); render(); }
  }
  function manual() {
    st.ev = null; st.kota = ""; st.taglines = []; st.poin = []; st.posters = []; st.img = null; drawPosters();
    ["kick", "judul", "tag", "cap"].forEach(function (k) { $(k).value = ""; }); drawTagChips(-1); drawPoin(); drawList(); render(); say("Mode manual: isi sendiri judul, tagline, dan poin.");
  }
  function recap() { if (st.ev) $("cap").value = S.caption(st.ev, { today: st.today, kota: st.kota }, $("tag").value); }

  /* ---------- ekspor ---------- */
  function nama() {
    var b = S.bersih($("judul").value).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "event";
    return "gowithdme-" + b + "-" + $("fmt").value + "." + $("ext").value;
  }
  function blob(cb) {
    render();
    requestAnimationFrame(function () { requestAnimationFrame(function () {
      try { $("cv").toBlob(function (b) { if (!b) say("Gagal membuat file gambar.", true); else cb(b); }, $("ext").value === "jpg" ? "image/jpeg" : "image/png", 0.93); }
      catch (e) { say("Gambar tidak bisa diekspor karena poster dari sumber lain (CORS). Unggah file posternya sendiri.", true); }
    }); });
  }
  function unduh() {
    blob(function (b) { var a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = nama(); document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000); say("Gambar diunduh: " + a.download); });
  }
  function bagikan() {
    blob(function (b) {
      var f = new File([b], nama(), { type: b.type });
      if (navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f], title: S.bersih($("judul").value) }).catch(function () {});
      else { say("Perangkat ini belum mendukung Bagikan, gambar diunduh saja."); unduh(); }
    });
  }

  /* Pilih ulang poin otomatis (poin buatan sendiri tidak disentuh). */
  function rePilih() { S.pilih(st.poin.filter(function (p) { return !p.custom; }), +$("maks").value); drawPoin(); render(); }

  /* ---------- pasang peristiwa ---------- */
  function init() {
    loadPref();
    ["kick", "judul", "tag", "fl", "fr"].forEach(function (k) { $(k).addEventListener("input", function () { render(); if (k === "tag") recap(); savePref(); }); });
    ["fmt", "tema", "fit", "logo", "ext", "maks"].forEach(function (k) { $(k).addEventListener("change", function () { savePref(); if (k === "maks") { rePilih(); return; } render(); }); });
    $("q").addEventListener("input", drawList); $("mode").addEventListener("change", drawList);
    $("evList").addEventListener("click", function (e) { var b = e.target.closest(".ev"); if (!b) return; var ev = st.events.filter(function (x) { return String(x.id) === b.dataset.id; })[0]; if (ev) isi(ev); });
    $("manual").addEventListener("click", manual);
    $("posters").addEventListener("click", function (e) { var b = e.target.closest("button[data-u]"); if (b) setPoster(b.dataset.u); });
    $("up").addEventListener("change", function () { var f = this.files && this.files[0]; if (!f) return; var u = URL.createObjectURL(f); st.posters.unshift(u); drawPosters(); setPoster(u); this.value = ""; });
    $("tagChips").addEventListener("click", function (e) { var b = e.target.closest(".chip"); if (!b) return; var i = +b.dataset.i; $("tag").value = i < 0 ? "" : st.taglines[i].teks; drawTagChips(i); render(); recap(); });
    $("auto").addEventListener("click", rePilih);
    $("addPt").addEventListener("click", function () { st.poin.push({ key: "x" + Date.now(), label: "Info", value: "", skor: 0, alasan: "", pilih: true, custom: true }); drawPoin(); render(); });
    $("poin").addEventListener("input", function (e) {
      var box = e.target.closest(".pt"), f = e.target.dataset.f; if (!box || !f) return; var p = st.poin[+box.dataset.i]; if (!p) return;
      if (f === "pilih") { p.pilih = e.target.checked; box.classList.toggle("off", !p.pilih); } else p[f] = e.target.value; render();
    });
    $("swap").addEventListener("click", function () { var a = $("fl").value; $("fl").value = $("fr").value; $("fr").value = a; savePref(); render(); });
    $("copyCap").addEventListener("click", function () { var t = $("cap").value; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { say("Caption disalin."); }, function () { $("cap").select(); say("Salin manual: teks sudah terpilih."); }); });
    $("dl").addEventListener("click", unduh); $("share").addEventListener("click", bagikan);
    $("cv").addEventListener("click", function () { $("pv").classList.toggle("big"); });
    loadImg("assets/icon-192.png", false).then(function (im) { st.logo = im; render(); }, function () {});
    drawTagChips(-1); drawPoin(); render(); muat();
    /* Gambar ulang setelah font web siap, supaya ukuran teks akurat. */
    if (document.fonts && document.fonts.load) {
      Promise.race([Promise.all(["700 40px 'Bricolage Grotesque'", "700 24px 'Plus Jakarta Sans'", "500 24px 'Plus Jakarta Sans'"].map(function (f) { return document.fonts.load(f); })), new Promise(function (r) { setTimeout(r, 3000); })]).then(render, render);
    }
  }
  init();
  window.SOSMED_UI = { isi: isi, st: st, render: render, setPoster: setPoster }; /* untuk uji otomatis */
})();
