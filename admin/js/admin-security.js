/* Keamanan login (khusus Pemilik): kelola langkah kedua dari dalam panel.
   - lihat/hapus passkey, tambah passkey (butuh izin sekali pakai dari database)
   - buat, ganti, hapus PIN (PIN dipakai sebagai alternatif passkey saat login)
   Logika jaringan ada di js/admin-passkey.js (window.AdminPasskey); penegakan sebenarnya di database + Edge Function. */
(function () {
  "use strict";
  var P = window.AdminPasskey, panel = document.getElementById("panel");
  if (!P || !panel || !window.sb) return;

  var dlg, body, st = null, busy = false, armed = null, inited = false;

  function h(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(text, cls, fn) { var b = h("button", cls || "btn ghost sm", text); b.type = "button"; b.addEventListener("click", fn); return b; }
  function fmt(d) { if (!d) return "belum pernah"; try { return new Date(d).toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }); } catch (e) { return String(d); } }
  function say(t, kind) { var m = body.querySelector(".sec-msg"); if (!m) return; m.textContent = t || ""; m.className = "sec-msg" + (kind ? " " + kind : ""); }
  function toast(t) { if (typeof window.toast === "function") window.toast(t); }

  function run(b, busyText, job, okText) {
    if (busy) return; busy = true; var t0 = b.textContent; b.disabled = true; b.textContent = busyText; say("");
    job().then(function () { busy = false; armed = null; return reload(okText); }, function (e) {
      busy = false; b.disabled = false; b.textContent = t0; say(P.friendly(e), "bad");
    });
  }

  function reload(okText) {
    return P.status().then(function (s) { st = s; render(); if (okText) say(okText, "ok"); }, function (e) { render(); say(P.friendly(e), "bad"); });
  }

  function pinForm() {
    var f = h("form", "sec-pinform"), a = h("input", "pk-pin"), b = h("input", "pk-pin"), go = h("button", "btn pri sm", "Simpan PIN");
    [a, b].forEach(function (i) { i.type = "password"; i.inputMode = "numeric"; i.maxLength = 8; i.autocomplete = "new-password"; i.placeholder = "••••••";
      i.addEventListener("input", function () { var c = i.value.replace(/\D/g, "").slice(0, 8); if (c !== i.value) i.value = c; }); });
    var l1 = h("label", "f", "PIN baru (6–8 angka)"), l2 = h("label", "f", "Ulangi PIN");
    l1.appendChild(a); l2.appendChild(b); go.type = "submit";
    f.appendChild(l1); f.appendChild(l2); f.appendChild(go);
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!/^\d{6,8}$/.test(a.value)) return say("PIN terdiri dari 6 sampai 8 angka.", "bad");
      if (a.value !== b.value) return say("Kedua PIN tidak sama.", "bad");
      run(go, "Menyimpan…", function () { return P.setPin(a.value); }, "PIN tersimpan.");
    });
    return f;
  }

  function render() {
    body.textContent = "";
    var msg = h("p", "sec-msg"); msg.setAttribute("role", "alert"); body.appendChild(msg);
    if (!st || !st.owner) { body.appendChild(h("p", "meta", "Pengaturan ini khusus akun Pemilik.")); return; }

    /* Passkey */
    var s1 = h("section", "sec-blk");
    s1.appendChild(h("h4", null, "Passkey"));
    if (!st.passkeys.length) s1.appendChild(h("p", "meta", "Belum ada passkey terdaftar."));
    st.passkeys.forEach(function (k) {
      var r = h("div", "sec-row"), t = h("div", "sec-info");
      t.appendChild(h("b", null, k.name || "Passkey"));
      t.appendChild(h("span", "meta", "Dibuat " + fmt(k.created_at) + " · terakhir dipakai " + fmt(k.last_used_at)));
      r.appendChild(t);
      if (!st.legacy) {
        var d = btn(armed === k.id ? "Ketuk lagi untuk hapus" : "Hapus", "btn ghost sm sec-del", function () {
          if (armed !== k.id) { armed = k.id; render(); return; }
          run(d, "Menghapus…", function () { return P.remove(k.id); }, "Passkey dihapus.");
        });
        r.appendChild(d);
      }
      s1.appendChild(r);
    });
    s1.appendChild(h("p", "meta", st.can_enroll
      ? "Izin pendaftaran aktif. Tambah passkey dari layar login (menu “Daftarkan passkey baru”) setelah keluar, atau di sini:"
      : "Menambah passkey butuh izin sekali pakai dari database (admin_passkey_grants)."));
    if (st.can_enroll) {
      var add = btn("Tambah passkey di perangkat ini", "btn ghost sm", function () {
        run(add, "Menunggu perangkat…", function () { return P.register("Perangkat ini"); }, "Passkey ditambahkan.");
      });
      s1.appendChild(add);
    }
    body.appendChild(s1);

    /* PIN */
    var s2 = h("section", "sec-blk");
    s2.appendChild(h("h4", null, "PIN"));
    if (!st.pin || !st.pin.available) {
      s2.appendChild(h("p", "meta", "Fitur PIN belum dipasang di database. Jalankan supabase/admin_pin.sql lalu deploy ulang fungsi admin-passkey."));
    } else {
      s2.appendChild(h("p", "meta", st.pin.set
        ? "PIN aktif. Bisa dipakai di layar login sebagai pengganti passkey. 5 kali salah = terkunci 15 menit."
        : "Belum ada PIN. Dengan PIN, Anda tetap bisa masuk bila passkey perangkat bermasalah."));
      var form = pinForm(); form.hidden = st.pin.set;
      if (st.pin.set) {
        var row = h("div", "sec-actions");
        row.appendChild(btn("Ganti PIN", "btn ghost sm", function () { form.hidden = !form.hidden; if (!form.hidden) form.querySelector("input").focus(); }));
        var rm = btn(armed === "pin" ? "Ketuk lagi untuk hapus" : "Hapus PIN", "btn ghost sm sec-del", function () {
          if (armed !== "pin") { armed = "pin"; render(); return; }
          run(rm, "Menghapus…", function () { return P.removePin(); }, "PIN dihapus.");
        });
        row.appendChild(rm); s2.appendChild(row);
      }
      s2.appendChild(form);
    }
    body.appendChild(s2);
  }

  function open() {
    if (!dlg) {
      dlg = h("dialog", "adm-dlg sec-dlg"); dlg.setAttribute("aria-labelledby", "secT");
      var hd = h("div", "sec-hd"), t = h("h3", null, "Keamanan login"); t.id = "secT";
      var x = btn("Tutup", "btn ghost sm", function () { dlg.close(); });
      hd.appendChild(t); hd.appendChild(x);
      body = h("div", "sec-body");
      dlg.appendChild(hd); dlg.appendChild(body);
      dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); });
      dlg.addEventListener("close", function () { armed = null; });
      document.body.appendChild(dlg);
    }
    body.textContent = "Memuat…"; armed = null;
    if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
    reload();
  }

  function init() {
    if (inited || panel.hidden) return; inited = true;
    P.status().then(function (s) {
      if (!s || !s.owner) return;
      var top = document.getElementById("admOut"), side = document.getElementById("admOutM");
      if (top) { var a = btn("Keamanan", "btn ghost sm adm-sec", open); a.setAttribute("aria-haspopup", "dialog"); top.parentNode.insertBefore(a, top); }
      if (side) { var b = btn("Keamanan login", "adm-out-m adm-sec-m", open); b.style.color = ""; side.parentNode.insertBefore(b, side); }
    }, function () { inited = false; });
  }
  if (window.MutationObserver) new MutationObserver(init).observe(panel, { attributes: true, attributeFilter: ["hidden"] });
  init();
})();
