/* CATATAN: keluar memakai scope "local" supaya hanya perangkat ini yang keluar. Bawaan Supabase ("global") mencabut SEMUA sesi akun yang sama, sehingga admin lain ikut terlempar.
   Form masuk khusus panel admin. Sesi login situs utama (gowithdme.com) tidak ikut ke domain ini, jadi panel punya form sendiri.
   Hanya akun berperan admin yang bisa membuka panel; aturannya dijaga oleh admin.js dan Row Level Security di Supabase. */
(function(){
var $=function(i){return document.getElementById(i)};
function say(t,bad){var e=$("lgMsg");if(!e)return;e.textContent=t||"";e.style.color=bad?"var(--err)":""}
function ready(){if(window.sb)return true;say("Koneksi ke server belum siap. Muat ulang halaman.",true);return false}
var f=$("lgForm");if(!f)return;
/* Cloudflare Turnstile: Supabase mewajibkan token CAPTCHA saat login. Tanpa widget ini login ditolak (captcha_failed). */
var capKey=String((window.IB_CONFIG||{}).TURNSTILE_SITE_KEY||""),capTok=null,capId=null;
function capReset(){capTok=null;try{if(capId!==null&&window.turnstile)window.turnstile.reset(capId)}catch(e){}}
if(capKey){
  var capBox=document.createElement("div");capBox.id="lgCap";capBox.style.cssText="margin:10px 0;min-height:65px";
  var mm=$("lgMsg");if(mm&&mm.parentNode)mm.parentNode.insertBefore(capBox,mm);else f.appendChild(capBox);
  var capRender=function(){try{capId=window.turnstile.render("#lgCap",{sitekey:capKey,theme:"auto",
    callback:function(t){capTok=t},"expired-callback":function(){capTok=null},"error-callback":function(){capTok=null}})}catch(e){}};
  if(window.turnstile)capRender();else{var cs=document.createElement("script");cs.src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";cs.async=true;cs.onload=capRender;document.head.appendChild(cs)}
}
f.addEventListener("submit",function(e){e.preventDefault();
  if(!ready())return;var em=$("lgEmail").value.trim(),pw=$("lgPass").value;
  if(!em||!pw)return say("Isi email dan kata sandi.",true);
  if(capKey&&!capTok)return say("Selesaikan verifikasi keamanan dulu (kotak Cloudflare di atas tombol Masuk).",true);
  var go=$("lgGo"),t0=go.textContent;go.disabled=true;go.textContent="Memeriksa…";say("");
  var back=function(){go.disabled=false;go.textContent=t0;capReset()};
  sb.auth.signInWithPassword({email:em,password:pw,options:capTok?{captchaToken:capTok}:undefined}).then(function(r){
    if(r.error){back();return say(loginErr(r.error),true)}
    /* Password benar. Cek dulu apakah akun ini butuh langkah kedua (passkey) sebelum panel dibuka. */
    go.textContent="Memeriksa keamanan…";
    return gate(true).then(back,function(x){back();say("Langkah keamanan gagal ("+String(x&&(x.message||x.code)||x||"tidak diketahui").slice(0,80)+"). Muat ulang halaman lalu coba lagi.",true)})
  },function(){back();say("Tidak bisa terhubung. Coba lagi.",true)})});
/* Pesan masuk yang jujur: dulu semua galat tampil sebagai "salah", sehingga batas percobaan atau koneksi putus tersamar. */
function loginErr(e){
  var c=String(e&&e.code||""),st=e&&e.status,m=String(e&&e.message||"").toLowerCase();
  if(c==="invalid_credentials"||/invalid login|invalid credentials/.test(m))return"Email atau kata sandi salah.";
  if(c==="email_not_confirmed"||/not confirmed/.test(m))return"Email belum dikonfirmasi. Cek kotak masuk.";
  if(c==="captcha_failed"||/captcha/.test(m))return"Verifikasi keamanan gagal. Muat ulang kotak Cloudflare lalu coba lagi.";
  if(st===429||/rate limit|too many/.test(c+" "+m))return"Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.";
  if(c==="user_banned"||/banned/.test(m))return"Akun ini dinonaktifkan.";
  if(st===0||(e&&e.name==="AuthRetryableFetchError")||/fetch|network/.test(m))return"Tidak bisa terhubung ke server. Periksa internet lalu coba lagi.";
  return"Gagal masuk ("+(c||st||m||"tidak diketahui").toString().slice(0,60)+").";
}
/* Tampilkan/sembunyikan kata sandi */
$("lgEye").addEventListener("click",function(){
  var p=$("lgPass"),show=p.type==="password";p.type=show?"text":"password";
  this.setAttribute("aria-pressed",show?"true":"false");this.setAttribute("aria-label",show?"Sembunyikan kata sandi":"Tampilkan kata sandi");p.focus()});
/* Fokus ke email saat kartu masuk tampil */
(function(){var l=$("lock");if(!l)return;
  function foc(){if(!l.hidden&&!$("lgEmail").value)try{$("lgEmail").focus({preventScroll:true})}catch(e){}}
  try{new MutationObserver(foc).observe(l,{attributes:true,attributeFilter:["hidden"]})}catch(e){}
  setTimeout(foc,400)})();
/* Tautan undangan admin (?undangan=<id>&email=<email>): isi email penerima + jelaskan kenapa diminta masuk. */
(function(){
  var A=window.IB_ARRIVAL||{},q=String(A.search||"");
  if(!/[?&]undangan=[0-9a-f-]{36}/i.test(q))return;
  var em="";try{var m=/[?&]email=([^&]+)/.exec(q);em=m?decodeURIComponent(m[1]).trim():""}catch(x){}
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)||em.length>254)em="";
  var l=$("lock");if(!l)return;
  var b=document.createElement("p");b.className="lg-inv";b.setAttribute("role","status");
  b.textContent=em?"Kamu diundang menjadi admin GoWithDME. Masuk dengan "+em+", lalu klik \"Terima undangan\".":"Kamu diundang menjadi admin GoWithDME. Masuk dengan email yang diundang, lalu klik \"Terima undangan\".";
  l.insertBefore(b,$("lgForm"));
  if(em){$("lgEmail").value=em;setTimeout(function(){if(!l.hidden)try{$("lgPass").focus({preventScroll:true})}catch(x){}},450)}
})();
/* Tautan reset terbuka: tampilkan form kata sandi baru (panel disembunyikan sampai selesai). */
(function(){
  var A=window.IB_ARRIVAL||{},h=String(A.hash||"")+"&"+String(A.search||"").replace(/^\?/,"");
  if(!/(^|[#&])type=recovery(&|$)/.test(h)||!(/access_token=/.test(h)||/(^|&)code=/.test(h)||/token_hash=/.test(h)))return;
  var rm=function(t,bad){var e=$("recMsg");e.textContent=t||"";e.style.color=bad?"var(--err)":""};
  document.body.classList.add("recovering");$("recCard").hidden=false;
  setTimeout(function(){try{$("recPass").focus()}catch(e){}},80);
  var fail=function(){rm("Tautan reset tidak valid, kedaluwarsa, atau sudah dipakai. Kembali ke halaman masuk, isi email, lalu klik Lupa kata sandi?.",true);$("recGo").disabled=true;
    $("recGo").insertAdjacentHTML("afterend",'<a class="btn ghost" href="'+location.pathname+'">Ke halaman masuk</a>')};
  $("recForm").addEventListener("submit",function(e){e.preventDefault();
    if(!ready())return;var p=$("recPass").value,p2=$("recPass2").value;
    if(p.length<8)return rm("Kata sandi minimal 8 karakter.",true);
    if(p!==p2)return rm("Kedua kata sandi tidak sama.",true);
    $("recGo").disabled=true;rm("Menyimpan…");
    sb.auth.getSession().then(function(r){
      if(!(r&&r.data&&r.data.session)){fail();return}
      return sb.auth.updateUser({password:p}).then(function(x){
        if(x.error){$("recGo").disabled=false;
          var raw=String(x.error.message||"").toLowerCase();
          return rm(/different from the old|same as the old/.test(raw)?"Kata sandi baru harus berbeda dari yang lama.":/weak|at least|short|known/.test(raw)?"Kata sandi terlalu lemah. Campur huruf, angka, atau simbol.":/session missing/.test(raw)?"Sesi reset habis. Minta tautan baru.":"Gagal menyimpan. Coba lagi.",true)}
        rm("Kata sandi diperbarui. Membuka panel…");setTimeout(function(){location.replace(location.pathname)},900)})
    }).catch(function(){$("recGo").disabled=false;rm("Tidak bisa terhubung. Coba lagi.",true)})});
  setTimeout(function(){if($("recGo").disabled)return;sb.auth.getSession().then(function(r){if(!(r&&r.data&&r.data.session))fail()},function(){})},8000);
})();

/* ===== Langkah kedua: passkey atau PIN (logika di js/admin-passkey.js) =====
   gate(): tentukan apakah panel boleh dibuka. Dipanggil sekali saat halaman dibuka (jika sudah ada sesi)
   dan sekali setelah login password berhasil. Selama belum jelas, body memakai kelas "pk-pending"
   (panel disembunyikan lewat CSS). Hanya tampilan: penegakan sebenarnya ada di database. */
var P=window.AdminPasskey,pkMode="verify";
function release(){document.body.classList.remove("pk-pending")}
function pkSay(t,kind){var e=$("pkMsg");if(!e)return;e.textContent=t||"";e.className=kind||""}
function gate(fromPassword){
  if(!P){if(fromPassword)location.reload();else release();return Promise.resolve()}
  return P.check().then(function(c){
    if(c.state==="nosession"){release();return}
    if(c.state==="ok"){if(fromPassword)location.reload();else release();return}
    showStep2(c)
  })
}
function showStep2(c){
  document.body.classList.add("pk-pending");
  $("lock").hidden=true;$("pkCard").hidden=false;
  pkSet(c.state,c.error,c.st)
}
/* Keadaan kartu langkah kedua. mode: verify | register | error. tab: passkey | pin. setupOpen: form daftar terbuka di mode verify. */
var pkS={mode:"verify",tab:"passkey",setupOpen:false,st:null,err:null};
function pkHas(st){
  var pk=!!(st&&st.passkeys&&st.passkeys.length),pin=!!(st&&st.pin&&st.pin.available&&st.pin.set);
  return{passkey:pk,pin:pin,pinOk:!!(st&&st.pin&&st.pin.available)}
}
function pkSet(mode,err,st){
  pkS.mode=mode;pkS.err=err||null;pkS.st=st||pkS.st;pkS.setupOpen=false;
  var h=pkHas(pkS.st),last=P.lastMethod();
  if(mode==="verify")pkS.tab=(last==="pin"&&h.pin)||(!h.passkey&&h.pin)?"pin":"passkey";
  else if(mode==="register")pkS.tab="passkey";
  pkRender();
  var lk=pkS.st&&pkS.st.pin&&pkS.st.pin.locked_until;
  if(mode==="verify"&&pkS.tab==="pin"&&lk){var s=Math.ceil((new Date(lk)-Date.now())/1000);if(s>0)pkSay("PIN terkunci sementara. Coba lagi "+Math.ceil(s/60)+" menit lagi, atau pakai passkey.","bad")}
}
function pkRender(){
  var m=pkS.mode,t=pkS.tab,h=pkHas(pkS.st),ok=P.deviceSupported(),lib=P.libReady();
  var setup=m==="register"||pkS.setupOpen;
  var showTabs=m==="verify"&&!pkS.setupOpen?(h.passkey&&h.pin):(setup&&h.pinOk);
  $("pkTabs").hidden=!showTabs;
  $("pkTabKey").setAttribute("aria-selected",t==="passkey"?"true":"false");
  $("pkTabPin").setAttribute("aria-selected",t==="pin"?"true":"false");
  $("pkPaneKey").hidden=setup||(m==="verify"&&t!=="passkey");
  $("pkPanePin").hidden=setup||m!=="verify"||t!=="pin";
  $("pkSetup").hidden=!setup;
  $("pkRegForm").hidden=t!=="passkey";$("pkPinForm").hidden=t!=="pin";
  var v=$("pkVerify");v.disabled=false;$("pkReg").disabled=false;
  $("pkRegBox").hidden=!(m==="verify"&&t==="passkey");
  $("pkSkip").hidden=!P.canSkip();
  var tg=$("pkRegToggle");tg.hidden=m!=="verify";
  tg.textContent=pkS.setupOpen?"← Kembali":(h.pinOk?"+ Daftarkan passkey / buat PIN baru":"+ Daftarkan passkey baru");
  if(m==="verify"){
    $("pkTitle").textContent="Langkah Kedua: "+(t==="pin"?"Masukkan PIN":"Verifikasi Passkey");
    $("pkText").textContent=t==="pin"?"Masukkan PIN keamanan Anda untuk melanjutkan.":"Akun ini dilindungi passkey. Gunakan sidik jari, wajah, atau PIN perangkat untuk melanjutkan.";
    if(pkS.setupOpen){$("pkTitle").textContent="Tambah Metode Masuk";$("pkText").textContent="Pilih passkey atau PIN. Perlu izin sekali pakai dari database."}
    v.textContent="Gunakan Passkey Perangkat";
  }else if(m==="register"){
    $("pkTitle").textContent="Langkah Kedua: Amankan Akun";
    $("pkText").textContent="Akun Pemilik ini belum punya passkey atau PIN. Pilih salah satu untuk didaftarkan (perlu izin sekali pakai dari database).";
  }else{
    $("pkTitle").textContent="Verifikasi belum bisa dilakukan";$("pkText").textContent="";
    $("pkPaneKey").hidden=false;$("pkRegBox").hidden=true;tg.hidden=true;
    v.textContent="Coba lagi";pkSay(P.friendly(pkS.err),"bad");
    if(pkS.err&&pkS.err.code==="session"){v.hidden=true;$("pkSkip").hidden=true}else v.hidden=false;
    return
  }
  v.hidden=false;
  var needKey=(t==="passkey")&&!setup?true:(setup&&t==="passkey");
  if(needKey&&!ok){v.disabled=true;$("pkReg").disabled=true;$("pkAlt").disabled=true;pkSay("Perangkat atau browser ini tidak mendukung passkey (WebAuthn)."+(h.pin?" Pakai PIN sebagai gantinya.":" Buka dengan Chrome atau Samsung Internet versi terbaru."),"bad")}
  else if(needKey&&!lib){v.disabled=true;$("pkReg").disabled=true;pkSay("Pustaka passkey gagal dimuat dari CDN. Cek koneksi atau pemblokir iklan, lalu muat ulang halaman."+(h.pin?" PIN tetap bisa dipakai.":""),"bad")}
  else{pkSay("");$("pkAlt").disabled=false}
  setTimeout(function(){try{if(!$("pkPanePin").hidden)$("pkPin").focus();else if(!$("pkPinForm").hidden&&!$("pkSetup").hidden)$("pkNewPin").focus()}catch(e){}},30)
}
/* Jalankan satu aksi pada tombol: tombol dikunci selama proses, galat ditampilkan, batal biometrik dianggap biasa. */
function pkAct(btn,busy,job,done,fail){
  var t0=btn.textContent;btn.disabled=true;btn.textContent=busy;pkSay("");
  job().then(function(r){btn.disabled=false;btn.textContent=t0;done(r,btn)},function(e){
    btn.disabled=false;btn.textContent=t0;
    pkSay(P.friendly(e),e&&e.code==="cancelled"?"":"bad");
    if(fail)fail(e);
    if(e&&e.code==="session")setTimeout(function(){P.forget();sb.auth.signOut({scope:"local"}).then(function(){location.reload()},function(){location.reload()})},1800)})
}
function pkAfterEnroll(note){
  /* Metode baru tersimpan: ambil keadaan terbaru lalu minta verifikasi sekali untuk masuk. */
  return P.check().then(function(c){
    if(c.state==="ok"){location.reload();return}
    pkSet(c.state,c.error,c.st);if(note)pkSay(note,"ok")})
}
function pkPinOk(v){return/^\d{6,8}$/.test(v)}
if(P&&$("pkCard")){
  $("pkVerify").addEventListener("click",function(){
    if(pkS.mode==="error"){return pkAct(this,"Memeriksa…",P.check,function(c){
      if(c.state==="ok")location.reload();else pkSet(c.state,c.error,c.st)})}
    pkAct(this,"Menunggu perangkat…",P.verify,function(_,b){b.disabled=true;pkSay("Berhasil. Membuka panel…","ok");location.reload()})});
  $("pkAlt").addEventListener("click",function(){
    pkAct(this,"Menunggu perangkat…",function(){return P.verify({discoverable:true})},function(_,b){b.disabled=true;pkSay("Berhasil. Membuka panel…","ok");location.reload()})});
  /* Tab Passkey / PIN */
  [$("pkTabKey"),$("pkTabPin")].forEach(function(b){b.addEventListener("click",function(){
    pkS.tab=this.getAttribute("data-m");pkSay("");pkRender()})});
  $("pkTabs").addEventListener("keydown",function(e){
    if(e.key!=="ArrowLeft"&&e.key!=="ArrowRight")return;
    var n=pkS.tab==="passkey"?$("pkTabPin"):$("pkTabKey");n.click();n.focus()});
  /* PIN: hanya angka, tampil/sembunyi */
  ["pkPin","pkNewPin","pkNewPin2"].forEach(function(id){$(id).addEventListener("input",function(){
    var c=this.value.replace(/\D/g,"").slice(0,8);if(c!==this.value)this.value=c})});
  $("pkPinEye").addEventListener("click",function(){
    var p=$("pkPin"),show=p.type==="password";p.type=show?"text":"password";
    this.setAttribute("aria-pressed",show?"true":"false");this.setAttribute("aria-label",show?"Sembunyikan PIN":"Tampilkan PIN");p.focus()});
  $("pkPanePin").addEventListener("submit",function(e){e.preventDefault();
    var v=$("pkPin").value;
    if(!pkPinOk(v))return pkSay("PIN terdiri dari 6 sampai 8 angka.","bad");
    pkAct($("pkPinGo"),"Memeriksa…",function(){return P.verifyPin(v)},function(_,b){b.disabled=true;pkSay("Berhasil. Membuka panel…","ok");location.reload()},
      function(){$("pkPin").value="";try{$("pkPin").focus()}catch(x){}})});
  $("pkRegToggle").addEventListener("click",function(){
    var h=pkHas(pkS.st);pkS.setupOpen=!pkS.setupOpen;pkSay("");
    /* buka form daftar: langsung ke PIN bila PIN tersedia tapi belum dibuat; tutup: kembali ke metode yang sudah ada */
    if(pkS.setupOpen)pkS.tab=(h.pinOk&&!h.pin)?"pin":"passkey";
    else pkS.tab=(P.lastMethod()==="pin"&&h.pin)||(!h.passkey&&h.pin)?"pin":"passkey";
    pkRender()});
  $("pkReg").addEventListener("click",function(){
    pkAct(this,"Mendaftarkan…",function(){return P.register($("pkName").value)},function(){
      pkAfterEnroll("Passkey terdaftar. Sekarang verifikasi sekali untuk masuk.")})});
  $("pkPinForm").addEventListener("submit",function(e){e.preventDefault();
    var a=$("pkNewPin").value,b=$("pkNewPin2").value;
    if(!pkPinOk(a))return pkSay("PIN terdiri dari 6 sampai 8 angka.","bad");
    if(a!==b)return pkSay("Kedua PIN tidak sama.","bad");
    pkAct($("pkPinSave"),"Menyimpan…",function(){return P.setPin(a)},function(){
      $("pkNewPin").value=$("pkNewPin2").value="";
      pkAfterEnroll("PIN tersimpan. Masukkan PIN sekali untuk masuk.")})});
  $("pkSkip").addEventListener("click",function(){P.skip().then(function(){location.reload()})});
  $("pkOut").addEventListener("click",function(){P.forget();sb.auth.signOut({scope:"local"}).then(function(){location.reload()},function(){location.reload()})});
  /* Saat halaman dibuka: sembunyikan panel dulu, lalu putuskan. Lewati saat mode reset kata sandi. */
  if(window.sb&&!document.body.classList.contains("recovering")){
    document.body.classList.add("pk-pending");
    sb.auth.getSession().then(function(r){
      if(!(r&&r.data&&r.data.session)){release();return}
      return gate(false)
    }).catch(release)
  }
}
$("lgOut").addEventListener("click",function(){if(!window.sb)return;sb.auth.signOut({scope:"local"}).then(function(){location.reload()},function(){location.reload()})});
/* Tombol Keluar di dalam panel (header untuk desktop, menu samping untuk HP) */
function doOut(){if(!window.sb)return;try{if(P&&P.forget)P.forget()}catch(e){}
  try{sessionStorage.clear()}catch(e){}
  sb.auth.signOut({scope:"local"}).then(function(){location.reload()},function(){location.reload()})}
["admOut","admOutM"].forEach(function(id){var b=$(id);if(b)b.addEventListener("click",doOut)});
if(window.sb)sb.auth.getSession().then(function(r){if(r&&r.data&&r.data.session)$("lgOut").hidden=false},function(){});
})();
