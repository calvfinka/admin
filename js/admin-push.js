/* Panel Admin > Notifikasi (Pemilik, atau staf berizin push.view / push.test / push.manage; tombol mengikuti izin, penegakan di database): penjelasan, siapa yang mengaktifkan, pengukuran, tes push ke akun sendiri, daftar langganan, bersihkan data uji.
   Data dari supabase/admin_push.sql (admin_push_overview / _delete_subs / _delete_tests / _lock), admin_push_stats.sql dan admin_push_people.sql.
   Tes kirim memanggil Edge Function push-digest dengan {test:true}: hanya ke perangkat milik akun yang login. */
(function(){
var box=document.getElementById("v_push"),body=document.getElementById("pushBody");
if(!box||!body||!window.sb)return;
var esc=window.esc||function(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})};
var S={d:null,load:false,fail:"",note:"",busy:false,selS:{},selT:{},st:null,stFail:"",pp:null,ppFail:""};
function rpc(fn,a){return window.sb.rpc(fn,a||{}).then(function(r){if(r.error)throw r.error;return r.data})}
function dt(ts){if(!ts)return"-";try{return new Intl.DateTimeFormat("id-ID",{timeZone:"Asia/Jakarta",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}).format(new Date(ts))}catch(e){return"-"}}
function missing(m){return/admin_push_|does not exist|Could not find the function|schema cache/i.test(m||"")}
function kp(l,v){return'<div class="kp"><small>'+esc(l)+'</small><b>'+esc(v)+'</b></div>'}
/* izin untuk tampilan saja (database tetap menolak bila tidak berizin); tanpa data admin = hanya melihat */
function can(p){var R=window.RBAC,A=window.IB_ADMIN;return !!(R&&A&&R.can(A,p))}
function sel(o){return Object.keys(o).filter(function(k){return o[k]})}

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
    '<p class="meta">2. Sekali sehari (sekitar 10.00 WIB) server mengirim ringkasan event baru sesuai kota, jangkauan, dan jenis acara pilihan pengguna.</p>'+
    '<p class="meta">3. Di sini kamu melihat: siapa yang aktif, apakah kiriman sampai, dan berapa yang mengetuk notifikasi.</p>'+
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
    h+='<div class="it" style="padding:8px 0"><b>'+esc(r.email)+'</b>'+(r.mine?" (akunmu)":"")+' · '+st+'<br><span class="meta">'+
      r.devices+' perangkat ('+esc(r.labels.join(", ")||"-")+') · '+esc(r.city||"-")+' · radius '+r.radius+' km · '+esc(r.categories.join(", ")||"-")+
      '<br>aktif sejak '+dt(r.first)+(r.devices>1?' · terbaru '+dt(r.last):"")+'</span></div>'});
  return h+'</div>'}

function render(){
  if(S.load&&!S.d){body.innerHTML='<p class="meta">Memuat…</p>';return}
  if(S.fail){
    body.innerHTML='<div class="card"><h3>'+(missing(S.fail)?"Menu Notifikasi belum dipasang di Supabase":"Gagal memuat")+'</h3><p>'+
      (missing(S.fail)?"Buka Supabase &gt; SQL Editor, jalankan isi <code>supabase/admin_push.sql</code>, lalu muat ulang halaman ini.":esc(S.fail))+
      '</p><p><button class="btn ghost sm" data-a="reload" type="button">Coba lagi</button></p></div>';return}
  var d=S.d;if(!d)return;
  var live={};(d.subs||[]).forEach(function(s){live[s.id]=1});Object.keys(S.selS).forEach(function(k){if(!live[k])delete S.selS[k]});   // centang lama untuk langganan yang sudah tidak ada tidak ikut terhitung
  var h='',M=can("push.manage");
  if(S.note)h+='<div class="card ok"><p>'+esc(S.note)+'</p></div>';
  h+=helpCard();
  h+='<div class="st5">'+kp("Langganan",d.total)+kp("Gagal / bermasalah",d.failing)+kp("Akan menerima kiriman berikut",d.due)+kp("Perangkat akunmu",d.mine)+'</div>';
  h+='<p class="meta">Langganan = perangkat yang sudah mengaktifkan. Gagal = pengiriman terakhir ditolak (biasanya aplikasi dihapus atau izin dicabut). Akan menerima = langganan yang punya event baru untuk kiriman berikutnya. Perangkat akunmu = milik akun yang sedang login (dipakai untuk tes).</p>';
  h+=peopleCard();
  h+=statsCard();
  if(can("push.test"))h+='<div class="card"><h3>Tes kirim ke akunmu</h3><p class="meta">Memastikan jalur kirim bekerja (server &rarr; layanan push &rarr; HP). Mengirim satu notifikasi "[TEST]" hanya ke perangkat yang berlangganan dengan akun yang sedang login. Pengguna lain tidak disentuh.</p>'+
    '<p><button class="btn pri sm" data-a="test" type="button"'+(S.busy||!d.mine?" disabled":"")+'>Kirim tes ke perangkat saya</button></p>'+
    (d.mine?"":'<p class="meta">Belum ada langganan untuk akun ini. Di HP, buka situs utama &gt; Profil &gt; Notifikasi konser, lalu aktifkan.</p>')+'</div>';

  var subs=d.subs||[];
  h+='<div class="card"><h3>Daftar perangkat ('+subs.length+(d.total>subs.length?" dari "+d.total:"")+')</h3>'+
    '<p class="meta">Email disamarkan.'+(M?' Centang yang mau dihapus; langganan yang gagal berulang biasanya sudah tidak berlaku. Menghapus hanya mencabut langganan perangkat itu; pemiliknya bisa mengaktifkan lagi.':'')+'</p>'+
    (M?'<p><button class="btn ghost sm" data-a="pickfail" type="button">Pilih yang gagal</button> <button class="btn ghost sm" data-a="delsubs" type="button">Hapus terpilih ('+sel(S.selS).length+')</button></p>':'');
  if(!subs.length)h+='<p class="meta">Belum ada langganan.</p>';
  subs.forEach(function(s){
    h+='<label class="it" style="display:flex;gap:10px;align-items:flex-start;padding:8px 0">'+(M?'<input type="checkbox" data-s="'+s.id+'"'+(S.selS[s.id]?" checked":"")+'>':'')+
      '<span><b>#'+s.id+' · '+esc(s.city)+'</b>'+(s.mine?" (akunmu)":"")+'<br><span class="meta">'+esc(s.email||"-")+' · '+esc(s.host||"")+' · radius '+s.radius_km+' km · '+esc((s.categories||[]).join(", "))+
      '<br>dibuat '+dt(s.created_at)+' · terakhir kirim '+dt(s.last_sent_at)+(s.fail_count?' · <b>gagal '+s.fail_count+'x</b>':"")+'</span></span></label>'});
  h+='</div>';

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
  body.innerHTML=h;
}

function loadStats(){return rpc("admin_push_stats",{p_days:14}).then(function(x){S.st=x;S.stFail=""},function(e){S.st=null;S.stFail=(e&&e.message)||"gagal"}).then(function(){if(S.d)render()})}
function loadPeople(){return rpc("admin_push_people").then(function(x){S.pp=x;S.ppFail=""},function(e){S.pp=null;S.ppFail=(e&&e.message)||"gagal"}).then(function(){if(S.d)render()})}
function load(){S.load=true;S.fail="";render();
  loadStats();loadPeople();
  return rpc("admin_push_overview").then(function(d){S.d=d;S.load=false;render()},function(e){S.load=false;S.fail=(e&&e.message)||"gagal";render()})}

function ask(o){return window.admAsk?window.admAsk(o):Promise.resolve(window.confirm(o.title+"\n"+(o.text||"")))}

body.addEventListener("change",function(ev){var c=ev.target;if(c.dataset.s)S.selS[c.dataset.s]=c.checked;if(c.dataset.t)S.selT[c.dataset.t]=c.checked;
  var a=c.closest(".card");if(a){var b=a.querySelector('[data-a="delsubs"]');if(b&&c.dataset.s)b.textContent="Hapus terpilih ("+sel(S.selS).length+")";var b2=a.querySelector('[data-a="deltests"]');if(b2&&c.dataset.t)b2.textContent="Hapus terpilih ("+sel(S.selT).length+")"}});

body.addEventListener("click",function(ev){
  var b=ev.target.closest("[data-a]");if(!b)return;var a=b.dataset.a;
  var need={test:"push.test",pickfail:"push.manage",delsubs:"push.manage",deltests:"push.manage",lock:"push.manage"}[a];
  if(need&&!can(need)){S.note="Kamu tidak punya izin untuk aksi ini.";return render()}
  if(a==="reload")return load();
  if(a==="pickfail"){S.selS={};((S.d&&S.d.subs)||[]).forEach(function(s){if(s.fail_count>0)S.selS[s.id]=true});S.note=sel(S.selS).length?"":"Tidak ada langganan yang gagal.";return render()}
  if(a==="test"){if(S.busy)return;S.busy=true;S.note="Mengirim tes…";render();
    return window.sb.functions.invoke("push-digest",{body:{test:true}}).then(function(r){
      S.busy=false;
      if(r.error){S.note="Tes gagal: "+(r.error.message||"error")+". Pastikan Edge Function push-digest sudah diperbarui (lihat PANDUAN).";return render()}
      var x=r.data||{};
      S.note=x.error?("Tes ditolak: "+x.error):(x.subs===0?"Akunmu belum punya langganan.":"Terkirim ke "+x.sent+" dari "+x.subs+" perangkat"+(x.dead?(", "+x.dead+" mati dan sudah dihapus"):"")+(x.failed?(", "+x.failed+" gagal (kode "+(x.codes||[]).join(",")+")"):"")+". Cek HP sekarang.");
      return load()},function(e){S.busy=false;S.note="Tes gagal: "+((e&&e.message)||"error");render()})}
  if(a==="delsubs"){var ids=sel(S.selS).map(Number);if(!ids.length){S.note="Centang dulu langganan yang mau dihapus.";return render()}
    return ask({title:"Hapus "+ids.length+" langganan?",text:"Pemilik perangkat itu perlu mengaktifkan notifikasi lagi untuk menerima push.",ok:"Hapus"}).then(function(ok){if(!ok)return;
      return rpc("admin_push_delete_subs",{p_ids:ids}).then(function(n){S.selS={};S.note=n+" langganan dihapus.";return load()},function(e){S.note="Gagal hapus: "+e.message;render()})})}
  if(a==="deltests"){var sl=sel(S.selT);if(!sl.length){S.note="Centang dulu event uji yang mau dihapus.";return render()}
    return ask({title:"Hapus "+sl.length+" event uji?",text:"Event dihapus permanen dari database.",ok:"Hapus"}).then(function(ok){if(!ok)return;
      return rpc("admin_push_delete_tests",{p_slugs:sl}).then(function(n){S.selT={};S.note=n+" event uji dihapus.";return load()},function(e){S.note="Gagal hapus: "+e.message;render()})})}
  if(a==="lock"){return ask({title:"Kunci semua langganan?",text:"Tidak ada yang dikirimi apa pun; hanya menandai sudah-terkirim sampai sekarang.",ok:"Kunci"}).then(function(ok){if(!ok)return;
    return rpc("admin_push_lock").then(function(n){S.note=n+" langganan dikunci.";return load()},function(e){S.note="Gagal: "+e.message;render()})})}
});

function ensure(){if(!box.hidden&&!S.d&&!S.load&&!S.fail)load();else if(!box.hidden&&S.d)load()}
new MutationObserver(ensure).observe(box,{attributes:true,attributeFilter:["hidden"]});
})();
