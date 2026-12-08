/* Tombol "Buat Event Otomatis" (Kelola Postingan, khusus Pemilik). Satu klik:
   panel mengirim daftar kota, postingan yang sudah ada, dan contoh gaya ke Worker Dea (/event-auto); Dea mencari event/festival/pameran terbaru
   se-Indonesia dan memverifikasi tiap isian ke sumbernya; panel lalu mengecek duplikat sekali lagi dari database, mengambil poster, dan menyimpan
   lewat tabel events yang sama dengan form event. Lengkap & terbukti = terbit; kurang = draft. Inti murni: js/event-auto-core.js. */
(function(){
var C=window.EVT_AUTO,sbc=window.sb;
if(!C||!sbc)return;
var $=function(i){return document.getElementById(i)},esc=window.esc||function(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})};
var WORKER=((window.IB_CONFIG&&window.IB_CONFIG.AI_WORKER_URL)||"https://dme-ai.calvfinka.workers.dev").replace(/\/+$/,"")+"/event-auto";
var busy=false,btn=null,box=null,chk=null;

function say(t,k){if(window.msg)window.msg(t,k)}
function tdy(){return new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jakarta"}).format(new Date())}
function log(lines,done){if(!box)return;box.hidden=false;box.innerHTML='<h3>Buat Event Otomatis</h3>'+lines.map(function(l){return'<p class="meta">'+l+"</p>"}).join("")+(done?'<div class="row"><button class="btn ghost sm" id="eaReload" type="button">Muat ulang daftar</button></div>':"");
  var r=$("eaReload");if(r)r.onclick=function(){location.reload()}}
function token(){return sbc.auth.getSession().then(function(r){var s=r.data&&r.data.session;if(!s)throw new Error("Belum masuk. Masuk dulu di panel admin.");return s.access_token})}

/* Semua postingan (semua status) untuk cek duplikat; dibaca ulang dari database setiap kali. */
function allEvents(){
  var out=[];
  function page(from){return sbc.from("events").select("id,title,city_id,event_date,end_date,status,category,description,price_label,venue,organizer,lineup,is_community,created_at,genre,ticket_url,source_ig,poster_url,extra_posters").order("id",{ascending:true}).range(from,from+999)
    .then(function(r){if(r.error)throw r.error;out=out.concat(r.data||[]);return(r.data||[]).length===1000?page(from+1000):out})}
  return page(0)}

function blobToBoth(blob){
  /* kecilkan bila besar (maks 1400px, JPEG), sama semangatnya dengan unggah poster di form */
  if(blob.size<=1500000||!window.createImageBitmap)return Promise.resolve(blob);
  return createImageBitmap(blob).then(function(bm){var k=Math.min(1,1400/Math.max(bm.width,bm.height)),c=document.createElement("canvas");c.width=Math.round(bm.width*k);c.height=Math.round(bm.height*k);
    c.getContext("2d").drawImage(bm,0,0,c.width,c.height);return new Promise(function(ok){c.toBlob(function(b){ok(b||blob)},"image/jpeg",0.86)})}).catch(function(){return blob})}

/* Poster: unduh lewat Worker (browser tidak boleh mengunduh langsung dari situs lain), simpan ke bucket "posters" seperti unggahan manual.
   Gagal semua = tanpa poster (postingan jadi draft). Tautan situs lain tidak dipakai langsung agar tidak hilang saat situs asal berubah. */
function simpanPoster(ev,tok){
  var urls=(ev.posters||[]).slice(0,3),i=0;
  function next(){
    if(i>=urls.length)return Promise.resolve("");
    var u=urls[i++];
    return fetch(WORKER,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+tok},body:JSON.stringify({act:"img",url:u})})
      .then(function(r){if(!r.ok)throw 0;return r.blob()}).then(blobToBoth).then(function(b){
        var ext=b.type==="image/png"?"png":b.type==="image/webp"?"webp":"jpg",path=Date.now()+"-"+C.slug(ev.title,"auto").slice(0,60)+"."+ext;
        return sbc.storage.from("posters").upload(path,b,{cacheControl:"31536000",contentType:b.type}).then(function(r){if(r.error)throw 0;return sbc.storage.from("posters").getPublicUrl(path).data.publicUrl})})
      .catch(next)}
  return next()}

window.EVT_AUTO_UI={allEvents:allEvents,token:token,simpanPoster:simpanPoster,blobToBoth:blobToBoth,WORKER:WORKER,tdy:tdy,say:say};

function run(){
  if(busy)return;busy=true;btn.disabled=true;btn.textContent="Sedang bekerja…";
  var L=[],tok,cities,rows,bel,t0=Date.now(),tahap="mulai";
  function step(t){tahap=t;L.push(esc(t));log(L)}
  step("Membaca postingan yang sudah ada…");
  return token().then(function(t){tok=t;return Promise.all([allEvents(),sbc.from("cities").select("id,name").order("name"),window.DEA_BELAJAR?DEA_BELAJAR.kirim():Promise.resolve()])}).then(function(r){
    rows=r[0];if(r[1].error)throw r[1].error;cities=r[1].data||[];bel=r[2];
    step("Dea mencari event, festival, dan pameran terbaru di seluruh Indonesia (sekitar 1 menit)…");
    var ctl=new AbortController(),to=setTimeout(function(){ctl.abort()},170000);
    return fetch(WORKER,{method:"POST",signal:ctl.signal,headers:{"Content-Type":"application/json",Authorization:"Bearer "+tok},
      body:JSON.stringify({today:tdy(),max:8,belajar:bel,cities:cities,existing:rows.map(function(e){return{title:e.title,city_id:e.city_id,event_date:e.event_date,end_date:e.end_date}}),style:C.pilihGaya(rows,6)})})
      .then(function(res){clearTimeout(to);return res.json().catch(function(){return{}}).then(function(j){if(!res.ok||!j.ok)throw new Error(j.message||("Worker menolak (HTTP "+res.status+")"));return j})},function(e){clearTimeout(to);throw new Error(e&&e.name==="AbortError"?"Pencarian terlalu lama. Coba lagi.":"Worker tidak terjangkau. Cek koneksi.")})
  }).then(function(j){
    step("Ditemukan "+j.events.length+" event yang terverifikasi dari "+j.sumber+" sumber"+(j.sumberDilewati?" ("+j.sumberDilewati+" sumber dilewati karena domainnya sering kamu tolak)":"")+". Mengecek duplikat dan menyimpan…");
    return (window.KOTA_AUTO?KOTA_AUTO.pastikanSemua(j.events):Promise.resolve()).then(function(){return allEvents()}).then(function(fresh){
      var pool=fresh.slice(),saved=[],dups=(j.skipped||[]).slice(),semuaDraft=!!(chk&&chk.checked);
      return j.events.reduce(function(p,ev){return p.then(function(){
        var d=C.cariDuplikat(pool,ev);if(d){dups.push({title:ev.title,alasan:'sudah ada: "'+d.title+'"'});return}
        return simpanPoster(ev,tok).then(function(poster){
          var row=C.buatBaris(ev,poster,{semuaDraft:semuaDraft});
          return sbc.from("events").insert(row).then(function(r){
            if(r.error){dups.push({title:ev.title,alasan:/duplicate|unique/i.test(r.error.message)?"sudah ada (duplikat)":r.error.message});return}
            pool.push(row);saved.push({ev:ev,status:row.status,poster:!!poster})})})})},Promise.resolve()).then(function(){return{saved:saved,dups:dups}})})
  }).then(function(r){
    var out=["Selesai. "+r.saved.length+" postingan dibuat."];
    r.saved.forEach(function(s){out.push("• "+esc(s.ev.title)+" — "+esc(s.ev.city)+", "+esc(s.ev.event_date)+" — <b>"+(s.status==="published"?"Terbit":"Draft")+"</b>"+(s.ev.catatan&&s.ev.catatan.length&&s.status!=="published"?" ("+esc(s.ev.catatan.join("; "))+")":"")+(s.poster?"":" · tanpa poster"))});
    if(r.dups.length){out.push("Dilewati ("+r.dups.length+"):");r.dups.slice(0,12).forEach(function(x){out.push("• "+esc(x.title)+" — "+esc(x.alasan))})}
    if(window.DEA_LOG)DEA_LOG.tulis({aksi:"event_auto",status:r.saved.length?"ok":"sebagian",ringkas:r.saved.length+" postingan dibuat, "+r.dups.length+" dilewati.",ms:Date.now()-t0,detail:{dibuat:r.saved.map(function(s){return{judul:s.ev.title,kota:s.ev.city,status:s.status,poster:s.poster}}),dilewati:r.dups.slice(0,20).map(function(x){return{judul:x.title,alasan:x.alasan}})}});
    log(out,true);say(r.saved.length?r.saved.length+" event otomatis dibuat.":"Tidak ada event baru yang lolos verifikasi kali ini.",r.saved.length?"ok":"err");
    var q=$("flQ");if(q)q.dispatchEvent(new Event("input"))
  }).catch(function(e){if(window.DEA_LOG)DEA_LOG.tulis({aksi:"event_auto",status:"gagal",ringkas:"Gagal di tahap: "+String(tahap).slice(0,120)+". "+String((e&&e.message)||"tanpa keterangan").slice(0,300),ms:Date.now()-t0,detail:{tahap:tahap,galat:(e&&e.message)||String(e)}});log(L.concat(['<b>Gagal:</b> '+esc((e&&e.message)||"Coba lagi.")]),true);say((e&&e.message)||"Gagal membuat event otomatis.","err")})
  .then(function(){busy=false;btn.disabled=false;btn.textContent="Buat Event Otomatis"})}

function init(){
  var hd=document.querySelector("#aiEvtHd"),row=hd&&hd.querySelector(".row");
  if(!row||$("eaBtn"))return;
  btn=document.createElement("button");btn.type="button";btn.id="eaBtn";btn.className="btn pri sm";btn.textContent="Buat Event Otomatis";
  btn.title="Dea mencari event/festival/pameran terbaru se-Indonesia dan membuat postingannya otomatis (khusus Pemilik)";
  row.insertBefore(btn,row.firstChild);
  var lab=document.createElement("label");lab.className="meta";lab.style.cssText="display:flex;gap:6px;align-items:center";lab.innerHTML='<input type="checkbox" id="eaDraft"> Simpan semua sebagai draft';
  row.insertBefore(lab,btn.nextSibling);chk=lab.firstChild;
  box=document.createElement("div");box.id="eaBox";box.className="card sc";box.hidden=true;hd.parentNode.insertBefore(box,hd.nextSibling);
  btn.onclick=run}
/* Hanya Pemilik (Worker juga menegakkannya lewat is_owner di database). */
var tries=0,iv=setInterval(function(){tries++;var A=window.IB_ADMIN;
  if(A){clearInterval(iv);if(A.owner)init()}else if(tries>40)clearInterval(iv)},250);
})();
