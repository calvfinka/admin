/* Tombol "Lengkapi dengan Dea" (Kelola Postingan, khusus Pemilik): Dea memindai event mendatang yang kolomnya masih kosong,
   mencari sumbernya di internet (Worker /event-lengkapi), lalu menampilkan USULAN. Pemilik mencentang yang mau diisi.
   Aturan: hanya mengisi kolom KOSONG (dibaca ulang dari database tepat sebelum menyimpan, jadi tidak pernah menimpa isi yang sudah ada);
   judul, tanggal mulai, kota, kategori, status, dan slug tidak disentuh; setiap usulan menyertakan tautan sumbernya.
   Memakai pembantu dari admin-event-auto.js (window.EVT_AUTO_UI) dan skor kelengkapan window.IBC (admin-complete.js). */
(function(){
var C=window.EVT_AUTO,sbc=window.sb;if(!C||!sbc)return;
var $=function(i){return document.getElementById(i)},esc=window.esc||function(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})};
var BATCH=4,MAXDAY=40,busy=false,box=null,cities=[],rows=[],hasil={},bel,sudahCatat={};
function U(){return window.EVT_AUTO_UI}
function say(t,k){if(window.msg)window.msg(t,k)}
var LBL={organizer:"Penyelenggara",price_label:"Harga",lineup:"Line-up",genre:"Genre",description:"Deskripsi",ticket_url:"Link tiket",source_ig:"Akun IG",end_date:"Tanggal selesai",poster_url:"Poster"};
var KOL=["organizer","price_label","lineup","genre","description","ticket_url","source_ig","end_date","poster_url"];
var COLS="id,title,city_id,event_date,end_date,status,category,description,price_label,venue,organizer,lineup,genre,ticket_url,source_ig,poster_url,extra_posters";
function T(v){return String(v==null?"":v).trim()}
/* buang parameter pelacak (utm_*, fbclid, gclid, igshid, dll.) dari link tiket; link inti tetap sama */
function bersihUrl(u){try{var x=new URL(String(u));Array.from(x.searchParams.keys()).forEach(function(k){if(/^(utm_|fbclid$|gclid$|igshid$|igsh$|mc_eid$|mc_cid$|_hsenc$|_hsmi$|ref_src$)/i.test(k))x.searchParams.delete(k)});x.hash="";return x.toString()}catch(e){return String(u)}}
function errTeks(er){var m=(er&&(er.message||er.details||er.hint))||String(er||"");
  if(/row-level security|permission denied|not authorized|jwt/i.test(m))return"Ditolak database: akun ini tidak punya izin mengubah event (RLS/sesi). Masuk ulang lalu coba lagi. ["+m.slice(0,120)+"]";
  if(/Failed to fetch|NetworkError|network/i.test(m))return"Koneksi ke database terputus. Cek sinyal lalu coba lagi.";
  if(/check constraint|violates|invalid input|value too long/i.test(m))return"Database menolak isiannya: "+m.slice(0,160);
  return m.slice(0,200)||"Gagal tanpa keterangan."}
/* kolom kosong sebuah event; aturan SAMA dengan worker/event-lengkapi.js kolomKosong. Event lari tidak butuh line-up; tanggal selesai kosong dianggap sama dengan tanggal mulai (bukan kolom kosong). */
function kosong(e){
  var pam=e.category==="pameran",gn=e.category==="naikgunung",out=[];
  KOL.forEach(function(k){
    if((pam||gn)&&(k==="lineup"||k==="genre"))return;if(e.category==="lari"&&k==="lineup")return;if(k==="end_date")return;if(k==="genre"&&e.category!=="konser")return;
    var v=e[k],ok;
    if(k==="end_date")ok=!T(v);else if(k==="price_label")ok=!T(v)||/menyusul/i.test(v);else if(k==="lineup")ok=!T(v)||/menyusul/i.test(v);else if(k==="description")ok=T(v).length<50;else ok=!T(v);
    if(ok)out.push(k)});
  return out}
function cityName(id){var c=cities.filter(function(x){return String(x.id)===String(id)})[0];return c?c.name:""}
function tried(id){try{var t=+localStorage.getItem("gwm_lkp_"+id)||0;return t&&Date.now()-t<3*864e5}catch(e){return false}}
function markTried(id){try{localStorage.setItem("gwm_lkp_"+id,String(Date.now()))}catch(e){}}
function quota(add){try{var k="gwm_lkp_day_"+U().tdy(),n=+localStorage.getItem(k)||0;if(add)localStorage.setItem(k,String(n+add));return n}catch(e){return 0}}
function show(h){box.hidden=false;box.innerHTML=h}
function pct(e){return window.IBC?window.IBC.score(e,e.category).pct:null}

/* kandidat: event mendatang (belum lewat) dengan kolom kosong; terbit dulu, lalu yang paling dekat, lalu yang paling kosong */
function kandidat(){
  var t=U().tdy();
  return rows.filter(function(e){return e.event_date>=t&&e.category!=="naikgunung"&&kosong(e).length&&!tried(e.id)})
    .map(function(e){return{e:e,n:kosong(e).length}})
    .sort(function(a,b){return(a.e.status==="published"?0:1)-(b.e.status==="published"?0:1)||a.e.event_date.localeCompare(b.e.event_date)||b.n-a.n})
    .map(function(x){return x.e})}

function intro(msg){
  show('<h3>Lengkapi dengan Dea</h3><p class="meta">Memindai event…</p>');
  U().token().then(function(){return Promise.all([U().allEvents(),sbc.from("cities").select("id,name").order("name")])}).then(function(r){
    rows=r[0];if(r[1].error)throw r[1].error;cities=r[1].data||[];
    var k=kandidat(),all=rows.filter(function(e){return e.event_date>=U().tdy()&&e.category!=="naikgunung"&&kosong(e).length}).length,sisa=Math.max(0,MAXDAY-quota());
    var pilih=[4,8,12].filter(function(n){return n<=Math.max(4,Math.min(k.length,sisa))});
    if(!pilih.length)pilih=[4];
    show('<h3>Lengkapi dengan Dea</h3><p class="meta">Dea mencari sumber tiap event di internet, lalu mengusulkan isian untuk <b>kolom yang kosong saja</b> (penyelenggara, harga, line-up, genre, deskripsi, link tiket, akun IG, tanggal selesai, poster). Hanya yang tertulis di sumbernya yang diusulkan, dan kamu yang menyetujui. Judul, tanggal mulai, kota, dan status tidak diubah.</p>'+
     '<p class="meta"><b>'+all+'</b> event mendatang punya kolom kosong'+(all>k.length?" ("+(all-k.length)+" baru dicoba dalam 3 hari terakhir, dilewati)":"")+'. Sisa jatah pencarian hari ini: <b>'+sisa+'</b> event.</p>'+
     (msg?'<p class="meta" style="color:var(--err)">'+esc(msg)+'</p>':'')+
     (k.length&&sisa?'<label class="f">Berapa event diproses sekarang<select id="lkN">'+pilih.map(function(n){return'<option value="'+n+'">'+n+' event (sekitar '+Math.ceil(n/BATCH)*40+' detik)</option>'}).join("")+'</select></label>':'<p class="meta">'+(k.length?"Jatah hari ini habis. Lanjutkan besok.":"Tidak ada event mendatang yang perlu dilengkapi.")+'</p>')+
     '<div class="row" style="gap:8px">'+(k.length&&sisa?'<button class="btn pri sm" id="lkGo" type="button">Mulai</button>':'')+'<button class="btn ghost sm" id="lkX" type="button">Tutup</button></div>');
    $("lkX").onclick=function(){box.hidden=true};if($("lkGo"))$("lkGo").onclick=function(){jalan(k.slice(0,+$("lkN").value))}
  }).catch(function(e){show('<h3>Lengkapi dengan Dea</h3><p class="meta" style="color:var(--err)">'+esc((e&&e.message)||"Gagal membaca event.")+'</p><div class="row"><button class="btn ghost sm" id="lkX" type="button">Tutup</button></div>');$("lkX").onclick=function(){box.hidden=true}})}

function jalan(list){
  if(busy)return;busy=true;hasil={};var t0=Date.now(),tahap="mulai";
  var batches=[],i;for(i=0;i<list.length;i+=BATCH)batches.push(list.slice(i,i+BATCH));
  var done=0,tok,gagal=null,style=C.pilihGaya(rows,5);bel=undefined;
  function prog(){show('<h3>Lengkapi dengan Dea</h3><p class="meta">Dea mencari sumber… '+done+" dari "+list.length+' event selesai. Jangan tutup halaman ini.</p><progress max="'+list.length+'" value="'+done+'" style="width:100%"></progress>')}
  function kirim(b){
    var ctl=new AbortController(),to=setTimeout(function(){ctl.abort()},120000);
    return fetch(U().WORKER.replace(/event-auto$/,"event-lengkapi"),{method:"POST",signal:ctl.signal,headers:{"Content-Type":"application/json",Authorization:"Bearer "+tok},
      body:JSON.stringify({today:U().tdy(),style:style,belajar:bel,events:b.map(function(e){return{id:e.id,title:e.title,city:cityName(e.city_id),category:e.category,event_date:e.event_date,end_date:e.end_date,organizer:e.organizer,price_label:e.price_label,lineup:e.lineup,genre:e.genre,description:e.description,ticket_url:e.ticket_url,source_ig:e.source_ig,poster_url:e.poster_url||""}})})})
    .then(function(res){clearTimeout(to);return res.json().catch(function(){return{}}).then(function(j){if(!res.ok||!j.ok)throw new Error(j.message||("Worker menolak (HTTP "+res.status+")"));return j})},function(er){clearTimeout(to);throw new Error(er&&er.name==="AbortError"?"Pencarian terlalu lama.":"Worker tidak terjangkau.")})}
  prog();
  U().token().then(function(t){tok=t;tahap="cari sumber";
    return (window.DEA_BELAJAR?DEA_BELAJAR.kirim():Promise.resolve()).then(function(b){bel=b;
    return batches.reduce(function(p,b){return p.then(function(){if(gagal)return;
      return kirim(b).then(function(j){(j.hasil||[]).forEach(function(h){if(h.fields&&h.fields.ticket_url&&h.fields.ticket_url.value)h.fields.ticket_url.value=bersihUrl(h.fields.ticket_url.value);if(h.fields&&h.fields.poster_url&&h.fields.poster_url.value)h.fields.poster_url.value=bersihUrl(h.fields.poster_url.value);hasil[h.id]=h;markTried(h.id)});quota(b.length);done+=b.length;prog()},function(er){gagal=er.message})})},Promise.resolve())})
  }).then(hasilUi).catch(function(er){gagal=gagal||(er&&er.message)||"Gagal.";hasilUi()}).then(function(){busy=false;if(gagal)say(gagal,"err");
    var ids=Object.keys(hasil),isi=0,gs=[];ids.forEach(function(id){isi+=Object.keys(hasil[id].fields||{}).length;if(hasil[id].gagal)gs.push(id+":"+hasil[id].gagal)});
    if(window.DEA_LOG)DEA_LOG.tulis({aksi:"lengkapi_cari",status:gagal?(ids.length?"sebagian":"gagal"):(gs.length?"sebagian":"ok"),ringkas:(gagal?"Berhenti di tahap "+tahap+": "+gagal+". ":"")+ids.length+" dari "+list.length+" event diperiksa, "+isi+" isian diusulkan.",ms:Date.now()-t0,detail:{diminta:list.length,diperiksa:ids.length,isian:isi,tahap:tahap,galat:gagal,gagalPerEvent:gs}})});
  function hasilUi(){tampil(gagal)}
}

function ringkas(v){v=String(v);return v.length>160?v.slice(0,160)+"…":v}
function tampil(gagal){
  var ids=Object.keys(hasil),cards=[],adaIsi=0;
  ids.forEach(function(id){
    var h=hasil[id],e=rows.filter(function(x){return String(x.id)===String(id)})[0];if(!e)return;
    var ks=Object.keys(h.fields||{});adaIsi+=ks.length;
    cards.push('<div class="card" style="margin:8px 0;padding:10px" data-id="'+esc(id)+'"><b>'+esc(e.title)+'</b> <span class="meta">· '+esc(cityName(e.city_id))+" · "+esc(e.event_date)+" · "+(e.status==="published"?"Terbit":"Draft")+(pct(e)!=null?" · lengkap "+pct(e)+"%":"")+'</span>'+
      (ks.length?ks.map(function(k){var f=h.fields[k];return'<label style="display:flex;gap:8px;align-items:flex-start;margin:6px 0"><input type="checkbox" class="lkC" data-k="'+k+'"'+(window.DEA_BELAJAR&&DEA_BELAJAR.ragu(k)?"":" checked")+'><span><b>'+esc(LBL[k]||k)+'</b>'+(window.DEA_BELAJAR&&DEA_BELAJAR.ragu(k)?' <span class="meta">(tidak dicentang: kolom ini sering kamu buang)</span>':"")+'<br>'+(k==="poster_url"?'<img src="'+esc(f.value)+'" alt="Pratinjau poster usulan" loading="lazy" referrerpolicy="no-referrer" style="max-width:140px;max-height:180px;border-radius:8px;display:block;margin:4px 0" onerror="this.style.display=\'none\'">':'')+'<span class="meta">'+(k==="poster_url"?"Baru: gambar ini diunduh lalu disimpan ke penyimpanan poster saat kamu menyetujui":"Baru: "+esc(ringkas(f.value)))+'</span><br><a class="meta" href="'+esc(f.source)+'" target="_blank" rel="noopener noreferrer">sumber: '+esc((function(){try{return new URL(f.source).hostname.replace(/^www\./,"")}catch(x){return f.source}})())+'</a></span></label>'}).join("")+'<div class="row"><button class="btn pri sm lkApply" type="button">Isi yang dicentang</button></div>':'<p class="meta">Belum ada yang terbukti di sumber.</p>')+
      ((h.catatan||[]).length?'<p class="meta">'+esc(h.catatan.join("; "))+"</p>":"")+(h.gagal?'<p class="meta" style="color:var(--err)">'+(h.gagal==="search"?"Pencarian gagal.":"Model gagal membaca sumber.")+"</p>":"")+"</div>")});
  show('<h3>Lengkapi dengan Dea</h3>'+(gagal?'<p class="meta" style="color:var(--err)">Berhenti di tengah: '+esc(gagal)+'. Hasil yang sudah ada tetap ditampilkan.</p>':"")+
    '<p class="meta">'+ids.length+" event diperiksa, "+adaIsi+" isian bisa diusulkan. Tidak ada yang tersimpan sampai kamu menekan <b>Isi yang dicentang</b>; kolom yang sudah terisi tidak akan diubah.</p>"+cards.join("")+
    '<div class="row" style="gap:8px">'+(adaIsi?'<button class="btn pri sm" id="lkAll" type="button">Isi semua yang dicentang</button>':"")+'<button class="btn ghost sm" id="lkAgain" type="button">Proses event berikutnya</button><button class="btn ghost sm" id="lkReload" type="button">Muat ulang daftar</button></div>');
  [].forEach.call(box.querySelectorAll(".lkApply"),function(b){b.onclick=function(){terapkan([b.closest("[data-id]")])}});
  if($("lkAll"))$("lkAll").onclick=function(){terapkan([].slice.call(box.querySelectorAll("[data-id]")))};
  $("lkAgain").onclick=function(){intro()};$("lkReload").onclick=function(){location.reload()}}

/* simpan: baca ulang baris dari database, isi hanya kolom yang MASIH kosong. Hasil dicek ulang (select) agar "tidak ada galat" tidak dikira "tersimpan". */
function simpanSatu(card){
  var id=card.getAttribute("data-id"),h=hasil[id],pilih=[].slice.call(card.querySelectorAll(".lkC:checked")).map(function(x){return x.getAttribute("data-k")});
  var titleDefault=(rows.filter(function(x){return String(x.id)===String(id)})[0]||{}).title||("#"+id);
  var buang=[].slice.call(card.querySelectorAll(".lkC:not(:checked)")).map(function(x){return x.getAttribute("data-k")});
  if(!pilih.length)return Promise.resolve({id:id,title:titleDefault,diisi:[],lewat:[],tolak:[],err:"",diisiK:[],buang:buang});
  return sbc.from("events").select(COLS).eq("id",id).maybeSingle().then(function(r){
    if(r.error)throw r.error;
    if(!r.data)throw new Error("Event tidak ditemukan di database (mungkin sudah dihapus).");
    var row=r.data,ok=kosong(row),p={},lewat=[],tolak=[],posterSrc="";
    pilih.forEach(function(k){
      var f=h.fields[k];
      if(!f){tolak.push(LBL[k]+": tidak ada usulan");return}
      if(ok.indexOf(k)<0){lewat.push(LBL[k]);return}
      var v=f.value;
      if(k==="source_ig")v=String(v).replace(/^@/,"");
      if(k==="end_date"&&!(v>row.event_date)){tolak.push(LBL[k]+": tanggal selesai harus setelah tanggal mulai");return}
      if(k==="ticket_url"){v=bersihUrl(v);if(!/^https:\/\//.test(v)){tolak.push(LBL[k]+": harus diawali https://");return}}
      if(k==="poster_url"){v=bersihUrl(v);if(!/^https:\/\//.test(v)){tolak.push(LBL[k]+": harus diawali https://");return}posterSrc=v;return}
      p[k]=v});
    return(posterSrc?U().token().then(function(tok){return U().simpanPoster({title:row.title,posters:[posterSrc]},tok)}).then(function(u){if(u)p.poster_url=u;else tolak.push(LBL.poster_url+": gambar gagal diunduh dari sumber, poster tidak diisi")}):Promise.resolve()).then(function(){
    var ks=Object.keys(p);
    if(!ks.length)return{id:id,title:row.title,diisi:[],lewat:lewat,tolak:tolak,err:"",diisiK:[],buang:buang};
    return sbc.from("events").update(p).eq("id",id).select("id,"+ks.join(",")).then(function(u){
      if(u.error)throw u.error;
      if(!u.data||!u.data.length)throw new Error("Database tidak mengubah baris apa pun (0 baris). Biasanya karena izin/RLS atau sesi login habis. Masuk ulang lalu coba lagi.");
      var got=u.data[0],tdk=ks.filter(function(k){return T(got[k])!==T(p[k])});
      if(tdk.length)throw new Error("Tersimpan tetapi nilainya tidak cocok setelah dibaca ulang: "+tdk.map(function(k){return LBL[k]}).join(", "));
      /* perbarui salinan lokal agar daftar tidak basi */
      rows.forEach(function(x){if(String(x.id)===String(id))ks.forEach(function(k){x[k]=p[k]})});
      return{id:id,title:row.title,diisi:ks.map(function(k){return LBL[k]}),lewat:lewat,tolak:tolak,err:"",diisiK:ks,buang:buang}})})})}
function ringkasHasil(rs){
  var tot=0,adaErr=0,adaLewat=0,h='';
  rs.forEach(function(r){tot+=r.diisi.length;if(r.err)adaErr++;if(r.lewat.length||r.tolak.length)adaLewat++;
    h+='<li><b>'+esc(r.title)+'</b>: '+(r.err?'<span style="color:var(--err)">GAGAL. '+esc(r.err)+'</span>':
      (r.diisi.length?'<span style="color:var(--ok,inherit)">terisi '+esc(r.diisi.join(", "))+'</span>':'tidak ada yang diisi')+
      (r.lewat.length?'. Dilewati karena kolomnya sudah terisi di database: '+esc(r.lewat.join(", ")):'')+
      (r.tolak.length?'. Ditolak: '+esc(r.tolak.join("; ")):''))+'</li>'});
  return{tot:tot,adaErr:adaErr,html:h,
    judul:adaErr?(tot?"Sebagian berhasil, "+adaErr+" event gagal":"Gagal, tidak ada yang tersimpan"):(tot?tot+" isian berhasil disimpan":"Tidak ada yang berubah")}}
/* Dea belajar: kolom yang tersimpan = diterima; kolom yang tidak dicentang = dibuang. Yang gagal/dilewati tidak dihitung. Tiap pasangan dicatat sekali. */
function catatKeputusan(rs){
  if(!window.DEA_BELAJAR)return;var dk=[];
  rs.forEach(function(r){var h=hasil[r.id];if(!h||!h.fields||r.err)return;
    [[r.diisiK,true],[r.buang,false]].forEach(function(p){(p[0]||[]).forEach(function(k){var f=h.fields[k],kk=r.id+":"+k;if(!f||sudahCatat[kk])return;sudahCatat[kk]=1;dk.push({aksi:"event_lengkapi",kolom:k,sumber:f.source,diterima:p[1],ref:r.id})})})});
  if(dk.length)DEA_BELAJAR.catat(dk)}
function terapkan(cards){
  if(busy)return;
  var pub=cards.filter(function(c){var e=rows.filter(function(x){return String(x.id)===c.getAttribute("data-id")})[0];return e&&e.status==="published"&&c.querySelector(".lkC:checked")}).length;
  if(!cards.some(function(c){return c.querySelector(".lkC:checked")}))return say("Centang dulu isian yang mau diisi.","err");
  if(!window.confirm("Isi kolom kosong pada "+cards.length+" event"+(pub?" ("+pub+" sudah TERBIT, perubahan langsung tampil di situs)":"")+"?"))return;
  busy=true;[].forEach.call(box.querySelectorAll("button"),function(b){b.disabled=true});
  var st=document.createElement("p");st.className="meta";st.id="lkSt";st.textContent="Menyimpan…";box.insertBefore(st,box.children[1]);
  var rs=[],tSimpan=Date.now();
  cards.reduce(function(p,c){return p.then(function(){
    return simpanSatu(c).then(function(r){rs.push(r);
      if(r.diisi.length){c.style.opacity=".55";var k=c.querySelector(".lkApply");if(k)k.textContent="Terisi"}
      else if(r.lewat.length&&!r.tolak.length){var k2=c.querySelector(".lkApply");if(k2)k2.textContent="Sudah terisi"}},
    function(er){rs.push({id:c.getAttribute("data-id"),title:(rows.filter(function(x){return String(x.id)===c.getAttribute("data-id")})[0]||{}).title||"Event",diisi:[],lewat:[],tolak:[],err:errTeks(er)})})})},Promise.resolve()).then(function(){
    busy=false;[].forEach.call(box.querySelectorAll("button"),function(b){b.disabled=false});
    catatKeputusan(rs);
    var R=ringkasHasil(rs),old=$("lkSt");if(old)old.remove();var oh=$("lkRes");if(oh)oh.remove();
    var d=document.createElement("div");d.id="lkRes";d.setAttribute("role","status");d.style.cssText="margin:8px 0;padding:10px;border-radius:10px;border:1px solid "+(R.adaErr?"var(--err)":"var(--ok,currentColor)");
    d.innerHTML='<b style="color:'+(R.adaErr?"var(--err)":"var(--ok,inherit)")+'">'+esc(R.judul)+'</b><ul style="margin:6px 0 0 18px;padding:0">'+R.html+'</ul>';
    box.insertBefore(d,box.children[1]);
    try{d.scrollIntoView({behavior:"smooth",block:"start"})}catch(e){window.scrollTo(0,0)}
    say(R.judul+".",R.adaErr?"err":"ok");
    if(window.DEA_LOG)DEA_LOG.tulis({aksi:"lengkapi_simpan",status:R.adaErr?(R.tot?"sebagian":"gagal"):"ok",ringkas:R.judul+".",ms:Date.now()-tSimpan,detail:{isian:R.tot,event:rs.map(function(r){return{judul:r.title,diisi:r.diisi,dilewati:r.lewat,ditolak:r.tolak,galat:r.err}})}});
    /* sukses penuh: pindah ke daftar berikutnya (pindai ulang dari database) kecuali dibatalkan */
    if(!R.adaErr&&R.tot>0){
      var cancel=document.createElement("a");cancel.href="#";cancel.textContent="Tetap di sini";cancel.style.marginLeft="8px";
      var note=document.createElement("p");note.className="meta";note.textContent="Memuat ulang daftar event dalam 3 detik…";note.appendChild(cancel);d.appendChild(note);
      var tm=setTimeout(function(){location.reload()},3000);
      cancel.onclick=function(e){e.preventDefault();clearTimeout(tm);note.textContent="Daftar tidak dimuat ulang. Tekan Muat ulang daftar bila perlu."}}
  })}

function init(){
  var hd=document.querySelector("#aiEvtHd"),row=hd&&hd.querySelector(".row");
  if(!row||$("lkBtn")||!U())return;
  var b=document.createElement("button");b.type="button";b.id="lkBtn";b.className="btn ghost sm";b.textContent="Lengkapi dengan Dea";
  b.title="Dea mencari data untuk event yang kolomnya masih kosong; kamu menyetujui sebelum disimpan (khusus Pemilik)";
  var ref=$("epBtn")||$("eaBtn");row.insertBefore(b,ref?ref.nextSibling:row.firstChild);
  box=document.createElement("div");box.id="lkBox";box.className="card sc";box.hidden=true;hd.parentNode.insertBefore(box,hd.nextSibling);
  b.onclick=function(){if(busy)return;if(!box.hidden&&Object.keys(hasil).length)box.hidden=true;else intro()}}
var tries=0,iv=setInterval(function(){tries++;var A=window.IB_ADMIN;
  if(A&&U()){clearInterval(iv);if(A.owner)init()}else if(tries>60)clearInterval(iv)},250);
})();
