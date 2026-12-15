// Isi setelah proyek Supabase dibuat (Project Settings > API). Kosong = pakai data contoh.
window.IB_CONFIG = {
  SUPABASE_URL: "https://jhqkylnqvhrljpaknjcg.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_WEpourxfk4IKga2XyxKucQ_hkmxuJnY",
  EVENTS_SOURCE: "live",
  DEFAULT_CITY: "Bandung",
  CONTACT_EMAIL: "halo@gowithdme.com",          // umum: bantuan, tentang, order promosi, syarat
  CONTACT_EMAIL_ADMIN: "admin@gowithdme.com",   // administrasi: hak cipta / DMCA
  CONTACT_EMAIL_PERSONAL: "personal@gowithdme.com", // data pribadi: permintaan hak subjek data (privasi)
  CONTACT_WA: "6282243562960",
  CONTACT_WA_LABEL: "0822 4356 2960",
  OWNER_NAME: "Kalfin Agus Setiawan",
  OWNER_LEGAL: "Kalfin Agus Setiawan",
  COPYRIGHT_YEAR: "2026",
  SITE_NAME: "GoWithDME",
  FEATURED_ENABLED: true,
  FEATURED_LABEL_ID: "Disorot",
  FEATURED_LABEL_EN: "Featured",
  SPONSOR_LEADS_ENABLED: true,
  ADS_ENABLED: true,                            // lencana iklan dari admin > Iklan & Lencana (false = matikan semua); sama dengan situs utama
  AFFILIATE_TICKET_BASE: "",
  AD_SLOT_HOME: "",
  AD_SLOT_SIDE: "",
  VAPID_PUBLIC_KEY: "BK1qjnpi9oj0cjeRgS1uBCduniyd_sHQVzzOHrCs4eg0OsfV6xg7LDmL5YDUN4qAl5KAsou19kYZzxjJXJEqzB8",                         // kunci PUBLIK VAPID (sama dengan situs utama; bukan rahasia). Dipakai tombol "Aktifkan notifikasi di aplikasi ini" di panel Notifikasi.
  AI_WORKER_URL: "https://dme-ai.calvfinka.workers.dev"  // khusus admin: Worker Dea untuk tab AI > Status model (GET /health, terbuka untuk semua origin)
};
