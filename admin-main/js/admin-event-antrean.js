/* "Dea di latar belakang" (Kelola Postingan, khusus Pemilik): serahkan sekian event, TUTUP halaman, Dea tetap bekerja di Worker (cron 10 menit
   atau tombol Jalankan sekarang) dan menyimpan usulan di database (supabase/event_lengkapi_queue.sql). Buka lagi kapan saja untuk menyetujui.
   Aturan sama dengan Lengkapi dengan Dea: hanya kolom KOSONG, tiap usulan bersumber, Dea tidak menulis ke tabel events;
   penerapan lewat RPC event_lengkapi_terapkan yang membaca ulang event dan tidak pernah menimpa isian yang sudah ada. */
(function(){
var U0=window.EVT_AUTO_UI,sbc=window.sb;if(!U0||!sbc)return;
var $=function(i){return document.getElementById(i)},esc=window.esc||function(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})};
var LBL={organizer:"Penyelenggara",price_label:"Harga",lineup:"Line-up",genre:"Genre",description:"Deskripsi",ticket_url:"Link tiket",source_ig:"Akun IG",end_date:"Tanggal selesai"};
var box=null,btn=null,timer=null,busy=false,ADA=false,daftarCache={};
function U(){return window.EVT_AUTO_UI}
function say(t,k){if(window.msg)window.msg(t,k)}
function rpc(n,a){return sbc.rpc(n,a||{}).then(function(r){if(r.error)throw r.error;return r.data})}
function errTeks(er){var m=(er&&(er.message||er.details||er.hint))||String(er||"");
  if(/passkey/i.test(m))return"Verifikasi passkey dulu (menu Keamanan), lalu coba lagi.";
  if(/Could not find the function|schema cache|does not exist/i.test(m))return"Fitur ini belum dipasang di Supabase. Jalankan supabase/event_lengkapi_queue.sql.";
  if(/Failed to fetch|NetworkError|network/i.test(m))return"Koneksi terputus. Cek sinyal lalu coba lagi.";
  return m.slice(0,200)||"Gagal tanpa keterangan."}
function rel(t){if(!t)return"";var s=Math.max(0,(Date.now()-Date.parse(t))/1000);if(s<60)return"baru saja";if(s<3600)return Math.round(s/60)+" menit lalu";if(s<86400)return Math.round(s/3600)+" jam lalu";return Math.round(s/86400)+" hari lalu"}
function host(u){try{return new URL(u).hostname.replace(/^www\./,"")}catch(e){return u}}
function ringkasVal(v){v=String(v);return v.length>160?v.slice(0,160)+"…":v}

/* ---- lencana di tombol: jumlah hasil menunggu persetujuan ---- */
function lencana(n){if(!btn)return;btn.textContent="Dea di latar belakang"+(n>0?" ("+n+")":"")}
function poll(){return rpc("event_lengkapi_ringkas",{p_batas:40}).then(function(r){ADA=true;lencana(+r.menunggu||0);return r},function(){ADA=false;return null})}

/* ---- tampilan ---- */
function statLine(r){
  var a=[];
  a.push("<b>"+(+r.queued||0)+"</b> antre");a.push("<b>"+(+r.running||0)+"</b> dikerjakan");a.push("<b>"+(+r.menunggu||0)+"</b> menunggu persetujuanmu");
  if(+r.gagal)a.push('<span style="color:var(--err)"><b>'+(+r.gagal)+"</b> gagal (3 hari)</span>");
  return'<p class="meta">'+a.join(" · ")+'</p><p class="meta">Hari ini dipakai <b>'+(+r.dipakai_hari_ini||0)+"</b> dari "+(+r.batas||40)+" jatah · <b>"+(+r.kandidat||0)+"</b> event mendatang masih bisa diserahkan"+(r.terakhir?" · terakhir selesai "+esc(rel(r.terakhir)):"")+"</p>"}

function kartuMenunggu(j){
  var f=(j.hasil&&j.hasil.fields)||{},ks=Object.keys(f);
  return'<div class="card" style="margin:8px 0;padding:10px" data-q="'+esc(j.id)+'"><b>'+esc(j.title)+'</b> <span class="meta">· '+esc(j.city)+" · "+esc(j.event_date)+" · "+(j.event_status==="published"?"Terbit":"Draft")+" · selesai "+esc(rel(j.finished_at))+"</span>"+
    ks.map(function(k){var v=f[k]||{},kosongSkr=(j.kosong||[]).indexOf(k)>-1,ragu=window.DEA_BELAJAR&&DEA_BELAJAR.ragu(k);
      return'<label style="display:flex;gap:8px;align-items:flex-start;margin:6px 0"><input type="checkbox" class="aqC" data-k="'+esc(k)+'"'+(kosongSkr&&!ragu?" checked":"")+(kosongSkr?"":" disabled")+'><span><b>'+esc(LBL[k]||k)+"</b>"+
        (kosongSkr?"":' <span class="meta">(sudah terisi di database, dilewati)</span>')+(ragu&&kosongSkr?' <span class="meta">(tidak dicentang: kolom ini sering kamu buang)</span>':"")+
        '<br><span class="meta">Baru: '+esc(ringkasVal(v.value))+'</span><br><a class="meta" href="'+esc(v.source)+'" target="_blank" rel="noopener noreferrer">sumber: '+esc(host(v.source))+"</a></span></label>"}).join("")+
    ((j.hasil&&j.hasil.catatan||[]).length?'<p class="meta">'+esc(j.hasil.catatan.join("; "))+"</p>":"")+
    '<div class="row" style="gap:8px"><button class="btn pri sm aqApply" type="button">Isi yang dicentang</button><button class="btn ghost sm aqNo" type="button">Tolak semua</button></div></div>'}

function barisRiwayat(j){
  var st=j.status==="running"?"dikerjakan…":j.status==="queued"?"antre":j.status==="failed"?"gagal":j.status==="skipped"?"dilewati":j.review==="diterapkan"?"sudah diisi":j.review==="ditolak"?"ditolak":"selesai, tidak ada usulan";
  var warna=j.status==="failed"?' style="color:var(--err)"':"";
  return"<li"+warna+"><b>"+esc(j.title)+"</b> · "+esc(st)+(j.pesan&&j.status!=="queued"&&j.status!=="running"?" · "+esc(j.pesan):"")+' <span class="meta">'+esc(rel(j.finished_at||j.created_at))+"</span></li>"}

function simpanCentang(){var m={};[].forEach.call(box.querySelectorAll("[data-q]"),function(c){var q=c.getAttribute("data-q");m[q]={};[].forEach.call(c.querySelectorAll(".aqC:not(:disabled)"),function(x){m[q][x.getAttribute("data-k")]=x.checked})});return m}
function pulihCentang(m){[].forEach.call(box.querySelectorAll("[data-q]"),function(c){var s=m[c.getAttribute("data-q")];if(!s)return;[].forEach.call(c.querySelectorAll(".aqC:not(:disabled)"),function(x){var k=x.getAttribute("data-k");if(k in s)x.checked=s[k]})})}

function render(r,daftar,kontrol){
  var tunggu=daftar.filter(function(j){return j.review==="menunggu"}),sisa=daftar.filter(function(j){return j.review!=="menunggu"});
  var pilih=[10,25,50].filter(function(n){return n<=Math.max(10,Math.min(+r.kandidat||0,50))});if(!pilih.length)pilih=[10];
  var sibuk=(+r.queued||0)+(+r.running||0)>0,punyaKandidat=(+r.kandidat||0)>0&&(+r.dipakai_hari_ini||0)<(+r.batas||40);
  var simpan=box.hidden?{}:simpanCentang(),fokus=document.activeElement&&document.activeElement.id;
  box.hidden=false;
  box.innerHTML='<h3>Dea di latar belakang</h3><p class="meta">Serahkan sekian event, lalu <b>tutup halaman ini</b>. Dea terus mencari sumber di internet (sekitar 2 event tiap 10 menit) dan menyimpan usulannya. Buka lagi kapan saja untuk menyetujui. Yang diusulkan hanya kolom kosong yang tertulis di sumber; judul, tanggal mulai, kota, dan status tidak diubah, dan tidak ada yang tersimpan ke event sebelum kamu menyetujui. Poster tetap lewat tombol Poster.</p>'+
    statLine(r)+
    '<div class="row" style="gap:8px;flex-wrap:wrap;align-items:flex-end">'+
    (punyaKandidat?'<label class="f" style="margin:0">Serahkan<select id="aqN">'+pilih.map(function(n){return'<option value="'+n+'">'+n+" event</option>"}).join("")+'</select></label><button class="btn pri sm" id="aqGo" type="button">Serahkan ke Dea</button>':"")+
    (sibuk?'<button class="btn ghost sm" id="aqRun" type="button">Jalankan sekarang</button>':"")+
    ((+r.queued||0)>0?'<button class="btn ghost sm" id="aqCancel" type="button">Batalkan antrean</button>':"")+
    '<button class="btn ghost sm" id="aqRef" type="button">Segarkan</button><button class="btn ghost sm" id="aqX" type="button">Tutup</button></div>'+
    (kontrol?'<p class="meta" id="aqMsg" role="status">'+esc(kontrol)+"</p>":"")+
    (tunggu.length?"<h4>Menunggu persetujuanmu ("+tunggu.length+")</h4>"+tunggu.map(kartuMenunggu).join("")+(tunggu.some(function(j){return Object.keys(j.hasil&&j.hasil.fields||{}).length})?'<div class="row"><button class="btn pri sm" id="aqAll" type="button">Isi semua yang dicentang</button></div>':""):(sibuk?"":'<p class="meta">Tidak ada hasil yang menunggu.</p>'))+
    (sisa.length?"<h4>Aktivitas terbaru</h4><ul style=\"margin:6px 0 0 18px;padding:0\">"+sisa.slice(0,30).map(barisRiwayat).join("")+"</ul>":"");
  pulihCentang(simpan);
  $("aqX").onclick=function(){box.hidden=true;stop()};$("aqRef").onclick=function(){muat()};
  if($("aqGo"))$("aqGo").onclick=serahkan;if($("aqRun"))$("aqRun").onclick=jalankan;if($("aqCancel"))$("aqCancel").onclick=batal;
  [].forEach.call(box.querySelectorAll(".aqApply"),function(b){b.onclick=function(){terapkan([b.closest("[data-q]")])}});
  [].forEach.call(box.querySelectorAll(".aqNo"),function(b){b.onclick=function(){tolak(b.closest("[data-q]"))}});
  if($("aqAll"))$("aqAll").onclick=function(){terapkan([].slice.call(box.querySelectorAll("[data-q]")))};
  if(fokus&&$(fokus)&&/^aq/.test(fokus))try{$(fokus).focus()}catch(e){}
  lencana(tunggu.length)}

function muat(kontrol){
  return Promise.all([rpc("event_lengkapi_ringkas",{p_batas:40}),rpc("event_lengkapi_daftar",{p_limit:80})]).then(function(x){ADA=true;daftarCache={};(x[1]||[]).forEach(function(j){daftarCache[j.id]=j});render(x[0],x[1]||[],kontrol);mulai(x[0])},function(er){
    box.hidden=false;box.innerHTML='<h3>Dea di latar belakang</h3><p class="meta" style="color:var(--err)">'+esc(errTeks(er))+'</p><div class="row"><button class="btn ghost sm" id="aqX" type="button">Tutup</button></div>';$("aqX").onclick=function(){box.hidden=true;stop()}})}

/* menyegar sendiri tiap 15 detik selama kotak terbuka dan ada yang antre/jalan */
function stop(){if(timer){clearInterval(timer);timer=null}}
function mulai(r){stop();if(box.hidden)return;if((+r.queued||0)+(+r.running||0)===0)return;timer=setInterval(function(){if(box.hidden||document.hidden||busy)return;muat()},15000)}

/* ---- aksi ---- */
function serahkan(){
  var n=+$("aqN").value;if(busy)return;busy=true;$("aqGo").disabled=true;
  rpc("event_lengkapi_enqueue",{p_ids:null,p_jumlah:n}).then(function(c){busy=false;
    say(c?c+" event diserahkan ke Dea. Halaman boleh ditutup.":"Tidak ada event baru yang bisa diserahkan.",c?"ok":"err");
    if(window.DEA_LOG)DEA_LOG.tulis({aksi:"lengkapi_antre",status:"ok",ringkas:c+" event diserahkan ke antrean latar belakang.",ms:0,detail:{diminta:n,masuk:c}});
    if(c)jalankan(true);else muat(c?"":"Tidak ada event baru yang bisa diserahkan (sudah antre, baru dicoba 3 hari terakhir, atau sudah lengkap).")},function(er){busy=false;muat(errTeks(er))})}

function jalankan(diam){
  U().token().then(function(tok){
    var ctl=new AbortController(),to=setTimeout(function(){ctl.abort()},15000);
    return fetch(U().WORKER.replace(/event-auto$/,"event-antrean"),{method:"POST",signal:ctl.signal,headers:{"Content-Type":"application/json",Authorization:"Bearer "+tok},body:"{}"})
      .then(function(res){clearTimeout(to);return res.json().catch(function(){return{}}).then(function(j){if(!res.ok)throw new Error(j.message||"Worker menolak (HTTP "+res.status+")");return j})},function(er){clearTimeout(to);throw new Error(er&&er.name==="AbortError"?"Worker tidak menjawab.":"Worker tidak terjangkau.")})
  }).then(function(){muat("Dea mulai bekerja sekarang. Kamu boleh menutup halaman; sisanya jalan otomatis tiap 10 menit.")},function(er){
    /* Jalankan sekarang gagal bukan masalah besar: cron 10 menit tetap mengambil antrean. */
    muat("Antrean tersimpan dan akan dikerjakan otomatis dalam 10 menit. ("+(er&&er.message||"Tombol Jalankan sekarang gagal")+")")})}

function batal(){
  if(!window.confirm("Batalkan semua yang masih antre? Yang sedang dikerjakan dan yang sudah selesai tidak terpengaruh."))return;
  rpc("event_lengkapi_batal").then(function(n){say(n+" antrean dibatalkan.","ok");muat()},function(er){muat(errTeks(er))})}

function catatKeputusan(j,r){
  if(!window.DEA_BELAJAR||!j||!j.hasil)return;var f=j.hasil.fields||{},dk=[];
  var ok=r&&r.diisi||[],lewat=r&&r.dilewati||[];
  Object.keys(f).forEach(function(k){if(lewat.indexOf(k)>-1)return;var diterima=ok.indexOf(k)>-1;dk.push({aksi:"event_lengkapi",kolom:k,sumber:f[k].source,diterima:diterima,ref:j.event_id})});
  if(dk.length)DEA_BELAJAR.catat(dk)}

function terapkan(cards){
  if(busy)return;
  var adaPilih=cards.some(function(c){return c.querySelector(".aqC:checked")});
  if(!adaPilih)return say("Centang dulu isian yang mau diisi.","err");
  var pub=cards.filter(function(c){var j=daftarCache[c.getAttribute("data-q")];return j&&j.event_status==="published"&&c.querySelector(".aqC:checked")}).length;
  if(!window.confirm("Isi kolom kosong pada "+cards.filter(function(c){return c.querySelector(".aqC:checked")}).length+" event"+(pub?" ("+pub+" sudah TERBIT, perubahan langsung tampil di situs)":"")+"?"))return;
  busy=true;[].forEach.call(box.querySelectorAll("button"),function(b){b.disabled=true});
  var hasil=[],t0=Date.now();
  cards.reduce(function(p,c){return p.then(function(){
    var q=c.getAttribute("data-q"),j=daftarCache[q],pilih=[].slice.call(c.querySelectorAll(".aqC:checked")).map(function(x){return x.getAttribute("data-k")});
    if(!j)return;
    if(!pilih.length){return rpc("event_lengkapi_tolak",{p_id:q}).then(function(){catatKeputusan(j,{diisi:[],dilewati:[]});hasil.push({judul:j.title,diisi:[],lewat:[],tolak:["tidak ada yang dicentang"],err:""})},function(er){hasil.push({judul:j.title,diisi:[],lewat:[],tolak:[],err:errTeks(er)})})}
    return rpc("event_lengkapi_terapkan",{p_id:q,p_kolom:pilih}).then(function(r){catatKeputusan(j,r);hasil.push({judul:r.judul||j.title,diisi:r.diisi||[],lewat:r.dilewati||[],tolak:r.ditolak||[],err:""})},function(er){hasil.push({judul:j.title,diisi:[],lewat:[],tolak:[],err:errTeks(er)})})})},Promise.resolve()).then(function(){
    busy=false;var tot=0,err=0,h="";
    hasil.forEach(function(r){tot+=r.diisi.length;if(r.err)err++;
      h+="<li><b>"+esc(r.judul)+"</b>: "+(r.err?'<span style="color:var(--err)">GAGAL. '+esc(r.err)+"</span>":(r.diisi.length?"terisi "+esc(r.diisi.map(function(k){return LBL[k]||k}).join(", ")):"tidak ada yang diisi")+(r.lewat.length?". Dilewati karena sudah terisi: "+esc(r.lewat.map(function(k){return LBL[k]||k}).join(", ")):"")+(r.tolak.length?". Ditolak: "+esc(r.tolak.join("; ")):""))+"</li>"});
    var judul=err?(tot?"Sebagian berhasil, "+err+" event gagal":"Gagal, tidak ada yang tersimpan"):(tot?tot+" isian berhasil disimpan":"Tidak ada yang berubah");
    say(judul+".",err?"err":"ok");
    if(window.DEA_LOG)DEA_LOG.tulis({aksi:"lengkapi_simpan",status:err?(tot?"sebagian":"gagal"):"ok",ringkas:judul+" (antrean latar belakang).",ms:Date.now()-t0,detail:{isian:tot,event:hasil.map(function(r){return{judul:r.judul,diisi:r.diisi,dilewati:r.lewat,ditolak:r.tolak,galat:r.err}})}});
    muat().then(function(){var d=document.createElement("div");d.setAttribute("role","status");d.style.cssText="margin:8px 0;padding:10px;border-radius:10px;border:1px solid "+(err?"var(--err)":"var(--ok,currentColor)");d.innerHTML="<b>"+esc(judul)+'</b><ul style="margin:6px 0 0 18px;padding:0">'+h+"</ul>";box.insertBefore(d,box.children[1]);try{d.scrollIntoView({behavior:"smooth",block:"start"})}catch(e){}})})}

function tolak(card){
  if(busy)return;var q=card.getAttribute("data-q"),j=daftarCache[q];if(!j)return;
  if(!window.confirm("Tolak semua usulan untuk \""+j.title+"\"? Dea mencatatnya sebagai keputusan."))return;
  busy=true;rpc("event_lengkapi_tolak",{p_id:q}).then(function(){busy=false;catatKeputusan(j,{diisi:[],dilewati:[]});muat()},function(er){busy=false;muat(errTeks(er))})}

function init(){
  var hd=document.querySelector("#v_list .adm-hd"),row=hd&&hd.querySelector(".row");
  if(!row||$("aqBtn")||!U())return;
  btn=document.createElement("button");btn.type="button";btn.id="aqBtn";btn.className="btn ghost sm";btn.textContent="Dea di latar belakang";
  btn.title="Serahkan event ke Dea lalu tutup halaman; Dea terus bekerja dan hasilnya menunggu persetujuanmu (khusus Pemilik)";
  var ref=$("lkBtn")||$("epBtn")||$("eaBtn");row.insertBefore(btn,ref?ref.nextSibling:row.firstChild);
  box=document.createElement("div");box.id="aqBox";box.className="card sc";box.hidden=true;hd.parentNode.insertBefore(box,hd.nextSibling);
  btn.onclick=function(){if(!box.hidden){box.hidden=true;stop();return}muat()};
  poll();setInterval(function(){if(!document.hidden&&box.hidden)poll()},60000)}
var tries=0,iv=setInterval(function(){tries++;var A=window.IB_ADMIN;
  if(A&&U()){clearInterval(iv);if(A.owner)init()}else if(tries>60)clearInterval(iv)},250);
})();
