/* Pustaka gambar bersama Generator Sosmed (hanya browser: memakai <canvas>). Dipakai oleh js/sosmed-templates.js.
   Aturan penting yang sengaja dijaga:
   - Tanpa ctx.filter (iOS Safari belum mendukung): latar buram = kecilkan lalu perbesar.
   - wrap() memecah hanya di spasi BIASA; NBSP (\u00A0) dipakai agar satu nama artis tidak terputus di tengah.
   - Teks berita memakai penanda **tebal**; bagian tebal digambar lebih tegas supaya mudah dipindai. */
(function (root) {
  "use strict";
  var FH = "'Bricolage Grotesque','Plus Jakarta Sans',system-ui,sans-serif", FB = "'Plus Jakarta Sans',system-ui,sans-serif";
  var SD = { FH: FH, FB: FB };

  SD.rr = function (g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  SD.ls = function (g, px) { if ("letterSpacing" in g) g.letterSpacing = px + "px"; };
  SD.lsOk = function (g) { return "letterSpacing" in g; };

  /* ---------- tema warna ---------- */
  SD.TEMA = {
    hijau: { bg: "#0A3326", ink: "#FFFFFF", sub: "rgba(255,255,255,.86)", mute: "rgba(255,255,255,.7)", accent: "#FF6A33", onAccent: "#FFFFFF", line: "rgba(255,255,255,.18)", gelap: true },
    hitam: { bg: "#0D1110", ink: "#FFFFFF", sub: "rgba(255,255,255,.86)", mute: "rgba(255,255,255,.7)", accent: "#FF6A33", onAccent: "#FFFFFF", line: "rgba(255,255,255,.18)", gelap: true },
    putih: { bg: "#FFFFFF", ink: "#0D1110", sub: "rgba(13,17,16,.82)", mute: "rgba(13,17,16,.62)", accent: "#E4501A", onAccent: "#FFFFFF", line: "rgba(13,17,16,.16)", gelap: false },
    krem: { bg: "#F4F0E6", ink: "#10261F", sub: "rgba(16,38,31,.84)", mute: "rgba(16,38,31,.62)", accent: "#E4501A", onAccent: "#FFFFFF", line: "rgba(16,38,31,.28)", gelap: false }
  };
  SD.tema = function (nama, autoBg) {
    if (nama === "auto") { var t = {}, d = SD.TEMA.hijau, k; for (k in d) t[k] = d[k]; t.bg = autoBg || d.bg; return t; }
    return SD.TEMA[nama] || SD.TEMA.hijau;
  };

  /* ---------- teks ---------- */
  SD.wrap = function (g, text, maxW) {
    var out = [];
    String(text || "").split("\n").forEach(function (par) {
      var words = par.split(/ +/).filter(Boolean), cur = "";
      words.forEach(function (w) { var t = cur ? cur + " " + w : w; if (!cur || g.measureText(t).width <= maxW) cur = t; else { out.push(cur); cur = w; } });
      if (cur) out.push(cur);
    });
    return out;
  };
  SD.clamp = function (g, lines, max, maxW) {
    if (lines.length <= max) return lines;
    lines = lines.slice(0, max); var l = lines[max - 1].replace(/[\s,.;:–-]+$/, "");
    while (l && g.measureText(l + "…").width > maxW) l = l.slice(0, -1).replace(/\s+$/, "");
    lines[max - 1] = l + "…"; return lines;
  };
  /* Nama artis utuh: spasi dalam nama diganti NBSP, bullet menempel di nama sebelumnya. */
  SD.atomik = function (text) {
    return String(text || "").split("\n").map(function (line) {
      var parts = line.split(" • "), last = parts.length - 1;
      return parts.map(function (p, i) { return p.replace(/ /g, "\u00A0") + (i < last ? "\u00A0•" : ""); }).join(" ");
    }).join("\n");
  };
  SD.rapi = function (lines) { return lines.map(function (l) { return l.replace(/[\u00A0 ]•$/, "").replace(/\u00A0/g, " "); }); };

  /* Teks berita dengan **tebal**: parse -> pecah baris per kata -> gambar. */
  SD.parseRuns = function (text) {
    var out = [], tebal = false;
    String(text || "").replace(/\n+/g, " ").split("**").forEach(function (seg, i) { if (i > 0) tebal = !tebal; if (seg) out.push({ t: seg, b: tebal }); });
    return out;
  };
  SD.fontRun = function (px, b) { return (b ? 800 : 500) + " " + px + "px " + FB; };
  /* Kata utuh = deretan potongan tanpa spasi di antaranya (mis. "2026" tebal + "," biasa) sehingga tanda baca tidak pernah terpisah dari kata. */
  SD.wrapRuns = function (g, runs, maxW, px) {
    var words = [], curw = null, lines = [], cur = [], w = 0, sp;
    g.font = SD.fontRun(px, false); sp = g.measureText(" ").width;
    runs.forEach(function (r) {
      r.t.split(/(\s+)/).forEach(function (p) {
        if (!p) return;
        if (/^\s+$/.test(p)) { curw = null; return; }
        g.font = SD.fontRun(px, r.b); var tk = { t: p, b: r.b, w: g.measureText(p).width };
        if (!curw) { curw = { parts: [], w: 0 }; words.push(curw); }
        curw.parts.push(tk); curw.w += tk.w;
      });
    });
    words.forEach(function (wd) {
      var need = (cur.length ? sp : 0) + wd.w;
      if (cur.length && w + need > maxW) { lines.push(cur); cur = []; w = 0; need = wd.w; }
      if (cur.length) cur.push({ sp: true, w: sp });
      wd.parts.forEach(function (t) { cur.push(t); }); w += need;
    });
    if (cur.length) lines.push(cur);
    return lines;
  };
  SD.clampRuns = function (g, lines, max, maxW, px) {
    if (lines.length <= max) return lines;
    var ln = lines.slice(0, max), last = ln[max - 1].slice(), el;
    g.font = SD.fontRun(px, false); el = g.measureText("…").width;
    var tot = function () { return last.reduce(function (a, c) { return a + c.w; }, 0); };
    while (last.length && tot() + el > maxW) last.pop();
    while (last.length && last[last.length - 1].sp) last.pop();
    last.push({ t: "…", b: false, w: el }); ln[max - 1] = last; return ln;
  };
  SD.drawRuns = function (g, lines, x, y, lh, px, th, rata, lebar) {
    g.textBaseline = "alphabetic";
    lines.forEach(function (ln, i) {
      var total = ln.reduce(function (a, c) { return a + c.w; }, 0), cx = rata === "tengah" ? x + (lebar - total) / 2 : x, by = y + px * 0.95 + i * lh;
      ln.forEach(function (k) {
        if (!k.sp) { g.font = SD.fontRun(px, k.b); g.fillStyle = k.b ? th.ink : th.sub; g.textAlign = "left"; g.fillText(k.t, cx, by); }
        cx += k.w;
      });
    });
  };

  /* Pil kecil (penanda) -> mengembalikan {w,h,draw}. */
  SD.pil = function (g, teks, px, th, opsi) {
    opsi = opsi || {}; g.font = "700 " + px + "px " + FB; SD.ls(g, 1.5);
    var w = g.measureText(teks).width + px * 1.7 + (SD.lsOk(g) ? 0 : teks.length * 1.5), h = px * 1.8; SD.ls(g, 0);
    return { w: w, h: h, draw: function (x, y) {
      g.fillStyle = opsi.bg || th.accent; SD.rr(g, x, y, w, h, h / 2); g.fill();
      g.fillStyle = opsi.fg || th.onAccent; g.font = "700 " + px + "px " + FB; g.textBaseline = "middle"; g.textAlign = "left"; SD.ls(g, 1.5);
      g.fillText(teks, x + px * 0.85, y + h / 2 + 1); SD.ls(g, 0); g.textBaseline = "alphabetic";
    } };
  };

  /* Line-up bertingkat: tiap baris teks = satu tingkat (baris 1 terbesar). o: {ukuran:[px,px,px], rata, maks:[..], caps:[..]} */
  SD.tingkat = function (g, value, w, o) {
    var tiers = String(value || "").split("\n").filter(Boolean), sz = o.ukuran, lh = o.lh || 1.2, jarak = o.jarak || 10, rata = o.rata || "kiri";
    var caps = o.caps || [true, false, false], maks = o.maks || [3, 3, 4], berat = [800, 700, 600], blok = [], h = 0;
    tiers.forEach(function (t, i) {
      var k = Math.min(i, 2), px = sz[k]; g.font = berat[k] + " " + px + "px " + (k === 0 ? FH : FB);
      var lines = SD.rapi(SD.clamp(g, SD.wrap(g, SD.atomik(caps[k] ? t.toUpperCase() : t), w), maks[k], w));
      blok.push({ lines: lines, px: px, k: k }); h += lines.length * px * lh + (i ? jarak : 0);
    });
    return { h: h, draw: function (x, y, th) {
      var yy = y; g.textBaseline = "alphabetic";
      blok.forEach(function (b, i) {
        if (i) yy += jarak; g.font = berat[b.k] + " " + b.px + "px " + (b.k === 0 ? FH : FB);
        g.fillStyle = b.k === 0 ? th.ink : b.k === 1 ? th.sub : th.mute; g.textAlign = rata === "tengah" ? "center" : "left";
        b.lines.forEach(function (l, j) { g.fillText(l, rata === "tengah" ? x + w / 2 : x, yy + b.px * 0.88 + j * b.px * lh); });
        yy += b.lines.length * b.px * lh;
      });
      g.textAlign = "left";
    } };
  };

  /* ---------- gambar ---------- */
  SD.cover = function (g, im, x, y, w, h) {
    var s = Math.max(w / im.width, h / im.height), sw = w / s, sh = h / s;
    g.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, x, y, w, h);
  };
  SD.blurFill = function (g, im, x, y, w, h) {
    var tw = 36, th = Math.max(8, Math.round(36 * h / w)), t = document.createElement("canvas"); t.width = tw; t.height = th;
    var tg = t.getContext("2d"); tg.imageSmoothingQuality = "high"; SD.cover(tg, im, 0, 0, tw, th);
    var t2 = document.createElement("canvas"); t2.width = 120; t2.height = Math.max(8, Math.round(120 * h / w)); var g2 = t2.getContext("2d"); g2.imageSmoothingQuality = "high"; g2.drawImage(t, 0, 0, t2.width, t2.height);
    g.imageSmoothingQuality = "high"; g.drawImage(t2, x, y, w, h);
  };
  /* Poster ke dalam kotak. fit "utuh" = seluruh poster terlihat di atas latar buram; "penuh" = mengisi kotak (dipotong). */
  SD.poster = function (g, img, fit, x, y, w, h, o) {
    o = o || {}; g.save();
    if (o.radius) { SD.rr(g, x, y, w, h, o.radius); g.clip(); } else { g.beginPath(); g.rect(x, y, w, h); g.clip(); }
    if (img) {
      if (fit === "penuh") SD.cover(g, img, x, y, w, h);
      else {
        SD.blurFill(g, img, x, y, w, h); g.fillStyle = "rgba(0,0,0,.32)"; g.fillRect(x, y, w, h);
        var sc = Math.min(w / img.width, h / img.height), pw = img.width * sc, ph = img.height * sc;
        g.shadowColor = "rgba(0,0,0,.5)"; g.shadowBlur = 40; g.drawImage(img, x + (w - pw) / 2, y + (h - ph) / 2, pw, ph); g.shadowBlur = 0;
      }
    } else {
      var gr = g.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, "#1c2a25"); gr.addColorStop(1, "#0b1411"); g.fillStyle = gr; g.fillRect(x, y, w, h);
      g.fillStyle = "rgba(255,255,255,.55)"; g.font = "600 " + Math.max(18, Math.round(w / 30)) + "px " + FB; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("Pilih event atau unggah poster", x + w / 2, y + h / 2); g.textAlign = "left"; g.textBaseline = "alphabetic";
    }
    g.restore();
  };
  /* Gradien warna latar dari transparan (y0) ke pekat (y1) sampai dasar kanvas. Memakai topeng agar warna CSS apa pun (hsl, hex) bisa dipakai. */
  SD.gradienBawah = function (g, warna, W, H, y0, y1, aMaks) {
    var c = document.createElement("canvas"); c.width = W; c.height = H; var k = c.getContext("2d");
    k.fillStyle = warna; k.fillRect(0, 0, W, H); k.globalCompositeOperation = "destination-in";
    var gr = k.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0," + (aMaks == null ? 0.95 : aMaks) + ")");
    k.fillStyle = gr; k.fillRect(0, y0, W, H - y0); g.drawImage(c, 0, 0);
  };

  /* Footer: garis tipis + kredit kiri (opsional logo) dan kanan. h = tinggi area footer. */
  SD.footer = function (g, m, th, x, y, w, h, fsMax) {
    g.fillStyle = th.line; g.fillRect(x, y, w, 2);
    var L = m.fl, R = m.fr, fs = fsMax || 28, logo = m.logoOn && m.logo && L ? Math.round(fs * 1.28) : 0, ls = logo ? logo + 10 : 0;
    function wd(t) { g.font = "700 " + fs + "px " + FB; return g.measureText(t).width; }
    while (fs > 14 && wd(L) + wd(R) + ls + 40 > w) fs--;
    if (logo) logo = Math.round(fs * 1.28);
    g.textBaseline = "middle"; var cy = y + h / 2 + 1;
    if (logo) { g.save(); SD.rr(g, x, cy - logo / 2, logo, logo, logo / 4); g.clip(); g.drawImage(m.logo, x, cy - logo / 2, logo, logo); g.restore(); }
    g.font = "700 " + fs + "px " + FB; g.fillStyle = th.ink; g.textAlign = "left"; g.fillText(L, x + ls, cy);
    g.fillStyle = th.mute; g.textAlign = "right"; g.fillText(R, x + w, cy);
    g.textAlign = "left"; g.textBaseline = "alphabetic";
  };

  root.SOSMED_DRAW = SD;
})(typeof self !== "undefined" ? self : this);
