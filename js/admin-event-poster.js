/* Tombol "Event dari Poster" (Kelola Postingan, khusus Pemilik): unggah poster atau tempel tautan postingan publik -> Dea membaca gambarnya
   -> PRATINJAU -> Pemilik menyetujui -> disimpan sebagai DRAFT (tidak pernah terbit otomatis). Tanpa login/kata sandi Instagram.
   Memakai pembantu dari admin-event-auto.js (window.EVT_AUTO_UI) dan inti js/event-auto-core.js. */
(function(){
var C=window.EVT_AUTO,sbc=window.sb;if(!C||!sbc)return;
var $=function(i){return document.getElementById(i)},esc=window.esc||function(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})};
var MAXDAY=30,busy=false,box=null,files=[],last=null,pending=null,retryKota=null;
function U(){return window.EVT_AUTO_UI}
function say(t,k){if(window.msg)window.msg(t,k)}
/* batas harian lunak (hemat kuota model): hitung per hari WIB di browser ini */
function quota(add){try{var k="gwm_poster_"+U().tdy(),n=+localStorage.getItem(k)||0;if(add)localStorage.setItem(k,String(n+add));return n}catch(e){return 0}}

function kecil(file){
  return createImageBitmap(file).then(function(bm){
    var k=Math.min(1,1600/Math.max(bm.width,bm.height)),c=document.createElement("canvas");c.width=Math.max(1,Math.round(bm.width*k));c.height=Math.max(1,Math.round(bm.height*k));
    c.getContext("2d").drawImage(bm,0,0,c.width,c.height);
    function enc(q){return new Promise(function(ok){c.toBlob(function(b){ok(b)},"image/jpeg",q)})}
    return enc(0.86).then(function(b){return b.size>1300000?enc(0.7):b})})}
function toB64(blob){return new Promise(function(ok,no){var r=new FileReader();r.onload=function(){ok(String(r.result).split(",")[1])};r.onerror=no;r.readAsDataURL(blob)})}

function ls(k,v){try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch(e){return null}}
function show(html){box.hidden=false;box.innerHTML=html}
/* akun IG dari tautan profil/postingan reel bila ada (instagram.com/akun/p/xxx) */
function igDariLink(u){var m=/instagram\.com\/([A-Za-z0-9._]{1,30})\/(?:p|reel|tv)\//i.exec(u||"");return m&&!/^(p|reel|reels|tv|stories)$/i.test(m[1])?m[1]:""}
function urls(t){return(String(t||"").match(/https:\/\/[^\s<>"']{8,}/g)||[]).filter(function(x,i,a){return a.indexOf(x)===i}).slice(0,3)}
function form(msg){
  show('<h3>Event dari Poster</h3><p class="meta">Tempel tautan postingan (Instagram, halaman web, atau tautan gambar poster) — Dea membuka tautannya, membaca gambar/slide dan caption-nya, lalu menyusun event, konser, atau pendakian (open trip). Event yang sudah ada dikenali, jadi tidak dobel; isinya bisa dilengkapi atau diperbarui. Bisa juga unggah gambar (maks. 3). Hasil selalu tampil sebagai pratinjau dulu; kamu yang memutuskan <b>draft</b> atau <b>terbitkan</b>.</p>'+
   '<label class="f">Tautan postingan (boleh sampai 3, satu per baris — mis. tiap slide)<textarea id="epLink" rows="2" autocomplete="off" placeholder="Tempel https://www.instagram.com/p/... lalu otomatis dibaca" maxlength="900"></textarea></label>'+
   '<label class="f">Atau unggah poster<input id="epFile" type="file" accept="image/jpeg,image/png,image/webp" multiple></label>'+
   '<label class="f">Caption (opsional, tempel dari Instagram bila poster/caption tidak terbaca otomatis)<textarea id="epCap" rows="3" autocomplete="off" placeholder="Tempel caption postingan di sini" maxlength="3000"></textarea></label>'+
   '<label class="meta" style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="epAuto"'+(ls("gwm_ep_auto")==="1"?" checked":"")+'> Langsung simpan sebagai draft setelah terbaca (tanpa pratinjau)</label>'+
   '<label class="f">Akun Instagram penyelenggara (opsional)<input id="epIg" type="text" placeholder="@namaakun" maxlength="31"></label>'+
   (msg?'<p class="meta" style="color:var(--err)">'+esc(msg)+"</p>":"")+
   '<div class="row" style="gap:8px"><button class="btn pri sm" id="epGo" type="button">Baca poster</button><button class="btn ghost sm" id="epX" type="button">Tutup</button></div>');
  $("epX").onclick=function(){box.hidden=true};$("epGo").onclick=function(){baca()};
  /* tempel tautan https lalu otomatis dibaca (tanpa menekan tombol) */
  var L=$("epLink");
  L.addEventListener("paste",function(){setTimeout(function(){if(urls(L.value).length&&!busy)baca()},60)});
  L.addEventListener("keydown",function(ev){if(ev.key==="Enter"){ev.preventDefault();baca()}})}

function baca(ov){
  if(busy)return;
  var raw=ov?ov.raw:($("epLink").value||"").trim(),links=urls(raw),link=links[0]||"",fl=ov?ov.fl:Array.prototype.slice.call($("epFile").files||[],0,4),ig=ov?ov.ig:($("epIg").value||"").trim().replace(/^@/,""),cap=ov?ov.cap:($("epCap")?$("epCap").value:"").trim(),auto=ov?ov.auto:!!($("epAuto")&&$("epAuto").checked);
  if(!ov&&$("epAuto"))ls("gwm_ep_auto",auto?"1":"0");
  if(!ig)ig=igDariLink(link);
  pending={raw:raw,fl:fl,ig:ig,cap:cap,auto:auto};
  if(fl.length>3)return form("Maksimal 3 gambar per postingan.");
  if(!fl.length&&!link&&!cap)return form("Unggah poster atau tempel tautan postingan.");
  if(raw&&!links.length)return form("Tautan harus diawali https://");
  if(ig&&!/^[A-Za-z0-9._]{1,30}$/.test(ig))return form("Nama akun Instagram tidak valid.");
  if(quota()>=MAXDAY)return form("Batas "+MAXDAY+" pembacaan poster per hari sudah tercapai. Lanjutkan besok.");
  busy=true;show('<h3>Event dari Poster</h3><p class="meta">Dea membaca poster… (sekitar 15–40 detik)</p>');
  var blobs=[],tok,cities,rows;
  Promise.all(fl.map(kecil)).then(function(b){blobs=b;return Promise.all(b.map(toB64))}).then(function(b64){
    return U().token().then(function(t){tok=t;return Promise.all([U().allEvents(),sbc.from("cities").select("id,name").order("name")])}).then(function(r){
      rows=r[0];if(r[1].error)throw r[1].error;cities=r[1].data||[];
      return fetch(U().WORKER.replace(/event-auto$/,"event-poster"),{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+tok},
        body:JSON.stringify({today:U().tdy(),link:link||undefined,links:links.length>1?links:undefined,caption:cap||undefined,images:b64.map(function(d){return{mime:"image/jpeg",data:d}}),cities:cities,
          existing:rows.map(function(e){return{id:e.id,title:e.title,city_id:e.city_id,event_date:e.event_date,end_date:e.end_date,source_ig:e.source_ig}}),style:C.pilihGaya(rows,5)})})})
    .then(function(res){return res.json().catch(function(){return{}}).then(function(j){if(!res.ok||!j.ok){var e=new Error(j.message||"Worker menolak (HTTP "+res.status+")");throw e}return j})})
  }).then(function(j){quota(1);last={ev:j.event,blobs:blobs,tok:tok,ig:ig,dup:j.duplikat,rows:rows,gambar:j.gambar||0};if(ig&&!j.event.source_ig)j.event.source_ig=ig;
    if(auto&&!j.duplikat&&!(C.mungkinSama&&C.mungkinSama(rows,j.event).length)&&j.event&&j.event.title&&j.event.city_id&&j.event.event_date){preview(j);setTimeout(function(){simpan(false)},60);return}
    preview(j)})
  .catch(function(e){var m=(e&&e.message)||"Gagal membaca poster.",k=/kota\s*["\u201c\u201d\u2018\u2019\x27]([^"\u201c\u201d\u2018\u2019\x27]{2,60})["\u201c\u201d\u2018\u2019\x27]\s*belum ada/i.exec(m);if(k&&pending){var nmK=k[1].trim();if(window.KOTA_AUTO&&pending.kotaTry!==nmK.toLowerCase()){pending.kotaTry=nmK.toLowerCase();retryKota=nmK}else kotaBaru(nmK)}else form(m+(/instagram\.com/i.test(pending&&pending.raw||"")&&!(pending&&pending.cap)?" Instagram kadang menolak dibaca otomatis: tempel caption di kolom Caption atau unggah screenshot posternya, lalu baca lagi.":""))}).then(function(){busy=false;if(retryKota){var nk=retryKota;retryKota=null;kotaOtomatis(nk)}})}

/* Kota otomatis: buat kota yang belum ada (provinsi ditebak), lalu baca ulang. Bila provinsi tidak dikenal, tampilkan pilihan provinsi. */
function kotaOtomatis(nama){
  var ov=pending;show('<h3>Event dari Poster</h3><p class="meta">Kota "'+esc(nama)+'" belum ada. Menambahkan otomatis…</p>');
  KOTA_AUTO.ensure(nama).then(function(c){say(c.baru?'Kota "'+c.name+'" dibuat otomatis.':"Kota sudah ada.","ok");baca(ov)})
  .catch(function(er){if(er&&er.perluProvinsi)kotaBaru(nama);else{say(er.message,"err");form(er.message)}})}

/* Kota di poster belum ada di daftar: tambahkan lewat admin_add_city (cukup pilih provinsi), lalu baca ulang otomatis dengan tautan/gambar yang sama */
function kotaBaru(nama){
  var ov=pending;
  show('<h3>Kota baru: '+esc(nama)+'</h3><p class="meta">Kota ini belum ada di situs. Pilih provinsinya, lalu kota dibuat dan poster dibaca ulang otomatis.</p>'+
   '<label class="f">Provinsi<select id="epProv"><option value="">Memuat…</option></select></label>'+
   '<div class="row" style="gap:8px"><button class="btn pri sm" id="epCity" type="button">Tambah kota &amp; baca ulang</button><button class="btn ghost sm" id="epCx" type="button">Batal</button></div>');
  $("epCx").onclick=function(){form()};
  sbc.from("provinces").select("name").order("name").then(function(r){var a=r.data||[];
    $("epProv").innerHTML='<option value="">Pilih provinsi</option>'+a.map(function(x){return"<option>"+esc(x.name)+"</option>"}).join("");
    if(r.error||!a.length)say("Daftar provinsi tidak bisa dimuat.","err")});
  $("epCity").onclick=function(){
    var pv=$("epProv").value;if(!pv)return say("Pilih provinsinya dulu.","err");
    $("epCity").disabled=true;
    sbc.rpc("admin_add_city",{p_name:nama,p_province:pv}).then(function(r){
      if(r.error){$("epCity").disabled=false;return say(r.error.message,"err")}
      say("Kota \""+nama+"\" ditambahkan.","ok");baca(ov)})}}

/* ---- Lengkapi event yang sudah ada: hanya mengisi kolom KOSONG, tidak pernah menimpa isi yang sudah ada ---- */
var HIK=["mountain","altitude_mdpl","difficulty","duration","quota","contact_wa"],HIKSEL=",mountain,altitude_mdpl,difficulty,duration,quota,contact_wa";
var LBL={mountain:"Gunung",altitude_mdpl:"Ketinggian (mdpl)",difficulty:"Kesulitan",duration:"Durasi",quota:"Kuota",contact_wa:"WhatsApp",price_label:"Harga",venue:"Tempat",organizer:"Penyelenggara",description:"Deskripsi",ticket_url:"Link tiket",lineup:"Line-up",genre:"Genre",source_ig:"Akun IG",end_date:"Tanggal selesai",poster_url:"Poster",extra_posters:"Poster tambahan"};
function kosong(v){return v==null||String(v).trim()===""||(Array.isArray(v)&&!v.length)}
function isiKosong(row,e,nGambar){
  var p={},kat=row.category||e.category,pam=kat==="pameran"||kat==="naikgunung";
  ["price_label","venue","organizer","description","ticket_url"].concat(pam?[]:["lineup","genre"]).concat(kat==="naikgunung"?HIK:[]).forEach(function(k){if(kosong(row[k])&&!kosong(e[k]))p[k]=e[k]});
  if(kosong(row.source_ig)&&!kosong(e.source_ig))p.source_ig=String(e.source_ig).replace(/^@/,"");
  if(kosong(row.end_date)&&e.end_date&&e.end_date>row.event_date)p.end_date=e.end_date;
  if(nGambar>0&&kosong(row.poster_url))p.poster_url="__unggah__";
  if(nGambar>1&&kosong(row.extra_posters))p.extra_posters="__unggah__";
  return p}
function nGambar(){return last?(last.blobs.length||(last.ev.posters||[]).length):0}
function fillInfo(e,over){
  if(!last||!last.rows)return"";var d=over||C.cariDuplikat(last.rows,e);if(!d||d.id==null)return"";last.dupRow=d;
  var p=isiKosong(d,e,nGambar()),ks=Object.keys(p).map(function(k){return LBL[k]||k});
  var base=ks.length?'<p class="meta"><b>Bisa dilengkapi di event lama:</b> '+esc(ks.join(", "))+'. Yang sudah terisi tidak diubah.</p><div class="row" style="gap:8px"><button class="btn pri sm" id="epFill" type="button">Lengkapi event lama</button></div>':'<p class="meta">Event lama sudah terisi lengkap; tidak ada kolom kosong yang perlu dilengkapi.</p>';
  return base+perbaruiInfo(d,e,!!over)}

/* unggah semua gambar ke bucket posters; mulai dari gambar ke-"mulai" */
function upBlob(b,e,i){var path=Date.now()+"-"+i+"-"+C.slug(e.title,"poster").slice(0,56)+".jpg";
  return sbc.storage.from("posters").upload(path,b,{cacheControl:"31536000",contentType:"image/jpeg"}).then(function(r){return r.error?"":sbc.storage.from("posters").getPublicUrl(path).data.publicUrl}).catch(function(){return""})}
function kumpulPoster(e,mulai){
  var out=[],i=mulai||0;
  if(last.blobs.length){return last.blobs.slice(i).reduce(function(p,b,k){return p.then(function(){return upBlob(b,e,k+i).then(function(u){if(u)out.push(u)})})},Promise.resolve()).then(function(){return out})}
  return(e.posters||[]).slice(i).reduce(function(p,u){return p.then(function(){return U().simpanPoster(Object.assign({},e,{posters:[u]}),last.tok).then(function(x){if(x)out.push(x)})})},Promise.resolve()).then(function(){return out})}

function lengkapi(){
  if(busy||!last||!last.dupRow)return;var e=last.ev,id=last.dupRow.id;
  if(!window.confirm('Lengkapi kolom kosong pada "'+last.dupRow.title+'" ('+(last.dupRow.status==="published"?"sudah TERBIT, perubahan langsung tampil di situs":"draft")+")?"))return;
  busy=true;$("epFill").disabled=true;
  sbc.from("events").select("id,title,status,category,event_date,end_date,price_label,venue,organizer,description,ticket_url,lineup,genre,source_ig,poster_url,extra_posters"+HIKSEL).eq("id",id).single().then(function(r){
    if(r.error||!r.data)throw new Error("Event lama tidak ditemukan.");var row=r.data,n=nGambar(),p=isiKosong(row,e,n),needMain=p.poster_url==="__unggah__",needExtra=p.extra_posters==="__unggah__";
    delete p.poster_url;delete p.extra_posters;
    var job=(needMain||needExtra)?kumpulPoster(e,needMain?0:1):Promise.resolve([]);
    return job.then(function(us){
      if(needMain&&us.length){p.poster_url=us[0];if(needExtra&&us.length>1)p.extra_posters=us.slice(1)}
      else if(!needMain&&needExtra&&us.length)p.extra_posters=us;
      if(!Object.keys(p).length)throw new Error("Tidak ada kolom kosong yang bisa dilengkapi.");
      return sbc.from("events").update(p).eq("id",id).then(function(u){if(u.error)throw new Error(u.error.message);return p})})
  }).then(function(p){
    var ks=Object.keys(p).map(function(k){return LBL[k]||k});
    show('<h3>Event dari Poster</h3><p class="meta"><b>Event lama dilengkapi:</b> '+esc(last.dupRow.title)+" — "+esc(ks.join(", "))+'</p><div class="row" style="gap:8px"><button class="btn pri sm" id="epMore" type="button">Baca poster lain</button><button class="btn ghost sm" id="epReload" type="button">Muat ulang daftar</button></div>');
    $("epMore").onclick=function(){form()};$("epReload").onclick=function(){location.reload()};say("Event lama dilengkapi.","ok");last=null})
  .catch(function(er){say(er.message,"err");if($("epFill"))$("epFill").disabled=false;var q=document.createElement("p");q.className="meta";q.style.color="var(--err)";q.textContent=er.message;box.appendChild(q)})
  .then(function(){busy=false})}

/* ---- Mode PERBARUI: bandingkan postingan dengan event lama; kolom yang isinya BEDA ditampilkan lama -> baru dan baru diganti bila dicentang ---- */
var LBL3={event_date:"Tanggal mulai (jadwal berubah)",mountain:"Gunung",altitude_mdpl:"Ketinggian (mdpl)",difficulty:"Kesulitan",duration:"Durasi",quota:"Kuota",contact_wa:"WhatsApp",price_label:"Harga",venue:"Tempat",organizer:"Penyelenggara",ticket_url:"Link tiket",genre:"Genre",lineup:"Line-up (digabung: nama lama + nama baru)",description:"Deskripsi (ditulis ulang Dea)",source_ig:"Akun IG",end_date:"Tanggal selesai",poster_url:"Poster utama"};
function gabungLineup(lama,baru){
  var sep=String(lama).indexOf("\n")>-1?"\n":", ",split=function(t){return String(t).split(/\s*[,;\n]+\s*/).filter(Boolean)},o=split(lama),seen={};
  o.forEach(function(x){seen[C.norm(x)]=1});var add=split(baru).filter(function(x){return!seen[C.norm(x)]});
  return add.length?o.concat(add).join(sep):null}
function beda(row,e,n,tgl){
  var out=[],kat=row.category||e.category,pam=kat==="pameran"||kat==="naikgunung";
  if(tgl&&e.event_date&&e.event_date!==row.event_date){out.push({k:"event_date",old:row.event_date,neu:e.event_date});
    if((e.end_date||null)!==(row.end_date||null))out.push({k:"end_date",old:row.end_date||"(satu hari)",neu:e.end_date||null,kosongkan:!e.end_date})}
  if(kat==="naikgunung")HIK.forEach(function(k){var a=row[k],b=e[k];if(kosong(a)||kosong(b)||C.norm(a)===C.norm(b))return;out.push({k:k,old:a,neu:b})});
  ["price_label","venue","organizer","ticket_url"].concat(pam?[]:["genre"]).concat(["description"]).forEach(function(k){
    var a=row[k],b=e[k];if(kosong(a)||kosong(b)||C.norm(a)===C.norm(b))return;out.push({k:k,old:a,neu:b})});
  if(!pam&&!kosong(row.lineup)&&!kosong(e.lineup)){var m=gabungLineup(row.lineup,e.lineup);if(m)out.push({k:"lineup",old:row.lineup,neu:m})}
  if(!kosong(row.source_ig)&&!kosong(e.source_ig)&&C.norm(row.source_ig)!==C.norm(String(e.source_ig).replace(/^@/,"")))out.push({k:"source_ig",old:row.source_ig,neu:String(e.source_ig).replace(/^@/,"")});
  if(!tgl&&!kosong(row.end_date)&&e.end_date&&e.end_date!==row.end_date&&e.end_date>row.event_date)out.push({k:"end_date",old:row.end_date,neu:e.end_date});
  if(n>0&&!kosong(row.poster_url))out.push({k:"poster_url",old:"(poster saat ini)",neu:"(gambar dari postingan ini)",poster:true});
  return out}
function pendek(t){t=String(t);return t.length>140?t.slice(0,140)+"…":t}
function perbaruiInfo(d,e,tgl){
  var b=beda(d,e,nGambar(),tgl);if(!b.length)return"";
  return'<details style="margin-top:8px"'+(tgl?" open":"")+'><summary><b>Perbarui isi yang berbeda ('+b.length+')</b></summary><p class="meta">Centang yang mau diganti. Yang tidak dicentang tetap seperti semula. Judul, kota, status, dan slug (alamat tautan) tidak diubah'+(tgl?"; tanggal ikut diubah hanya bila dicentang.":", begitu juga tanggal mulai.")+'</p>'+
    b.map(function(x){return'<label style="display:flex;gap:8px;align-items:flex-start;margin:6px 0"><input type="checkbox" class="epUp" data-k="'+x.k+'"'+(tgl&&(x.k==="event_date"||x.k==="end_date")?" checked":"")+'><span><b>'+esc(LBL3[x.k]||x.k)+'</b><br><span class="meta">Lama: '+esc(pendek(x.old))+'</span><br><span class="meta">Baru: '+esc(pendek(x.neu==null?"(satu hari)":x.neu))+"</span></span></label>"}).join("")+
    '<div class="row" style="gap:8px"><button class="btn pri sm" id="epUpd" type="button">Terapkan yang dicentang</button></div></details>'}

function perbarui(){
  if(busy||!last||!last.dupRow)return;var e=last.ev,id=last.dupRow.id;
  var pilih=Array.prototype.slice.call(document.querySelectorAll(".epUp:checked")).map(function(x){return x.getAttribute("data-k")});
  if(!pilih.length)return say("Centang dulu isian yang mau diganti.","err");
  if(!window.confirm("Ganti "+pilih.length+' isian pada "'+last.dupRow.title+'" ('+(last.dupRow.status==="published"?"sudah TERBIT, perubahan langsung tampil di situs":"draft")+")?"))return;
  busy=true;$("epUpd").disabled=true;
  sbc.from("events").select("id,title,status,category,event_date,end_date,price_label,venue,organizer,description,ticket_url,lineup,genre,source_ig,poster_url"+HIKSEL).eq("id",id).single().then(function(r){
    if(r.error||!r.data)throw new Error("Event lama tidak ditemukan.");
    var row=r.data,b=beda(row,e,nGambar(),last.tgl).filter(function(x){return pilih.indexOf(x.k)>-1}),p={},needPoster=false;
    b.forEach(function(x){if(x.poster)needPoster=true;else p[x.k]=x.neu});
    var job=needPoster?kumpulPoster(e,0):Promise.resolve([]);
    return job.then(function(us){
      if(needPoster&&us.length)p.poster_url=us[0];
      if(!Object.keys(p).length)throw new Error("Tidak ada perubahan yang bisa diterapkan (isi sudah sama atau berubah sejak pratinjau).");
      return sbc.from("events").update(p).eq("id",id).then(function(u){if(u.error)throw new Error(u.error.message);return p})})
  }).then(function(p){
    var ks=Object.keys(p).map(function(k){return LBL3[k]?LBL3[k].replace(/ \(.*\)$/,""):k});
    show('<h3>Event dari Poster</h3><p class="meta"><b>Event lama diperbarui:</b> '+esc(last.dupRow.title)+" — "+esc(ks.join(", "))+'</p><div class="row" style="gap:8px"><button class="btn pri sm" id="epMore" type="button">Baca poster lain</button><button class="btn ghost sm" id="epReload" type="button">Muat ulang daftar</button></div>');
    $("epMore").onclick=function(){form()};$("epReload").onclick=function(){location.reload()};say("Event lama diperbarui.","ok");last=null})
  .catch(function(er){say(er.message,"err");if($("epUpd"))$("epUpd").disabled=false;var q=document.createElement("p");q.className="meta";q.style.color="var(--err)";q.textContent=er.message;box.appendChild(q)})
  .then(function(){busy=false})}

var CATL={konser:"Konser",naikgunung:"Naik Gunung (pendakian)",pameran:"Pameran",festival:"Festival",komedi:"Komedi",seminar:"Seminar",meetup:"Meetup",lainnya:"Lainnya"},DIFL={pemula:"Pemula",menengah:"Menengah",sulit:"Sulit"};
/* ringkasan apa yang berhasil dibaca Dea dari tautan/gambar/caption */
function bacaInfo(j){
  var b=j.baca;if(!b)return"";var SUM={halaman:"halaman postingan",embed:"halaman embed Instagram",cadangan:"layanan pratinjau cadangan",unggahan:"gambar unggahan",gambar:"tautan gambar"};
  var bagian=[b.gambar+" gambar",b.caption>0?"caption "+b.caption+" karakter":"tanpa caption"];
  return'<p class="meta"><b>Dea membaca:</b> '+esc(bagian.join(" + "))+(b.dari&&b.dari.length?" (dari "+esc(b.dari.map(function(x){return SUM[x]||x}).join(", "))+")":"")+"."+(b.caption<30?" Caption tidak terbaca: tempel caption di kolom Caption agar hasil lebih akurat.":"")+"</p>"}
/* acara yang mirip tetapi tanggalnya berbeda (kemungkinan diundur/dimajukan) */
function miripInfo(j,e){
  if(j.duplikat||!last||!last.rows||!C.mungkinSama)return"";var m=C.mungkinSama(last.rows,e);last.mirip=m;if(!m.length)return"";
  return'<div style="margin:8px 0;padding:10px;border-radius:10px;border:1px solid var(--err)"><p class="meta"><b>Mirip event yang sudah ada, tetapi tanggalnya berbeda.</b> Bila jadwalnya diundur/dimajukan, perbarui event lamanya (jangan buat baru). Bila ini edisi lain, simpan sebagai event baru.</p>'+
    m.map(function(x,i){return'<p class="meta" style="margin:6px 0">“'+esc(x.title)+'” · '+esc(x.event_date)+(x.end_date?" s/d "+esc(x.end_date):"")+" · "+(x.status==="published"?"terbit":"draft")+' <button class="btn ghost sm epSoft" data-i="'+i+'" type="button">Perbarui yang ini</button></p>'}).join("")+"</div>"}
function preview(j){
  var e=j.event;if(last)last.j=j;var adaP=(last&&last.blobs.length)||(e.posters||[]).length,adaO=!!(e.organizer&&String(e.organizer).trim());
  var syarat='<p class="meta"><b>Syarat terbit:</b> poster '+(adaP?"✓":"✗ belum terbaca")+" · penyelenggara "+(adaO?"✓":"✗ kosong")+(adaP&&adaO?". Siap terbit.":". Lengkapi di bawah, atau simpan sebagai draft.")+"</p>"+
    (adaO?"":'<label class="f">Penyelenggara<input id="epOrg" type="text" maxlength="120" placeholder="Nama penyelenggara"></label>')+
    (adaP?"":'<label class="f">Unggah poster (agar bisa terbit)<input id="epPf" type="file" accept="image/jpeg,image/png,image/webp"></label>');
  var gunung=e.category==="naikgunung",tgl=!!(last&&last.tgl&&last.dupRow);
  var rowsHtml=[["Judul",e.title],["Kategori",CATL[e.category]||e.category],["Kota",e.city],["Tanggal",e.event_date+(e.end_date?" s/d "+e.end_date:"")],[gunung?"Basecamp / titik kumpul":"Tempat",e.venue]]
    .concat(gunung?[["Gunung",e.mountain],["Ketinggian",e.altitude_mdpl?e.altitude_mdpl+" mdpl":""],["Kesulitan",DIFL[e.difficulty]||""],["Durasi",e.duration],["Kuota",e.quota?e.quota+" peserta":""],["WhatsApp",e.contact_wa]]:[])
    .concat([["Harga",e.price_label],["Penyelenggara",e.organizer]]).concat(gunung?[]:[["Line-up",e.lineup]]).concat([["Deskripsi",e.description],["Akun IG",e.source_ig&&"@"+e.source_ig]])
    .map(function(r){return"<tr><td style='opacity:.7;padding-right:10px;vertical-align:top'>"+r[0]+"</td><td>"+(r[1]?esc(r[1]):"<i>kosong</i>")+"</td></tr>"}).join("");
  show('<h3>Pratinjau (draft)</h3>'+bacaInfo(j)+'<table style="width:100%;font-size:.92em">'+rowsHtml+"</table>"+
    '<p class="meta">'+(j.gambar>1?"Dea membaca "+j.gambar+" gambar/slide sekaligus. ":"")+'Teks yang terbaca di poster: '+esc(j.teks||"-")+"</p>"+
    (e.catatan&&e.catatan.length?'<p class="meta">Catatan: '+esc(e.catatan.join("; "))+"</p>":"")+
    (j.duplikat?'<p class="meta" style="color:var(--err)"><b>Sudah ada:</b> "'+esc(j.duplikat.title)+'" ('+esc(j.duplikat.event_date)+"). Tidak disimpan sebagai event baru.</p>"+fillInfo(e):(tgl?'<p class="meta"><b>Memperbarui:</b> “'+esc(last.dupRow.title)+'” ('+esc(last.dupRow.event_date)+', '+(last.dupRow.status==="published"?"terbit":"draft")+')</p>'+fillInfo(e,last.dupRow)+'<div class="row" style="gap:8px"><button class="btn ghost sm" id="epSoftX" type="button">Batal, buat sebagai event baru</button></div>':miripInfo(j,e)))+
    syarat+'<div class="row" style="gap:8px"><button class="btn pri sm" id="epPub" type="button"'+(j.duplikat||tgl?" disabled":"")+'>Simpan &amp; terbitkan</button><button class="btn ghost sm" id="epSave" type="button"'+(j.duplikat||tgl?" disabled":"")+'>Simpan sebagai draft</button><button class="btn ghost sm" id="epBack" type="button">Batal</button></div>'+
    '<p class="meta">“Terbitkan” langsung tayang di situs utama. Syaratnya penyelenggara dan poster ada; bila tidak lengkap, otomatis disimpan sebagai draft.</p>');
  $("epBack").onclick=function(){last=null;form()};$("epSave").onclick=function(){simpan(false)};$("epPub").onclick=function(){simpan(true)};if($("epFill"))$("epFill").onclick=lengkapi;if($("epUpd"))$("epUpd").onclick=perbarui;
  [].forEach.call(box.querySelectorAll(".epSoft"),function(b){b.onclick=function(){var r=(last.mirip||[])[+b.getAttribute("data-i")];if(!r)return;last.dupRow=r;last.tgl=true;preview(j)}});
  if($("epSoftX"))$("epSoftX").onclick=function(){last.tgl=false;last.dupRow=null;preview(j)}}

function simpan(terbit){
  if(busy||!last)return;
  if(terbit&&!window.confirm("Terbitkan event ini ke situs utama sekarang?"))return;
  busy=true;$("epSave").disabled=true;if($("epPub"))$("epPub").disabled=true;
  var e=last.ev,og=$("epOrg"),pf=$("epPf")&&$("epPf").files[0];
  if(og&&og.value.trim())e.organizer=og.value.trim().slice(0,120);
  /* cek duplikat lagi dari database tepat sebelum menyimpan */
  Promise.resolve(pf?kecil(pf).then(function(b){last.blobs=[b]}):0).then(function(){return window.KOTA_AUTO?KOTA_AUTO.pastikan(e):0}).then(function(){return U().allEvents()}).then(function(fresh){
    var d=C.cariDuplikat(fresh,e);if(d)throw new Error('Sudah ada: "'+d.title+'". Tidak disimpan.');
    return kumpulPoster(e,0).then(function(us){var poster=us[0]||"";
      var row=C.buatBaris(Object.assign({},e,{status:terbit?"published":"draft"}),poster,{semuaDraft:!terbit});
      row.extra_posters=poster?us.slice(1):[];
      return sbc.from("events").insert(row).then(function(r){if(r.error)throw new Error(/duplicate|unique/i.test(r.error.message)?"Sudah ada (duplikat).":r.error.message);last.tayang=row.status==="published";last.nExtra=row.extra_posters.length;return poster})})
  }).then(function(poster){
    show('<h3>Event dari Poster</h3><p class="meta"><b>'+(last&&last.tayang?"Terbit di situs utama":"Tersimpan sebagai draft")+':</b> '+esc(e.title)+" — "+esc(e.city)+", "+esc(e.event_date)+(poster?(last&&last.nExtra?" · +"+last.nExtra+" poster tambahan":""):" · tanpa poster (unggah manual)")+'</p><div class="row" style="gap:8px"><button class="btn pri sm" id="epMore" type="button">Baca poster lain</button><button class="btn ghost sm" id="epReload" type="button">Muat ulang daftar</button></div>');
    $("epMore").onclick=function(){form()};$("epReload").onclick=function(){location.reload()};say(last&&last.tayang?"Event terbit.":"Draft event tersimpan.","ok");last=null})
  .catch(function(er){say(er.message,"err");if($("epSave"))$("epSave").disabled=false;if($("epPub"))$("epPub").disabled=false;var p=document.createElement("p");p.className="meta";p.style.color="var(--err)";p.textContent=er.message;box.appendChild(p)})
  .then(function(){busy=false})}

function init(){
  var hd=document.querySelector("#aiEvtHd"),row=hd&&hd.querySelector(".row");
  if(!row||$("epBtn")||!U())return;
  var b=document.createElement("button");b.type="button";b.id="epBtn";b.className="btn ghost sm";b.textContent="Event dari Poster";
  b.title="Unggah poster atau tempel tautan postingan; Dea membacanya dan menyiapkan draft (khusus Pemilik)";
  var ref=$("eaBtn");row.insertBefore(b,ref?ref.nextSibling:row.firstChild);
  box=document.createElement("div");box.id="epBox";box.className="card sc";box.hidden=true;hd.parentNode.insertBefore(box,hd.nextSibling);
  b.onclick=function(){if(box.hidden||!last)form();else box.hidden=!box.hidden}}
var tries=0,iv=setInterval(function(){tries++;var A=window.IB_ADMIN;
  if(A&&U()){clearInterval(iv);if(A.owner)init()}else if(tries>60)clearInterval(iv)},250);
})();
