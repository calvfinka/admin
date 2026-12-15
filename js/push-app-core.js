/* Logika murni langganan push di APLIKASI ADMIN (tanpa DOM): kunci VAPID, bentuk argumen RPC, dukungan peramban.
   Dipakai js/admin-push.js (kartu "Notifikasi di aplikasi admin ini"), diuji di tests/push-langsung.test.js. */
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();else root.GWM_PushApp=factory();
})(typeof window!=="undefined"?window:this,function(){
  /* kunci publik VAPID = 65 byte, base64url 87 karakter. Bukan rahasia (boleh ada di js/config.js). */
  function validKey(k){return typeof k==="string"&&/^[A-Za-z0-9_-]{86,88}$/.test(k)}
  function keyBytes(k){
    if(!validKey(k))return null;
    var b=k.replace(/-/g,"+").replace(/_/g,"/");while(b.length%4)b+="=";
    var raw=(typeof atob==="function"?atob(b):Buffer.from(b,"base64").toString("binary")),out=new Uint8Array(raw.length);
    for(var i=0;i<raw.length;i++)out[i]=raw.charCodeAt(i);
    return out.length===65?out:null;
  }
  /* sub: PushSubscription (atau objek dengan toJSON). Hasil: argumen rpc push_admin_save atau null. */
  function toArgs(sub){
    var j;try{j=sub&&typeof sub.toJSON==="function"?sub.toJSON():sub}catch(e){j=null}
    if(!j||typeof j.endpoint!=="string"||!/^https:\/\//.test(j.endpoint)||!j.keys||!j.keys.p256dh||!j.keys.auth)return null;
    return{p_endpoint:j.endpoint,p_p256dh:j.keys.p256dh,p_auth:j.keys.auth};
  }
  function supported(w){return !!(w&&("Notification" in w)&&("PushManager" in w)&&w.navigator&&("serviceWorker" in w.navigator))}
  /* Pesan untuk Pemilik sesuai keadaan izin/langganan. */
  function status(o){
    if(!o.supported)return{kode:"tidak-didukung",teks:"Peramban ini belum mendukung notifikasi push. Di iPhone, pasang dulu aplikasinya ke layar utama."};
    if(o.perm==="denied")return{kode:"ditolak",teks:"Izin notifikasi ditolak. Buka pengaturan situs/aplikasi di HP, izinkan notifikasi, lalu muat ulang."};
    if(o.sub)return{kode:"aktif",teks:"Aktif di perangkat ini."};
    return{kode:"mati",teks:"Belum aktif di perangkat ini."};
  }
  return{validKey:validKey,keyBytes:keyBytes,toArgs:toArgs,supported:supported,status:status};
});
