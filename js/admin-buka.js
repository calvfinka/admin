/* Tautan dari notifikasi: /?buka=review|forum|artis|pesanan|kata membuka menu yang sesuai setelah login selesai.
   (/?buka=push-riwayat ditangani js/admin-push.js.) Parameter dibuang setelah dipakai. */
(function () {
  "use strict";
  var MAP = { review: "review", forum: "forum", artis: "artis", pesanan: "tpljual", kata: "words" };
  var want = null;
  try { want = MAP[new URLSearchParams(location.search).get("buka")] || null; } catch (e) {}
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
