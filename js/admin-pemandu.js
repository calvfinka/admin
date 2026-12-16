/* DME Pemandu v2: tanya-jawab dari isi Panduan + ringkasan tiap menu, sesuai hak akses. Berjalan di perangkat, tanpa kirim data.
   Fitur: pencarian toleran salah ketik + sinonim, langkah bernomor, bantuan sesuai halaman yang sedang dibuka,
   riwayat pertanyaan (disimpan di perangkat), pintasan Ctrl+/ , dan tetap muncul walau status akses terlambat terbaca. */
(function(){
var R=window.RBAC,guide=document.getElementById("v_panduan"),panel=document.getElementById("panel");
if(!panel)return;
/* [view, judul, kata kunci, jawaban, langkah[]] ; view "panduan" = isi halaman Panduan */
var T=[
["form","Buat event baru","buat tambah event konser pendakian posting tayang","Isi judul, tanggal, kota, poster, lalu simpan. Ragu? Simpan sebagai draf dulu; draf tidak tampil di situs.",["Buka Buat Event Baru","Isi judul, tanggal, lokasi, dan tautan","Unggah poster","Simpan sebagai draf, atau terbitkan bila sudah yakin"]],
["list","Cari, ubah, atau hapus event","cari ubah edit hapus event kelola filter lengkapi poster lineup tiket harga","Di Event & Pendakian, cari judul atau saring kategori, status, dan kota. Lengkapi poster, line-up, harga, dan tiket yang masih kosong. Hapus selalu minta konfirmasi.",null],
["ai","Event otomatis dengan Dea","dea ai otomatis poster instagram lengkapi asisten","Buka DEA-AI, tab Event & Artis. Selalu periksa hasil Dea sebelum diterbitkan.",null],
["review","Periksa pengajuan event","setujui tolak pengajuan review moderasi kiriman pengunjung","Event dari pengunjung masuk lewat Pengajuan Event. Periksa judul, tanggal, lokasi, poster, dan tautan.",["Buka Pengajuan Event","Cek data dan sumbernya","Setujui yang lengkap","Tolak yang kurang dengan alasan jelas"]],
["forum","Moderasi komunitas & grup","forum komunitas grup laporan moderasi ban blokir kiriman","Periksa kiriman yang dilaporkan di Komunitas & Grup. Tindak yang melanggar, biarkan yang wajar.",null],
["words","Filter kata terlarang","filter kata terlarang kasar spam sensor kata","Daftar kata terlarang Indonesia dan log deteksinya ada di Filter Kata. Tambah atau tinjau kata di sana.",null],
["users","Kelola pengguna","pengguna user akun member cari pengguna","Cari dan lihat akun pengunjung di menu Pengguna.",null],
["sponsor","Lead sponsor","sponsor lead calon mitra iklan kerja sama","Lead sponsor yang masuk ada di Lead Sponsor. Tindak lanjuti satu per satu.",null],
["iklan","Iklan & lencana","iklan lencana badge pasang iklan banner","Atur iklan dan lencana di Iklan & Lencana.",null],
["blog","Tulis blog","blog artikel tulis berita terbitkan draf","Buka Blog, tulis artikel, simpan draf, lalu terbitkan bila izinmu mengizinkan.",null],
["arsip","Arsip blog","arsip blog lama kumpulan","Artikel lama dikelola di Arsip Blog.",null],
["tpljual","Template","template jual website situs jualan","Template yang dijual dikelola di menu Template.",null],
["artis","Direktori artis","artis musisi penyanyi usulan edit direktori","Usulan artis dan perubahannya diperiksa di menu Artis.",null],
["stats","Statistik","statistik pengunjung traffic grafik performa angka laporan","Lihat performa situs dan angka penting di Statistik. Ringkasannya juga ada di Beranda.",null],
["email","Kirim email ke penyelenggara","email surel izin liputan partner template surat riwayat kirim","Pilih template dan event, cek isinya, isi penerima, lalu Kirim. Riwayat terkirim tersimpan.",["Buka Email","Pilih template dan event","Periksa isi surat","Isi penerima","Kirim"]],
["tempmail","Temp Mail","temp mail email sementara kotak masuk","Kotak surel sementara untuk keperluan uji ada di Temp Mail (khusus Pemilik).",null],
["push","Notifikasi push","notifikasi push statistik tes kirim langganan bersihkan","Lihat statistik push, kirim tes ke perangkat sendiri, dan bersihkan langganan mati di Notifikasi.",null],
["logs","Log aktivitas","log riwayat aktivitas siapa mengubah audit login","Jejak aktivitas dan login ada di Log.",null],
["admins","Kelola admin dan izin","admin staf peran izin akses undang tambah admin editor moderator","Pemilik menambah admin dan memilih peran: Editor Konten, Kontributor, Moderator Komunitas, Manajer Sponsor, Analis, Pengelola Notifikasi.",["Buka Admin & Akses","Cari akun","Pilih peran","Simpan"]],
["dash","Aktifkan notifikasi","notifikasi push hp pwa aktifkan izin pemberitahuan","Nyalakan izin notifikasi di Setelan HP lalu buka lagi panel, atau ketuk Aktifkan notifikasi di Beranda.",null],
["dash","Menu tidak muncul / tampilan lama","menu hilang tidak muncul tampilan lama cache pembaruan tidak berubah","Menu mengikuti izin akun; minta Pemilik menambahkannya di Admin & Akses. Bila tampilan lama masih muncul setelah pembaruan, tutup aplikasi lalu buka lagi.",null],
["dash","Masuk sebagai admin baru / lupa kata sandi","masuk login admin baru undangan terima lupa kata sandi reset tautan email tidak bisa masuk","Admin baru masuk lewat undangan dari Pemilik. Di halaman masuk ada tombol Lupa kata sandi dan Kirim tautan masuk ke email, jadi tidak perlu mengingat kata sandi.",["Buka tautan undangan di email, lalu buat kata sandi","Masuk dengan email yang sama dengan undangan","Terima undangan yang tampil setelah masuk","Lupa sandi? Isi email lalu ketuk Lupa kata sandi?"]],
["dash","Pasang sebagai aplikasi (PWA)","pasang instal aplikasi pwa layar utama android iphone","Android: tombol Pasang atau menu ⋮, Instal aplikasi. iPhone (Safari): Bagikan, lalu Tambah ke Layar Utama.",null]
];
/* sinonim: kata -> kata yang dianggap sama */
var SYN={surel:"email",mail:"email",surat:"email",post:"event",acara:"event",konser:"event",gunung:"pendakian",naik:"pendakian",tulis:"blog",artikel:"blog",berita:"blog",
  hapus:"delete",ubah:"edit",ganti:"edit",setuju:"setujui",acc:"setujui",tolak:"tolak",notif:"notifikasi",pemberitahuan:"notifikasi",lonceng:"notifikasi",
  login:"masuk",daftar:"masuk",pin:"passkey",sandi:"passkey",password:"passkey",user:"pengguna",member:"pengguna",grup:"forum",komunitas:"forum",
  statistik:"stats",traffic:"stats",pengunjung:"stats",log:"logs",riwayat:"logs"};
var STOP={cara:1,bagaimana:1,gimana:1,apa:1,yang:1,untuk:1,saya:1,aku:1,di:1,ke:1,dan:1,mau:1,bisa:1,dong:1,nih:1,kak:1,tolong:1,baru:1,tambah:1,the:1,itu:1,ini:1,dari:1,dengan:1,atau:1,kok:1,sih:1,ya:1};
function norm(s){return String(s||"").toLowerCase().replace(/[^a-z0-9 ]+/g," ")}
function words(s){return norm(s).split(/\s+/).filter(function(x){return x.length>1&&!STOP[x]}).map(function(x){return SYN[x]||x})}
function lev1(a,b){ /* true bila beda <=1 huruf (salah ketik ringan) */
  if(Math.abs(a.length-b.length)>1)return false;var i=0,j=0,d=0;
  while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue}if(++d>1)return false;
    if(a.length>b.length)i++;else if(a.length<b.length)j++;else{i++;j++}}
  return d+(a.length-i)+(b.length-j)<=1}
function has(hay,x){ /* kata utuh/awalan => kuat, salah ketik => lemah */
  if(hay.indexOf(x)>-1)return 2;
  if(x.length>=3)for(var k=0;k<hay.length;k++)if(hay[k].indexOf(x)===0||(hay[k].length>=4&&x.indexOf(hay[k])===0))return 2;
  if(x.length<5)return 0;
  for(var i=0;i<hay.length;i++)if(lev1(hay[i],x))return 1;return 0}

/* tambah isi halaman Panduan (accordion) */
if(guide)[].forEach.call(guide.querySelectorAll("details"),function(d){
  var s=d.querySelector("summary");if(!s)return;var c=d.cloneNode(true);c.removeChild(c.querySelector("summary"));
  var t=c.textContent.replace(/\s+/g," ").trim();
  T.push(["panduan",s.textContent.trim(),"",t.length>420?t.slice(0,420)+"…":t,null]);
});
T.forEach(function(t){t.h=words(t[1]+" "+t[2]);t.b=words(t[3])});

function adm(){return window.IB_ADMIN||null}
var degraded=false; /* akses belum terbaca: hanya tampilkan topik umum */
function ok(v){var a=adm();if(!a)return degraded&&(!R||!R.VIEW_PERMS||R.VIEW_PERMS[v]===null);return !R||R.canView(a,v)}
function find(q){
  var w=words(q);if(!w.length)return[];
  return T.map(function(t){var n=0;
    w.forEach(function(x){var a=has(t.h,x),b=has(t.b,x);n+=a?a*3:(b?b:0)});
    return{t:t,n:n}}).filter(function(x){return x.n>=3&&ok(x.t[0])}).sort(function(a,b){return b.n-a.n}).slice(0,3);
}
function el(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e}

/* riwayat (opsional, hanya di perangkat ini) */
var HK="dme_pemandu_riwayat";
function hget(){try{return JSON.parse(localStorage.getItem(HK)||"[]").filter(function(x){return typeof x==="string"}).slice(0,5)}catch(e){return[]}}
function hadd(q){try{var h=hget().filter(function(x){return x!==q});h.unshift(q);localStorage.setItem(HK,JSON.stringify(h.slice(0,5)))}catch(e){}}

var fab=el("button","pm-fab","Pemandu"),box=el("section","pm-box");fab.type="button";fab.hidden=box.hidden=true;
fab.setAttribute("aria-expanded","false");fab.setAttribute("aria-label","Buka DME Pemandu (Ctrl+/)");
box.setAttribute("role","dialog");box.setAttribute("aria-label","DME Pemandu");
var head=el("div","pm-head"),x=el("button","pm-x","Tutup"),log=el("div","pm-log"),chips=el("div","pm-chips"),form=el("form","pm-form"),inp=el("input"),go=el("button","pm-go","Tanya");
x.type="button";go.type="submit";inp.type="search";inp.placeholder="Mis. cara kirim email izin";inp.setAttribute("aria-label","Pertanyaan");inp.autocomplete="off";log.setAttribute("aria-live","polite");
var ttl=el("div","pm-ttl");ttl.appendChild(el("b","","DME Pemandu"));ttl.appendChild(el("small","","Tanya cara memakai panel"));
head.appendChild(ttl);head.appendChild(x);form.appendChild(inp);form.appendChild(go);
[head,log,chips,form].forEach(function(n){box.appendChild(n)});document.body.appendChild(box);document.body.appendChild(fab);

function viewNow(){
  var b=document.querySelector("#admSide button.on[data-v]");if(b)return b.dataset.v;
  var s=[].filter.call(document.querySelectorAll('section[id^="v_"]'),function(e){return !e.hidden&&e.offsetParent!==null})[0];
  return s?s.id.slice(2):null}
function navTo(v){
  var b=document.querySelector('#admSide [data-v="'+v+'"]')||document.querySelector('[data-v="'+v+'"]');
  if(b){toggle(false);b.click();return true}return false}
function answer(t){
  var a=el("div","pm-a");a.appendChild(el("b","",t[1]));a.appendChild(el("p","",t[3]));
  if(t[4]){var ol=el("ol","pm-steps");t[4].forEach(function(s){ol.appendChild(el("li","",s))});a.appendChild(ol)}
  if(t[0]!=="panduan"&&ok(t[0])&&document.querySelector('[data-v="'+t[0]+'"]')){var b=el("button","pm-open","Buka halamannya");b.type="button";b.onclick=function(){navTo(t[0])};a.appendChild(b)}
  else if(t[0]==="panduan"&&ok("panduan")){var p=el("button","pm-open","Buka Panduan");p.type="button";p.onclick=function(){navTo("panduan")};a.appendChild(p)}
  log.appendChild(a);return a}
function ask(q){
  q=String(q||"").trim().slice(0,120);if(!q)return;hadd(q);
  log.appendChild(el("div","pm-q",q));var f=find(q),first;
  if(!f.length){first=log.appendChild(el("div","pm-a","Belum ketemu. Coba kata lain seperti event, email, blog, atau notifikasi. Bisa juga menu itu di luar izin akunmu: minta Pemilik menambahkannya di Admin & Akses."));}
  else f.forEach(function(r){var a=answer(r.t);first=first||a});
  log.scrollTop=Math.max(0,first.offsetTop-log.offsetTop-40);renderChips();
}
function chip(label,fn){var c=el("button","",label);c.type="button";c.onclick=fn;chips.appendChild(c)}
function renderChips(){
  chips.textContent="";var v=viewNow(),cur=T.filter(function(t){return t[0]===v&&t[0]!=="panduan"})[0];
  if(cur)chip("Bantuan halaman ini",function(){ask(cur[1])});
  hget().slice(0,2).forEach(function(q){chip("↺ "+q,function(){ask(q)})});
  T.slice(0,22).filter(function(t){return t[0]!=="panduan"&&ok(t[0])}).slice(0,8).forEach(function(t){chip(t[1],function(){ask(t[1])})});
}
function start(){
  log.textContent="";var a=adm();
  log.appendChild(el("div","pm-a",a&&a.owner?"Mau mengerjakan apa? Pilih di bawah atau ketik pertanyaanmu.":"Mau mengerjakan apa? Saranku menyesuaikan menu yang boleh kamu buka."));
  renderChips()}
function toggle(on){box.hidden=!on;fab.hidden=on;fab.setAttribute("aria-expanded",String(on));
  if(on){if(!log.firstChild)start();else renderChips();setTimeout(function(){try{inp.focus({preventScroll:true})}catch(e){}},60)}}
fab.onclick=function(){toggle(true)};x.onclick=function(){toggle(false);fab.focus()};
document.addEventListener("keydown",function(e){
  if(e.key==="Escape"&&!box.hidden)toggle(false);
  if((e.ctrlKey||e.metaKey)&&e.key==="/"&&panel&&!panel.hidden){e.preventDefault();toggle(box.hidden)}});
form.onsubmit=function(e){e.preventDefault();var q=inp.value;if(q.trim()){ask(q);inp.value=""}};

/* Tampil hanya saat panel terbuka (sudah login). Bila status akses lambat/gagal terbaca >4 dtk, tetap tampil dengan topik umum. */
var seen=0;
setInterval(function(){
  var cl=document.body.classList,shown=!!panel&&!panel.hidden&&!cl.contains("pk-pending")&&!cl.contains("recovering");
  if(!shown){seen=0;if(!fab.hidden||!box.hidden){fab.hidden=box.hidden=true}return}
  seen+=800;degraded=!adm()&&seen>4000;
  if(!adm()&&!degraded){fab.hidden=box.hidden=true;return}
  if(box.hidden)fab.hidden=false;
},800);
})();
