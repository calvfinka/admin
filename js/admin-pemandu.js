/* DME Pemandu: tanya-jawab dari isi halaman Panduan, sesuai hak akses. Berjalan di perangkat, tanpa kirim data. */
(function(){
var R=window.RBAC,guide=document.getElementById("v_panduan");if(!guide)return;
/* [view, judul, kata kunci, jawaban] */
var T=[
["form","Buat event baru","buat tambah event konser pendakian posting","Buka Buat event, isi judul, tanggal, kota, poster, lalu simpan. Ragu? Simpan sebagai draf dulu."],
["list","Cari dan ubah event","cari ubah edit hapus event kelola filter","Di Kelola Postingan, cari judul atau saring kategori, status, dan kota."],
["ai","Event otomatis dengan Dea","dea ai otomatis poster instagram lengkapi","Buka DEA-AI, tab Event & Artis. Periksa hasil Dea sebelum diterbitkan."],
["review","Periksa pengajuan event","setujui tolak pengajuan review moderasi","Buka Persetujuan Event, cek data dan sumbernya, lalu setujui atau tolak."],
["blog","Tulis blog","blog artikel tulis","Buka Blog, tulis artikel, simpan draf, lalu terbitkan bila izinmu mengizinkan."],
["email","Kirim email ke penyelenggara","email izin liputan partner template surat riwayat","Buka Email, pilih template dan event, cek isinya, isi penerima, lalu Kirim."],
["admins","Kelola admin dan izin","admin staf peran izin akses undang","Buka Admin & Akses, cari akun, pilih peran, lalu simpan."],
["dash","Aktifkan notifikasi","notifikasi push hp pwa aktifkan","Nyalakan izin notifikasi di Setelan HP lalu buka lagi panel, atau ketuk Aktifkan notifikasi di Beranda."]];
[].forEach.call(guide.querySelectorAll("details"),function(d){
  var s=d.querySelector("summary");if(!s)return;var c=d.cloneNode(true);c.removeChild(c.querySelector("summary"));
  var t=c.textContent.replace(/\s+/g," ").trim();
  T.push(["panduan",s.textContent.trim(),"",t.length>420?t.slice(0,420)+"…":t]);
});
function ok(v){var a=window.IB_ADMIN;return !!a&&(!R||R.canView(a,v))}
var STOP={cara:1,bagaimana:1,gimana:1,apa:1,yang:1,untuk:1,saya:1,aku:1,di:1,ke:1,dan:1,mau:1,bisa:1};
function find(q){
  var w=q.toLowerCase().split(/[^a-z0-9]+/).filter(function(x){return x.length>1&&!STOP[x]});
  return T.map(function(t){
    var h=(t[1]+" "+t[2]).toLowerCase(),b=t[3].toLowerCase(),n=0;
    w.forEach(function(x){if(h.indexOf(x)>-1)n+=3;else if(b.indexOf(x)>-1)n+=1});
    return{t:t,n:n}}).filter(function(x){return x.n>1&&ok(x.t[0])}).sort(function(a,b){return b.n-a.n}).slice(0,3);
}
function el(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e}
var fab=el("button","pm-fab","Pemandu"),box=el("section","pm-box");fab.type="button";fab.hidden=box.hidden=true;
fab.setAttribute("aria-expanded","false");box.setAttribute("role","dialog");box.setAttribute("aria-label","DME Pemandu");
var head=el("div","pm-head"),x=el("button","pm-x","Tutup"),log=el("div","pm-log"),chips=el("div","pm-chips"),form=el("form","pm-form"),inp=el("input"),go=el("button","pm-go","Tanya");
x.type="button";inp.type="search";inp.placeholder="Mis. cara kirim email izin";inp.setAttribute("aria-label","Pertanyaan");log.setAttribute("aria-live","polite");
head.appendChild(el("b","","DME Pemandu"));head.appendChild(x);form.appendChild(inp);form.appendChild(go);
[head,log,chips,form].forEach(function(n){box.appendChild(n)});document.body.appendChild(box);document.body.appendChild(fab);
function open(v){
  var b=document.querySelector('#admSide [data-v="'+v+'"]')||document.querySelector('[data-v="'+v+'"]');
  if(b){toggle(false);b.click()}
}
function answer(t){
  var a=el("div","pm-a");a.appendChild(el("b","",t[1]));a.appendChild(el("p","",t[3]));
  if(t[0]!=="panduan"||ok("panduan")){var b=el("button","pm-open","Buka halamannya");b.type="button";b.onclick=function(){open(t[0])};a.appendChild(b)}
  log.appendChild(a);return a;
}
function ask(q){
  log.appendChild(el("div","pm-q",q));var f=find(q),first;
  if(!f.length)first=log.appendChild(el("div","pm-a","Belum ketemu. Coba kata lain seperti event, email, atau notifikasi. Bisa juga menu itu di luar izin akunmu."));
  else f.forEach(function(r){var a=answer(r.t);first=first||a});
  log.scrollTop=first.offsetTop-log.offsetTop-40;
}
function start(){
  log.textContent="";chips.textContent="";
  log.appendChild(el("div","pm-a","Mau mengerjakan apa? Pilih di bawah atau ketik pertanyaanmu."));
  T.slice(0,8).filter(function(t){return ok(t[0])}).forEach(function(t){
    var c=el("button","",t[1]);c.type="button";c.onclick=function(){ask(t[1])};chips.appendChild(c)});
}
function toggle(on){box.hidden=!on;fab.hidden=on;fab.setAttribute("aria-expanded",String(on));if(on&&!log.firstChild)start()}
fab.onclick=function(){toggle(true)};x.onclick=function(){toggle(false);fab.focus()};
document.addEventListener("keydown",function(e){if(e.key==="Escape"&&!box.hidden)toggle(false)});
form.onsubmit=function(e){e.preventDefault();var q=inp.value.trim();if(q){ask(q);inp.value=""}};
/* tampil hanya saat panel terbuka (sudah login) */
var panel=document.getElementById("panel");
setInterval(function(){var on=!!window.IB_ADMIN&&panel&&!panel.hidden;if(!on){fab.hidden=box.hidden=true}else if(box.hidden)fab.hidden=false},800);
})();
