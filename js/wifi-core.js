/* Inti Panel Admin > WiFi Gratis (murni, tanpa DOM, diuji di tests/wifi.test.js).
   Aturan validasi iklan dan domain HARUS sama dengan supabase/wifi_admin.sql di repo free-gowithdme. */
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();else root.GWM_Wifi=factory();
})(typeof window!=="undefined"?window:this,function(){
  var SLOTS=[
    {key:"top",name:"Atas halaman",desc:"Baris tipis paling atas portal, terlihat semua orang yang membuka WiFi."},
    {key:"login",name:"Di bawah form login",desc:"Kartu tepat di bawah tombol login. Dilihat orang yang sedang mau masuk."}
  ];
  var LABELS=[["ad","Iklan"],["sponsor","Sponsor"],["partner","Partner"],["promo","Promo"]];
  var TONES=[["brand","Hijau"],["accent","Oranye"],["sky","Biru"],["ink","Hitam"]];
  function num(x){x=Number(x);return isFinite(x)&&x>0?x:0}
  /* 1536 -> "1,5 KB". Satuan desimal 1024, koma desimal Indonesia. */
  function bytes(b){b=num(b);if(b<1024)return Math.round(b)+" B";var u=["KB","MB","GB","TB"],i=-1;do{b/=1024;i++}while(b>=1024&&i<3);
    return (b>=100?Math.round(b):Math.round(b*10)/10).toString().replace(".",",")+" "+u[i]}
  function dur(s){s=Math.floor(num(s));if(s<60)return s+" dtk";var m=Math.floor(s/60);if(m<60)return m+" mnt";var h=Math.floor(m/60);m%=60;if(h<24)return h+" j"+(m?" "+m+" mnt":"");var d=Math.floor(h/24);h%=24;return d+" hr"+(h?" "+h+" j":"")}
  /* dBm -> label. null = tidak diketahui (mode tanpa kartu WiFi). */
  function signal(dbm){if(dbm==null||isNaN(dbm))return{t:"-",c:""};dbm=+dbm;return dbm>=-60?{t:"Kuat ("+dbm+" dBm)",c:"ok"}:dbm>=-72?{t:"Sedang ("+dbm+" dBm)",c:""}:{t:"Lemah ("+dbm+" dBm)",c:"warn"}}
  function ago(iso,now){if(!iso)return"-";var s=Math.round(((now||Date.now())-Date.parse(iso))/1000);if(isNaN(s))return"-";if(s<5)return"baru saja";if(s<60)return s+" dtk lalu";return dur(s)+" lalu"}
  function left(iso,now){if(!iso)return"";var s=Math.round((Date.parse(iso)-(now||Date.now()))/1000);return s>0?dur(s):"habis"}
  function ctr(v,c){v=num(v);return v?Math.round(num(c)/v*1000)/10:0}
  function adStatus(a,today){if(!a.active)return"off";if(a.starts_on&&a.starts_on>today)return"scheduled";if(a.ends_on&&a.ends_on<today)return"ended";return"live"}
  /* Samakan dengan admin_wifi_ad_save di SQL. Mengembalikan pesan galat atau "" bila sah. */
  function checkAd(f){var t=String(f.title||"").trim(),b=String(f.body||"").trim(),u=String(f.url||"").trim();
    if(!SLOTS.some(function(s){return s.key===f.slot}))return"Pilih tempat pemasangan";
    if(t.length<2||t.length>60)return"Judul 2 sampai 60 karakter";
    if(b.length>140)return"Teks pendukung maksimal 140 karakter";
    if(!/^https:\/\/[^\s"'<>]+$/i.test(u)||u.length>500)return"Tautan harus diawali https:// dan tanpa spasi";
    var w=Number(f.weight);if(!(w>=1&&w<=10)||Math.floor(w)!==w)return"Bobot 1 sampai 10";
    if(f.starts_on&&f.ends_on&&f.ends_on<f.starts_on)return"Tanggal akhir sebelum tanggal mulai";return""}
  /* Ketikan bebas -> nama domain sah, atau "" (samakan dengan admin_wifi_rule_save) */
  function normDomain(s){var d=String(s||"").trim().toLowerCase().replace(/^https?:\/\//,"").replace(/[\/?#].*$/,"").replace(/^www\./,"");
    return /^[a-z0-9]([a-z0-9.-]{0,98}[a-z0-9])?$/.test(d)&&d.indexOf(".")>-1?d:""}
  var MAC=/^[0-9a-f]{2}(:[0-9a-f]{2}){5}$/;
  function normMac(s){var m=String(s||"").trim().toLowerCase().replace(/-/g,":");return MAC.test(m)?m:""}
  /* nama paling manusiawi untuk satu perangkat */
  function who(d){return d.nickname||d.email||d.hostname||d.mac||"Perangkat"}
  function summary(devs){var t={all:0,login:0,guest:0,blocked:0};(devs||[]).forEach(function(d){t.all++;if(d.code)t.login++;else t.guest++;if(d.blocked_mac||d.blocked_user)t.blocked++});return t}
  return{SLOTS:SLOTS,LABELS:LABELS,TONES:TONES,bytes:bytes,dur:dur,signal:signal,ago:ago,left:left,ctr:ctr,adStatus:adStatus,checkAd:checkAd,normDomain:normDomain,normMac:normMac,who:who,summary:summary}
});
