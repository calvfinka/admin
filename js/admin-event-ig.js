/* Tombol "Event dari Instagram" (Kelola Postingan, khusus Pemilik) lewat Instagram Graph API RESMI di Worker. Tanpa password.
   Daftar akun penyelenggara disimpan di browser ini (localStorage). Hasil = PRATINJAU bercentang; yang kamu setujui disimpan sebagai DRAFT.
   Memakai pembantu dari admin-event-auto.js (window.EVT_AUTO_UI) dan inti js/event-auto-core.js. */
(function(){
var C=window.EVT_AUTO,sbc=window.sb;if(!C||!sbc)return;
var $=function(i){return document.getElementById(i)},esc=window.esc||function(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})};
var MAXRUN=5,busy=false,box=null,last=null;
function U(){return window.EVT_AUTO_UI}
function say(t,k){if(window.msg)window.msg(t,k)}
function ls(k,v){try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch(e){return null}}
function runs(add){var k="gwm_ig_"+U().tdy(),n=+ls(k)||0;if(add)ls(k,String(n+add));return n}
function seenGet(){try{return JSON.parse(ls("gwm_ig_seen")||"[]")}catch(e){return[]}}
function seenAdd(list){var s=seenGet().concat(list);s=s.filter(function(x,i){return s.indexOf(x)===i}).slice(-1500);ls("gwm_ig_seen",JSON.stringify(s))}
function show(h){box.hidden=false;box.innerHTML=h}

var PANDUAN='<details><summary>Panduan sambungan Instagram resmi (sekali saja)</summary><ol class="meta" style="margin:6px 0 0 18px">'+
 '<li>Ubah @gowithdme jadi akun <b>Business/Creator</b> (Pengaturan Instagram, gratis) dan hubungkan ke sebuah Halaman Facebook.</li>'+
 '<li>Di developers.facebook.com buat aplikasi tipe Business, tambahkan produk <b>Instagram Graph API</b>, ambil token panjang dengan izin <code>instagram_basic</code> dan <code>pages_read_engagement</code>.</li>'+
 '<li>Di Cloudflare (Worker Dea) tambah rahasia <code>IG_ACCESS_TOKEN</code> (token itu) dan <code>IG_USER_ID</code> (ID akun Instagram Business). Token berlaku sekitar 60 hari; perbarui sebelum habis.</li></ol></details>';

function form(msg,config){
  show('<h3>Event dari Instagram (resmi)</h3><p class="meta">Dea membaca postingan terbaru akun penyelenggara publik (harus akun Business/Creator) dan postingan yang men-tag @gowithdme. Hasil selalu <b>draft</b> dan kamu setujui dulu. Maks. 6 postingan dibaca per pencarian, dan '+MAXRUN+' pencarian per hari.</p>'+
   '<label class="f">Akun penyelenggara (satu per baris, maks. 12)<textarea id="igAkun" rows="4" placeholder="@namapenyelenggara" maxlength="600">'+esc(ls("gwm_ig_akun")||"")+'</textarea></label>'+
   '<label class="meta" style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="igTag" checked> Termasuk postingan yang men-tag @gowithdme</label>'+
   (msg?'<p class="meta" style="color:var(--err)">'+esc(msg)+"</p>":"")+(config?PANDUAN:"")+
   '<div class="row" style="gap:8px"><button class="btn pri sm" id="igGo" type="button">Cari di Instagram</button><button class="btn ghost sm" id="igX" type="button">Tutup</button></div>');
  $("igX").onclick=function(){box.hidden=true};$("igGo").onclick=cari}

function cari(){
  if(busy)return;
  var akun=($("igAkun").value||"").split(/[\s,]+/).map(function(a){return a.replace(/^@/,"").trim()}).filter(Boolean),tags=$("igTag").checked;
  var bad=akun.filter(function(a){return!/^[A-Za-z0-9._]{1,30}$/.test(a)});
  if(bad.length)return form("Nama akun tidak valid: "+bad.slice(0,3).join(", "));
  if(!akun.length&&!tags)return form("Isi minimal satu akun atau aktifkan postingan yang men-tag.");
  if(runs()>=MAXRUN)return form("Batas "+MAXRUN+" pencarian Instagram per hari sudah tercapai. Lanjutkan besok.");
  ls("gwm_ig_akun",akun.join("\n"));busy=true;show('<h3>Event dari Instagram</h3><p class="meta">Mengambil postingan dan membaca posternya… (sekitar 30–60 detik)</p>');
  var tok,rows;
  U().token().then(function(t){tok=t;return Promise.all([U().allEvents(),sbc.from("cities").select("id,name").order("name")])}).then(function(r){
    rows=r[0];if(r[1].error)throw r[1].error;
    return fetch(U().WORKER.replace(/event-auto$/,"event-ig"),{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+tok},
      body:JSON.stringify({today:U().tdy(),accounts:akun,tags:tags,seen:seenGet(),cities:r[1].data||[],existing:rows.map(function(e){return{title:e.title,city_id:e.city_id,event_date:e.event_date,end_date:e.end_date}}),style:C.pilihGaya(rows,5)})})})
  .then(function(res){return res.json().catch(function(){return{}}).then(function(j){if(!res.ok||!j.ok){var e=new Error(j.message||"Worker menolak (HTTP "+res.status+")");e.config=j.code==="config";throw e}return j})})
  .then(function(j){runs(1);seenAdd((j.hasil||[]).map(function(h){return h.permalink}).concat((j.dilewati||[]).filter(function(x){return!/melebihi batas|gambar tidak bisa/.test(x.alasan)}).map(function(x){return x.permalink})));last={j:j,tok:tok};hasil(j)})
  .catch(function(e){form((e&&e.message)||"Gagal membaca Instagram.",e&&e.config)}).then(function(){busy=false})}

function hasil(j){
  var h=(j.hasil||[]).map(function(x,i){var e=x.event,dup=!!x.duplikat;
    return'<li style="margin:8px 0;list-style:none"><label style="display:flex;gap:8px;align-items:flex-start"><input type="checkbox" class="igPick" data-i="'+i+'"'+(dup?" disabled":" checked")+'><span><b>'+esc(e.title)+"</b> — "+esc(e.city)+", "+esc(e.event_date)+(e.end_date?" s/d "+esc(e.end_date):"")+
      "<br><span class='meta'>"+esc([e.venue,e.price_label,e.organizer&&"oleh "+e.organizer,x.username&&"@"+x.username].filter(Boolean).join(" · "))+(dup?' · <b style="color:var(--err)">sudah ada: '+esc(x.duplikat.title)+"</b>":"")+
      "<br>"+esc((e.catatan||[]).filter(function(c){return!/^sumber:/.test(c)}).join("; "))+' · <a href="'+esc(x.permalink)+'" target="_blank" rel="noopener noreferrer">lihat postingan</a></span></span></label></li>'}).join("");
  var skip=(j.dilewati||[]).slice(0,8).map(function(x){return"<li class='meta'>"+esc(x.alasan)+' — <a href="'+esc(x.permalink)+'" target="_blank" rel="noopener noreferrer">postingan</a></li>'}).join("");
  var gal=(j.gagalAkun||[]).map(function(x){return"<li class='meta'>"+esc(x.akun)+": "+esc(x.alasan)+"</li>"}).join("");
  show('<h3>Hasil Instagram</h3><p class="meta">Ditemukan '+(j.ditemukan||0)+" postingan gambar, "+(j.dibaca||0)+" dibaca Dea. Yang dicentang akan disimpan sebagai <b>draft</b>.</p>"+
    (h?'<ul style="padding:0;margin:0">'+h+"</ul>":"<p class='meta'>Tidak ada event baru yang lolos verifikasi.</p>")+
    (gal?"<p class='meta'>Akun bermasalah:</p><ul>"+gal+"</ul>":"")+(skip?"<details><summary class='meta'>Dilewati ("+(j.dilewati||[]).length+")</summary><ul>"+skip+"</ul></details>":"")+
    '<div class="row" style="gap:8px">'+(h?'<button class="btn pri sm" id="igSave" type="button">Simpan terpilih sebagai draft</button>':"")+'<button class="btn ghost sm" id="igBack" type="button">Cari lagi</button></div>');
  $("igBack").onclick=function(){last=null;form()};if($("igSave"))$("igSave").onclick=simpan}

function simpan(){
  if(busy||!last)return;
  var picks=Array.prototype.slice.call(document.querySelectorAll(".igPick:checked")).map(function(x){return last.j.hasil[+x.getAttribute("data-i")]});
  if(!picks.length)return say("Centang dulu event yang mau disimpan.","err");
  busy=true;$("igSave").disabled=true;var ok=[],gagal=[];
  (window.KOTA_AUTO?KOTA_AUTO.pastikanSemua(picks.map(function(x){return x.event})):Promise.resolve()).then(function(){return U().allEvents()}).then(function(fresh){var pool=fresh.slice();
    return picks.reduce(function(p,x){return p.then(function(){
      var e=x.event,d=C.cariDuplikat(pool,e);if(d){gagal.push(e.title+": sudah ada");return}
      e.posters=[x.poster_url];
      return U().simpanPoster(e,last.tok).then(function(poster){
        var row=C.buatBaris(Object.assign({},e,{status:"draft"}),poster,{semuaDraft:true});
        return sbc.from("events").insert(row).then(function(r){if(r.error)gagal.push(e.title+": "+(/duplicate|unique/i.test(r.error.message)?"duplikat":r.error.message));else{pool.push(row);ok.push(e.title+(poster?"":" (tanpa poster)"))}})})})},Promise.resolve())})
  .then(function(){
    show('<h3>Hasil Instagram</h3><p class="meta"><b>'+ok.length+' draft tersimpan.</b></p>'+(ok.length?"<ul class='meta'>"+ok.map(function(t){return"<li>"+esc(t)+"</li>"}).join("")+"</ul>":"")+(gagal.length?"<p class='meta'>Tidak disimpan:</p><ul class='meta'>"+gagal.map(function(t){return"<li>"+esc(t)+"</li>"}).join("")+"</ul>":"")+
      '<div class="row" style="gap:8px"><button class="btn pri sm" id="igAgain" type="button">Cari lagi</button><button class="btn ghost sm" id="igReload" type="button">Muat ulang daftar</button></div>');
    $("igAgain").onclick=function(){form()};$("igReload").onclick=function(){location.reload()};say(ok.length+" draft dari Instagram tersimpan.",ok.length?"ok":"err");last=null})
  .catch(function(e){say((e&&e.message)||"Gagal menyimpan.","err")}).then(function(){busy=false})}

function init(){
  var hd=document.querySelector("#aiEvtHd"),row=hd&&hd.querySelector(".row");
  if(!row||$("igBtn")||!U())return;
  var b=document.createElement("button");b.type="button";b.id="igBtn";b.className="btn ghost sm";b.textContent="Event dari Instagram";
  b.title="Baca postingan akun penyelenggara lewat Instagram Graph API resmi (khusus Pemilik)";
  var ref=$("epBtn")||$("eaBtn");row.insertBefore(b,ref?ref.nextSibling:row.firstChild);
  box=document.createElement("div");box.id="igBox";box.className="card sc";box.hidden=true;hd.parentNode.insertBefore(box,hd.nextSibling);
  b.onclick=function(){if(box.hidden||!last)form();else box.hidden=!box.hidden}}
var tries=0,iv=setInterval(function(){tries++;var A=window.IB_ADMIN;
  if(A&&U()){clearInterval(iv);if(A.owner)init()}else if(tries>60)clearInterval(iv)},250);
})();
