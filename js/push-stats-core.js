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
  /* Nama layanan push (host endpoint) -> label yang mudah dibaca. Hanya perkiraan: FCM dipakai Chrome, Samsung Internet, Opera, dsb. */
  function label(host){
    host=String(host||"").toLowerCase();
    if(!host)return"Tidak diketahui";
    if(host.indexOf("googleapis")>-1)return"Chrome / Android";
    if(host.indexOf("push.apple.com")>-1)return"Safari / iPhone atau iPad";
    if(host.indexOf("mozilla")>-1)return"Firefox";
    if(host.indexOf("notify.windows.com")>-1)return"Edge / Windows";
    return host;
  }
  function list(x){return Array.isArray(x)?x:[]}
  /* Siapa yang mengaktifkan. Masukan: hasil rpc admin_push_people. Email sudah disamarkan di database; di sini tidak ada data pribadi baru. */
  function people(d){
    d=d||{};
    var accounts=n(d.accounts),on=n(d.accounts_on),devices=n(d.devices);
    var newDays=list(d.new_days).map(function(r){return{day:String(r&&r.day||""),n:n(r&&r.n)}}).filter(function(r){return r.day});
    var newTotal=0;newDays.forEach(function(r){newTotal+=r.n});
    var cities=list(d.cities).map(function(c){return{city:String(c&&c.city||""),n:n(c&&c.n)}}).filter(function(c){return c.city&&c.n});
    var rows=list(d.people).map(function(p){
      p=p||{};var dv=n(p.devices),fl=Math.min(n(p.failing),dv||n(p.failing)),seen={},labels=[];
      list(p.hosts).forEach(function(h){var l=label(h);if(!seen[l]){seen[l]=1;labels.push(l)}});
      return{mine:!!p.mine,email:p.email?String(p.email):"-",devices:dv,labels:labels,city:String(p.city||""),radius:n(p.radius_km),
        categories:list(p.categories).map(String),first:p.first_at||null,last:p.last_at||null,failing:fl,
        status:fl===0?"sehat":(dv>0&&fl>=dv?"gagal":"sebagian")};
    });
    var share=pct(on,accounts);if(share!==null&&share>100)share=100;
    return{accounts:accounts,on:on,devices:devices,pct:share,perAccount:on>0?Math.round(devices/on*10)/10:null,
      newTotal:newTotal,newDays:newDays,cities:cities,rows:rows,hasData:on>0};
  }
  return{summarize:summarize,pct:pct,people:people,deviceLabel:label};
});
