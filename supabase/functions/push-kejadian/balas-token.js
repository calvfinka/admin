// Token balasan-cepat dari notifikasi push (Obrolan Admin). Logika murni (WebCrypto), dipakai push-kejadian (membuat) dan balas-chat (memeriksa).
// Berkas ini DUA salinan identik: supabase/functions/push-kejadian/balas-token.js dan supabase/functions/balas-chat/balas-token.js (diuji sama di tests/balas.test.js).
// Isi token: {u: id admin penerima, e: kedaluwarsa (ms)}, ditandatangani HMAC-SHA256 dengan kunci rahasia fungsi (VAPID_PRIVATE_KEY).
// Token hanya ada di dalam isi push yang terenkripsi untuk perangkat admin itu, dan hanya berlaku sebentar.
export const TTL_TOKEN = 6 * 3600 * 1000;
const enc = new TextEncoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (s) => Uint8Array.from(atob(String(s).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const kunci = (rahasia, pakai) => crypto.subtle.importKey("raw", enc.encode(String(rahasia)), { name: "HMAC", hash: "SHA-256" }, false, [pakai]);

export async function buatToken(rahasia, uid, now = Date.now(), ttl = TTL_TOKEN) {
  if (!rahasia || !uid) throw new Error("rahasia/uid kosong");
  const isi = b64(enc.encode(JSON.stringify({ u: String(uid), e: now + ttl })));
  const sig = await crypto.subtle.sign("HMAC", await kunci(rahasia, "sign"), enc.encode(isi));
  return isi + "." + b64(sig);
}

// -> id admin (string) bila sah dan belum kedaluwarsa; selain itu null
export async function cekToken(rahasia, tok, now = Date.now()) {
  try {
    if (!rahasia || typeof tok !== "string" || tok.length > 600) return null;
    const [isi, sig, lebih] = tok.split(".");
    if (!isi || !sig || lebih !== undefined) return null;
    const sah = await crypto.subtle.verify("HMAC", await kunci(rahasia, "verify"), unb64(sig), enc.encode(isi));
    if (!sah) return null;
    const d = JSON.parse(new TextDecoder().decode(unb64(isi)));
    if (!d || typeof d.u !== "string" || !/^[0-9a-f-]{36}$/i.test(d.u) || !(d.e > now)) return null;
    return d.u;
  } catch { return null; }
}

// Teks balasan: buang karakter kontrol, rapikan spasi, 1..1000 huruf; selain itu null
export function bersihBalasan(t) {
  const s = String(t ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  return s.length >= 1 && s.length <= 1000 ? s : null;
}
