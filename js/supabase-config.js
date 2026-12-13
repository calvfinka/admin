/* Pengaturan Supabase KHUSUS panel admin (opsional). Jangan taruh service_role key di sini, hanya URL dan anon/publishable key.
   - Dibiarkan kosong  : panel memakai nilai di js/config.js (sama dengan situs utama), tidak ada yang berubah.
   - Diisi             : nilai di sini menggantikan js/config.js, hanya untuk panel admin ini.
   Cukup ganti dua baris di bawah; tidak ada kode lain yang perlu disentuh. Dimuat sebelum js/supa.js. */
window.DME_SUPABASE = {
  URL: "https://jhqkylnqvhrljpaknjcg.supabase.co",       // contoh: "https://xxxx.supabase.co"
  ANON_KEY: "sb_publishable_WEpourxfk4IKga2XyxKucQ_hkmxuJnY"   // contoh: "sb_publishable_..." atau anon key (JWT)
};
(function () {
  var s = window.DME_SUPABASE || {}, c = (window.IB_CONFIG = window.IB_CONFIG || {});
  if (s.URL && s.ANON_KEY) { c.SUPABASE_URL = s.URL; c.SUPABASE_ANON_KEY = s.ANON_KEY; }
})();
