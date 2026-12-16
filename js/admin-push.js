/* Panel Admin > Notifikasi (Pemilik, atau staf berizin push.view / push.test / push.manage; tombol mengikuti izin, penegakan di database).
   Lima tab: Ringkasan (penjelasan, siapa yang aktif, pengukuran, tes per jenis, bersihkan data uji), Perangkat (cari, saring per kota/status, halaman,
   tes ke perangkat terpilih, hapus), Template teks (ubah judul/isi tiap jenis notifikasi dengan pratinjau langsung), Pengumuman (khusus Pemilik:
   kirim manual ke kelompok kota/jenis acara/bahasa dengan hitung penerima, tes, dan konfirmasi), Riwayat (log tes/kiriman + status antrean & jadwal).
   Data dari supabase/admin_push*.sql (RPC) dan Edge Function push-digest (tes, pengumuman). Teks template dirender oleh js/push-tpl-core.js. */
(function(){
var box=document.getElementById("v_push"),body=document.getElementById("pushBody");
if(!box||!body||!window.sb)return;
var esc=window.esc||function(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})};
var PAGE=25,NOTIF_KINDS=[["ping","Notifikasi polos"],["digest","Ringkasan 1 event"],["digest_many","Ringkasan beberapa event"],["status_ok","Event disetujui"],["status_no","Event ditolak"],["saved_start","Pengingat mulai"],["saved_end","Pengingat berakhir"],["saved_many","Pengingat beberapa"]];
var SRC={test:"Tes",digest:"Ringkasan harian",queue_status:"Kabar pengajuan",queue_saved:"Pengingat tersimpan",announce:"Pengumuman",ringkasan:"Ringkasan pembaruan"};
var PATHS=[["/id/event","Daftar event"],["/id/","Beranda"],["/id/?terbaru=1","Yang baru di daerahmu"],["/id/ajukan","Ajukan event"]];
var S={tab:"ringkas",d:null,load:false,fail:"",note:"",busy:false,selS:{},selT:{},st:null,stFail:"",pp:null,ppFail:"",
  q:{q:"",city:"",status:"all",off:0},subs:null,subsFail:"",subsBusy:false,pickKind:"ping",
  tpl:null,tplFail:"",tplLang:"id",tplEdit:{},act:null,actFail:"",queue:null,queueFail:"",
  app:{sup:false,perm:"",sub:"",dev:null,busy:false},
  ann:{title:"",body:"",path:"/id/event",city:"",cats:{konser:false,festival:false},lang:"",count:null,countKey:"",busy:false}};
var timer=null;
function rpc(fn,a){return window.sb.rpc(fn,a||{}).then(function(r){if(r.error)throw r.error;return r.data})}
function dt(ts){if(!ts)return"-";try{return new Intl.DateTimeFormat("id-ID",{timeZone:"Asia/Jakarta",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}).format(new Date(ts))}catch(e){return"-"}}
function missing(m){return/admin_push_|does not exist|Could not find the function|schema cache/i.test(m||"")}
function kp(l,v){return'<div class="kp"><small>'+esc(l)+'</small><b>'+esc(v)+'</b></div>'}
/* izin untuk tampilan saja (database tetap menolak bila tidak berizin); tanpa data admin = hanya melihat */
function can(p){var R=window.RBAC,A=window.IB_ADMIN;return !!(R&&A&&R.can(A,p))}
function isOwner(){var A=window.IB_ADMIN;return !!(A&&A.owner)}
function sel(o){return Object.keys(o).filter(function(k){return o[k]})}
function T(){return window.GWM_PushTpl}
function msgOf(e){return(e&&e.message)||"gagal"}

/* ---------- Edge Function ---------- */
/* Panggil push-digest; galat non-2xx dibaca isinya ({error}) supaya pesan 403/409/429 jelas, bukan "non-2xx". */
function call(b,fn){
  return window.sb.functions.invoke(fn||"push-digest",{body:b}).then(function(r){
    if(!r.error)return{ok:true,data:r.data||{}};
    var c=r.error.context;
    if(c&&typeof c.json==="function")return c.json().then(function(j){return{ok:false,status:c.status,data:j||{},msg:(j&&j.error)||msgOf(r.error)}},function(){return{ok:false,msg:msgOf(r.error)}});
    return{ok:false,msg:msgOf(r.error)}},function(e){return{ok:false,msg:msgOf(e)}})}
function testMsg(x){
  if(x.error)return"Tes ditolak: "+x.error;
  if(x.subs===0)return"Tidak ada perangkat berlangganan yang cocok.";
  return"Terkirim ke "+x.sent+" dari "+x.subs+" perangkat"+(x.dead?(", "+x.dead+" mati dan sudah dihapus"):"")+(x.failed?(", "+x.failed+" gagal (kode "+(x.codes||[]).join(",")+")"):"")+". Cek HP sekarang."+(x.preview?' Isi: "'+x.preview+'"':"")}
function runTest(kind,ids){var b={test:true,kind:kind};if(ids&&ids.length)b.sub_ids=ids;return call(b)}
function wait(ms){return new Promise(function(r){setTimeout(r,ms)})}

/* ---------- Tab Ringkasan ---------- */
function statsCard(){
  var h='<div class="card"><h3>Pengukuran 14 hari</h3>';
  if(S.stFail){
    var miss=/admin_push_stats|push_log|push_tap_seen|does not exist|Could not find the function|schema cache/i.test(S.stFail);
    return h+'<p class="meta">'+(miss?'Belum dipasang. Jalankan <code>push_pengukuran.sql</code> (situs utama), lalu <code>admin_push_stats.sql</code> (admin) di Supabase &gt; SQL Editor, dan muat ulang halaman ini.':'Gagal memuat: '+esc(S.stFail))+'</p></div>'}
  if(!S.st||!window.GWM_PushStats)return h+'<p class="meta">Memuat…</p></div>';
  var m=window.GWM_PushStats.summarize(S.st),t=m.total;
  h+='<div class="st5">'+kp("Terkirim",t.sent)+kp("Diketuk",t.taps)+kp("Rasio ketuk",m.rate===null?"-":m.rate+"%")+kp("Gagal / mati",t.failed+t.dead)+'</div>';
  if(!m.hasData)return h+'<p class="meta">Belum ada data. Pencatatan dimulai dari kiriman terjadwal berikutnya (dan ketukan notifikasi yang masuk sesudahnya).</p></div>';
  h+='<p class="meta">Ketuk = pengguna unik per hari yang membuka situs lewat notifikasi dan sedang login. Rasio ini perkiraan, bukan hitungan pasti.'+(m.since?' Dicatat sejak '+dt(m.since)+'.':'')+'</p>';
  h+='<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr style="text-align:left"><th>Tanggal</th><th>Kirim</th><th>Ketuk</th><th>Gagal</th></tr></thead><tbody>';
  m.rows.forEach(function(r){h+='<tr><td>'+esc(r.day)+'</td><td>'+r.sent+'</td><td>'+r.taps+'</td><td>'+(r.failed+r.dead)+'</td></tr>'});
  return h+'</tbody></table></div></div>'}

function helpCard(){
  return '<details class="card"><summary><b>Cara kerja notifikasi (baca dulu)</b></summary>'+
    '<p class="meta">1. Pengguna mengaktifkan sendiri di situs utama: Profil &gt; Notifikasi konser. Panel ini tidak bisa mengaktifkan atas nama pengguna.</p>'+
    '<p class="meta">2. Sekali sehari (sekitar 10.00 WIB) server mengirim ringkasan event baru sesuai kota, jangkauan, dan jenis acara pilihan pengguna. Pukul 09.30 WIB ada pengingat event tersimpan, dan kabar pengajuan event dikirim segera setelah disetujui atau ditolak.</p>'+
    '<p class="meta">3. Tab <b>Template teks</b> mengubah kata-kata tiap jenis notifikasi tanpa deploy. Tab <b>Pengumuman</b> (Pemilik) mengirim pesan manual ke kelompok tertentu. Tab <b>Riwayat</b> mencatat semua tes dan kiriman.</p>'+
    '<p class="meta">4. Aman: hanya Pemilik atau staf berizin yang bisa membuka menu ini, tombol mengikuti izin, email disamarkan, dan koordinat pengguna tidak pernah disimpan. Tombol hapus hanya mencabut langganan; pengguna bisa mengaktifkan lagi kapan saja.</p></details>'}

function peopleCard(){
  var h='<div class="card"><h3>Siapa yang mengaktifkan</h3>';
  if(S.ppFail){
    var miss=/admin_push_people|does not exist|Could not find the function|schema cache/i.test(S.ppFail);
    return h+'<p class="meta">'+(miss?'Belum dipasang. Jalankan <code>supabase/admin_push_people.sql</code> (admin) di Supabase &gt; SQL Editor, lalu muat ulang halaman ini.':'Gagal memuat: '+esc(S.ppFail))+'</p></div>'}
  if(!S.pp||!window.GWM_PushStats)return h+'<p class="meta">Memuat…</p></div>';
  var m=window.GWM_PushStats.people(S.pp);
  h+='<div class="st5">'+kp("Akun aktif",m.on+" dari "+m.accounts)+kp("Dari semua akun",m.pct===null?"-":m.pct+"%")+kp("Perangkat",m.devices)+kp("Baru 14 hari",m.newTotal)+'</div>';
  h+='<p class="meta">Akun aktif = akun yang punya minimal satu perangkat berlangganan. Satu akun bisa punya beberapa perangkat. Satu peramban hanya mewakili satu akun: bila akun lain mengaktifkan di peramban yang sama, langganannya berpindah ke akun itu.</p>';
  if(!m.hasData)return h+'<p class="meta">Belum ada yang mengaktifkan.</p></div>';
  if(m.cities.length)h+='<p class="meta"><b>Per kota:</b> '+m.cities.map(function(c){return esc(c.city)+' '+c.n}).join(" · ")+'</p>';
  m.rows.forEach(function(r){
    var st=r.status==="sehat"?"sehat":(r.status==="gagal"?'<b>semua perangkat gagal</b>':'<b>'+r.failing+' perangkat gagal</b>');
    h+='<div style="display:block;padding:8px 0;border-top:1px solid var(--line)"><b>'+esc(r.email)+'</b>'+(r.mine?" (akunmu)":"")+' · '+st+'<br><span class="meta">'+
      r.devices+' perangkat ('+esc(r.labels.join(", ")||"-")+') · '+esc(r.city||"-")+' · radius '+r.radius+' km · '+esc(r.categories.join(", ")||"-")+
      '<br>aktif sejak '+dt(r.first)+(r.devices>1?' · terbaru '+dt(r.last):"")+'</span></div>'});
  return h+'</div>'}

function testCard(d){
  if(!can("push.test"))return"";
  var h='<div class="card"><h3>Tes kirim ke akunmu</h3><p class="meta">Memastikan jalur kirim bekerja (server &rarr; layanan push &rarr; HP). Notifikasi bertanda [TEST] hanya dikirim ke perangkat yang berlangganan dengan akun yang sedang login. Pengguna lain tidak disentuh. Pilih jenis untuk melihat bentuk aslinya di HP (memakai template yang tersimpan).</p><div class="chips">';
  NOTIF_KINDS.forEach(function(k){h+='<button class="chip" data-a="test" data-k="'+k[0]+'" type="button"'+(S.busy||!d.mine?" disabled":"")+'>'+esc(k[1])+'</button>'});
  h+='</div><p><button class="btn pri sm" data-a="testall" type="button"'+(S.busy||!d.mine?" disabled":"")+'>Coba semua jenis berurutan (8)</button></p>'+
    (d.mine?'<p class="meta">Tes berurutan memberi jeda 2,5 detik antar notifikasi dan berhenti bila ada yang gagal.</p>':'<p class="meta">Belum ada langganan untuk akun ini. Di HP, buka situs utama &gt; Profil &gt; Notifikasi konser, lalu aktifkan.</p>')+'</div>';
  return h}

function tabRingkas(){
  var d=S.d,M=can("push.manage"),h=helpCard();
  h+='<div class="st5">'+kp("Langganan",d.total)+kp("Gagal / bermasalah",d.failing)+kp("Akan menerima kiriman berikut",d.due)+kp("Perangkat akunmu",d.mine)+'</div>';
  h+='<p class="meta">Langganan = perangkat yang sudah mengaktifkan. Gagal = pengiriman terakhir ditolak (biasanya aplikasi dihapus atau izin dicabut). Akan menerima = langganan yang punya event baru untuk kiriman berikutnya. Perangkat akunmu = milik akun yang sedang login (dipakai untuk tes).</p>';
  h+=peopleCard()+statsCard()+testCard(d);
  var ts=d.tests||[];
  h+='<div class="card"><h3>Data uji di event ('+ts.length+')</h3><p class="meta">Hanya event bertanda uji (alamat dimulai <code>test-</code> atau judul diawali [TEST]). Cek daftarnya dulu, baru hapus.</p>';
  if(!ts.length)h+='<p class="meta">Tidak ada event uji. Bersih.</p>';
  else{
    ts.forEach(function(t){h+='<label class="it" style="display:flex;gap:10px;align-items:flex-start;padding:8px 0">'+(M?'<input type="checkbox" data-t="'+esc(t.slug)+'"'+(S.selT[t.slug]?" checked":"")+'>':'')+
      '<span><b>'+esc(t.title)+'</b><br><span class="meta">'+esc(t.slug)+' · '+esc(t.status)+' · '+esc(t.event_date||"")+'</span></span></label>'});
    if(M)h+='<p><button class="btn ghost sm" data-a="deltests" type="button">Hapus terpilih ('+sel(S.selT).length+')</button></p>'}
  h+='</div>';
  if(M)h+='<div class="card"><h3>Cegah kirim ulang</h3><p class="meta">Menandai semua langganan "sudah menerima sampai sekarang", jadi kiriman terjadwal berikutnya hanya membawa event yang terbit sesudah ini. Pakai setelah selesai uji.</p>'+
    '<p><button class="btn ghost sm" data-a="lock" type="button">Kunci semua langganan</button></p></div>';
  return h}

/* ---------- Tab Perangkat ---------- */
function listHtml(){
  var M=can("push.manage");
  if(S.subsFail)return'<p class="meta">'+(missing(S.subsFail)?'Belum dipasang. Jalankan <code>supabase/admin_push_kelola.sql</code> di Supabase &gt; SQL Editor.':'Gagal memuat: '+esc(S.subsFail))+'</p>';
  if(!S.subs)return'<p class="meta">Memuat…</p>';
  var rows=S.subs.rows||[],total=Number(S.subs.total)||0,o=S.q.off,h="";
  var live={};rows.forEach(function(s){live[s.id]=1});
  h+='<p class="meta">'+(total?('Menampilkan '+(o+1)+'–'+(o+rows.length)+' dari '+total+' perangkat'):'Tidak ada perangkat yang cocok.')+' Email disamarkan.</p>';
  if(M){
    var n=sel(S.selS).length;
    h+='<p class="chips"><button class="btn ghost sm" data-a="pickfail" type="button">Pilih yang gagal di halaman ini</button> <button class="btn ghost sm" data-a="clearsel" type="button">Kosongkan pilihan</button></p>'+
      '<p class="chips"><select data-f="pickkind" aria-label="Jenis tes">'+NOTIF_KINDS.map(function(k){return'<option value="'+k[0]+'"'+(S.pickKind===k[0]?" selected":"")+'>'+esc(k[1])+'</option>'}).join("")+'</select> '+
      '<button class="btn pri sm" data-a="picktest" type="button"'+(S.busy?" disabled":"")+'>Tes ke terpilih ('+n+')</button> '+
      '<button class="btn ghost sm" data-a="delsubs" type="button">Hapus terpilih ('+n+')</button></p>'+
      '<p class="meta">Tes ke terpilih: maksimal 20 perangkat sekali kirim, berjudul [TEST], tidak mengubah jadwal kiriman. Menghapus hanya mencabut langganan perangkat itu; pemiliknya bisa mengaktifkan lagi.</p>'}
  rows.forEach(function(s){
    h+='<label class="it" style="display:flex;gap:10px;align-items:flex-start;padding:8px 0">'+(M?'<input type="checkbox" data-s="'+s.id+'"'+(S.selS[s.id]?" checked":"")+'>':'')+
      '<span><b>#'+s.id+' · '+esc(s.city)+'</b>'+(s.mine?" (akunmu)":"")+'<br><span class="meta">'+esc(s.email||"-")+' · '+esc(s.host||"")+' · radius '+s.radius_km+' km · '+esc((s.categories||[]).join(", "))+(s.lang?' · '+esc(s.lang):'')+
      '<br>dibuat '+dt(s.created_at)+' · terakhir kirim '+dt(s.last_sent_at)+(s.fail_count?' · <b>gagal '+s.fail_count+'x</b>':"")+'</span></span></label>'});
  if(total>PAGE)h+='<p class="chips"><button class="btn ghost sm" data-a="page" data-d="-1" type="button"'+(o<=0?" disabled":"")+'>Sebelumnya</button> <button class="btn ghost sm" data-a="page" data-d="1" type="button"'+(o+PAGE>=total?" disabled":"")+'>Berikutnya</button></p>';
  return h}

function tabPerangkat(){
  var cities=(S.subs&&S.subs.cities)||[],q=S.q;
  var h='<div class="card"><h3>Daftar perangkat</h3>'+
    '<p class="chips"><input type="search" data-f="q" placeholder="Cari email, kota, atau #id" value="'+esc(q.q)+'" aria-label="Cari perangkat" style="flex:1;min-width:180px"> '+
    '<select data-f="city" aria-label="Kota"><option value="">Semua kota</option>'+cities.map(function(c){return'<option value="'+esc(c.city)+'"'+(q.city===c.city?" selected":"")+'>'+esc(c.city)+' ('+c.n+')</option>'}).join("")+'</select> '+
    '<select data-f="status" aria-label="Status">'+[["all","Semua status"],["failing","Bermasalah"],["ok","Sehat"],["mine","Akunmu"]].map(function(o){return'<option value="'+o[0]+'"'+(q.status===o[0]?" selected":"")+'>'+o[1]+'</option>'}).join("")+'</select></p>'+
    '<div id="pushList">'+listHtml()+'</div></div>';
  return h}

function updateList(){var el=body.querySelector&&body.querySelector("#pushList");if(el)el.innerHTML=listHtml();else render()}

/* ---------- Tab Template ---------- */
function tplKey(k){return k+":"+S.tplLang}
function tplVal(k){
  var e=S.tplEdit[tplKey(k)];if(e)return e;
  var saved=(S.tpl||{})[tplKey(k)];return saved?{title:saved.title,body:saved.body}:{title:"",body:""}}
function pvHtml(k){
  var v=tplVal(k),p=T().preview(k,S.tplLang,v.title,v.body);if(!p)return"";
  var bad=T().unknownVars(k,v.title).concat(T().unknownVars(k,v.body)).filter(function(x,i,a){return a.indexOf(x)===i});
  return'<div style="display:block;padding:10px 12px;border:1px solid var(--line);border-radius:12px;margin:6px 0"><small class="meta">Pratinjau di HP (data contoh)</small><br><b>'+esc(p.title)+'</b><br><span>'+esc(p.body||"(kosong)")+'</span></div>'+
    (bad.length?'<p class="meta"><b>Perhatian:</b> '+bad.map(function(x){return'{'+esc(x)+'}'}).join(", ")+' tidak berlaku untuk jenis ini dan akan kosong di HP.</p>':"")+
    '<p class="meta">'+(p.defTitle?"Judul: bawaan. ":"Judul: template. ")+(p.defBody?"Isi: bawaan.":"Isi: template.")+'</p>'}
function tabTemplate(){
  var M=can("push.manage");
  if(S.tplFail)return'<div class="card"><h3>Template teks</h3><p class="meta">'+(missing(S.tplFail)?'Belum dipasang. Jalankan <code>supabase/admin_push_kelola.sql</code> di Supabase &gt; SQL Editor.':'Gagal memuat: '+esc(S.tplFail))+'</p></div>';
  if(!S.tpl||!T())return'<p class="meta">Memuat…</p>';
  var h='<div class="card"><h3>Template teks notifikasi</h3><p class="meta">Ubah kata-kata tiap jenis notifikasi. Perubahan berlaku di kiriman berikutnya tanpa deploy. Kolom yang dikosongkan memakai teks bawaan (ditampilkan samar). Klik variabel seperti <code>{judul}</code> untuk menyisipkannya. Alamat tujuan notifikasi tidak bisa diubah dari sini. '+(M?'':'Kamu hanya bisa melihat (butuh izin push.manage untuk menyimpan).')+'</p>'+
    '<div class="seg"><button class="'+(S.tplLang==="id"?"on":"")+'" data-a="tpllang" data-l="id" type="button">Indonesia</button><button class="'+(S.tplLang==="en"?"on":"")+'" data-a="tpllang" data-l="en" type="button">English</button></div></div>';
  T().KINDS.forEach(function(k){
    var v=tplVal(k.key),d=k.def[S.tplLang],saved=(S.tpl||{})[tplKey(k.key)];
    h+='<div class="card" data-k="'+k.key+'"><h3>'+esc(k.label)+(saved?' <small class="meta">(sudah diubah · '+dt(saved.updated_at)+')</small>':'')+'</h3><p class="meta">'+esc(k.when)+'</p>'+
      '<p><label>Judul <small class="meta">maks '+T().MAX_T+'</small><input type="text" data-tf="title" maxlength="'+T().MAX_T+'" value="'+esc(v.title)+'" placeholder="'+esc(d.title)+'" style="width:100%"'+(M?"":" disabled")+'></label></p>'+
      '<p><label>Isi <small class="meta">maks '+T().MAX_B+'</small><textarea data-tf="body" rows="2" maxlength="'+T().MAX_B+'" placeholder="'+esc(d.body)+'" style="width:100%"'+(M?"":" disabled")+'>'+esc(v.body)+'</textarea></label></p>'+
      (M?'<div class="chips">'+k.vars.map(function(x){return'<button class="chip" data-a="tplvar" data-v="'+x+'" type="button" title="'+esc(T().VARS[x]||"")+'">{'+x+'}</button>'}).join("")+'</div>':'')+
      '<div data-pv>'+pvHtml(k.key)+'</div>'+
      '<p class="chips">'+(M?'<button class="btn pri sm" data-a="tplsave" type="button">Simpan</button> <button class="btn ghost sm" data-a="tplreset" type="button">Kembalikan bawaan</button> ':'')+
      (can("push.test")?'<button class="btn ghost sm" data-a="test" data-k="'+(k.key==="digest_one"?"digest":k.key)+'" type="button">Tes ke perangkatku</button>':'')+'</p></div>'});
  return h}

/* ---------- Tab Pengumuman ---------- */
function okPath(p){return typeof p==="string"&&p.length>=1&&p.length<=200&&/^\/[A-Za-z0-9\-_.~\/?=&%#]*$/.test(p)&&p.indexOf("//")!==0}
function segKey(){var a=S.ann;return[a.city,Object.keys(a.cats).filter(function(c){return a.cats[c]}).join(","),a.lang].join("|")}
function annCats(){return Object.keys(S.ann.cats).filter(function(c){return S.ann.cats[c]})}
function annOk(){var a=S.ann;return !!(a.title.trim()&&a.body.trim()&&okPath(a.path))}
function annPv(){
  var a=S.ann;if(!a.title.trim()&&!a.body.trim())return'<p class="meta">Isi judul dan isi untuk melihat pratinjau.</p>';
  return'<div style="display:block;padding:10px 12px;border:1px solid var(--line);border-radius:12px;margin:6px 0"><small class="meta">Pratinjau di HP</small><br><b>'+esc(a.title.trim()||"(judul kosong)")+'</b><br><span>'+esc(a.body.trim()||"(isi kosong)")+'</span></div>'+
    (okPath(a.path)?'':'<p class="meta"><b>Alamat tujuan tidak valid.</b> Harus diawali / dan hanya halaman di situs sendiri.</p>')}
function annAct(){
  var a=S.ann,ready=annOk(),cnt=a.count&&a.countKey===segKey()?a.count:null,dis=a.busy?" disabled":"";
  var h='<p class="chips"><button class="btn ghost sm" data-a="anncount" type="button"'+dis+'>Hitung penerima</button> <button class="btn ghost sm" data-a="anntest" type="button"'+(dis||(ready?"":" disabled"))+'>Tes ke perangkatku</button></p>';
  h+=cnt?'<p class="meta"><b>'+cnt.devices+' perangkat dari '+cnt.accounts+' akun</b> akan menerima'+(cnt.devices>=2000?' (batas 2000 per pengumuman)':'')+'.</p>':'<p class="meta">Hitung penerima dulu sebelum mengirim. Mengubah kota, jenis acara, atau bahasa menghapus hitungan.</p>';
  h+='<p><button class="btn pri sm" data-a="annsend" type="button"'+((a.busy||!ready||!cnt||!cnt.devices)?" disabled":"")+'>'+(cnt&&cnt.devices?'Kirim ke '+cnt.devices+' perangkat':'Kirim pengumuman')+'</button></p>';
  return h}
function tabUmumkan(){
  if(!isOwner())return'<div class="card"><h3>Pengumuman</h3><p class="meta">Khusus Pemilik.</p></div>';
  var a=S.ann,cities=(S.subs&&S.subs.cities)||[];
  var h='<div class="card"><h3>Pengumuman manual</h3><p class="meta">Kirim satu notifikasi ke kelompok pengguna. Urutan aman: tulis pesan, <b>tes ke perangkatmu</b> dulu, hitung penerima, lalu kirim (ada konfirmasi). Satu pengumuman per 30 detik. Kosongkan kota, jenis acara, dan bahasa untuk mengirim ke semua langganan. Jangan dipakai untuk iklan; kirim seperlunya agar pengguna tidak mematikan notifikasi.</p>'+
    '<p><label>Judul <small class="meta">maks 90</small><input type="text" data-af="title" maxlength="90" value="'+esc(a.title)+'" style="width:100%"></label></p>'+
    '<p><label>Isi <small class="meta">maks 230</small><textarea data-af="body" rows="3" maxlength="230" style="width:100%">'+esc(a.body)+'</textarea></label></p>'+
    '<p><label>Halaman tujuan<input type="text" data-af="path" value="'+esc(a.path)+'" style="width:100%"></label></p>'+
    '<div class="chips">'+PATHS.map(function(p){return'<button class="chip" data-a="annpath" data-v="'+esc(p[0])+'" type="button" aria-pressed="'+(a.path===p[0])+'">'+esc(p[1])+'</button>'}).join("")+'</div>'+
    '<h3 style="margin-top:14px">Penerima</h3>'+
    '<p class="chips"><select data-ag="city" aria-label="Kota"><option value="">Semua kota</option>'+cities.map(function(c){return'<option value="'+esc(c.city)+'"'+(a.city===c.city?" selected":"")+'>'+esc(c.city)+' ('+c.n+')</option>'}).join("")+'</select> '+
    '<select data-ag="lang" aria-label="Bahasa">'+[["","Semua bahasa"],["id","Indonesia"],["en","English"]].map(function(o){return'<option value="'+o[0]+'"'+(a.lang===o[0]?" selected":"")+'>'+o[1]+'</option>'}).join("")+'</select> '+
    ["konser","festival"].map(function(c){return'<label><input type="checkbox" data-ac="'+c+'"'+(a.cats[c]?" checked":"")+'> '+c+'</label>'}).join(" ")+'</p>'+
    '<div id="annPv">'+annPv()+'</div><div id="annAct">'+annAct()+'</div></div>';
  return h}
function updateAnn(){
  var pv=body.querySelector&&body.querySelector("#annPv"),ac=body.querySelector&&body.querySelector("#annAct");
  if(pv&&ac){pv.innerHTML=annPv();ac.innerHTML=annAct()}else render()}

/* ---------- Notifikasi di aplikasi admin ini ---------- */
/* Langganan push milik aplikasi admin sendiri (origin admin), disimpan lewat rpc push_admin_save (khusus Pemilik).
   Kabar pembaruan repo / deploy gagal dikirim Edge Function push-ringkasan ke langganan ini, bukan ke situs utama. */
function appRefresh(){
  var A=window.GWM_PushApp,a=S.app;if(!A)return Promise.resolve();
  a.sup=A.supported(window);a.perm=a.sup?window.Notification.permission:"";
  if(!a.sup){a.sub="";if(!box.hidden)render();return Promise.resolve()}
  return window.navigator.serviceWorker.ready.then(function(reg){return reg.pushManager.getSubscription()}).then(function(sub){
    a.sub=sub?sub.endpoint:"";
    return rpc("push_admin_saya",{p_endpoint:sub?sub.endpoint:null}).then(function(r){
      a.dev=Number(r&&r.devices)||0;
      if(sub&&r&&r.this===false){var args=A.toArgs(sub);if(args)return rpc("push_admin_save",args).then(function(){a.dev+=1})}  /* ada di peramban tapi hilang di server: daftarkan lagi */
    })}).catch(function(){}).then(function(){if(!box.hidden)render()})}
function appCard(){
  var A=window.GWM_PushApp,a=S.app;if(!A)return"";
  var st=A.status({supported:a.sup,perm:a.perm,sub:a.sub});
  var h='<div class="card"><h3>Notifikasi di aplikasi admin ini</h3><p class="meta">Tiap kamu push ke salah satu repo, atau deploy gagal, kabarnya langsung muncul di aplikasi ini. Diketuk, membuka tab Riwayat.</p>'+
    '<p class="meta"><b>'+esc(st.teks)+'</b>'+(a.dev!=null?' · '+a.dev+' perangkat admin terdaftar':'')+'</p>';
  var dis=a.busy?' disabled':'';
  if(st.kode==="aktif")h+='<p><button class="btn ghost" data-a="appoff" type="button" style="width:100%;min-height:44px"'+dis+'>Matikan di perangkat ini</button></p>';
  else if(st.kode==="mati")h+='<p><button class="btn pri" data-a="appon" type="button" style="width:100%;min-height:44px"'+dis+'>Aktifkan notifikasi di aplikasi ini</button></p>';
  return h+'</div>'}

/* ---------- Contoh ringkasan ---------- */
/* Contoh dibuat dari data/riwayat.json repo ini (commit 24 jam terakhir, atau 3 terbaru). Server tetap memvalidasi dan membersihkan ulang. */
function ringSample(){
  return fetch("data/riwayat.json",{cache:"no-store"}).then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(j){
    var l=(Array.isArray(j)?j:[]).filter(function(x){return x&&x.judul&&x.tanggal});if(!l.length)return null;
    var t0=Date.now()-864e5,dayN=l.filter(function(x){return Date.parse(x.tanggal)>=t0}).length;
    return{jenis:"harian",tanggal:new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jakarta"}).format(new Date()),repos:[{nama:"admin",jumlah:Math.max(1,Math.min(dayN||3,9999)),terbaru:String(l[0].judul),waktu:l[0].tanggal}]}
  }).catch(function(){return null})}
function ringMsg(x){
  if(x.error)return"Contoh ditolak: "+x.error;
  if(x.subs===0)return"Aplikasi admin ini belum mengaktifkan notifikasi. Ketuk \"Aktifkan notifikasi di aplikasi ini\" di kartu di atas dulu.";
  return"Contoh terkirim ke "+x.sent+" dari "+x.subs+" perangkat"+(x.dead?(", "+x.dead+" mati dan dihapus"):"")+(x.failed?(", "+x.failed+" gagal (kode "+(x.codes||[]).join(",")+")"):"")+". Cek HP, lalu ketuk untuk membuka tab Riwayat."+(x.preview?' Isi: "'+x.preview+'"':"")}

/* ---------- Tab Riwayat ---------- */
function ago(ts){return dt(ts)}
/* Kartu "Ringkasan pembaruan ke HP": penjelasan, kiriman terakhir, dan tombol contoh (Pemilik). Kirim nyata dikerjakan workflow, bukan panel. */
function ringCard(){
  var last=null;(S.act||[]).some(function(a){if(a.source==="ringkasan"&&a.kind!=="tes"){last=a;return true}return false});
  var h='<div class="card"><h3>Ringkasan pembaruan ke HP</h3><p class="meta">Tiap ada push ke repo ekosistem (admin, gowithdme, search, gowithdme-blog, template-gowithdme, dea-statis, docs, gowithdme-artis), kabarnya langsung dikirim ke aplikasi admin Pemilik. Deploy yang gagal juga dikabari. Commit oleh bot tidak dihitung. Diketuk, notifikasi membuka tab Riwayat ini.</p>';
  h+=last?'<p class="meta">Terakhir: '+ago(last.created_at)+' · '+(last.status==="error"?'<b>gagal</b>':esc(last.status))+(last.kind?' · '+esc(last.kind):'')+(last.note?' · '+esc(last.note):'')+'</p>':'<p class="meta">Belum ada kiriman di 50 catatan terakhir.</p>';
  if(isOwner())h+='<p><button class="btn pri" data-a="ringtes" type="button" style="width:100%;min-height:44px"'+(S.busy?' disabled':'')+'>Kirim contoh ringkasan ke HP saya</button></p><p class="meta">Contoh memakai pembaruan terbaru repo ini, hanya dikirim ke aplikasi admin milik Pemilik, berjudul [TEST].</p>';
  else h+='<p class="meta">Tombol contoh khusus Pemilik.</p>';
  return h+'</div>'}
function tabRiwayat(){
  var h=appCard()+ringCard()+'<div class="card"><h3>Antrean dan jadwal</h3>';
  if(S.queueFail)h+='<p class="meta">'+(missing(S.queueFail)?'Belum dipasang.':'Gagal memuat: '+esc(S.queueFail))+'</p>';
  else if(!S.queue)h+='<p class="meta">Memuat…</p>';
  else{var q=S.queue;
    h+='<div class="st5">'+kp("Antrean menunggu",q.pending)+kp("Terkirim 24 jam",q.sent_24h)+kp("Event tersimpan (semua)",q.saved_total)+'</div>';
    var jobs=q.jobs||[];
    if(!jobs.length)h+='<p class="meta">Daftar jadwal tidak terbaca (mungkin pg_cron tidak bisa diakses dari akun ini).</p>';
    jobs.forEach(function(j){h+='<div style="display:block;padding:8px 0;border-top:1px solid var(--line)"><b>'+esc(j.name)+'</b> · '+esc(j.schedule)+' · '+(j.active?"aktif":"<b>nonaktif</b>")+'<br><span class="meta">'+(j.last_at?('terakhir jalan '+dt(j.last_at)+' · '+esc(j.last_status||"")+(j.last_msg&&j.last_status!=="succeeded"?' · '+esc(j.last_msg):'')):'belum pernah berjalan')+'</span></div>'})}
  h+='</div><div class="card"><h3>Riwayat tes dan kiriman</h3><p class="meta">50 catatan terakhir. Mencakup tes dari panel, ringkasan harian, antrean, dan pengumuman.</p>'+
    '<p><button class="btn ghost sm" data-a="actreload" type="button">Muat ulang</button></p>';
  if(S.actFail)h+='<p class="meta">'+(missing(S.actFail)?'Belum dipasang. Jalankan <code>supabase/admin_push_kelola.sql</code>.':'Gagal memuat: '+esc(S.actFail))+'</p>';
  else if(!S.act)h+='<p class="meta">Memuat…</p>';
  else if(!S.act.length)h+='<p class="meta">Belum ada catatan.</p>';
  else S.act.forEach(function(a){
    var bad=a.status==="error";
    h+='<div style="display:block;padding:8px 0;border-top:1px solid var(--line)"><b>'+esc(SRC[a.source]||a.source)+(a.kind?' · '+esc(a.kind):'')+'</b> · '+(bad?'<b>gagal</b>':esc(a.status))+' · '+ago(a.created_at)+(a.mine?' (kamu)':(a.email?' · '+esc(a.email):''))+
      '<br><span class="meta">'+a.subs+' perangkat · terkirim '+a.sent+(a.dead?' · mati '+a.dead:'')+(a.failed?' · gagal '+a.failed+((a.codes||[]).length?' (kode '+esc(a.codes.join(","))+')':''):'')+(a.note?' · '+esc(a.note):'')+'</span></div>'});
  return h+'</div>'}

/* ---------- Render ---------- */
var TABS=[["ringkas","Ringkasan"],["perangkat","Perangkat"],["template","Template teks"],["umumkan","Pengumuman"],["riwayat","Riwayat"]];
function render(){
  if(S.load&&!S.d){body.innerHTML='<p class="meta">Memuat…</p>';return}
  if(S.fail){
    body.innerHTML='<div class="card"><h3>'+(missing(S.fail)?"Menu Notifikasi belum dipasang di Supabase":"Gagal memuat")+'</h3><p>'+
      (missing(S.fail)?"Buka Supabase &gt; SQL Editor, jalankan isi <code>supabase/admin_push.sql</code>, lalu muat ulang halaman ini.":esc(S.fail))+
      '</p><p><button class="btn ghost sm" data-a="reload" type="button">Coba lagi</button></p></div>';return}
  var d=S.d;if(!d)return;
  var live={};((S.subs&&S.subs.rows)||[]).forEach(function(s){live[s.id]=1});
  var h='';
  if(S.note)h+='<div class="card ok"><p>'+esc(S.note)+'</p></div>';
  h+='<div class="seg" role="tablist" style="overflow-x:auto;flex-wrap:nowrap">'+TABS.filter(function(t){return t[0]!=="umumkan"||isOwner()}).map(function(t){return'<button class="'+(S.tab===t[0]?"on":"")+'" data-a="tab" data-t="'+t[0]+'" type="button" style="flex:0 0 auto;white-space:nowrap" role="tab" aria-selected="'+(S.tab===t[0])+'">'+t[1]+'</button>'}).join("")+'</div>';
  if(S.tab==="perangkat")h+=tabPerangkat();
  else if(S.tab==="template")h+=tabTemplate();
  else if(S.tab==="umumkan")h+=tabUmumkan();
  else if(S.tab==="riwayat")h+=tabRiwayat();
  else h+=tabRingkas();
  body.innerHTML=h;
}

/* ---------- Muat data ---------- */
function loadStats(){return rpc("admin_push_stats",{p_days:14}).then(function(x){S.st=x;S.stFail=""},function(e){S.st=null;S.stFail=msgOf(e)}).then(function(){if(S.d&&S.tab==="ringkas")render()})}
function loadPeople(){return rpc("admin_push_people").then(function(x){S.pp=x;S.ppFail=""},function(e){S.pp=null;S.ppFail=msgOf(e)}).then(function(){if(S.d&&S.tab==="ringkas")render()})}
function loadSubs(list){
  S.subsBusy=true;
  return rpc("admin_push_subs",{p_q:S.q.q,p_city:S.q.city,p_status:S.q.status,p_limit:PAGE,p_offset:S.q.off}).then(function(x){S.subs=x;S.subsFail=""},function(e){S.subs=null;S.subsFail=msgOf(e)}).then(function(){
    S.subsBusy=false;
    var rows=(S.subs&&S.subs.rows)||[],live={};rows.forEach(function(s){live[s.id]=1});
    if(S.subs&&S.subs.total>0&&!rows.length&&S.q.off>0){S.q.off=0;return loadSubs(list)}   // halaman kosong setelah penghapusan: kembali ke awal
    if(list&&S.tab==="perangkat")updateList();else if(S.d)render()})}
function loadTpl(){return rpc("admin_push_templates").then(function(x){S.tpl=window.GWM_PushTpl?window.GWM_PushTpl.index(x):{};S.tplFail=""},function(e){S.tpl=null;S.tplFail=msgOf(e)}).then(function(){if(S.d&&S.tab==="template")render()})}
function loadAct(){
  var a=rpc("admin_push_activity",{p_limit:50}).then(function(x){S.act=x;S.actFail=""},function(e){S.act=null;S.actFail=msgOf(e)});
  var q=rpc("admin_push_queue").then(function(x){S.queue=x;S.queueFail=""},function(e){S.queue=null;S.queueFail=msgOf(e)});
  return Promise.all([a,q]).then(function(){if(S.d&&S.tab==="riwayat")render()})}
function enter(){
  if(S.tab==="perangkat")return loadSubs(false);
  if(S.tab==="template")return loadTpl();
  if(S.tab==="riwayat")return Promise.all([loadAct(),appRefresh()]);
  if(S.tab==="umumkan"&&!S.subs)return loadSubs(false);
  return Promise.resolve()}
function load(){S.load=true;S.fail="";render();
  loadStats();loadPeople();enter();
  return rpc("admin_push_overview").then(function(d){S.d=d;S.load=false;render()},function(e){S.load=false;S.fail=msgOf(e);render()})}

function ask(o){return window.admAsk?window.admAsk(o):Promise.resolve(window.confirm(o.title+"\n"+(o.text||"")))}

/* ---------- Input ---------- */
body.addEventListener("change",function(ev){var c=ev.target,ds=c.dataset||{};
  if(ds.s){S.selS[ds.s]=c.checked;return updateList()}
  if(ds.t){S.selT[ds.t]=c.checked;var a=c.closest&&c.closest(".card"),b2=a&&a.querySelector&&a.querySelector('[data-a="deltests"]');if(b2)b2.textContent="Hapus terpilih ("+sel(S.selT).length+")";return}
  if(ds.f==="city"){S.q.city=c.value;S.q.off=0;return loadSubs(true)}
  if(ds.f==="status"){S.q.status=c.value;S.q.off=0;return loadSubs(true)}
  if(ds.f==="pickkind"){S.pickKind=c.value;return}
  if(ds.ag){S.ann[ds.ag]=c.value;S.ann.count=null;return render()}
  if(ds.ac){S.ann.cats[ds.ac]=c.checked;S.ann.count=null;return render()}
});
body.addEventListener("input",function(ev){var c=ev.target,ds=c.dataset||{};
  if(ds.f==="q"){S.q.q=c.value;S.q.off=0;clearTimeout(timer);timer=setTimeout(function(){loadSubs(true)},350);return}
  if(ds.tf){var card=c.closest&&c.closest("[data-k]");if(!card)return;var k=card.dataset.k,cur=tplVal(k);cur={title:cur.title,body:cur.body};cur[ds.tf]=c.value;S.tplEdit[tplKey(k)]=cur;
    var pv=card.querySelector&&card.querySelector("[data-pv]");if(pv)pv.innerHTML=pvHtml(k);return}
  if(ds.af){S.ann[ds.af]=c.value;return updateAnn()}
});

function setNote(m){S.note=m;render()}
function tplFieldsOf(card){var o={};["title","body"].forEach(function(f){var el=card.querySelector&&card.querySelector('[data-tf="'+f+'"]');if(el)o[f]=el.value});return o}

body.addEventListener("click",function(ev){
  var b=ev.target.closest("[data-a]");if(!b)return;var a=b.dataset.a;
  var need={test:"push.test",testall:"push.test",picktest:"push.manage",pickfail:"push.manage",delsubs:"push.manage",deltests:"push.manage",lock:"push.manage",tplsave:"push.manage",tplreset:"push.manage"}[a];
  if(need&&!can(need)){S.note="Kamu tidak punya izin untuk aksi ini.";return render()}
  if(a==="reload")return load();
  if(a==="tab"){S.tab=b.dataset.t;S.note="";render();return enter()}
  if(a==="clearsel"){S.selS={};return updateList()}
  if(a==="page"){var no=S.q.off+Number(b.dataset.d)*PAGE;S.q.off=Math.max(0,no);return loadSubs(true)}
  if(a==="pickfail"){((S.subs&&S.subs.rows)||[]).forEach(function(s){if(s.fail_count>0)S.selS[s.id]=true});return updateList()}
  if(a==="actreload")return loadAct();
  if(a==="appon"){
    var A=window.GWM_PushApp,key=(window.IB_CONFIG||{}).VAPID_PUBLIC_KEY;
    if(!A)return;try{window.localStorage.removeItem("gwm_push_off")}catch(e){}
    if(!A.validKey(key)){S.note="Kunci VAPID publik belum diisi di js/config.js (VAPID_PUBLIC_KEY).";return render()}
    if(S.app.busy)return;S.app.busy=true;S.note="Meminta izin notifikasi…";render();
    var izin=window.Notification.requestPermission();   /* dipanggil langsung dari ketukan supaya izin diperbolehkan peramban */
    return Promise.resolve(izin).then(function(p){S.app.perm=p;if(p!=="granted")throw new Error("izin notifikasi tidak diberikan");return window.navigator.serviceWorker.ready})
      .then(function(reg){return reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:A.keyBytes(key)})})
      .then(function(sub){var args=A.toArgs(sub);if(!args)throw new Error("langganan tidak lengkap");return rpc("push_admin_save",args).then(function(){S.app.sub=sub.endpoint})})
      .then(function(){S.app.busy=false;S.note="Aktif di perangkat ini. Ketuk tombol contoh di bawah untuk memastikan.";return appRefresh()},
        function(e){S.app.busy=false;S.note="Gagal mengaktifkan: "+msgOf(e);render()})}
  if(a==="appoff"){
    if(S.app.busy)return;S.app.busy=true;S.note=(function(){try{window.localStorage.setItem("gwm_push_off","1")}catch(e){}return "Mematikan…"})();render();
    return window.navigator.serviceWorker.ready.then(function(reg){return reg.pushManager.getSubscription()}).then(function(sub){
      if(!sub)return;var ep=sub.endpoint;return sub.unsubscribe().then(function(){return rpc("push_admin_hapus",{p_endpoint:ep})})})
      .then(function(){S.app.busy=false;S.app.sub="";S.note="Dimatikan di perangkat ini.";return appRefresh()},
        function(e){S.app.busy=false;S.note="Gagal mematikan: "+msgOf(e);render()})}
  if(a==="ringtes"){
    if(!isOwner()){S.note="Tes ringkasan khusus Pemilik.";return render()}
    if(S.busy)return;S.busy=true;S.note="Mengirim contoh ringkasan ke HP…";render();
    return ringSample().then(function(sample){return call(sample?{ringkasan_tes:true,ringkasan:sample}:{ringkasan_tes:true},"push-ringkasan")}).then(function(r){
      S.busy=false;S.note=r.ok?ringMsg(r.data):("Contoh gagal dikirim: "+r.msg+(r.status===403?"":". Pastikan Edge Function push-ringkasan sudah terpasang."));return loadAct()})}

  if(a==="test"){if(S.busy)return;S.busy=true;S.note="Mengirim tes…";render();
    return runTest(b.dataset.k||"ping").then(function(r){S.busy=false;S.note=r.ok?testMsg(r.data):("Tes gagal: "+r.msg+(r.status===403?"":". Pastikan Edge Function push-digest versi terbaru sudah aktif."));return load()})}
  if(a==="testall"){if(S.busy)return;S.busy=true;var lines=[],i=0;
    var step=function(){
      if(i>=NOTIF_KINDS.length){S.busy=false;S.note="Selesai: "+lines.length+" notifikasi dikirim. Cek HP: harus ada "+NOTIF_KINDS.length+" notifikasi.";return load()}
      var k=NOTIF_KINDS[i];S.note="Mengirim "+(i+1)+" dari "+NOTIF_KINDS.length+": "+k[1]+"…";render();
      return runTest(k[0]).then(function(r){
        if(!r.ok||r.data.sent<1){S.busy=false;S.note="Berhenti di '"+k[1]+"': "+(r.ok?testMsg(r.data):r.msg)+" ("+lines.length+" sudah terkirim)";return load()}
        lines.push(k[0]);i++;return wait(2500).then(step)})};
    return step()}
  if(a==="picktest"){var ids=sel(S.selS).map(Number);if(!ids.length){S.note="Centang dulu perangkat yang mau dites.";return render()}
    if(ids.length>20){S.note="Maksimal 20 perangkat sekali tes. Kurangi pilihan.";return render()}
    if(S.busy)return;S.busy=true;S.note="Mengirim tes ke "+ids.length+" perangkat…";render();
    return runTest(S.pickKind,ids).then(function(r){S.busy=false;S.note=r.ok?testMsg(r.data):("Tes gagal: "+r.msg);return load()})}
  if(a==="delsubs"){var ids2=sel(S.selS).map(Number);if(!ids2.length){S.note="Centang dulu langganan yang mau dihapus.";return render()}
    return ask({title:"Hapus "+ids2.length+" langganan?",text:"Pemilik perangkat itu perlu mengaktifkan notifikasi lagi untuk menerima push.",ok:"Hapus"}).then(function(ok){if(!ok)return;
      return rpc("admin_push_delete_subs",{p_ids:ids2}).then(function(n){S.selS={};S.note=n+" langganan dihapus.";return load()},function(e){S.note="Gagal hapus: "+e.message;render()})})}
  if(a==="deltests"){var sl=sel(S.selT);if(!sl.length){S.note="Centang dulu event uji yang mau dihapus.";return render()}
    return ask({title:"Hapus "+sl.length+" event uji?",text:"Event dihapus permanen dari database.",ok:"Hapus"}).then(function(ok){if(!ok)return;
      return rpc("admin_push_delete_tests",{p_slugs:sl}).then(function(n){S.selT={};S.note=n+" event uji dihapus.";return load()},function(e){S.note="Gagal hapus: "+e.message;render()})})}
  if(a==="lock"){return ask({title:"Kunci semua langganan?",text:"Tidak ada yang dikirimi apa pun; hanya menandai sudah-terkirim sampai sekarang.",ok:"Kunci"}).then(function(ok){if(!ok)return;
    return rpc("admin_push_lock").then(function(n){S.note=n+" langganan dikunci.";return load()},function(e){S.note="Gagal: "+e.message;render()})})}

  /* template */
  if(a==="tpllang"){S.tplLang=b.dataset.l==="en"?"en":"id";return render()}
  var card=b.closest&&b.closest("[data-k]"),key=card&&card.dataset.k;
  if(a==="tplvar"&&card){var f=card.querySelector('[data-tf="body"]');if(!f)return;var s0=typeof f.selectionStart==="number"?f.selectionStart:f.value.length,tok="{"+b.dataset.v+"}";
    f.value=f.value.slice(0,s0)+tok+f.value.slice(typeof f.selectionEnd==="number"?f.selectionEnd:s0);
    var cur=tplVal(key);S.tplEdit[tplKey(key)]={title:cur.title,body:f.value};var pv=card.querySelector("[data-pv]");if(pv)pv.innerHTML=pvHtml(key);
    if(f.focus)f.focus();if(f.setSelectionRange)f.setSelectionRange(s0+tok.length,s0+tok.length);return}
  if(a==="tplsave"&&key){var v=Object.assign({},tplVal(key),tplFieldsOf(card));
    return rpc("admin_push_template_save",{p_key:key,p_lang:S.tplLang,p_title:v.title,p_body:v.body}).then(function(){delete S.tplEdit[tplKey(key)];S.note=(v.title.trim()||v.body.trim())?"Template disimpan. Berlaku di kiriman berikutnya; tekan 'Tes ke perangkatku' untuk melihat hasilnya di HP.":"Template dikosongkan: memakai teks bawaan.";return loadTpl()},function(e){S.note="Gagal simpan: "+msgOf(e);render()})}
  if(a==="tplreset"&&key){return ask({title:"Kembalikan teks bawaan?",text:"Template tersimpan untuk jenis ini dihapus dan teks bawaan dipakai lagi.",ok:"Kembalikan"}).then(function(ok){if(!ok)return;
    return rpc("admin_push_template_save",{p_key:key,p_lang:S.tplLang,p_title:"",p_body:""}).then(function(){delete S.tplEdit[tplKey(key)];S.note="Teks bawaan dipakai lagi.";return loadTpl()},function(e){S.note="Gagal: "+msgOf(e);render()})})}

  /* pengumuman */
  if(a.indexOf("ann")===0&&!isOwner()){S.note="Pengumuman khusus Pemilik.";return render()}
  if(a==="annpath"){S.ann.path=b.dataset.v;return render()}
  var an=S.ann;
  if(a==="anncount"){an.busy=true;updateAnn();
    return rpc("admin_push_segment_count",{p_city:an.city,p_cats:annCats(),p_lang:an.lang}).then(function(x){an.busy=false;an.count={devices:Number(x.devices)||0,accounts:Number(x.accounts)||0};an.countKey=segKey();updateAnn()},function(e){an.busy=false;S.note="Gagal menghitung: "+msgOf(e);render()})}
  if(a==="anntest"){if(!annOk()){S.note="Lengkapi judul, isi, dan alamat tujuan dulu.";return render()}
    an.busy=true;S.note="Mengirim tes pengumuman ke perangkatmu…";render();
    return call({announce:true,test:true,title:an.title,body:an.body,path:an.path}).then(function(r){an.busy=false;S.note=r.ok?testMsg(r.data):("Tes gagal: "+r.msg);render()})}
  if(a==="annsend"){var cnt=an.count&&an.countKey===segKey()?an.count:null;
    if(!annOk()||!cnt||!cnt.devices){S.note="Lengkapi pesan dan hitung penerima dulu.";return render()}
    var where=(an.city||"semua kota")+" · "+(annCats().join("+")||"semua jenis acara")+" · "+(an.lang||"semua bahasa");
    return ask({title:"Kirim ke "+cnt.devices+" perangkat?",text:'"'+an.title.trim()+'" — '+where+'. Pengumuman yang sudah terkirim tidak bisa ditarik.',ok:"Kirim sekarang"}).then(function(ok){if(!ok)return;
      an.busy=true;S.note="Mengirim pengumuman…";render();
      return call({announce:true,confirm:true,expect:cnt.devices,title:an.title,body:an.body,path:an.path,city:an.city,categories:annCats(),lang:an.lang}).then(function(r){
        an.busy=false;an.count=null;
        if(!r.ok){S.note="Tidak terkirim: "+r.msg;if(r.data&&r.data.recipients!=null)S.note+=" (penerima sekarang "+r.data.recipients+")";return render()}
        var x=r.data;S.note=x.queued?("Pengumuman diproses di latar belakang untuk "+x.recipients+" perangkat. Lihat hasilnya di tab Riwayat dalam beberapa menit."):("Terkirim ke "+x.sent+" dari "+x.recipients+" perangkat"+(x.dead?", "+x.dead+" mati":"")+(x.failed?", "+x.failed+" gagal":"")+".");
        return load()})})}
});

/* Tautan dari notifikasi: /?buka=push-riwayat membuka menu Notifikasi > Riwayat setelah panel siap (login selesai). Parameter dibuang setelah dipakai. */
(function(){
  var want;try{want=new URLSearchParams(location.search).get("buka")==="push-riwayat"}catch(e){want=false}
  if(!want)return;
  var n=0,iv=setInterval(function(){
    n++;
    var btn=document.querySelector('#admSide button[data-v="push"]')||document.querySelector('#bnav button[data-v="push"]')||document.getElementById("admNavPush");
    if(window.IB_ADMIN&&btn&&!btn.hidden){
      clearInterval(iv);S.tab="riwayat";btn.click();
      try{var q=new URLSearchParams(location.search);q.delete("buka");history.replaceState(null,"",location.pathname+(q.toString()?"?"+q:"")+location.hash)}catch(e){}
    }else if(n>150)clearInterval(iv)},800)})();

function ensure(){if(!box.hidden&&!S.d&&!S.load&&!S.fail)load();else if(!box.hidden&&S.d)load()}
new MutationObserver(ensure).observe(box,{attributes:true,attributeFilter:["hidden"]});
})();
