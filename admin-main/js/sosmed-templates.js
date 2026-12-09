/* Desain Generator Sosmed. Setiap desain = fungsi render(g, f, m, z):
     g = konteks kanvas, f = {w,h} ukuran, z = zona aman {atas,bawah,kiri,kanan} (px, 0 bila dimatikan),
     m = model: {img, fit, kick, head, tag, lineup, lineupOn, fl, fr, logo, logoOn, th}.
   Isi gambar sengaja hanya INFORMASI BERITA: penanda kecil, judul, satu paragraf berita (tanggal, jam, lokasi, tiket ada di dalam kalimat,
   bagian penting ditebalkan), serta blok line-up bertingkat bila diaktifkan. Tidak ada kartu/baris lokasi terpisah.
   Menambah desain baru: tulis fungsi render lalu daftarkan di SOSMED_TPL.daftar (id unik). Pakai pembantu di SOSMED_DRAW. */
(function (root) {
  "use strict";
  var SD = root.SOSMED_DRAW, FH = SD.FH, FB = SD.FB;

  /* ---- bagian teks yang dipakai semua desain ---- */
  function bagJudul(g, m, w, s, o) {
    var pil = m.kick ? SD.pil(g, m.kick, o.pil * s, m.th) : null, px = o.judul * s, lh = px * 1.08, lines = [], tengah = o.rata === "tengah";
    if (m.head) { g.font = "700 " + px + "px " + FH; lines = SD.clamp(g, SD.wrap(g, o.caps ? m.head.toUpperCase() : m.head, w), o.judulMaks, w); }
    var gap = pil && lines.length ? 22 * s : 0, h = (pil ? pil.h : 0) + gap + lines.length * lh;
    return { h: h, draw: function (x, y) {
      var yy = y; if (pil) { pil.draw(tengah ? x + (w - pil.w) / 2 : x, yy); yy += pil.h + gap; }
      g.fillStyle = m.th.ink; g.font = "700 " + px + "px " + FH; g.textAlign = tengah ? "center" : "left"; g.textBaseline = "alphabetic";
      lines.forEach(function (l, i) { g.fillText(l, tengah ? x + w / 2 : x, yy + px * 0.88 + i * lh); }); g.textAlign = "left";
    } };
  }
  function bagIsi(g, m, w, s, o) {
    var runs = SD.parseRuns(m.tag), px = o.isi * s, lh = px * 1.42, lines = [], tengah = o.rata === "tengah";
    if (runs.length) lines = SD.clampRuns(g, SD.wrapRuns(g, runs, w, px), o.isiMaks, w, px);
    var lu = m.lineupOn && m.lineup ? SD.tingkat(g, m.lineup, w, { ukuran: [o.lu * s, o.lu * s * 0.74, o.lu * s * 0.56], rata: o.rata, maks: [3, 3, 4] }) : null;
    var labH = 34 * s, gap = lu && lines.length ? 30 * s : 0, h = lines.length * lh + gap + (lu ? labH + lu.h : 0);
    return { h: h, draw: function (x, y) {
      SD.drawRuns(g, lines, x, y, lh, px, m.th, o.rata, w); var yy = y + lines.length * lh + gap;
      if (lu) {
        var lp = 20 * s; g.font = "800 " + lp + "px " + FB; SD.ls(g, 3); g.fillStyle = m.th.accent; g.textBaseline = "middle"; g.textAlign = tengah ? "center" : "left";
        var tw = g.measureText("LINE-UP").width; g.fillText("LINE-UP", tengah ? x + w / 2 : x, yy + labH / 2 - 4 * s); SD.ls(g, 0);
        if (!tengah) { g.fillStyle = m.th.line; g.fillRect(x + tw + 16 * s, yy + labH / 2 - 5 * s, w - tw - 16 * s, 2); }
        g.textBaseline = "alphabetic"; g.textAlign = "left"; lu.draw(x, yy + labH, m.th);
      }
    } };
  }
  function blok(g, m, w, s, o) {
    var J = bagJudul(g, m, w, s, o), I = bagIsi(g, m, w, s, o), pad = 30 * s, gap = (m.head || m.kick) && (m.tag || (m.lineupOn && m.lineup)) ? 22 * s : 0;
    return { J: J, I: I, pad: pad, gap: gap, total: pad + J.h + gap + I.h + 12 * s,
      draw: function (x, y) { J.draw(x, y + pad); I.draw(x, y + pad + J.h + gap); } };
  }
  function sisi(f, z) { var ML = Math.max(60, z.kiri), MR = Math.max(60, z.kanan); return { ML: ML, MR: MR, cw: f.w - ML - MR }; }
  function bg(g, f, th) { g.fillStyle = th.bg; g.fillRect(0, 0, f.w, f.h); }

  /* ---- 1) BERITA: poster di atas, berita di bawah ---- */
  function opsiBerita(f) { var tall = f.h / f.w > 1.6; return { pil: 22, judul: tall ? 70 : 66, judulMaks: 3, isi: tall ? 39 : 35, isiMaks: tall ? 11 : 8, lu: tall ? 52 : 46, caps: false, rata: "kiri" }; }
  function berita(g, f, m, z) {
    if (f.w > f.h) return lanskap(g, f, m, z);
    var th = m.th, W = f.w, H = f.h, S = sisi(f, z), bottom = H - z.bawah, FOOT = 84, tall = H / W > 1.6, o = opsiBerita(f), best = null, i, s, pf, PH, T, rasio;
    bg(g, f, th);
    rasio = tall ? [0.66, 0.62, 0.58, 0.54, 0.5, 0.46, 0.42] : H > W ? [0.62, 0.57, 0.52, 0.47, 0.42, 0.38] : [0.56, 0.5, 0.45, 0.4, 0.35];
    /* Poster adalah pahlawan: utamakan poster besar; kecilkan huruf sedikit (sampai 84%) sebelum memendekkan poster. */
    for (i = 0; i < rasio.length && !best; i++) {
      PH = Math.round(H * rasio[i]);
      for (s = 1; s >= 0.84; s -= 0.04) { T = blok(g, m, S.cw, s, o); if (T.total <= bottom - FOOT - (PH + 6)) { best = { PH: PH, T: T, s: s }; break; } }
    }
    if (!best) { PH = Math.round(H * rasio[rasio.length - 1]); for (s = 0.8; s >= 0.5; s -= 0.03) { T = blok(g, m, S.cw, s, o); if (T.total <= bottom - FOOT - (PH + 6)) break; } best = { PH: PH, T: T, s: s }; }
    SD.poster(g, m.img, m.fit, 0, 0, W, best.PH); g.fillStyle = th.accent; g.fillRect(0, best.PH, W, 6);
    var slack = Math.max(0, bottom - FOOT - (best.PH + 6) - best.T.total);
    best.T.draw(S.ML, best.PH + 6 + Math.min(slack * 0.4, 36));
    SD.footer(g, m, th, S.ML, bottom - FOOT, S.cw, FOOT);
  }

  /* ---- 2) POSTER PENUH: poster memenuhi layar, berita di atas gradien ---- */
  function penuh(g, f, m, z) {
    if (f.w > f.h) return lanskap(g, f, m, z);
    var th = m.th, W = f.w, H = f.h, S = sisi(f, z), bottom = H - z.bawah, FOOT = 84, tall = H / W > 1.6, s, T;
    var o = { pil: 22, judul: tall ? 82 : 76, judulMaks: 3, isi: tall ? 38 : 34, isiMaks: tall ? 9 : 7, lu: tall ? 50 : 44, caps: true, rata: "kiri" };
    bg(g, f, th); SD.poster(g, m.img, "penuh", 0, 0, W, H); /* desain ini selalu memenuhi layar */
    var avail = bottom - FOOT - 20 - Math.round(H * 0.26);
    for (s = 1; s >= 0.6; s -= 0.04) { T = blok(g, m, S.cw, s, o); if (T.total <= avail) break; }
    var yTop = bottom - FOOT - 20 - T.total;
    SD.gradienBawah(g, th.bg, W, H, Math.max(0, yTop - H * 0.2), yTop + H * 0.07, 1);
    T.draw(S.ML, yTop); SD.footer(g, m, th, S.ML, bottom - FOOT, S.cw, FOOT);
  }

  /* ---- 3) KORAN: kertas krem, judul di tengah, poster berbingkai ---- */
  function koran(g, f, m0, z) {
    if (f.w > f.h) return lanskap(g, f, m0, z);
    var m = {}, k; for (k in m0) m[k] = m0[k]; m.th = SD.TEMA.krem;
    var th = m.th, W = f.w, H = f.h, S = sisi(f, z), bottom = H - z.bawah, FOOT = 84, tall = H / W > 1.6, s, J, I, PH, top = Math.max(z.atas, 0) + 40;
    var o = { pil: 20, judul: tall ? 64 : 60, judulMaks: 3, isi: tall ? 36 : 33, isiMaks: tall ? 9 : 6, lu: tall ? 46 : 40, caps: true, rata: "tengah" };
    bg(g, f, th);
    for (s = 1; s >= 0.64; s -= 0.04) {
      J = bagJudul(g, m, S.cw, s, o); I = bagIsi(g, m, S.cw, s, o);
      PH = bottom - FOOT - top - 118 * s - J.h - I.h - 3 * 26 * s - 10; if (PH >= H * 0.3) break;
    }
    PH = Math.max(PH, H * 0.22);
    /* kepala koran */
    var y = top, fsz = 40 * s; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.fillStyle = th.ink; g.font = "700 " + fsz + "px " + FH; SD.ls(g, 1);
    g.fillText("GoWithDME", W / 2, y + fsz * 0.85); SD.ls(g, 0);
    g.font = "800 " + 18 * s + "px " + FB; SD.ls(g, 4); g.fillStyle = th.accent; g.fillText("KABAR EVENT", W / 2, y + fsz * 0.85 + 34 * s); SD.ls(g, 0);
    var ry = y + fsz * 0.85 + 54 * s; g.fillStyle = th.ink; g.fillRect(S.ML, ry, S.cw, 3 * s); g.fillRect(S.ML, ry + 8 * s, S.cw, 1.5);
    y = ry + 26 * s; g.textAlign = "left";
    J.draw(S.ML, y); y += J.h + 26 * s;
    /* poster berbingkai */
    var bx = S.ML, bw = S.cw; g.fillStyle = th.ink; g.fillRect(bx - 4, y - 4, bw + 8, PH + 8); SD.poster(g, m.img, m.fit, bx, y, bw, PH); y += PH + 26 * s;
    I.draw(S.ML, y);
    SD.footer(g, m, th, S.ML, bottom - FOOT, S.cw, FOOT);
  }

  /* ---- Lanskap 1.91:1 (mis. tautan Facebook 1200x630): poster kiri, berita kanan ---- */
  function lanskap(g, f, m0, z) {
    var m = m0, W = f.w, H = f.h, th = m.th, pw = Math.round(W * 0.4), x = pw + 40, cw = W - x - 44, FOOT = 62, s, T;
    var o = { pil: 16, judul: 42, judulMaks: 3, isi: 23, isiMaks: 7, lu: 30, caps: false, rata: "kiri" };
    bg(g, f, th); SD.poster(g, m.img, m.fit, 0, 0, pw, H); g.fillStyle = th.accent; g.fillRect(pw, 0, 5, H);
    var avail = H - 30 - FOOT - 8;
    for (s = 1; s >= 0.5; s -= 0.04) { T = blok(g, m, cw, s, o); if (T.total - T.pad <= avail) break; }
    T.draw(x, 14 + (avail - (T.total - T.pad)) * 0.15); SD.footer(g, m, th, x, H - FOOT - 6, cw, FOOT, 22);
  }

  root.SOSMED_TPL = {
    daftar: [
      { id: "berita", nama: "Berita", ket: "Poster di atas, berita di bawah", render: berita },
      { id: "penuh", nama: "Poster Penuh", ket: "Poster layar penuh, berita di atas gradien", render: penuh },
      { id: "koran", nama: "Koran", ket: "Kertas krem, judul di tengah", render: koran, temaTetap: "krem" }
    ],
    cari: function (id) { var d = this.daftar, i; for (i = 0; i < d.length; i++) if (d[i].id === id) return d[i]; return d[0]; },
    render: function (id, g, f, m, z) { g.save(); g.textAlign = "left"; g.textBaseline = "alphabetic"; this.cari(id).render(g, f, m, z); g.restore(); }
  };
})(typeof self !== "undefined" ? self : this);
