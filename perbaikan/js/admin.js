(function(){
if(!sb){$("lock").hidden=false;$("lockT").textContent=(!window.supabase?"Pustaka Supabase gagal dimuat dari CDN. Cek koneksi/pemblokir iklan lalu muat ulang.":!(window.IB_CONFIG&&IB_CONFIG.SUPABASE_URL)?"File js/config.js tidak terbaca atau kosong. Buka alamat /js/config.js untuk mengeceknya.":"Supabase belum siap. Muat ulang halaman.");return}
var KEYS=["title","city_id","event_date","end_date","price_label","venue","genre","lineup","rundown","mountain","altitude_mdpl","difficulty","duration","quota","organizer","contact_wa","description","poster_url","ticket_url","source_ig","sponsor_label","featured_until"];
var CAT={konser:"Konser",naikgunung:"Naik Gunung",pameran:"Pameran",festival:"Festival",komedi:"Komedi",seminar:"Seminar",meetup:"Meetup",lainnya:"Lainnya"},DIF={pemula:"Pemula",menengah:"Menengah",sulit:"Sulit"};
var MON=["Jan","Feb","Mar","Apr","Mei","Jun","Jul","Agu","Sep","Okt","Nov","Des"];
var ST={published:"Terbit",draft:"Draft",pending:"Menunggu",rejected:"Ditolak"};
var shown=[],stotal=null,rows=[],srows=null,searchSeq=0,searchT=0,editing=null,editStatus="draft",kind="konser",fk="",view="dash";
var kel="",GL={poster:"Poster",lineup:"Line-up",harga:"Harga",tiket:"Link tiket"};
/* kelengkapan data: field penting yang masih kosong. Line-up tidak berlaku untuk pendakian. "menyusul"/"info…" dianggap belum diisi. */
function gaps(e){var g=[],lu=(e.lineup||"").trim(),pr=(e.price_label||"").trim();
  if(!(e.poster_url||"").trim())g.push("poster");
  if(e.category!=="naikgunung"&&(!lu||/menyusul/i.test(lu)))g.push("lineup");
  if(!pr||/menyusul/i.test(pr)||/^info/i.test(pr))g.push("harga");
  if(!(e.ticket_url||"").trim())g.push("tiket");
  return g}
function upc(e){return e.status!=="rejected"&&(e.end_date||e.event_date)>=tdy()}
/* "hari ini" menurut WIB, sama dengan situs publik (bukan jam perangkat admin) */
function tdy(){return new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jakarta"}).format(new Date())}
function fd(s){if(!s)return"";var d=new Date(s+"T00:00:00");return d.getDate()+" "+MON[d.getMonth()]+" "+d.getFullYear()}
function slug(t,d){return t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")+"-"+d}
function pv(u){var p=$("pv");p.style.backgroundImage=u?"url('"+u.replace(/'/g,"%27")+"')":"";p.textContent=u?"":"Tarik poster ke sini atau ketuk untuk memilih (JPG/PNG, otomatis dikecilkan)"}
var VIEW_TITLES={email:"Email",push:"Notifikasi Push",dash:"Beranda",review:"Persetujuan Event",forum:"Komunitas & Grup",words:"Filter Kata (ID)",sponsor:"Lead Sponsor",iklan:"Iklan & Lencana",list:"Kelola Postingan",blog:"Artikel Blog",arsip:"Arsip Blog",tpljual:"Template",artis:"Artis",stats:"Statistik Situs",form:"Buat / Edit Postingan",admins:"Admin & Akses",ai:"DEA-AI"};
/* Dialog modal inline pengganti alert/confirm/prompt */
window.admAsk=function(o){o=o||{};return new Promise(function(res){
  var d=document.createElement("dialog");d.className="aqd adm-dlg";
  var chips=Array.isArray(o.presets)&&o.presets.length?'<div class="adm-presets">'+o.presets.map(function(p){return'<button type="button" class="chip" data-preset="'+esc(p)+'">'+esc(p)+'</button>'}).join("")+'</div>':"";
  var inpHtml="";
  if(o.banForm){
    inpHtml='<label class="f">Lama blokir (hari, 0 = permanen)<input name="days" type="number" min="0" max="3650" value="7" required></label>'+
      '<label class="f">Alasan (dibaca pengguna)<textarea name="why" rows="3" maxlength="300" required>Melanggar aturan komunitas GoWithDME.</textarea></label>';
  }else if(o.input){
    inpHtml=chips+'<label class="f">'+(o.inputLabel?esc(o.inputLabel):"")+'<textarea name="v" rows="3" maxlength="300" placeholder="'+esc(o.ph||"")+'">'+esc(o.def||"")+'</textarea></label>';
  }
  d.innerHTML='<form method="dialog" class="aqf"><h3>'+esc(o.title||"Konfirmasi")+'</h3>'+(o.text?'<p class="meta" style="margin-bottom:10px">'+esc(o.text)+'</p>':"")+inpHtml+
    '<div class="row"><button class="btn ghost sm" value="no" formnovalidate>'+esc(o.no||"Batal")+'</button><button class="btn pri sm" value="ok">'+esc(o.ok||"Lanjutkan")+'</button></div></form>';
  document.body.appendChild(d);
  d.addEventListener("click",function(ev){
    var pr=ev.target.closest("[data-preset]");if(!pr)return;
    var ta=d.querySelector('textarea[name="v"]');if(ta){ta.value=pr.dataset.preset;ta.focus()}
  });
  d.addEventListener("close",function(){
    var ok=d.returnValue==="ok";
    if(!ok){d.remove();return res(null)}
    if(o.banForm){
      var days=parseInt(d.querySelector('[name="days"]').value,10);
      var why=d.querySelector('[name="why"]').value.trim();
      d.remove();return res({days:isNaN(days)?7:days,why:why});
    }
    var ta=d.querySelector('textarea[name="v"]');
    d.remove();res(ta?ta.value.trim():true);
  });
  d.showModal();
})};
function go(v){if(v==="template")v="tpljual";view=v;["dash","review","forum","words","sponsor","iklan","list","blog","arsip","template","tpljual","artis","stats","form","admins","ai","push","email"].forEach(function(x){var el=$("v_"+x);if(el)el.hidden=x!==v});
  [].forEach.call(document.querySelectorAll("#bnav button"),function(b){b.classList.toggle("on",b.dataset.v===v||(b.dataset.g||"").split(",").indexOf(v)>-1)});
  [].forEach.call(document.querySelectorAll("#admSide button"),function(b){b.classList.toggle("on",b.dataset.v===v)});
  [].forEach.call(document.querySelectorAll(".seg[data-g] button"),function(b){b.classList.toggle("on",b.dataset.v===v)});
  if($("admSection"))$("admSection").textContent=VIEW_TITLES[v]||"Admin";
  scrollTo(0,0);msg("")}
function setKind(k){kind=k;[].forEach.call(document.querySelectorAll(".kind button"),function(b){b.classList.toggle("on",b.dataset.kind===k)});
  [].forEach.call(document.querySelectorAll("[data-for]"),function(f){f.hidden=f.dataset.for==="konser"?(k==="naikgunung"||k==="pameran"):f.dataset.for!==k});
  $("lVenue").firstChild.textContent=k==="naikgunung"?"Basecamp / titik kumpul":"Lokasi / venue"}
window.IB_EDITING=function(){return editing};
function newPost(k){editing=null;editStatus="draft";$("fEv").reset();pv("");if(window.EXP)EXP.set([]);$("fTitle").textContent=k==="naikgunung"?"Pendakian baru":"Event baru: "+(CAT[k]||k);setKind(k);go("form")}
function fill(e,asCopy){editing=asCopy?null:e.id;editStatus=asCopy?"draft":e.status;setKind(e.category);$("fTitle").textContent=asCopy?"Duplikat postingan":"Edit postingan";
  KEYS.forEach(function(k){$("f_"+k).value=e[k]==null?"":e[k]});if(asCopy)$("f_title").value=e.title+" (salinan)";pv(e.poster_url);if(window.EXP)EXP.set(e.extra_posters);go("form")}
function badge(e){return(e.extra_posters&&e.extra_posters.length?'<span class="badge">'+(e.extra_posters.length+1)+' poster</span> ':'')+'<span class="badge '+(e.status==="published"?"pub":e.status==="pending"?"adm":"")+'">'+(ST[e.status]||e.status)+'</span>'+(e.is_community?' <span class="badge">Komunitas</span>':'')+((e.end_date||e.event_date)<tdy()?' <span class="badge">Selesai</span>':'')}
function detail(e){return e.category!=="naikgunung"?(e.genre||""):[e.mountain,e.altitude_mdpl?e.altitude_mdpl+" mdpl":"",DIF[e.difficulty],e.quota?"kuota "+e.quota:"",e.organizer,e.contact_wa?"WA "+e.contact_wa:""].filter(Boolean).join(" · ")}
function reason(e){var s=e.event_submissions;s=Array.isArray(s)?s[0]:s;return s&&s.reject_reason||""}
function who(e){var s=e.event_submissions;s=Array.isArray(s)?s[0]:s;return s&&s.profiles&&s.profiles.nickname?s.profiles.nickname:""}
function cmp(e){var r=IBC.score(e);return'<div class="meta cmp"><i class="cbar'+(r.ready?' full':'')+'"><b style="transform:scaleX('+r.pct/100+')"></b></i>'+r.pct+'% lengkap</div>'}
function item(e){return'<div class="it"><div class="th" style="'+(e.poster_url?"background-image:url('"+esc(e.poster_url).replace(/'/g,"%27")+"')":"")+'"></div><div class="ib"><b>'+esc(e.title)+'</b><div class="meta">'+CAT[e.category]+' · '+esc(e.cities&&e.cities.name)+' · '+fd(e.event_date)+' '+badge(e)+'</div>'+(detail(e)?'<div class="meta">'+esc(detail(e))+'</div>':'')+(upc(e)&&gaps(e).length?'<div class="meta gaps"><span>Belum lengkap:</span> '+gaps(e).map(function(k){return'<span class="badge warn">'+GL[k]+'</span>'}).join(" ")+'</div>':'')+(window.IBC?cmp(e):'')+(who(e)?'<div class="meta">Diajukan oleh '+esc(who(e))+'</div>':'')+(e.status==="rejected"&&reason(e)?'<div class="meta" style="color:var(--err)">Alasan: '+esc(reason(e))+'</div>':'')
  +'<button class="btn ghost sm mng" type="button" aria-expanded="false">Kelola</button><div class="row" style="margin-top:6px"><button class="btn ghost sm" data-a="edit" data-id="'+e.id+'">Edit</button>'+(e.status==="pending"||e.status==="rejected"?'<button class="btn sm" data-a="ok" data-id="'+e.id+'">Setujui</button>'+(e.status==="pending"?'<button class="btn ghost sm" data-a="no" data-id="'+e.id+'">Tolak</button>':''):'<button class="btn ghost sm" data-a="tog" data-id="'+e.id+'">'+(e.status==="published"?"Tarik":"Terbitkan")+'</button>')+'<button class="btn ghost sm" data-a="dup" data-id="'+e.id+'">Duplikat</button><button class="btn ghost sm" data-a="del" data-id="'+e.id+'">Hapus</button></div></div></div>'}
function draw(){
  var n=function(f){return rows.filter(f).length};
  $("nAll").textContent=rows.length;$("nPub").textContent=n(function(e){return e.status==="published"});$("nDr").textContent=n(function(e){return e.status==="draft"});
  $("nKon").textContent=n(function(e){return e.category==="konser"});$("nGun").textContent=n(function(e){return e.category==="naikgunung"});
  var pend=rows.filter(function(e){return e.status==="pending"}).sort(function(a,b){return(a.created_at||"")<(b.created_at||"")?-1:1});
  $("nPend").textContent=pend.length;$("nPend2").textContent=pend.length;$("pendCta").hidden=!pend.length;$("bPend").hidden=!pend.length;$("bPend").textContent=pend.length;if($("sPend")){$("sPend").hidden=!pend.length;$("sPend").textContent=pend.length}
  $("rev").innerHTML=pend.length?pend.map(item).join(""):'<div class="empty">Tidak ada pengajuan yang menunggu.</div>';
  var today=tdy();
  var soon=rows.filter(function(e){return e.status==="published"&&(e.end_date||e.event_date)>=today}).sort(function(a,b){return a.event_date<b.event_date?-1:1}).slice(0,5);
  $("soon").innerHTML=soon.length?soon.map(item).join(""):'<div class="meta">Belum ada event terbit yang akan datang.</div>';
  var q=$("flQ").value.toLowerCase(),st=$("flStatus").value,ct=$("flCity").value;
  var l=srows!==null?srows:rows.filter(function(e){return(!fk||e.category===fk)&&(!st||e.status===st)&&(!ct||String(e.city_id)===ct)&&e.title.toLowerCase().indexOf(q)>-1});
  var cnt={any:0,poster:0,lineup:0,harga:0,tiket:0};
  rows.forEach(function(e){if(!upc(e))return;var g=gaps(e);if(g.length)cnt.any++;g.forEach(function(k){cnt[k]++})});
  [].forEach.call(document.querySelectorAll("#flFill .tab"),function(t){var c=t.querySelector("b");if(c&&t.dataset.f)c.textContent=cnt[t.dataset.f]});
  if($("fillCta")){$("fillCta").hidden=!cnt.any;$("nFill").textContent=cnt.any}
  if(kel){l=l.filter(function(e){return upc(e)&&(kel==="any"?gaps(e).length>0:gaps(e).indexOf(kel)>-1)}).sort(function(a,b){return a.event_date<b.event_date?-1:a.event_date>b.event_date?1:0});
    if($("flCount"))$("flCount").textContent=l.length+" event mendatang perlu dilengkapi, terdekat dulu"}
  else if(srows===null&&$("flCount"))$("flCount").textContent="";
  shown=l;
  $("items").innerHTML=l.length?l.map(item).join(""):'<div class="empty">'+(kel?"Semua event di filter ini sudah lengkap. Kerja bagus!":"Tidak ada postingan yang cocok. Ubah filter atau buat postingan baru.")+'</div>';
}
function load(){return sb.from("events").select("*,cities(name),event_submissions(user_id,reject_reason,profiles(nickname))").order("event_date",{ascending:false}).then(function(r){if(r.error)msg(friendlyErr(r.error),"err");var first=!rows.length;rows=r.data||[];draw();if(first&&window.ADM_MOTION)ADM_MOTION.loaded();dbSearch(true)})}
function done(t){if(window.ADM_MOTION&&$("toast"))ADM_MOTION.saved(t);else msg(t,"ok")}
document.addEventListener("click",function(ev){var b=ev.target.closest("button");if(!b)return;
  if(b.dataset.v){if(b.dataset.v==="form")newPost(kind);else go(b.dataset.v)}
  if(b.dataset.new)newPost(b.dataset.new);
  if(b.dataset.kind)setKind(b.dataset.kind);
  if(b.closest("#flFill")&&b.dataset.f!==undefined){kel=b.dataset.f;[].forEach.call(document.querySelectorAll("#flFill .tab"),function(t){t.classList.toggle("on",t===b)});draw()}
  if(b.dataset.fillgo){kel="any";go("list");[].forEach.call(document.querySelectorAll("#flFill .tab"),function(t){t.classList.toggle("on",t.dataset.f==="any")});draw()}
  if(b.dataset.k!==undefined&&b.closest("#flKind")){fk=b.dataset.k;[].forEach.call(document.querySelectorAll("#flKind .tab"),function(t){t.classList.toggle("on",t===b)});draw()}
  if(b.dataset.a){var e=rows.filter(function(x){return x.id===b.dataset.id})[0];if(!e)return;
    if(b.dataset.a==="edit")fill(e);
    if(b.dataset.a==="ok")sb.rpc("admin_review_event",{p_id:e.id,p_ok:true,p_reason:null}).then(function(r){if(r.error)msg(friendlyErr(r.error),"err");else done("Disetujui dan tayang.");load()});
    if(b.dataset.a==="no"){
      admAsk({title:"Tolak pengajuan event",text:'Berikan alasan penolakan untuk "'+e.title+'" agar pengaju dapat memperbaiki.',input:true,ph:"Tulis alasan penolakan (opsional)…",presets:["Poster kurang jelas / tidak sesuai","Tanggal atau lokasi belum lengkap","Kontak penyelenggara tidak valid","Konten tidak sesuai panduan GoWithDME"],ok:"Tolak Pengajuan"}).then(function(why){
        if(why===null)return;
        sb.rpc("admin_review_event",{p_id:e.id,p_ok:false,p_reason:why}).then(function(r){msg(r.error?friendlyErr(r.error):"Pengajuan ditolak.",r.error?"err":"ok");load()});
      });
    }
    if(b.dataset.a==="dup")fill(e,true);
    if(b.dataset.a==="tog")sb.from("events").update({status:e.status==="published"?"draft":"published"}).eq("id",e.id).then(function(r){if(r.error)msg(friendlyErr(r.error),"err");else done("Status diubah.");load()});
    if(b.dataset.a==="del"){
      admAsk({title:"Hapus postingan",text:'Hapus permanen "'+e.title+'"?',ok:"Hapus"}).then(function(ok){
        if(!ok)return;
        sb.from("events").delete().eq("id",e.id).then(function(r){msg(r.error?friendlyErr(r.error):"Dihapus.",r.error?"err":"ok");load()});
      });
    }}});
/* Unduh CSV: isi daftar yang sedang tampil (ikut filter kategori/status/kota/tanggal/cari). Tanpa filter = semua postingan.
   Kolom "kunci_duplikat" memakai aturan yang sama dengan pemeriksaan anti-duplikat saat simpan: kota | tanggal mulai | 10 huruf/angka pertama judul. */
function nkey(t){return String(t||"").toLowerCase().replace(/[^a-z0-9]/g,"").slice(0,10)}
function csvCell(v){if(v==null)return"";v=String(v).replace(/\r?\n/g," ").trim();if(/^[=+\-@\t]/.test(v))v="'"+v;return/[",;]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v}
function eventsCsv(list){
  var H=["kunci_duplikat","judul","kategori","status","kota","tanggal_mulai","tanggal_selesai","venue","penyelenggara","harga","genre","lineup","gunung","link_tiket","instagram_sumber","slug","id"];
  var out=[H.join(",")];
  list.slice().sort(function(a,b){return a.event_date<b.event_date?-1:a.event_date>b.event_date?1:0}).forEach(function(e){
    var city=(e.cities&&e.cities.name)||"";
    out.push([String(city).toLowerCase()+"|"+e.event_date+"|"+nkey(e.title),e.title,e.category,e.status,city,e.event_date,e.end_date,e.venue,e.organizer,e.price_label,e.genre,e.lineup,e.mountain,e.ticket_url,e.source_ig,e.slug,e.id].map(csvCell).join(","))});
  return"﻿"+out.join("\r\n")+"\r\n"}
if($("flCsv"))$("flCsv").onclick=function(){
  if(!shown.length)return msg("Tidak ada postingan di daftar untuk diunduh.","err");
  var blob=new Blob([eventsCsv(shown)],{type:"text/csv;charset=utf-8"}),a=document.createElement("a");
  a.href=URL.createObjectURL(blob);a.download="event-"+(($("flCat").value)||"semua")+"-"+tdy()+".csv";document.body.appendChild(a);a.click();
  setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},1500);
  var cut=srows!==null&&stotal!=null&&stotal>shown.length;
  msg(cut?"CSV diunduh: "+shown.length+" dari "+stotal+" hasil (pencarian dibatasi 200). Persempit filter untuk sisanya.":"CSV diunduh: "+shown.length+" event.",cut?"err":"ok")};
/* Pencarian & filter dijalankan di database (admin_search_events): typo kecil tetap ketemu; kota, kategori, tanggal, status ikut disaring server. */
function dbSearch(quiet){
  var q=$("flQ").value.trim(),f={p_q:q||null,p_city:$("flCity").value?+$("flCity").value:null,p_category:$("flCat").value||null,p_from:$("flFrom").value||null,p_to:$("flTo").value||null,p_status:$("flStatus").value||null,p_limit:200};
  fk=$("flCat").value;
  var any=q||f.p_city||f.p_category||f.p_from||f.p_to||f.p_status;
  if(!any){srows=null;stotal=null;draw();return}
  var my=++searchSeq;
  sb.rpc("admin_search_events",f).then(function(r){
    if(my!==searchSeq)return;
    if(r.error){srows=null;draw();if(!quiet)msg(friendlyErr(r.error),"err");return}
    srows=(r.data&&r.data.rows)||[];stotal=r.data&&r.data.total!=null?r.data.total:null;draw();
    if($("flCount")&&!kel)$("flCount").textContent=(r.data&&r.data.total!=null?r.data.total:srows.length)+" hasil";
  });
}
function dbSearchSoon(){clearTimeout(searchT);searchT=setTimeout(dbSearch,280)}
["flStatus","flCity","flCat","flFrom","flTo"].forEach(function(i){$(i).onchange=dbSearch});$("flQ").oninput=dbSearchSoon;
$("bCancel").onclick=function(){go("list")};
$("f_poster_url").oninput=function(){pv(this.value)};
$("f_file").onchange=function(){var f=this.files[0];if(!f)return;if(f.size>2*1024*1024)return msg("Poster maksimal 2 MB.","err");
  msg("Mengunggah poster…");var path=Date.now()+"-"+f.name.replace(/[^a-zA-Z0-9.]+/g,"-");
  sb.storage.from("posters").upload(path,f,{cacheControl:"31536000"}).then(function(r){if(r.error)return msg(friendlyErr(r.error),"err");
    var u=sb.storage.from("posters").getPublicUrl(path).data.publicUrl;$("f_poster_url").value=u;pv(u);msg("Poster terunggah.","ok")})};
var saveAs="draft";
/* Enter di kolom isian tidak boleh menyimpan diam-diam (browser menekan tombol "Simpan draft" yang pertama, sehingga postingan terbit bisa jadi draft). Simpan hanya lewat tombol. */
$("fEv").addEventListener("keydown",function(ev){if(ev.key==="Enter"&&ev.target.tagName==="INPUT")ev.preventDefault()});
/* ===== Pesan valid di form: tampil di dekat form (scroll otomatis), bukan di puncak halaman ===== */
var LBL={title:"Judul",city_id:"Kota",event_date:"Tanggal mulai",end_date:"Tanggal selesai",price_label:"Harga",venue:"Lokasi / venue",genre:"Genre",lineup:"Line-up",rundown:"Rundown",mountain:"Gunung",altitude_mdpl:"Ketinggian",difficulty:"Kesulitan",duration:"Durasi",quota:"Kuota",organizer:"Penyelenggara",contact_wa:"WhatsApp",description:"Deskripsi",poster_url:"Poster",ticket_url:"Link tiket",source_ig:"Sumber IG",sponsor_label:"Label sponsor",featured_until:"Featured sampai",extra_posters:"Poster tambahan"};
function fAlertClear(){var a=$("fAlert");if(a&&a.id==="fAlert"){a.hidden=true;a.innerHTML=""}}
function fAlert(kind,title,lines,actions){var a=$("fAlert");if(!a||a.id!=="fAlert")return msg(title,kind);
  a.className="msg "+(kind||"");a.hidden=false;
  a.innerHTML="<b>"+esc(title)+"</b>"+(lines&&lines.length?'<ul class="fal">'+lines.map(function(l){return"<li>"+esc(l)+"</li>"}).join("")+"</ul>":"")+(actions&&actions.length?'<div class="fact"></div>':"");
  var box=a.querySelector(".fact");(actions||[]).forEach(function(x){var b=document.createElement("button");b.type="button";b.className="btn sm "+(x.pri?"pri":"ghost");b.textContent=x.t;b.onclick=x.fn;box.appendChild(b)});
  scrollTo({top:Math.max(0,a.getBoundingClientRect().top+scrollY-84),behavior:"smooth"});
  if(window.toast)toast(title+" Lihat rincian di atas form.",5000)}
function fBusy(on){[].forEach.call(document.querySelectorAll("#fEv .sticky button"),function(b){b.disabled=!!on})}
function fNorm(v){return v==null||v===""||(Array.isArray(v)&&!v.length)?"":(Array.isArray(v)?JSON.stringify(v):String(v))}
function fNames(a){return a.map(function(k){return LBL[k]||k}).join(", ")}
/* Bandingkan isi form dengan event yang sudah tersimpan: apa yang dilengkapi, diganti, dipertahankan */
function fDiff(old,d){var r={fill:[],chg:[],keep:[]};Object.keys(LBL).forEach(function(k){if(!(k in d))return;var a=fNorm(old[k]),b=fNorm(d[k]);if(a===b)return;if(!b)r.keep.push(k);else if(!a)r.fill.push(k);else r.chg.push(k)});return r}
function fFail(err,as){var raw=String((err&&err.message)||""),code=(err&&(err.code||err.status))||"",title="Gagal menyimpan.",lines=[];
  if(String(code)==="42501"||String(code)==="403"||/row-level security|permission denied|policy|izin/i.test(raw)){
    title=as==="published"?"Gagal menerbitkan: akses ditolak.":"Gagal menyimpan: akses ditolak.";
    lines.push(/izin/i.test(raw)?raw:"Akun ini belum lolos verifikasi admin (passkey aktif) atau belum punya izin events.create / events.publish.");
    lines.push("Muat ulang halaman, verifikasi passkey, lalu simpan lagi. Isian form tidak hilang.")}
  else if(/duplicate|23505/i.test(raw+" "+code)){title="Judul/slug event ini sudah dipakai.";lines.push("Ubah judul, tanggal, atau kota, lalu simpan lagi.")}
  else if(/failed to fetch|network|load failed/i.test(raw)){title="Koneksi terputus, event belum tersimpan.";lines.push("Periksa internet lalu tekan simpan lagi.")}
  else if(/jwt|session|expired/i.test(raw)){title="Sesi berakhir.";lines.push("Masuk kembali, lalu simpan lagi.")}
  else lines.push(raw||friendlyErr(err));
  if(code)lines.push("Kode: "+code);fAlert("err",title,lines)}
/* Jalankan simpan lalu pastikan baris benar-benar berubah (PATCH tanpa baris yang cocok tetap 204 diam-diam) */
function fExec(q,as,verb){fBusy(true);
  q.then(function(r){fBusy(false);if(r.error)return fFail(r.error,as);
    var row=r.data&&r.data[0];
    if(!row)return fAlert("err","Tidak ada data yang berubah di database.",["Permintaan diterima tapi tidak ada baris yang tersimpan. Biasanya karena izin (RLS) atau sesi passkey habis.","Muat ulang, verifikasi passkey, lalu coba lagi."]);
    fAlertClear();
    var okMsg=row.status==="published"?"“"+row.title+"” "+(verb||"tersimpan")+" dan terbit.":"“"+row.title+"” "+(verb||"tersimpan")+" sebagai "+(ST[row.status]||row.status).toLowerCase()+".";
    if(as==="published"&&row.status!=="published")okMsg="“"+row.title+"” tersimpan, tetapi statusnya masih "+(ST[row.status]||row.status)+" (belum terbit).";
    load().then(function(){go("list");done(okMsg)})},function(e){fBusy(false);fFail(e,as)})}
/* Cari duplikat langsung di database (data terbaru), cadangan: daftar yang sudah dimuat */
function fFindDup(d){var ok=function(x){return x.id!==editing&&nkey(x.title)===nkey(d.title)};
  return sb.from("events").select("*,cities(name)").eq("city_id",d.city_id).eq("event_date",d.event_date).then(function(r){
    var list=r.error?rows.filter(function(x){return x.city_id===d.city_id&&x.event_date===d.event_date}):(r.data||[]);return list.filter(ok)[0]||null},function(){return rows.filter(function(x){return x.city_id===d.city_id&&x.event_date===d.event_date&&ok(x)})[0]||null})}
function fDupPanel(dup,d,as,isEdit){var df=fDiff(dup,d),city=(dup.cities&&dup.cities.name)||"",lines=["Tersimpan sebagai "+(ST[dup.status]||dup.status).toLowerCase()+" · "+city+" · "+dup.event_date+"."];
  if(!isEdit){
    if(df.fill.length)lines.push("Akan dilengkapi dari form ini: "+fNames(df.fill)+".");
    if(df.chg.length)lines.push("Akan diganti dengan isi form: "+fNames(df.chg)+".");
    if(df.keep.length)lines.push("Dipertahankan (kosong di form): "+fNames(df.keep)+".");
    if(!df.fill.length&&!df.chg.length)lines.push("Isi form sama dengan yang tersimpan.");
    if(as==="published"&&dup.status!=="published")lines.push("Setelah diperbarui, event langsung terbit.");
    if(as==="draft"&&dup.status==="published")lines.push("Status tetap Terbit (tidak diturunkan jadi draft).")}
  else lines.push("Ubah judul atau tanggal agar tidak sama dengan event itu, atau buka event tersebut.");
  var acts=[];
  if(!isEdit)acts.push({t:as==="published"?"Perbarui & terbitkan":"Perbarui event ini",pri:true,fn:function(){fMerge(dup,d,as)}});
  acts.push({t:"Buka event lama (isian form ini diganti)",fn:function(){fAlertClear();fill(dup)}});acts.push({t:"Tutup",fn:fAlertClear});
  fAlert("err","Event ini sudah ada: “"+dup.title+"”",lines,acts)}
function fMerge(dup,d,as){var p={};Object.keys(d).forEach(function(k){if(k==="slug"||k==="is_featured"||k==="boost_score")return;var v=d[k];if(fNorm(v)===""&&fNorm(dup[k])!=="")return;p[k]=v});
  if(as==="draft"&&dup.status!=="draft")delete p.status;
  fExec(sb.from("events").update(p).eq("id",dup.id).select("id,title,status"),as,"diperbarui")}
$("fEv").onsubmit=function(e){e.preventDefault();var d={};saveAs=(e.submitter&&e.submitter.dataset.save)||(editing?editStatus:"draft");
  KEYS.forEach(function(k){var v=$("f_"+k).value.trim();d[k]=v===""?null:v});d.extra_posters=window.EXP?EXP.get():[];
  d.source_ig=d.source_ig&&d.source_ig.replace(/^@/,"");d.city_id=+d.city_id;d.altitude_mdpl=d.altitude_mdpl?+d.altitude_mdpl:null;d.quota=d.quota?+d.quota:null;
  if(d.contact_wa){var w=d.contact_wa.replace(/\D/g,"");if(w.charAt(0)==="0")w="62"+w.slice(1);if(!/^62\d{8,13}$/.test(w))return fAlert("err","Nomor WhatsApp tidak valid.");d.contact_wa=w}
  if(d.end_date&&d.end_date<d.event_date)return fAlert("err","Tanggal selesai tidak boleh sebelum tanggal mulai.");
  if(d.rundown){var bad=d.rundown.split(/\n/).map(function(x){return x.trim()}).filter(Boolean).findIndex(function(x){var p=x.split("|").map(function(y){return y.trim()});return p.length<3||!p[0]||!/^\d{1,2}[.:]\d{2}(\s*[-–]\s*(\d{1,2}[.:]\d{2}|selesai))?$/i.test(p[1])||!p.slice(2).join("|").trim()});
    if(bad>=0)return fAlert("err","Rundown baris "+(bad+1)+" belum sesuai. Format: Hari | Jam | Acara (contoh: 5 Des | 14:00 | Open gate).");d.rundown=d.rundown.split(/\n/).map(function(x){return x.split("|").map(function(y){return y.trim()}).join(" | ")}).filter(Boolean).join("\n")}

  if(kind==="naikgunung"||kind==="pameran"){d.genre=d.lineup=d.rundown=null}if(kind!=="naikgunung"){d.mountain=d.altitude_mdpl=d.difficulty=d.duration=d.quota=d.contact_wa=null}
  if(saveAs!=="draft"){var miss=[];if(!d.title)miss.push("Judul");if(!d.city_id)miss.push("Kota");if(!d.event_date)miss.push("Tanggal mulai");if(!d.poster_url)miss.push("Poster (unggah atau tempel URL)");if(!d.venue)miss.push(kind==="naikgunung"?"Basecamp / titik kumpul":"Lokasi / venue");if(!d.organizer)miss.push("Penyelenggara (perorangan: tulis \"Perorangan\")");
    if(miss.length)return fAlert("err","Belum bisa terbit: "+miss.length+" isian wajib masih kosong.",miss,[{t:"Simpan sebagai draft",pri:true,fn:function(){$("fEv").querySelector('[data-save="draft"]').click()}},{t:"Tutup",fn:fAlertClear}])};
  d.category=kind;d.status=saveAs;
  if($("f_is_featured")&&$("f_is_featured")!==document.documentElement){d.is_featured=!!$("f_is_featured").checked;d.boost_score=Math.max(0,Math.min(100,parseInt(($("f_boost_score")||{}).value,10)||0))}
  fAlertClear();fBusy(true);
  fFindDup(d).then(function(dup){
    if(dup){fBusy(false);return fDupPanel(dup,d,saveAs,!!editing)}
    if(editing)return fExec(sb.from("events").update(d).eq("id",editing).select("id,title,status"),saveAs,"diperbarui");
    d.slug=slug(d.title+" "+(($("f_city_id").selectedOptions[0]||{}).text||""),d.event_date);
    fExec(sb.from("events").insert(d).select("id,title,status"),saveAs,"tersimpan")})};
(window.IB_ADMIN_P||getMe().then(function(m){return{m:m,a:m&&m.profile.role==="admin"?{active:true,owner:true,perms:[]}:null}})).then(function(x){
  var m=x.m,a=x.a;
  if(!m||!a){$("lock").hidden=false;$("lockT").textContent=m?(x.why==="kedaluwarsa"?"Akses admin akun ini sudah berakhir.":x.why==="nonaktif"?"Akses admin akun ini dinonaktifkan.":"Akun ini bukan admin."):"Silakan masuk dahulu.";if($("lgOut"))$("lgOut").hidden=!m;try{var d=$("lockD");if(!d){d=document.createElement("p");d.id="lockD";d.className="meta";d.style.cssText="margin-top:8px;word-break:break-word";$("lockT").parentNode.insertBefore(d,$("lockT").nextSibling)}
    d.textContent=m?("Akun: "+(m.user.email||"-")+(x.dbErr?" · Database: "+x.dbErr+" (fungsi my_admin belum ada atau tidak punya izin; jalankan schema_rbac.sql di Supabase)":x.empty?" · Database: akun ini belum terdaftar sebagai admin.":"")):""}catch(e){}
  return}
  $("panel").hidden=false;$("bnav").hidden=false;if(window.IB_MountainBind)IB_MountainBind($("f_mountain"),$("f_altitude_mdpl"));$("who").textContent="";/* nama pengguna sengaja tidak ditampilkan di header */setKind("konser");
  loadCities($("f_city_id"),true);loadCities($("flCity"),true).then(function(){$("flCity").options[0].text="Semua kota"});
  if(a.owner||!window.RBAC||RBAC.can(a,"events.view")){if(window.ADM_MOTION)ADM_MOTION.loading();load()}else{rows=[];draw()}
  /* Mulai dari tampilan pertama yang boleh dibuka (Beranda selalu boleh) */
  if(window.RBAC&&window.IB_ADMIN&&!RBAC.canView(window.IB_ADMIN,view))go("dash");
});
})();
