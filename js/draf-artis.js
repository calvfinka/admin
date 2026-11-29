/* Minta draf profil ke Dea (Worker), tinjau, lalu kirim ke antrean artist_edits. Tidak pernah mengubah profil langsung. */
(function (root) {
  var WORKER = "https://dme-ai.calvfinka.workers.dev/artis-draft";
  var LABEL = { genre: "Genre", kota_asal: "Kota asal", label: "Label", tahun_aktif_mulai: "Aktif sejak", bio_singkat: "Biografi singkat", members: "Anggota", songs: "Lagu", links: "Tautan" };

  /* Isian yang sudah ada / sedang antre tidak boleh ditimpa (anggota, lagu, tautan akan MENGGANTI seluruh daftar bila disetujui). */
  function alasanTahan(field, cur, pending) {
    if (pending.indexOf(field) > -1) return "Sudah ada usulan menunggu";
    var v = cur[field];
    if (Array.isArray(v) ? v.length : (v !== null && v !== undefined && String(v).trim() !== "")) return "Profil sudah terisi";
    return "";
  }
  function tampil(field, val) {
    if (field !== "members" && field !== "songs" && field !== "links") return val;
    return JSON.parse(val).map(function (x) { return x.judul || x.url || (x.nama + (x.peran ? " (" + x.peran + ")" : "")); }).join("\n");
  }
  /* Nama biasa diubah jadi slug (sama dengan _aslug di build.py): "For Revenge" -> "for-revenge". */
  function keSlug(s) { return String(s).normalize("NFKD").replace(/[^\x00-\x7f]/g, "").toLowerCase().replace(/[^0-9a-z]+/g, "-").replace(/^-+|-+$/g, ""); }
  root.DrafArtis = { alasanTahan: alasanTahan, tampil: tampil, keSlug: keSlug };
  if (typeof document === "undefined") return;

  var $id = function (i) { return document.getElementById(i); };
  var status = $id("status"), list = $id("list"), send = $id("send"), artist = null, items = [];
  function say(t, warn) { status.textContent = t; status.className = warn ? "w" : ""; }
  function el(tag, text) { var e = document.createElement(tag); if (text) e.textContent = text; return e; }
  function must(r) { if (r.error) throw r.error; return r.data; }

  async function load(slug) {
    var a = must(await sb.from("artists").select("id,name,nama_panggung,genre,kota_asal,label,tahun_aktif_mulai,bio_singkat").eq("slug", slug).maybeSingle());
    if (!a) throw new Error("Artis \"" + slug + "\" tidak ditemukan. Cek ejaannya di alamat halaman artis.");
    var tabel = { members: "artist_members", songs: "artist_songs", links: "artist_links" };
    for (var f in tabel) a[f] = must(await sb.from(tabel[f]).select("artist_id").eq("artist_id", a.id));
    a.pending = must(await sb.from("artist_edits").select("field").eq("artist_id", a.id).eq("status", "pending")).map(function (x) { return x.field; });
    return a;
  }

  function render(draft) {
    list.textContent = ""; items = [];
    draft.forEach(function (d) {
      var tahan = alasanTahan(d.field, artist, artist.pending);
      var li = el("li"), lab = el("label"), box = el("input"), body = el("span");
      box.type = "checkbox"; box.disabled = !!tahan;
      var val = el("span", tampil(d.field, d.nilai_baru)); val.style.whiteSpace = "pre-line";
      var a = el("a", d.bukti_link); a.href = d.bukti_link; a.target = "_blank"; a.rel = "noopener noreferrer";
      body.append(el("b", LABEL[d.field] || d.field), val, el("small", d.alasan));
      if (tahan) { var w = el("small", tahan); w.className = "w"; body.append(w); }
      lab.append(box, body); li.append(lab, a); list.append(li);
      items.push({ d: d, box: box, li: li });
    });
    send.hidden = !items.length;
  }

  $id("f").addEventListener("submit", async function (ev) {
    ev.preventDefault();
    var go = $id("go"); go.disabled = true; list.textContent = ""; send.hidden = true;
    try {
      if (!window.sb) throw new Error("Supabase gagal dimuat.");
      var session = (await sb.auth.getSession()).data.session;
      if (!session) throw new Error("Belum masuk. Buka panel admin, masuk, lalu kembali ke sini.");
      say("Mengambil profil...");
      artist = await load(keSlug($id("slug").value));
      say("Dea sedang mencari, bisa sampai semenit...");
      var res = await fetch(WORKER, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + session.access_token },
        body: JSON.stringify({ name: artist.nama_panggung || artist.name, hint: $id("hint").value.trim() }) });
      var j = await res.json();
      if (!res.ok) throw new Error(j.message || ("HTTP " + res.status));
      if (j.ragu) say("Dea ragu: sumbernya sepertinya membahas nama lain. Coba isi kolom petunjuk.", true);
      else say(j.draft.length + " isian punya bukti, " + j.dropped.length + " dibuang karena tidak terbukti.");
      render(j.draft);
    } catch (e) { say(e.message || String(e), true); }
    go.disabled = false;
  });

  send.addEventListener("click", async function () {
    var pick = items.filter(function (x) { return x.box.checked; });
    if (!pick.length) return say("Belum ada yang dicentang.", true);
    send.disabled = true;
    var ok = 0, gagal = "";
    for (var x of pick) {
      var d = x.d;
      var r = await sb.from("artist_edits").insert({ artist_id: artist.id, field: d.field, nilai_baru: d.nilai_baru, alasan: d.alasan.slice(0, 500), bukti_link: d.bukti_link });
      if (r.error) { gagal = /terlalu_banyak/.test(r.error.message) ? "Batas 20 usulan per jam tercapai." : r.error.message; break; }
      ok++; x.box.checked = false; x.box.disabled = true; x.li.style.opacity = ".5";
    }
    say(ok + " usulan masuk antrean. Setujui di panel admin." + (gagal ? " Berhenti: " + gagal : ""), !!gagal);
    send.disabled = false;
  });
})(typeof window !== "undefined" ? window : globalThis);
