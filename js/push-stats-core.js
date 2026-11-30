/* Hitung ringkasan pengukuran notifikasi untuk Panel Admin > Notifikasi (murni, tanpa DOM, diuji di tests/push-stats.test.js).
   Masukan: hasil rpc admin_push_stats ({days:[{day,sent,failed,dead,runs,taps}], since}). Keluaran: total, rasio, dan baris yang layak ditampilkan.
   Catatan arti angka: "ketuk" = pengguna unik per hari yang membuka situs lewat notifikasi dan sedang login; rasio = ketuk / terkirim (perkiraan,
   karena satu pengguna bisa punya beberapa perangkat dan ketukan sehari setelah kiriman dihitung di hari ketuknya). */
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();else root.GWM_PushStats=factory();
})(typeof window!=="undefined"?window:this,function(){
  function n(x){x=Number(x);return isFinite(x)&&x>0?Math.floor(x):0}
  function pct(a,b){return b>0?Math.round(a/b*1000)/10:null}
  function summarize(d){
    var src=(d&&Array.isArray(d.days))?d.days:[];
    var days=src.map(function(r){return{day:String(r&&r.day||""),sent:n(r&&r.sent),failed:n(r&&r.failed),dead:n(r&&r.dead),runs:n(r&&r.runs),taps:n(r&&r.taps)}})
      .filter(function(r){return r.day});
    var t={sent:0,failed:0,dead:0,runs:0,taps:0};
    days.forEach(function(r){t.sent+=r.sent;t.failed+=r.failed;t.dead+=r.dead;t.runs+=r.runs;t.taps+=r.taps});
    var rate=pct(t.taps,t.sent);if(rate!==null&&rate>100)rate=100;
    return{
      total:t,
      rate:rate,                                           /* % ketuk dari terkirim; null bila belum ada kiriman */
      problem:pct(t.failed+t.dead,t.sent+t.failed+t.dead), /* % gagal atau mati dari semua yang dicoba */
      rows:days.filter(function(r){return r.runs>0||r.taps>0}),
      hasData:t.runs>0||t.taps>0,
      since:(d&&d.since)||null
    };
  }
  return{summarize:summarize,pct:pct};
});
