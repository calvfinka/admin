/* Tombol "Lengkapi dengan Dea" (Kelola Postingan, khusus Pemilik): Dea memindai event mendatang yang kolomnya masih kosong,
   mencari sumbernya di internet (Worker /event-lengkapi), lalu menampilkan USULAN. Pemilik mencentang yang mau diisi.
   Aturan: hanya mengisi kolom KOSONG (dibaca ulang dari database tepat sebelum menyimpan, jadi tidak pernah menimpa isi yang sudah ada);
   judul, tanggal mulai, kota, kategori, status, dan slug tidak disentuh; setiap usulan menyertakan tautan sumbernya.
   Memakai pembantu dari admin-event-auto.js (window.EVT_AUTO_UI) dan skor kelengkapan window.IBC (admin-complete.js). */
(function(){
var C=window.EVT_AUTO,sbc=window.sb;if(!C||!sbc)return;
var $=function(i){return document.getElementById(i)},esc=window.esc||function(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})};
var BATCH=4,MAXDAY=40,busy=false,box=null,cities=[],rows=[],hasil={};
function U(){return window.EVT_AUTO_UI}
function say(t,k){if(window.msg)window.msg(t,k)}
var LBL={organizer:"Penyelenggara",price_label:"Harga",lineup:"Line-up",genre:"Genre",description:"Deskripsi",ticket_url:"Link tiket",source_ig:"Akun IG",end_date:"Tanggal selesai"};
var KOL=["organizer","price_label","lineup","genre","description","ticket_url","source_ig","end_date"];
var COLS="id,title,city_id,event_date,end_date,status,category,description,price_label,venue,organizer,lineup,genre,ticket_url,source_ig,poster_url,extra_posters";
function T(v){return String(v==null?"":v).trim()}
/* kolom kosong sebuah event; aturan SAMA dengan worker/event-lengkapi.js kolomKosong */
function kosong(e){
  var pam=e.category==="pameran",gn=e.category==="naikgunung",out=[];
  KOL.forEach(function(k){
    if((pam||gn)&&(k==="lineup"||k==="genre"))return;if(k==="genre"&&e.category!=="konser")return;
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
    show('<h3>Lengkapi dengan Dea</h3><p class="meta">Dea mencari sumber tiap event di internet, lalu mengusulkan isian untuk <b>kolom yang kosong saja</b> (penyelenggara, harga, line-up, genre, deskripsi, link tiket, akun IG, tanggal selesai). Hanya yang tertulis di sumbernya yang diusulkan, dan kamu yang menyetujui. Judul, tanggal mulai, kota, dan status tidak diubah.</p>'+
     '<p class="meta"><b>'+all+'</b> event mendatang punya kolom kosong'+(all>k.length?" ("+(all-k.length)+" baru dicoba dalam 3 hari terakhir, dilewati)":"")+'. Sisa jatah pencarian hari ini: <b>'+sisa+'</b> event.</p>'+
     (msg?'<p class="meta" style="color:var(--err)">'+esc(msg)+'</p>':'')+
     (k.length&&sisa?'<label class="f">Berapa event diproses sekarang<select id="lkN">'+pilih.map(function(n){return'<option value="'+n+'">'+n+' event (sekitar '+Math.ceil(n/BATCH)*40+' detik)</option>'}).join("")+'</select></label>':'<p class="meta">'+(k.length?"Jatah hari ini habis. Lanjutkan besok.":"Tidak ada event mendatang yang perlu dilengkapi.")+'</p>')+
     '<div class="row" style="gap:8px">'+(k.length&&sisa?'<button class="btn pri sm" id="lkGo" type="button">Mulai</button>':'')+'<button class="btn ghost sm" id="lkX" type="button">Tutup</button></div>');
    $("lkX").onclick=function(){box.hidden=true};if($("lkGo"))$("lkGo").onclick=function(){jalan(k.slice(0,+$("lkN").value))}
  }).catch(function(e){show('<h3>Lengkapi dengan Dea</h3><p class="meta" style="color:var(--err)">'+esc((e&&e.message)||"Gagal membaca event.")+'</p><div class="row"><button class="btn ghost sm" id="lkX" type="button">Tutup</button></div>');$("lkX").onclick=function(){box.hidden=true}})}

function jalan(list){
  if(busy)return;busy=true;hasil={};
  var batches=[],i;for(i=0;i<list.length;i+=BATCH)batches.push(list.slice(i,i+BATCH));
  var done=0,tok,gagal=null,style=C.pilihGaya(rows,5);
  function prog(){show('<h3>Lengkapi dengan Dea</h3><p class="meta">Dea mencari sumber… '+done+" dari "+list.length+' event selesai. Jangan tutup halaman ini.</p><progress max="'+list.length+'" value="'+done+'" style="width:100%"></progress>')}
  function kirim(b){
    var ctl=new AbortController(),to=setTimeout(function(){ctl.abort()},120000);
    return fetch(U().WORKER.replace(/event-auto$/,"event-lengkapi"),{method:"POST",signal:ctl.signal,headers:{"Content-Type":"application/json",Authorization:"Bearer "+tok},
      body:JSON.stringify({today:U().tdy(),style:style,events:b.map(function(e){return{id:e.id,title:e.title,city:cityName(e.city_id),category:e.category,event_date:e.event_date,end_date:e.end_date,organizer:e.organizer,price_label:e.price_label,lineup:e.lineup,genre:e.genre,description:e.description,ticket_url:e.ticket_url,source_ig:e.source_ig}})})})
    .then(function(res){clearTimeout(to);return res.json().catch(function(){return{}}).then(function(j){if(!res.ok||!j.ok)throw new Error(j.message||("Worker menolak (HTTP "+res.status+")"));return j})},function(er){clearTimeout(to);throw new Error(er&&er.name==="AbortError"?"Pencarian terlalu lama.":"Worker tidak terjangkau.")})}
  prog();
  U().token().then(function(t){tok=t;
    return batches.reduce(function(p,b){return p.then(function(){if(gagal)return;
      return kirim(b).then(function(j){(j.hasil||[]).forEach(function(h){hasil[h.id]=h;markTried(h.id)});quota(b.length);done+=b.length;prog()},function(er){gagal=er.message})})},Promise.resolve())
  }).then(hasilUi).catch(function(er){gagal=gagal||(er&&er.message)||"Gagal.";hasilUi()}).then(function(){busy=false;if(gagal)say(gagal,"err")});
  function hasilUi(){tampil(gagal)}
}

function ringkas(v){v=String(v);return v.length>160?v.slice(0,160)+"…":v}
function tampil(gagal){
  var ids=Object.keys(hasil),cards=[],adaIsi=0;
  ids.forEach(function(id){
    var h=hasil[id],e=rows.filter(function(x){return String(x.id)===String(id)})[0];if(!e)return;
    var ks=Object.keys(h.fields||{});adaIsi+=ks.length;
    cards.push('<div class="card" style="margin:8px 0;padding:10px" data-id="'+esc(id)+'"><b>'+esc(e.title)+'</b> <span class="meta">· '+esc(cityName(e.city_id))+" · "+esc(e.event_date)+" · "+(e.status==="published"?"Terbit":"Draft")+(pct(e)!=null?" · lengkap "+pct(e)+"%":"")+'</span>'+
      (ks.length?ks.map(function(k){var f=h.fields[k];return'<label style="display:flex;gap:8px;align-items:flex-start;margin:6px 0"><input type="checkbox" class="lkC" data-k="'+k+'" checked><span><b>'+esc(LBL[k]||k)+'</b><br><span class="meta">Baru: '+esc(ringkas(f.value))+'</span><br><a class="meta" href="'+esc(f.source)+'" target="_blank" rel="noopener noreferrer">sumber: '+esc((function(){try{return new URL(f.source).hostname.replace(/^www\./,"")}catch(x){return f.source}})())+'</a></span></label>'}).join("")+'<div class="row"><button class="btn pri sm lkApply" type="button">Isi yang dicentang</button></div>':'<p class="meta">Belum ada yang terbukti di sumber.</p>')+
      ((h.catatan||[]).length?'<p class="meta">'+esc(h.catatan.join("; "))+"</p>":"")+(h.gagal?'<p class="meta" style="color:var(--err)">'+(h.gagal==="search"?"Pencarian gagal.":"Model gagal membaca sumber.")+"</p>":"")+"</div>")});
  show('<h3>Lengkapi dengan Dea</h3>'+(gagal?'<p class="meta" style="color:var(--err)">Berhenti di tengah: '+esc(gagal)+'. Hasil yang sudah ada tetap ditampilkan.</p>':"")+
    '<p class="meta">'+ids.length+" event diperiksa, "+adaIsi+" isian bisa diusulkan. Tidak ada yang tersimpan sampai kamu menekan <b>Isi yang dicentang</b>; kolom yang sudah terisi tidak akan diubah.</p>"+cards.join("")+
    '<div class="row" style="gap:8px">'+(adaIsi?'<button class="btn pri sm" id="lkAll" type="button">Isi semua yang dicentang</button>':"")+'<button class="btn ghost sm" id="lkAgain" type="button">Proses event berikutnya</button><button class="btn ghost sm" id="lkReload" type="button">Muat ulang daftar</button></div>');
  [].forEach.call(box.querySelectorAll(".lkApply"),function(b){b.onclick=function(){terapkan([b.closest("[data-id]")])}});
  if($("lkAll"))$("lkAll").onclick=function(){terapkan([].slice.call(box.querySelectorAll("[data-id]")))};
  $("lkAgain").onclick=function(){intro()};$("lkReload").onclick=function(){location.reload()}}

/* simpan: baca ulang baris dari database, isi hanya kolom yang MASIH kosong */
function simpanSatu(card){
  var id=card.getAttribute("data-id"),h=hasil[id],pilih=[].slice.call(card.querySelectorAll(".lkC:checked")).map(function(x){return x.getAttribute("data-k")});
  if(!pilih.length)return Promise.resolve({id:id,n:0,lewat:0});
  return sbc.from("events").select(COLS).eq("id",id).single().then(function(r){
    if(r.error||!r.data)throw new Error("Event tidak ditemukan.");
    var row=r.data,ok=kosong(row),p={},lewat=0;
    pilih.forEach(function(k){
      var f=h.fields[k];if(!f||ok.indexOf(k)<0){lewat++;return}
      var v=f.value;
      if(k==="source_ig")v=String(v).replace(/^@/,"");
      if(k==="end_date"&&!(v>row.event_date))return;
      if(k==="ticket_url"&&!/^https:\/\//.test(v))return;
      p[k]=v});
    if(!Object.keys(p).length)return{id:id,n:0,lewat:lewat,title:row.title};
    return sbc.from("events").update(p).eq("id",id).then(function(u){if(u.error)throw new Error(u.error.message);return{id:id,n:Object.keys(p).length,lewat:lewat,title:row.title,status:row.status}})})}
function terapkan(cards){
  if(busy)return;
  var pub=cards.filter(function(c){var e=rows.filter(function(x){return String(x.id)===c.getAttribute("data-id")})[0];return e&&e.status==="published"&&c.querySelector(".lkC:checked")}).length;
  if(!cards.some(function(c){return c.querySelector(".lkC:checked")}))return say("Centang dulu isian yang mau diisi.","err");
  if(!window.confirm("Isi kolom kosong pada "+cards.length+" event"+(pub?" ("+pub+" sudah TERBIT, perubahan langsung tampil di situs)":"")+"?"))return;
  busy=true;[].forEach.call(box.querySelectorAll("button"),function(b){b.disabled=true});
  var ok=0,lewat=0,gagal=[];
  cards.reduce(function(p,c){return p.then(function(){return simpanSatu(c).then(function(r){ok+=r.n;lewat+=r.lewat;if(r.n){var cc=c;cc.style.opacity=".55";var k=cc.querySelector(".lkApply");if(k)k.textContent="Terisi"}},function(er){gagal.push(er.message)})})},Promise.resolve()).then(function(){
    busy=false;[].forEach.call(box.querySelectorAll("button"),function(b){b.disabled=false});
    var m=ok+" isian diisi"+(lewat?", "+lewat+" dilewati karena sudah terisi":"")+(gagal.length?". Gagal: "+gagal[0]:"")+".";
    var p=document.createElement("p");p.className="meta";p.style.color=gagal.length?"var(--err)":"var(--ok,inherit)";p.textContent=m;box.insertBefore(p,box.children[1]);
    say(m,gagal.length?"err":"ok")})}

function init(){
  var hd=document.querySelector("#v_list .adm-hd"),row=hd&&hd.querySelector(".row");
  if(!row||$("lkBtn")||!U())return;
  var b=document.createElement("button");b.type="button";b.id="lkBtn";b.className="btn ghost sm";b.textContent="Lengkapi dengan Dea";
  b.title="Dea mencari data untuk event yang kolomnya masih kosong; kamu menyetujui sebelum disimpan (khusus Pemilik)";
  var ref=$("epBtn")||$("eaBtn");row.insertBefore(b,ref?ref.nextSibling:row.firstChild);
  box=document.createElement("div");box.id="lkBox";box.className="card sc";box.hidden=true;hd.parentNode.insertBefore(box,hd.nextSibling);
  b.onclick=function(){if(busy)return;if(!box.hidden&&Object.keys(hasil).length)box.hidden=true;else intro()}}
var tries=0,iv=setInterval(function(){tries++;var A=window.IB_ADMIN;
  if(A&&U()){clearInterval(iv);if(A.owner)init()}else if(tries>60)clearInterval(iv)},250);
})();
