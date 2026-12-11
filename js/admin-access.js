/* Hak akses panel: membuka/menyembunyikan menu sesuai izin akun, dan halaman "Admin & Akses" (khusus pemilik).
   Penegakan sebenarnya ada di database (schema_rbac.sql); berkas ini hanya mengatur tampilan. Dimuat SEBELUM admin.js. */
(function(){
var R=window.RBAC;
if(!R||!window.sb){window.IB_ADMIN_P=Promise.resolve({m:null,a:null});return}
var cssName=function(p){return"rb-no-"+p.replace(/\./g,"-")};
var ADMIN=null,ME=null,staff=[],invs=[],editing=null,found=null;
var PANEL_URL="https://admin.gowithdme.com/";

/* 1) Status akses. Bila fungsi my_admin belum ada di database (SQL belum dijalankan), admin lama tetap jadi pemilik. */
window.IB_ADMIN_P=getMe().then(function(m){
  if(!m)return{m:null,a:null};
  return sb.rpc("my_admin").then(function(r){
    var a=r&&!r.error?r.data:null,legacy=false,rpcRaw=a;
    /* Pemilik = profiles.role='admin'. Bila my_admin() gagal ATAU menjawab bukan-pemilik padahal profil akun ini 'admin', tetap pemilik (hanya tampilan; RLS di database tetap yang menegakkan). */
    if((!a||!a.owner)&&m.profile&&m.profile.role==="admin"){a={active:true,owner:true,role:"owner",label:"Pemilik",perms:R.ALL.slice()};legacy=true}
    if(a)a.legacy=legacy;
    window.IB_ADMIN_DBG={email:m.user&&m.user.email||null,uid:m.user&&m.user.id||null,profileRole:m.profile&&m.profile.role||null,rpc:rpcRaw,rpcErr:r&&r.error?String(r.error.message||r.error.code||"galat"):null,fallback:legacy};
    return{m:m,a:a&&a.active?a:null,why:a&&!a.active?a.reason:null,dbErr:r&&r.error?String(r.error.message||r.error.code||"galat"):null,empty:!a&&!(r&&r.error)}
  },function(){
    var ok=m.profile&&m.profile.role==="admin";
    return{m:m,a:ok?{active:true,owner:true,role:"owner",label:"Pemilik",perms:R.ALL.slice(),legacy:true}:null}
  });
});

/* Halaman "Terima undangan" dari tautan email: sembunyikan form masuk sampai pratinjau siap (dilepas di landing()/checkInvites). */
var INV=(/[?&]undangan=([0-9a-f-]{36})/i.exec(String(location.search||""))||[])[1]||"";
if(INV)document.body.classList.add("inv-land");
var AUTO="gwm_inv_auto";

/* 2) Terapkan pembatasan tampilan setelah verifikasi */
IB_ADMIN_P.then(function(x){
  ADMIN=x.a;window.IB_ADMIN=ADMIN;if(!ADMIN){if(x.m)checkInvites(x.m);else landing();return}
  document.body.classList.remove("inv-land");
  if(INV)adminNotice(x.m);
  ME=x.m;
  var b=document.body;
  R.missing(ADMIN).forEach(function(p){b.classList.add(cssName(p))});
  if(!ADMIN.owner)b.classList.add("rb-staff");
  /* Pesan "tidak punya izin" saat startup (modul yang memuat data di luar izin) tidak perlu ditampilkan */
  var t0=Date.now(),om=window.msg;
  window.msg=function(t,type){if(type==="err"&&Date.now()-t0<6000&&/izin/i.test(String(t||"")))return;return om.apply(this,arguments)};
  /* Menu samping, seg, tombol cepat */
  [].forEach.call(document.querySelectorAll("#admSide [data-v],.seg [data-v],.qa [data-v],.adm-alert [data-v],.adm-quick-new,[data-v].lnk"),function(el){
    var v=el.dataset.v;if(v&&!R.canView(ADMIN,v))el.hidden=true;
  });
  [].forEach.call(document.querySelectorAll("#bnav button"),function(el){
    var vs=[el.dataset.v].concat((el.dataset.g||"").split(",")).filter(Boolean),ok=vs.filter(function(v){return R.canView(ADMIN,v)});
    if(!ok.length){el.hidden=true;return}
    if(!R.canView(ADMIN,el.dataset.v))el.dataset.v=ok[0];
  });
  [].forEach.call(document.querySelectorAll("[data-new]"),function(el){if(!R.can(ADMIN,"events.create"))el.hidden=true});
  var hide=function(el){if(el)el.hidden=true};
  if(!R.can(ADMIN,"stats.view")){var kd=$("kpiDash");if(kd){hide(kd.previousElementSibling);hide(kd.nextElementSibling);hide(kd)}}
  if(!R.can(ADMIN,"events.view")){hide($("soon")&&$("soon").closest(".card"));var s5=document.querySelector("#v_dash .st5");if(s5){hide(s5.previousElementSibling);hide(s5)}}
  var ng=document.getElementById("admNavAdmins");if(ng)ng.hidden=!R.canView(ADMIN,"admins");
  var na=document.getElementById("admNavAi");if(na)na.hidden=!R.canView(ADMIN,"ai");
  ["flDea","arDeaLink"].forEach(function(id){var x=document.getElementById(id);if(x)x.hidden=!R.canView(ADMIN,"ai")});
  var np=document.getElementById("admNavPush");if(np)np.hidden=!R.canView(ADMIN,"push");
  var ne=document.getElementById("admNavEmail");if(ne)ne.hidden=!R.canView(ADMIN,"email");
  var nt=document.getElementById("admNavTempmail");if(nt)nt.hidden=!R.canView(ADMIN,"tempmail");
  var chip=document.getElementById("rbRole");if(chip){chip.textContent=ADMIN.label||"Admin";chip.hidden=false;chip.title=ADMIN.owner?"Akses penuh":(ADMIN.perms||[]).length+" izin"+(ADMIN.expires_at?" · berlaku sampai "+new Date(ADMIN.expires_at).toLocaleDateString("id-ID"):"")}
  /* Sembunyikan grup sidebar yang kosong */
  [].forEach.call(document.querySelectorAll("#admSide .adm-sgrp"),function(g){
    if(!g.querySelector("button:not([hidden])"))g.hidden=true});
  if(ADMIN.owner)loadStaff();
});

/* 3) Halaman kelola admin (pemilik) */
var $=function(i){return document.getElementById(i)};
function dt(s){try{return new Date(s).toLocaleDateString("id-ID",{day:"numeric",month:"short",year:"numeric"})}catch(e){return""}}
function say(t,bad){var e=$("stMsg");if(!e)return;e.textContent=t||"";e.style.color=bad?"var(--err)":"var(--ok,inherit)"}
function permLabel(p){for(var i=0;i<R.GROUPS.length;i++)for(var j=0;j<R.GROUPS[i].perms.length;j++)if(R.GROUPS[i].perms[j][0]===p)return R.GROUPS[i].perms[j][1];return p}

function drawChecks(sel){
  var set={};(sel||[]).forEach(function(p){set[p]=1});
  $("stPerms").innerHTML=R.GROUPS.map(function(g){
    return'<fieldset class="st-g"><legend>'+esc(g.label)+'</legend>'+g.perms.map(function(p){
      return'<label class="st-p"><input type="checkbox" data-perm="'+p[0]+'"'+(set[p[0]]?" checked":"")+'><span>'+esc(p[1])+'<small>'+esc(p[0])+'</small></span></label>'}).join("")+'</fieldset>'}).join("");
}
function checked(){return[].map.call($("stPerms").querySelectorAll("input:checked"),function(i){return i.dataset.perm})}
function setRole(key){$("stRole").value=key;var p=R.PRESETS.filter(function(x){return x.key===key})[0];$("stRoleDesc").textContent=p?p.desc:""}
function resetForm(){
  editing=null;found=null;$("stEmail").value="";$("stEmail").disabled=false;$("stFind").disabled=false;$("stFound").textContent="";
  $("stBox").hidden=true;$("stExp").value="";$("stNote").value="";$("stActive").checked=true;
  setRole("kontributor");drawChecks(R.presetPerms("kontributor"));say("");$("stFormT").textContent="Undang admin baru";$("stSave").textContent="Simpan";
}
function openBox(target,cur){
  $("stBox").hidden=false;
  $("stWho").textContent=target.nickname?target.nickname+" · "+target.email:target.email;
  var perms=cur?cur.perms:R.presetPerms("kontributor");
  setRole(cur?cur.role:"kontributor");drawChecks(perms);
  $("stSave").textContent=target.invite?"Kirim undangan":"Simpan";
  $("stFormT").textContent=target.invite?"Undang admin baru":"Ubah akses admin";
  $("stExp").value=cur&&cur.expires_at?String(cur.expires_at).slice(0,10):"";
  $("stNote").value=cur&&cur.note||"";$("stActive").checked=cur?cur.active:true;
  $("stBox").scrollIntoView({behavior:"smooth",block:"nearest"});
}
function onPerm(e){
  var i=e.target.closest("input[data-perm]");if(!i)return;
  var perms=R.expand(checked());drawChecks(perms);setRole(R.detectPreset(perms));
}
function onRole(){
  var k=$("stRole").value;setRole(k);
  if(k!=="custom")drawChecks(R.presetPerms(k));
}
function find(){
  var em=$("stEmail").value.trim().toLowerCase();if(!em)return say("Isi email orang yang ingin diundang jadi admin.",true);
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em))return say("Alamat email tidak valid.",true);
  say("Memeriksa…");
  sb.rpc("admin_staff_find",{p_email:em}).then(function(r){
    if(r.error)return say(friendlyErr(r.error),true);
    if(!r.data){
      /* Belum punya akun: dibuatkan otomatis saat undangan dikirim */
      found={id:null,email:em,nickname:null,invite:true};editing=null;say("");
      $("stFound").textContent="Email ini belum terdaftar. Akunnya dibuatkan otomatis dan penerima mendapat email undangan.";
      return openBox(found,null)}
    if(r.data.owner){found=null;$("stBox").hidden=true;return say("Akun ini sudah Pemilik (akses penuh).",true)}
    found=r.data;say("");
    var cur=staff.filter(function(s){return s.user_id===found.id})[0];
    if(cur){$("stFound").textContent="Akun ini sudah admin; mengubah pengaturannya.";editing=found.id;return openBox(found,cur)}
    found.invite=true;editing=null;
    $("stFound").textContent="Akun sudah terdaftar. Penerima mendapat email undangan dan baru jadi admin setelah menekan Terima.";
    openBox(found,null);
  });
}
function save(){
  if(!found)return;
  var role=$("stRole").value,perms=R.expand(checked());
  if(role==="custom"&&!perms.length)return say("Pilih minimal satu izin.",true);
  var exp=$("stExp").value,pe=exp?exp+"T23:59:59+07:00":null;
  if(pe&&new Date(pe)<=new Date())return say("Tanggal berakhir harus di masa depan.",true);
  if(found.invite)return doInvite(role,perms,pe);
  var b=$("stSave");b.disabled=true;say("Menyimpan…");
  sb.rpc("admin_staff_set",{p_user:found.id,p_role:role,p_perms:role==="custom"?perms:[],p_active:$("stActive").checked,p_expires:pe,p_note:$("stNote").value.trim()||null}).then(function(r){
    b.disabled=false;if(r.error)return say(friendlyErr(r.error),true);
    resetForm();say("Tersimpan. Perubahan berlaku pada muatan berikutnya akun tersebut.");loadStaff();
  });
}
function status(s){
  if(s.owner)return'<span class="badge pub">Pemilik</span>';
  if(!s.active)return'<span class="badge">Nonaktif</span>';
  if(s.effective===false)return'<span class="badge">Kedaluwarsa</span>';
  return'<span class="badge pub">Aktif</span>';
}
function row(s){
  var nm=s.nickname||s.email||"(tanpa nama)";
  var meta=[s.email,s.owner?"Akses penuh":(s.perms||[]).length+" izin",s.expires_at?"berlaku sampai "+dt(s.expires_at):"",s.last_sign_in?"terakhir masuk "+dt(s.last_sign_in):""].filter(Boolean).join(" · ");
  var acts=s.owner?'<span class="meta">Hanya bisa diubah lewat SQL.</span>':
    '<button class="btn ghost sm" data-st="edit" data-id="'+s.user_id+'" type="button">Ubah</button>'+
    '<button class="btn ghost sm" data-st="tog" data-id="'+s.user_id+'" type="button">'+(s.active?"Nonaktifkan":"Aktifkan")+'</button>'+
    '<button class="btn ghost sm" data-st="del" data-id="'+s.user_id+'" type="button">Cabut akses</button>';
  var tags=s.owner?"":'<div class="st-tags">'+(s.perms||[]).map(function(p){return'<span title="'+esc(permLabel(p))+'">'+esc(p)+'</span>'}).join("")+'</div>';
  return'<div class="it st-row"><div class="ib"><b>'+esc(nm)+'</b> '+status(s)+' <span class="badge adm">'+esc(s.label||s.role)+'</span>'+
    '<div class="meta">'+esc(meta)+'</div>'+(s.note?'<div class="meta">Catatan: '+esc(s.note)+'</div>':'')+tags+
    '<div class="row" style="margin-top:6px">'+acts+'</div></div></div>';
}
function loadStaff(){
  if(!$("stList"))return;
  loadInvites();
  sb.rpc("admin_staff_list").then(function(r){
    if(r.error){
      $("stList").innerHTML='<div class="empty">'+(/function|schema cache|not exist/i.test(r.error.message||"")?
        "Fitur admin tambahan belum aktif. Jalankan supabase/schema_rbac.sql di Supabase SQL Editor, lalu muat ulang.":esc(friendlyErr(r.error)))+'</div>';
      $("stAdd").hidden=true;return}
    staff=r.data||[];$("stAdd").hidden=false;
    $("stList").innerHTML=staff.map(row).join("")||'<div class="empty">Belum ada admin.</div>';
  });
  sb.rpc("admin_audit_list",{p_limit:30}).then(function(r){
    var L=r.data||[],A={staff_add:"menambah admin",staff_update:"mengubah akses",staff_remove:"mencabut akses",invite_create:"mengundang admin",invite_delete:"menghapus undangan admin",invite_accept:"menerima undangan admin",invite_decline:"menolak undangan admin",invite_revoke:"membatalkan undangan admin"};
    $("stAudit").innerHTML=L.length?L.map(function(a){return'<div class="meta">'+esc(dt(a.at))+" · "+esc(a.actor||"?")+" "+esc(A[a.action]||a.action)+" "+esc(/^invite_/.test(a.action)?(a.detail&&a.detail.email||""):(a.target||""))+(a.detail&&a.detail.role?" ("+esc(a.detail.role)+")":"")+'</div>'}).join(""):'<div class="meta">Belum ada riwayat.</div>';
  });
}
document.addEventListener("click",function(ev){
  var b=ev.target.closest("button[data-st]");if(!b)return;
  var s=staff.filter(function(x){return x.user_id===b.dataset.id})[0];if(!s)return;
  if(b.dataset.st==="edit"){found={id:s.user_id,email:s.email,nickname:s.nickname};editing=s.user_id;$("stEmail").value=s.email||"";$("stFormT").textContent="Ubah akses admin";openBox(found,s)}
  if(b.dataset.st==="tog"){
    sb.rpc("admin_staff_set",{p_user:s.user_id,p_role:s.role,p_perms:s.role==="custom"?s.custom_perms:[],p_active:!s.active,p_expires:s.expires_at||null,p_note:s.note||null}).then(function(r){
      say(r.error?friendlyErr(r.error):(s.active?"Dinonaktifkan.":"Diaktifkan."),!!r.error);loadStaff()});
  }
  if(b.dataset.st==="del"){
    admAsk({title:"Cabut akses admin",text:"Cabut seluruh akses admin untuk "+(s.nickname||s.email)+"? Akunnya tetap ada sebagai pengguna biasa.",ok:"Cabut akses"}).then(function(ok){
      if(!ok)return;sb.rpc("admin_staff_remove",{p_user:s.user_id}).then(function(r){say(r.error?friendlyErr(r.error):"Akses dicabut.",!!r.error);loadStaff()})});
  }
});

/* ===== Undangan admin (ala kontributor GitHub) ===== */
function roleLabel(key){for(var i=0;i<R.PRESETS.length;i++)if(R.PRESETS[i].key===key)return R.PRESETS[i].label;return key}
function token(){return sb.auth.getSession().then(function(s){var t=s.data&&s.data.session&&s.data.session.access_token;if(!t)throw new Error("Sesi habis, masuk ulang.");return t})}
function postJson(url,headers,body){
  return fetch(url,{method:"POST",headers:headers,body:JSON.stringify(body)}).then(function(r){
    return r.json().catch(function(){return{}}).then(function(j){if(!r.ok)throw new Error(j.error||("HTTP "+r.status));return j})})}
/* Edge Function admin-invite: membuat akun otomatis bila belum ada + tautan buat kata sandi */
function prepareAccount(id){
  return token().then(function(t){var C=window.IB_CONFIG||{};
    return postJson(C.SUPABASE_URL+"/functions/v1/admin-invite",{authorization:"Bearer "+t,apikey:C.SUPABASE_ANON_KEY,"content-type":"application/json"},{invite_id:id})})}
/* Worker gwm-mail: pengirim info@gowithdme.com (sama dengan menu Email) */
function sendMail(to,subject,text,ref,html){
  return window.IBMail.send({kind:"undangan",ref:ref,to:to,subject:subject,text:text,html:html})}
/* Tautan undangan khusus: membuka halaman masuk yang sudah berisi email penerima + penjelasan undangan. Bukan rahasia:
   undangan hanya bisa diterima akun dengan email terverifikasi yang sama (dijaga database). */
function inviteUrl(id,email){return PANEL_URL+"?undangan="+encodeURIComponent(id)+"&email="+encodeURIComponent(email)}
function roleDesc(key){for(var i=0;i<R.PRESETS.length;i++)if(R.PRESETS[i].key===key)return R.PRESETS[i].desc||"";return""}
function mailParts(o){
  var by=o.by||"Pemilik GoWithDME",url=inviteUrl(o.id,o.email);
  var acc=o.access?"Akses berlaku sampai "+dt(o.access)+".":"Akses tanpa batas waktu dan bisa dicabut Pemilik kapan saja.";
  var mode=o.link?"baru":(o.registered===false?"daftar":"masuk");
  return{by:by,url:url,acc:acc,mode:mode}}
function mailText(o){
  var m=mailParts(o),L=["Halo,","",m.by+" mengundangmu menjadi admin GoWithDME dengan peran "+o.label+"."];
  if(o.desc)L.push(o.desc);
  L.push(m.acc,"");
  if(m.mode==="baru")L.push("Kamu belum punya kata sandi. Mulai dari tautan ini (sekali pakai) untuk membuatnya:",o.link,"",
    "Setelah masuk ke panel, klik \"Terima undangan\".","",
    "Kalau tautan di atas sudah tidak berlaku, buka tautan undangan ini lalu pilih \"Lupa kata sandi?\":",m.url);
  else if(m.mode==="daftar")L.push("Kamu belum punya akun GoWithDME. Daftar dulu di https://gowithdme.com/login memakai email ini ("+o.email+") dan konfirmasi emailnya.","",
    "Setelah itu buka undangan di sini, masuk, lalu klik \"Terima undangan\":",m.url);
  else L.push("Lihat dan terima undangan di sini:",m.url,"","Masuk dengan email ini ("+o.email+"), lalu klik \"Terima undangan\".");
  L.push("","Undangan ini khusus untuk "+o.email+" dan berlaku sampai "+dt(o.exp)+".",
    "Tidak mengenal pengundang? Abaikan saja email ini. Tanpa menekan \"Terima undangan\", tidak ada akses yang diberikan.","",
    "GoWithDME · info@gowithdme.com");
  return L.join("\n")}
function mailHtml(o){
  var m=mailParts(o),go=m.mode==="baru"?o.link:m.url,lbl=m.mode==="baru"?"Buat kata sandi &amp; buka undangan":m.mode==="daftar"?"Buka undangan":"Lihat undangan";
  var P='margin:0 0 12px;font-size:15px;line-height:1.55;color:#1f2430';
  var h='<div style="background:#f3f4f8;padding:24px 12px;font-family:Arial,Helvetica,sans-serif"><div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e3e5ec;border-radius:14px;padding:24px">'+
    '<p style="margin:0 0 14px;font-size:13px;font-weight:bold;letter-spacing:.04em;color:#6b5bd6">GoWithDME · PANEL ADMIN</p>'+
    '<p style="'+P+'">Halo,</p>'+
    '<p style="'+P+'"><b>'+esc(m.by)+'</b> mengundangmu menjadi admin GoWithDME dengan peran <b>'+esc(o.label)+'</b>.</p>'+
    (o.desc?'<p style="'+P+'">'+esc(o.desc)+'</p>':'')+
    '<p style="'+P+'">'+esc(m.acc)+'</p>'+
    (m.mode==="daftar"?'<p style="'+P+'">Kamu belum punya akun. Daftar dulu di <a href="https://gowithdme.com/login" style="color:#4b3fc4">gowithdme.com/login</a> memakai email ini ('+esc(o.email)+'), lalu kembali ke email ini.</p>':'')+
    (m.mode==="baru"?'<p style="'+P+'">Kamu belum punya kata sandi. Tombol di bawah (sekali pakai) akan membuatkannya, lalu klik <b>Terima undangan</b> di panel.</p>':'')+
    '<p style="margin:18px 0"><a href="'+esc(go)+'" style="display:inline-block;background:#4b3fc4;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 22px;border-radius:10px">'+lbl+'</a></p>'+
    (m.mode==="baru"?'<p style="margin:0 0 12px;font-size:13px;line-height:1.5;color:#59606f">Tombol tidak berfungsi atau sudah kedaluwarsa? Buka <a href="'+esc(m.url)+'" style="color:#4b3fc4">halaman undangan</a> lalu pilih &quot;Lupa kata sandi?&quot;.</p>':
      '<p style="margin:0 0 12px;font-size:13px;line-height:1.5;color:#59606f">Masuk dengan email '+esc(o.email)+', lalu klik <b>Terima undangan</b>. Tombol tidak berfungsi? Salin tautan ini: <br><span style="word-break:break-all">'+esc(m.url)+'</span></p>')+
    '<hr style="border:0;border-top:1px solid #e3e5ec;margin:18px 0">'+
    '<p style="margin:0;font-size:12px;line-height:1.5;color:#59606f">Undangan ini khusus untuk '+esc(o.email)+' dan berlaku sampai '+esc(dt(o.exp))+'. Tidak mengenal pengundang? Abaikan email ini; tanpa menekan &quot;Terima undangan&quot;, tidak ada akses yang diberikan.<br>GoWithDME · info@gowithdme.com</p>'+
    '</div></div>';
  return h}
window.IBInviteMail={text:mailText,html:mailHtml,url:inviteUrl};
/* Siapkan akun (bila perlu) lalu kirim email. Selalu mengembalikan {ok,msg}; undangan tidak hilang bila email gagal. */
function deliver(o){
  return prepareAccount(o.id).then(function(j){return{link:j.link||null,registered:true}},
    function(){return{link:null,registered:o.registered}})
  .then(function(a){
    var d={id:o.id,email:o.email,label:o.label,desc:roleDesc(o.role),access:o.access,exp:o.exp,link:a.link,registered:a.registered,by:ME&&ME.profile&&ME.profile.nickname};
    return sendMail(o.email,"Undangan admin GoWithDME: peran "+o.label,mailText(d),o.id,mailHtml(d)).then(
      function(){return{ok:true,msg:"Undangan diserahkan ke server email untuk "+o.email+" (pengirim info@gowithdme.com). Status ada di Email > Riwayat."}},
      function(e){return{ok:false,msg:"Undangan tersimpan, tapi email gagal terkirim ("+e.message+"). Klik Kirim ulang di daftar Undangan."}})})}
function doInvite(role,perms,pe){
  var b=$("stSave");b.disabled=true;say("Membuat undangan…");
  sb.rpc("admin_invite_create",{p_email:found.email,p_role:role,p_perms:role==="custom"?perms:[],p_expires:pe,p_note:$("stNote").value.trim()||null}).then(function(r){
    if(r.error){b.disabled=false;return say(friendlyErr(r.error),true)}
    say("Mengirim email…");
    return deliver({id:r.data.id,email:r.data.email,role:role,label:roleLabel(role),access:pe,exp:r.data.expires_at,registered:r.data.user_exists}).then(function(res){
      b.disabled=false;resetForm();say(res.msg,!res.ok);loadStaff()})
  },function(){b.disabled=false;say("Tidak bisa terhubung. Coba lagi.",true)});
}
var IST={pending:["Menunggu","badge"],accepted:["Diterima","badge pub"],declined:["Ditolak","badge"],revoked:["Dibatalkan","badge"],expired:["Kedaluwarsa","badge"]};
function invRow(i){
  var st=IST[i.status]||[i.status,"badge"];
  var meta=[i.email,i.registered?"sudah punya akun":"belum punya akun",i.invited_by?"oleh "+i.invited_by:"","dikirim "+dt(i.created_at),
    i.status==="pending"?"berlaku sampai "+dt(i.expires_at):"",i.access_expires_at?"akses sampai "+dt(i.access_expires_at):""].filter(Boolean).join(" · ");
  var acts="";
  if(i.status==="pending")acts='<button class="btn ghost sm" data-iv="resend" data-id="'+i.id+'" type="button">Kirim ulang email</button><button class="btn ghost sm" data-iv="revoke" data-id="'+i.id+'" type="button">Batalkan</button>';
  else if(i.status!=="accepted")acts='<button class="btn ghost sm" data-iv="reinvite" data-id="'+i.id+'" type="button">Undang lagi</button><button class="btn ghost sm" data-iv="del" data-id="'+i.id+'" type="button">Hapus</button>';
  return'<div class="it st-row"><div class="ib"><b>'+esc(i.email)+'</b> <span class="'+st[1]+'">'+st[0]+'</span> <span class="badge adm">'+esc(i.label)+'</span>'+
    '<div class="meta">'+esc(meta)+'</div>'+(acts?'<div class="row" style="margin-top:6px">'+acts+'</div>':'')+'</div></div>'}
function isDead(i){return i.status==="revoked"||i.status==="declined"||i.status==="expired"}
function loadInvites(){
  var box=$("invList");if(!box)return;
  sb.rpc("admin_invite_list").then(function(r){
    if(r.error){box.innerHTML='<div class="empty">'+(/function|schema cache|not exist/i.test(r.error.message||"")?"Fitur undangan belum aktif. Jalankan supabase/admin_invite.sql di Supabase SQL Editor, lalu muat ulang.":esc(friendlyErr(r.error)))+'</div>';return}
    invs=r.data||[];var dead=invs.filter(isDead);
    box.innerHTML=(dead.length?'<div class="row inv-clear"><button class="btn ghost sm" data-iv="delall" type="button">Hapus '+dead.length+' undangan gagal / dibatalkan</button></div>':"")+
      (invs.map(invRow).join("")||'<div class="empty">Belum ada undangan.</div>');
  });
}
function tell(t,bad){say(t,bad);if(window.toast)toast(t,4500,!bad)}
document.addEventListener("click",function(ev){
  var b=ev.target.closest("button[data-iv]");if(!b)return;
  var del=function(ids,msg){sb.rpc("admin_invite_delete",{p_ids:ids}).then(function(r){tell(r.error?friendlyErr(r.error):(r.data||0)+" undangan dihapus dari daftar.",!!r.error);loadStaff()})};
  if(b.dataset.iv==="delall"){
    var ids=invs.filter(isDead).map(function(x){return x.id});if(!ids.length)return;
    admAsk({title:"Hapus undangan gagal",text:"Hapus "+ids.length+" undangan yang dibatalkan, ditolak, atau kedaluwarsa? Undangan aktif dan yang sudah diterima tidak ikut terhapus.",ok:"Hapus"}).then(function(ok){if(ok)del(ids)});
    return}
  var i=invs.filter(function(x){return x.id===b.dataset.id})[0];if(!i)return;
  if(b.dataset.iv==="del"){
    admAsk({title:"Hapus undangan",text:"Hapus undangan untuk "+i.email+" dari daftar? Riwayat perubahan akses tetap tercatat.",ok:"Hapus"}).then(function(ok){if(ok)del([i.id])});
    return}
  var a=b.dataset.iv;
  if(a==="revoke"){
    admAsk({title:"Batalkan undangan",text:"Batalkan undangan admin untuk "+i.email+"?",ok:"Batalkan"}).then(function(ok){
      if(!ok)return;sb.rpc("admin_invite_revoke",{p_id:i.id}).then(function(r){tell(r.error?friendlyErr(r.error):"Undangan dibatalkan.",!!r.error);loadStaff()})});
    return}
  b.disabled=true;
  if(a==="resend"){
    tell("Mengirim ulang…");
    deliver({id:i.id,email:i.email,role:i.role,label:i.label,access:i.access_expires_at,exp:i.expires_at,registered:i.registered}).then(function(res){tell(res.msg,!res.ok);b.disabled=false});
    return}
  if(a==="reinvite"){
    sb.rpc("admin_invite_create",{p_email:i.email,p_role:i.role,p_perms:i.role==="custom"?i.perms:[],p_expires:i.access_expires_at||null,p_note:i.note||null}).then(function(r){
      if(r.error){b.disabled=false;return tell(friendlyErr(r.error),true)}
      deliver({id:r.data.id,email:r.data.email,role:i.role,label:i.label,access:i.access_expires_at,exp:r.data.expires_at,registered:r.data.user_exists}).then(function(res){tell(res.msg,!res.ok);loadStaff()})})}
});

/* ===== Sisi penerima: kartu "Terima undangan" untuk akun yang login tetapi belum admin ===== */
/* Belum login: tampilkan pratinjau undangan (siapa, peran, izin, batas waktu) dengan tombol Terima. Tombol -> form masuk;
   setelah masuk, undangan diterima otomatis (lihat AUTO di drawInvites) dan panel langsung terbuka. */
/* Sudah masuk sebagai admin lain lalu membuka tautan undangan untuk email berbeda: jangan langsung ke panel tanpa penjelasan. */
function adminNotice(m){
  var q=String(location.search||""),em="";
  try{var e=/[?&]email=([^&]+)/.exec(q);em=e?decodeURIComponent(e[1]).trim().toLowerCase():""}catch(x){}
  var me=String(m&&m.user&&m.user.email||"").toLowerCase();
  if(!em||em===me){try{history.replaceState(null,"",location.pathname)}catch(x){}return}
  sb.rpc("admin_invite_preview",{p_id:INV}).then(function(r){
    var d=r&&!r.error&&r.data;if(!d||d.status!=="pending"||document.getElementById("invOver"))return;
    var o=document.createElement("div");o.id="invOver";o.className="inv-over";
    o.innerHTML='<div class="card narrow lg-card" style="display:grid;gap:10px"><div class="lg-brand"><img src="assets/favicon.svg" alt="" width="44" height="44"><div><b>GoWithDME</b><span>Panel Admin</span></div></div>'+
      '<h3>Undangan menjadi admin</h3>'+
      '<p style="margin:0"><b>'+(d.invited_by?esc(d.invited_by)+" mengundang":"Undangan untuk")+" "+esc(em)+'</b> sebagai <b>'+esc(d.label)+'</b>.</p>'+
      '<div class="meta">Kamu sedang masuk sebagai '+esc(me)+'. Untuk menerima undangan ini, keluar dulu lalu masuk dengan '+esc(em)+'.</div>'+
      '<div class="st-tags">'+(d.perms||[]).map(function(p){return'<span title="'+esc(permLabel(p))+'">'+esc(permLabel(p))+'</span>'}).join("")+'</div>'+
      '<div class="row inv-act"><button class="btn pri" id="invOverOut" type="button">Keluar &amp; terima undangan</button><button class="btn ghost" id="invOverGo" type="button">Lanjut ke panel</button></div></div>';
    document.body.appendChild(o);
    document.getElementById("invOverOut").addEventListener("click",function(){this.disabled=true;sb.auth.signOut({scope:"local"}).then(function(){location.reload()},function(){location.reload()})});
    document.getElementById("invOverGo").addEventListener("click",function(){o.remove();try{history.replaceState(null,"",location.pathname)}catch(x){}});
  },function(){})
}
function landing(){
  var b=document.body;if(!INV){return}
  var lock=$("lock");if(!lock||$("invLand")){return}
  var c=document.createElement("div");c.className="card narrow lg-card";c.id="invLand";
  var brand='<div class="lg-brand"><img src="assets/favicon.svg" alt="" width="44" height="44"><div><b>GoWithDME</b><span>Panel Admin</span></div></div>';
  var toLogin=function(){b.classList.remove("inv-land");c.remove();try{sessionStorage.setItem(AUTO,INV)}catch(e){}};
  c.innerHTML=brand+'<h3>Undangan menjadi admin</h3><p class="meta" id="invLandT">Memuat undangan…</p>';
  lock.parentNode.insertBefore(c,lock);
  sb.rpc("admin_invite_preview",{p_id:INV}).then(function(r){
    var d=r&&!r.error&&r.data;
    if(!d||d.status!=="pending"){
      var why=!d?"Undangan tidak dapat dibuka. Periksa tautannya atau minta Pemilik mengirim ulang.":
        d.status==="accepted"?"Undangan ini sudah diterima. Silakan masuk seperti biasa.":
        d.status==="expired"?"Undangan ini sudah kedaluwarsa. Minta Pemilik mengirim undangan baru.":
        "Undangan ini sudah tidak aktif (dibatalkan atau ditolak). Minta Pemilik mengirim undangan baru.";
      c.innerHTML=brand+'<h3>Undangan menjadi admin</h3><p class="lg-inv bad" role="status">'+esc(why)+'</p><button class="btn pri" id="invLandGo" type="button">Ke halaman masuk</button>';
      $("invLandGo").addEventListener("click",function(){b.classList.remove("inv-land");c.remove()});return}
    var who=d.invited_by?esc(d.invited_by)+" mengundangmu":"Kamu diundang";
    c.innerHTML=brand+'<h3>Undangan menjadi admin</h3>'+
      '<p><b>'+who+'</b> menjadi <b>'+esc(d.label)+'</b> di panel admin GoWithDME.</p>'+
      '<div class="meta">'+(d.access_expires_at?"Akses berlaku sampai "+esc(dt(d.access_expires_at))+". ":"Tanpa batas waktu akses. ")+"Undangan berlaku sampai "+esc(dt(d.expires_at))+'.</div>'+
      '<div class="meta">Dengan peran ini kamu bisa:</div>'+
      '<div class="st-tags">'+(d.perms||[]).map(function(p){return'<span title="'+esc(permLabel(p))+'">'+esc(permLabel(p))+'</span>'}).join("")+'</div>'+
      '<div class="row inv-act"><button class="btn pri" id="invLandGo" type="button">Terima undangan</button></div>'+
      '<p class="meta">Berikutnya kamu diminta masuk dengan email yang diundang. Setelah masuk, undangan langsung diterima dan panel terbuka.</p>';
    $("invLandGo").addEventListener("click",toLogin)
  },function(){c.querySelector("#invLandT").textContent="Tidak bisa terhubung. Muat ulang halaman.";});
}
function checkInvites(m){
  document.body.classList.remove("inv-land");document.body.classList.add("inv-check");
  var done=function(){document.body.classList.remove("inv-check")};
  sb.rpc("my_admin_invites").then(function(r){
    done();var L=r&&!r.error&&r.data||[];if(!L.length){inviteGone(m);return}
    document.body.classList.add("has-invite");drawInvites(L,m);
  },done);
}
/* Datang dari tautan undangan tetapi tidak ada undangan aktif untuk akun ini: jelaskan alasannya, jangan hanya "bukan admin". */
function inviteGone(m){
  var q=String(location.search||"");if(!/[?&]undangan=/.test(q))return;
  var em="";try{var e=/[?&]email=([^&]+)/.exec(q);em=e?decodeURIComponent(e[1]).trim().toLowerCase():""}catch(x){}
  var me=String(m&&m.user&&m.user.email||"").toLowerCase();
  var t=em&&me&&em!==me?"Undangan ini untuk "+em+", sedangkan kamu masuk sebagai "+me+". Keluar dulu, lalu masuk dengan email yang diundang.":
    "Undangan ini sudah tidak aktif (kedaluwarsa, dibatalkan, atau sudah diproses). Minta Pemilik mengirim undangan baru.";
  var lock=document.getElementById("lock");if(!lock||document.getElementById("invGone"))return;
  var p=document.createElement("p");p.id="invGone";p.className="lg-inv bad";p.setAttribute("role","status");p.textContent=t;
  var f=document.getElementById("lgForm");lock.insertBefore(p,f||null)}
function drawInvites(L,m){
  var lock=document.getElementById("lock");if(!lock||document.getElementById("invCard"))return;
  var c=document.createElement("div");c.className="card narrow lg-card";c.id="invCard";
  c.innerHTML='<div class="lg-brand"><img src="assets/favicon.svg" alt="" width="44" height="44"><div><b>GoWithDME</b><span>Panel Admin</span></div></div>'+
    '<h3>Undangan menjadi admin</h3><p class="meta">Masuk sebagai '+esc(m.user&&m.user.email||"")+'</p>'+
    L.map(function(i){
      var who=i.invited_by?esc(i.invited_by)+" mengundangmu":"Kamu diundang";
      return'<div class="inv-it" data-id="'+i.id+'"><p><b>'+who+'</b> menjadi <b>'+esc(i.label)+'</b>.</p>'+
        '<div class="meta">'+(i.access_expires_at?"Akses berlaku sampai "+esc(dt(i.access_expires_at))+". ":"Tanpa batas waktu akses. ")+"Undangan berlaku sampai "+esc(dt(i.expires_at))+'.</div>'+
        '<div class="st-tags">'+(i.perms||[]).map(function(p){return'<span title="'+esc(permLabel(p))+'">'+esc(p)+'</span>'}).join("")+'</div>'+
        '<div class="row inv-act"><button class="btn pri" data-inv="ok" type="button">Terima undangan</button><button class="btn ghost" data-inv="no" type="button">Tolak</button></div></div>'}).join("")+
    '<p class="meta" id="invMsg" role="status"></p><button class="btn ghost sm" id="invOut" type="button">Keluar dari akun ini</button>';
  lock.parentNode.insertBefore(c,lock);
  var im=function(t,bad){var e=document.getElementById("invMsg");e.textContent=t||"";e.style.color=bad?"var(--err)":""};
  c.addEventListener("click",function(ev){
    var b=ev.target.closest("button");if(!b)return;
    if(b.id==="invOut"){sb.auth.signOut({scope:"local"}).then(function(){location.reload()},function(){location.reload()});return}
    var it=b.closest(".inv-it");if(!it||!b.dataset.inv)return;
    var go=function(fn,okMsg){
      [].forEach.call(c.querySelectorAll("button"),function(x){x.disabled=true});im("Memproses…");
      sb.rpc(fn,{p_id:it.dataset.id}).then(function(r){
        if(r.error){[].forEach.call(c.querySelectorAll("button"),function(x){x.disabled=false});return im(friendlyErr(r.error),true)}
        im(okMsg);try{history.replaceState(null,"",location.pathname)}catch(x){}setTimeout(function(){location.reload()},900)})};
    if(b.dataset.inv==="ok")go("admin_invite_accept","Undangan diterima. Membuka panel…");
    else admAsk({title:"Tolak undangan",text:"Tolak undangan admin ini?",ok:"Tolak"}).then(function(ok){if(ok)go("admin_invite_decline","Undangan ditolak.")});
  });
  /* Datang lewat tombol "Terima undangan" di halaman undangan sebelum login: terima otomatis tanpa klik kedua. */
  var want="";try{want=sessionStorage.getItem(AUTO)||"";sessionStorage.removeItem(AUTO)}catch(e){}
  if(want&&/^[0-9a-f-]{36}$/i.test(want)){var ab=c.querySelector('.inv-it[data-id="'+want+'"] [data-inv="ok"]');if(ab)ab.click()}
}

/* Saran akun saat mengetik (seperti mencari kontributor di GitHub): cari berdasarkan email atau nama, ketuk untuk memilih. */
var sugList=[],sugN=0,sugT=null,EMRE=/^[^@\s]+@[^@\s]+\.[^@\s]+$/;
function sugHide(){var b=$("stSug");if(b){b.hidden=true;b.innerHTML=""}sugList=[]}
function sugDraw(list,q){
  var b=$("stSug");if(!b)return;sugList=list.slice();var ql=q.toLowerCase();
  var h=list.map(function(u,i){var nm=u.nickname||String(u.email).split("@")[0];
    var av=u.avatar&&/^https:\/\//.test(u.avatar)?'<img src="'+esc(u.avatar)+'" alt="" loading="lazy" referrerpolicy="no-referrer">':esc(nm.charAt(0).toUpperCase());
    return'<button type="button" class="sug-it" data-i="'+i+'"><span class="sug-av">'+av+'</span><span class="sug-tx"><b>'+esc(nm)+'</b><small>'+esc(u.email)+(u.invited?" · sudah diundang":"")+'</small></span></button>'}).join("");
  if(EMRE.test(q)&&!list.some(function(u){return String(u.email).toLowerCase()===ql}))
    h+='<button type="button" class="sug-it" data-i="new"><span class="sug-av">+</span><span class="sug-tx"><b>Undang '+esc(q)+'</b><small>Belum terdaftar, akun dibuatkan otomatis</small></span></button>';
  if(!h){b.hidden=true;b.innerHTML="";return}
  b.innerHTML=h;b.hidden=false}
function suggest(){
  var inp=$("stEmail"),box=$("stSug");if(!inp||!box)return;
  inp.addEventListener("input",function(){
    var q=inp.value.trim();clearTimeout(sugT);
    if(q.length<2){sugHide();return}
    var n=++sugN;
    sugT=setTimeout(function(){
      sb.rpc("admin_user_search",{p_q:q}).then(function(r){
        if(n!==sugN)return;
        sugDraw(r&&!r.error&&r.data?r.data:[],q)},function(){if(n===sugN)sugDraw([],q)})},250)});
  box.addEventListener("click",function(e){
    var b=e.target.closest(".sug-it");if(!b)return;
    var v=b.dataset.i==="new"?inp.value.trim().toLowerCase():(sugList[+b.dataset.i]||{}).email;
    if(!v)return;inp.value=v;sugHide();find()});
  document.addEventListener("click",function(e){if(!e.target.closest("#stSug")&&e.target!==inp)sugHide()})}
function boot(){
  if(!$("stRole"))return;
  $("stRole").innerHTML=R.PRESETS.map(function(p){return'<option value="'+p.key+'">'+esc(p.label)+'</option>'}).join("");
  $("stRole").addEventListener("change",onRole);$("stPerms").addEventListener("change",onPerm);
  $("stFind").addEventListener("click",find);$("stSave").addEventListener("click",save);$("stCancel").addEventListener("click",resetForm);
  $("stEmail").addEventListener("keydown",function(e){if(e.key==="Enter"){e.preventDefault();sugHide();find()}else if(e.key==="Escape")sugHide()});
  suggest();
  resetForm();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot);else boot();
})();
