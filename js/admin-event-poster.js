/* Tombol "Event dari Poster" (Kelola Postingan, khusus Pemilik): unggah poster atau tempel tautan postingan publik -> Dea membaca gambarnya
   -> PRATINJAU -> Pemilik menyetujui -> disimpan sebagai DRAFT (tidak pernah terbit otomatis). Tanpa login/kata sandi Instagram.
   Memakai pembantu dari admin-event-auto.js (window.EVT_AUTO_UI) dan inti js/event-auto-core.js. */
(function(){
var C=window.EVT_AUTO,sbc=window.sb;if(!C||!sbc)return;
var $=function(i){return document.getElementById(i)},esc=window.esc||function(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})};
var MAXDAY=30,busy=false,box=null,files=[],last=null;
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

function show(html){box.hidden=false;box.innerHTML=html}
function form(msg){
  show('<h3>Event dari Poster</h3><p class="meta">Tempel tautan postingan (Instagram, halaman web, atau tautan gambar poster) — Dea langsung membaca semua isi posternya. Bisa juga unggah gambar (maks. 3). Hasil selalu tampil sebagai pratinjau dulu; kamu yang memutuskan <b>draft</b> atau <b>terbitkan</b>.</p>'+
   '<label class="f">Tautan postingan<input id="epLink" type="url" inputmode="url" autocomplete="off" placeholder="Tempel https://www.instagram.com/p/... lalu otomatis dibaca" maxlength="300"></label>'+
   '<label class="f">Atau unggah poster<input id="epFile" type="file" accept="image/jpeg,image/png,image/webp" multiple></label>'+
   '<label class="f">Akun Instagram penyelenggara (opsional)<input id="epIg" type="text" placeholder="@namaakun" maxlength="31"></label>'+
   (msg?'<p class="meta" style="color:var(--err)">'+esc(msg)+"</p>":"")+
   '<div class="row" style="gap:8px"><button class="btn pri sm" id="epGo" type="button">Baca poster</button><button class="btn ghost sm" id="epX" type="button">Tutup</button></div>');
  $("epX").onclick=function(){box.hidden=true};$("epGo").onclick=baca;
  /* tempel tautan https lalu otomatis dibaca (tanpa menekan tombol) */
  var L=$("epLink");
  L.addEventListener("paste",function(){setTimeout(function(){var v=(L.value||"").trim();if(/^https:\/\/\S{8,}$/.test(v)&&!busy)baca()},60)});
  L.addEventListener("keydown",function(ev){if(ev.key==="Enter"){ev.preventDefault();baca()}})}

function baca(){
  if(busy)return;
  var link=($("epLink").value||"").trim(),fl=Array.prototype.slice.call($("epFile").files||[],0,4),ig=($("epIg").value||"").trim().replace(/^@/,"");
  if(fl.length>3)return form("Maksimal 3 gambar per postingan.");
  if(!fl.length&&!link)return form("Unggah poster atau tempel tautan postingan.");
  if(link&&!/^https:\/\/\S+$/i.test(link))return form("Tautan harus diawali https://");
  if(ig&&!/^[A-Za-z0-9._]{1,30}$/.test(ig))return form("Nama akun Instagram tidak valid.");
  if(quota()>=MAXDAY)return form("Batas "+MAXDAY+" pembacaan poster per hari sudah tercapai. Lanjutkan besok.");
  busy=true;show('<h3>Event dari Poster</h3><p class="meta">Dea membaca poster… (sekitar 15–40 detik)</p>');
  var blobs=[],tok,cities,rows;
  Promise.all(fl.map(kecil)).then(function(b){blobs=b;return Promise.all(b.map(toB64))}).then(function(b64){
    return U().token().then(function(t){tok=t;return Promise.all([U().allEvents(),sbc.from("cities").select("id,name").order("name")])}).then(function(r){
      rows=r[0];if(r[1].error)throw r[1].error;cities=r[1].data||[];
      return fetch(U().WORKER.replace(/event-auto$/,"event-poster"),{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+tok},
        body:JSON.stringify({today:U().tdy(),link:link||undefined,images:b64.map(function(d){return{mime:"image/jpeg",data:d}}),cities:cities,
          existing:rows.map(function(e){return{title:e.title,city_id:e.city_id,event_date:e.event_date,end_date:e.end_date}}),style:C.pilihGaya(rows,5)})})})
    .then(function(res){return res.json().catch(function(){return{}}).then(function(j){if(!res.ok||!j.ok){var e=new Error(j.message||"Worker menolak (HTTP "+res.status+")");throw e}return j})})
  }).then(function(j){quota(1);last={ev:j.event,blobs:blobs,tok:tok,ig:ig,dup:j.duplikat};if(ig&&!j.event.source_ig)j.event.source_ig=ig;preview(j)})
  .catch(function(e){form((e&&e.message)||"Gagal membaca poster.")}).then(function(){busy=false})}

function preview(j){
  var e=j.event,rowsHtml=[["Judul",e.title],["Kategori",e.category],["Kota",e.city],["Tanggal",e.event_date+(e.end_date?" s/d "+e.end_date:"")],["Tempat",e.venue],["Harga",e.price_label],["Penyelenggara",e.organizer],["Line-up",e.lineup],["Deskripsi",e.description],["Akun IG",e.source_ig&&"@"+e.source_ig]]
    .map(function(r){return"<tr><td style='opacity:.7;padding-right:10px;vertical-align:top'>"+r[0]+"</td><td>"+(r[1]?esc(r[1]):"<i>kosong</i>")+"</td></tr>"}).join("");
  show('<h3>Pratinjau (draft)</h3><table style="width:100%;font-size:.92em">'+rowsHtml+"</table>"+
    '<p class="meta">Teks yang terbaca di poster: '+esc(j.teks||"-")+"</p>"+
    (e.catatan&&e.catatan.length?'<p class="meta">Catatan: '+esc(e.catatan.join("; "))+"</p>":"")+
    (j.duplikat?'<p class="meta" style="color:var(--err)"><b>Sudah ada:</b> "'+esc(j.duplikat.title)+'" ('+esc(j.duplikat.event_date)+"). Tidak bisa disimpan lagi.</p>":"")+
    '<div class="row" style="gap:8px"><button class="btn pri sm" id="epPub" type="button"'+(j.duplikat?" disabled":"")+'>Simpan &amp; terbitkan</button><button class="btn ghost sm" id="epSave" type="button"'+(j.duplikat?" disabled":"")+'>Simpan sebagai draft</button><button class="btn ghost sm" id="epBack" type="button">Batal</button></div>'+
    '<p class="meta">“Terbitkan” langsung tayang di situs utama. Syaratnya penyelenggara dan poster ada; bila tidak lengkap, otomatis disimpan sebagai draft.</p>');
  $("epBack").onclick=function(){last=null;form()};$("epSave").onclick=function(){simpan(false)};$("epPub").onclick=function(){simpan(true)}}

function simpan(terbit){
  if(busy||!last)return;
  if(terbit&&!window.confirm("Terbitkan event ini ke situs utama sekarang?"))return;
  busy=true;$("epSave").disabled=true;if($("epPub"))$("epPub").disabled=true;
  var e=last.ev;
  /* cek duplikat lagi dari database tepat sebelum menyimpan */
  U().allEvents().then(function(fresh){
    var d=C.cariDuplikat(fresh,e);if(d)throw new Error('Sudah ada: "'+d.title+'". Tidak disimpan.');
    var up=last.blobs.length?Promise.resolve(last.blobs[0]).then(function(b){var path=Date.now()+"-"+C.slug(e.title,"poster").slice(0,60)+".jpg";
      return sbc.storage.from("posters").upload(path,b,{cacheControl:"31536000",contentType:"image/jpeg"}).then(function(r){return r.error?"":sbc.storage.from("posters").getPublicUrl(path).data.publicUrl})}).catch(function(){return""})
      :U().simpanPoster(e,last.tok);
    return up.then(function(poster){
      var row=C.buatBaris(Object.assign({},e,{status:terbit?"published":"draft"}),poster,{semuaDraft:!terbit});
      return sbc.from("events").insert(row).then(function(r){if(r.error)throw new Error(/duplicate|unique/i.test(r.error.message)?"Sudah ada (duplikat).":r.error.message);last.tayang=row.status==="published";return poster})})
  }).then(function(poster){
    show('<h3>Event dari Poster</h3><p class="meta"><b>'+(last&&last.tayang?"Terbit di situs utama":"Tersimpan sebagai draft")+':</b> '+esc(e.title)+" — "+esc(e.city)+", "+esc(e.event_date)+(poster?"":" · tanpa poster (unggah manual)")+'</p><div class="row" style="gap:8px"><button class="btn pri sm" id="epMore" type="button">Baca poster lain</button><button class="btn ghost sm" id="epReload" type="button">Muat ulang daftar</button></div>');
    $("epMore").onclick=function(){form()};$("epReload").onclick=function(){location.reload()};say(last&&last.tayang?"Event terbit.":"Draft event tersimpan.","ok");last=null})
  .catch(function(er){say(er.message,"err");if($("epSave"))$("epSave").disabled=false;if($("epPub"))$("epPub").disabled=false;var p=document.createElement("p");p.className="meta";p.style.color="var(--err)";p.textContent=er.message;box.appendChild(p)})
  .then(function(){busy=false})}

function init(){
  var hd=document.querySelector("#v_list .adm-hd"),row=hd&&hd.querySelector(".row");
  if(!row||$("epBtn")||!U())return;
  var b=document.createElement("button");b.type="button";b.id="epBtn";b.className="btn ghost sm";b.textContent="Event dari Poster";
  b.title="Unggah poster atau tempel tautan postingan; Dea membacanya dan menyiapkan draft (khusus Pemilik)";
  var ref=$("eaBtn");row.insertBefore(b,ref?ref.nextSibling:row.firstChild);
  box=document.createElement("div");box.id="epBox";box.className="card sc";box.hidden=true;hd.parentNode.insertBefore(box,hd.nextSibling);
  b.onclick=function(){if(box.hidden||!last)form();else box.hidden=!box.hidden}}
var tries=0,iv=setInterval(function(){tries++;var A=window.IB_ADMIN;
  if(A&&U()){clearInterval(iv);if(A.owner)init()}else if(tries>60)clearInterval(iv)},250);
})();
