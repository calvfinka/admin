/* Tautan dari notifikasi: /?buka=review|forum|artis|pesanan|kata|dash|chat membuka menu yang sesuai setelah login selesai.
   (/?buka=push-riwayat ditangani js/admin-push.js.) Parameter dibuang setelah dipakai. */
(function () {
  "use strict";
  var MAP = { review: "review", forum: "forum", artis: "artis", pesanan: "tpljual", kata: "words", dash: "dash" };
  var want = null;
  try { want = MAP[new URLSearchParams(location.search).get("buka")] || null; } catch (e) {}
  var chat = false;
  try { chat = new URLSearchParams(location.search).get("buka") === "chat"; } catch (e) {}
  if (chat) {   /* Obrolan Admin: buka jendela obrolan setelah login selesai */
    var c = 0, ci = setInterval(function () {
      c++;
      var b = document.getElementById("acLaunch");
      if (window.IB_ADMIN && b && !b.closest("[hidden]") && !b.hidden) {
        clearInterval(ci); b.click();
        try { var q = new URLSearchParams(location.search); q.delete("buka"); history.replaceState(null, "", location.pathname + (q.toString() ? "?" + q : "") + location.hash); } catch (e) {}
      } else if (c > 150) clearInterval(ci);
    }, 800);
    return;
  }
  if (!want) return;
  var n = 0, iv = setInterval(function () {
    n++;
    var btn = document.querySelector('#admSide button[data-v="' + want + '"]') || document.querySelector('#bnav button[data-v="' + want + '"]');
    if (window.IB_ADMIN && btn && !btn.hidden) {
      clearInterval(iv); btn.click();
      try { var q = new URLSearchParams(location.search); q.delete("buka"); history.replaceState(null, "", location.pathname + (q.toString() ? "?" + q : "") + location.hash); } catch (e) {}
    } else if (n > 150) clearInterval(iv);
  }, 800);
})();
