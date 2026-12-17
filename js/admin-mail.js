/* Menu Email (khusus Pemilik): kirim sebagai info@ dan atur penerusan. Lewat Worker gwm-mail. */
(function(){
var view=document.getElementById("v_email"),body=document.getElementById("mailBody");
if(!view||!body||!window.sb)return;
var API="https://gwm-mail.calvfinka.workers.dev";
function ask(t,x){return window.admAsk?window.admAsk({title:t,text:x,ok:"Lanjut"}).then(function(v){return v!==null&&v!==false}):Promise.resolve(false)}
body.innerHTML='<div class="seg"><button class="on" type="button" data-t="kirim">Kirim</button><button type="button" data-t="riwayat">Riwayat</button></div><div data-p="riwayat" hidden><div class="ml-filter"><input type="search" data-f="q" placeholder="Cari penerima atau subjek…"></div><div data-log></div></div><div data-p="kirim"><div class="card"><h3>Kirim email</h3><p class="meta">Pengirim: info@gowithdme.com. Satu penerima per kiriman.</p>'+
 '<div class="ml-tpl"><p class="ml-step"><b>1. Pilih templat</b> <span class="meta">(atau langsung tulis sendiri di bawah)</span></p><div class="ml-tps" data-tps role="radiogroup" aria-label="Templat email"></div>'+
 '<div data-step2 hidden><p class="ml-step"><b>2. Pilih event</b></p><div class="ml-evpick" data-evpick hidden></div>'+
 '<div data-evfind><input type="search" data-f="evq" placeholder="Cari event, kota, penyelenggara…" autocomplete="off" style="width:100%"><div class="ml-evres" data-evres></div><p class="meta" data-m="evcount" role="status"></p></div></div>'+
 '<p class="meta" data-m="tpl" role="status"></p></div>'+
 '<p><label>Kepada<br><input type="email" data-f="to" style="width:100%"></label></p>'+
 '<p><label>Subjek<br><input type="text" data-f="subject" maxlength="150" style="width:100%"></label></p>'+
 '<p><label>Pesan<br><textarea data-f="text" rows="8" maxlength="5000" style="width:100%"></textarea></label></p>'+
 '<p><button class="btn pri sm" type="button" data-a="kirim">Kirim</button></p><p class="meta" data-m="send" role="status"></p></div>'+
 '<div class="card"><h3>Penerusan email masuk</h3><p class="meta">Alamat tujuan harus sudah Verified di Cloudflare.</p><div data-list></div>'+
 '<p><label>Alamat<br><input type="email" data-f="from" placeholder="nama@gowithdme.com" style="width:100%"></label></p>'+
 '<p><label>Teruskan ke<br><input type="email" data-f="dest" style="width:100%"></label></p>'+
 '<p><button class="btn ghost sm" type="button" data-a="tambah">Tambah</button></p><p class="meta" data-m="rule" role="status"></p></div></div>';
function el(f){return body.querySelector('[data-f="'+f+'"]')}
function say(k,t){body.querySelector('[data-m="'+k+'"]').textContent=t}
function call(d){
  return window.sb.auth.getSession().then(function(r){
    var s=r.data&&r.data.session;if(!s)throw new Error("Sesi habis, masuk ulang.");
    return fetch(API,{method:"POST",headers:{authorization:"Bearer "+s.access_token,"content-type":"application/json"},body:JSON.stringify(d)})
  }).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||r.status);return j})})
}
var rules=[];
/* templat penyelenggara (js/mail-templates.js): isi Subjek + Pesan, tetap bisa diedit sebelum kirim.
   Alur: 1) ketuk templat  2) cari event (terdekat dulu)  -> surat terisi otomatis. Event diambil sekali, dicari di perangkat. */
var T=window.IBMailTpl,evs=[],evLoaded=false,selTpl="",selEv=null,lastFill=null,SHOW=10,shown=SHOW,TKEY="gwm_mail_tpl";
var DESK={izin:"Minta izin menayangkan event di GoWithDME",liput:"Minta izin meliput dan mendokumentasikan event",partner:"Tawarkan kerja sama media partner"};
function norm(t){t=String(t==null?"":t).toLowerCase();try{t=t.normalize("NFD").replace(/[\u0300-\u036f]/g,"")}catch(e){}return t}
function hariIni(){try{return new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Jakarta"})}catch(e){return new Date().toISOString().slice(0,10)}}
function d10(x){return String(x||"").slice(0,10)}
function lewat(e,td){var f=d10(e.end_date)||d10(e.event_date);return !!f&&f<td}
/* urutan: yang sedang/akan berlangsung dulu (paling dekat di atas), lalu yang sudah lewat (paling baru di atas) */
function urut(a,b,td){var la=lewat(a,td),lb=lewat(b,td);if(la!==lb)return la?1:-1;var x=d10(a.event_date),y=d10(b.event_date);return la?(x<y?1:x>y?-1:0):(x<y?-1:x>y?1:0)}
function el2(sel){return body.querySelector(sel)}
function mk(tag,cls,txt){var n=document.createElement(tag);if(cls)n.className=cls;if(txt!=null)n.textContent=txt;return n}
function tglE(e){return T&&T.tgl?T.tgl(e.event_date,e.end_date):d10(e.event_date)}
function infoE(e,td){return [tglE(e),e.cities&&e.cities.name,e.organizer,lewat(e,td)?"sudah lewat":"",e.status&&e.status!=="published"?"belum tayang":""].filter(Boolean).join(" · ")}
function renderTpl(){
  var box=el2("[data-tps]");box.textContent="";
  if(!T){say("tpl","Templat belum termuat, muat ulang halaman.");return}
  T.list.forEach(function(t){
    var b=mk("button","ml-tp"+(t.id===selTpl?" on":""));b.type="button";b.dataset.tp=t.id;b.setAttribute("role","radio");b.setAttribute("aria-checked",t.id===selTpl?"true":"false");
    b.appendChild(mk("b","",t.label));b.appendChild(mk("span","meta",DESK[t.id]||""));box.appendChild(b)});
  el2("[data-step2]").hidden=!selTpl;
}
function renderPick(){
  var box=el2("[data-evpick]"),find=el2("[data-evfind]");box.textContent="";
  if(!selEv){box.hidden=true;find.hidden=false;return}
  var td=hariIni(),d=mk("div"),igh=T&&T.ig?T.ig(selEv):"";
  d.appendChild(mk("b","",selEv.title));d.appendChild(mk("span","meta",infoE(selEv,td)));
  var ln=[];
  if(igh){var a=mk("a","",igh);a.href="https://www.instagram.com/"+igh.slice(1)+"/";a.target="_blank";a.rel="noopener noreferrer";ln.push(a)}
  if(/^https?:\/\//i.test(selEv.ticket_url||"")){var u=mk("a","","Tiket/info");u.href=selEv.ticket_url;u.target="_blank";u.rel="noopener noreferrer";ln.push(u)}
  if(ln.length){var p=mk("span","meta","");ln.forEach(function(a,i){if(i)p.appendChild(document.createTextNode(" · "));p.appendChild(a)});d.appendChild(p)}
  var g=mk("button","btn ghost sm","Ganti");g.type="button";g.dataset.ep="ganti";
  box.appendChild(d);box.appendChild(g);box.hidden=false;find.hidden=true;
}
function renderEv(){
  var box=el2("[data-evres]"),q=norm(el("evq").value).trim(),toks=q?q.split(/\s+/):[],td=hariIni();
  if(!evs.length){box.textContent="";return}
  var L=evs.filter(function(e){return toks.every(function(t){return e._h.indexOf(t)>=0})});
  L.sort(function(a,b){
    if(q){var ta=norm(a.title).indexOf(q)===0?0:1,tb=norm(b.title).indexOf(q)===0?0:1;if(ta!==tb)return ta-tb}
    return urut(a,b,td)});
  box.textContent="";
  L.slice(0,shown).forEach(function(e){
    var b=mk("button","ml-ev");b.type="button";b.dataset.ei=evs.indexOf(e);
    b.appendChild(mk("b","",e.title));b.appendChild(mk("span","meta",infoE(e,td)));box.appendChild(b)});
  if(L.length>shown){var m=mk("button","btn ghost sm","Tampilkan lebih banyak");m.type="button";m.dataset.ep="lagi";box.appendChild(m)}
  say("evcount",L.length?("Menampilkan "+Math.min(shown,L.length)+" dari "+L.length+" event"+(q?"":" · yang terdekat di atas")+". Tidak ketemu? Ketik nama lain."):"Tidak ada event yang cocok. Coba kata lain, misalnya kota atau penyelenggara.");
}
function loadEvents(){
  if(evLoaded)return;evLoaded=true;say("evcount","Memuat event…");
  window.sb.from("events").select("id,title,category,venue,mountain,event_date,end_date,organizer,source_ig,ticket_url,status,cities(name)").order("event_date",{ascending:false}).limit(1000).then(function(r){
    if(r.error){evLoaded=false;say("evcount","Gagal memuat event: "+r.error.message);return}
    evs=(r.data||[]).map(function(e){e._h=norm([e.title,e.organizer,e.cities&&e.cities.name,e.venue,e.mountain,e.event_date].join(" "));return e});
    if(!evs.length)say("evcount","Belum ada event.");else renderEv();
  },function(){evLoaded=false;say("evcount","Tidak bisa terhubung. Coba lagi.")});
}
function fill(){
  if(!T||!selTpl||!selEv)return;
  var m=T.build(selTpl,selEv);if(!m)return;
  var s0=el("subject").value,t0=el("text").value,kotor=(s0||t0)&&(!lastFill||s0!==lastFill.subject||t0!==lastFill.text);
  var go=function(){el("subject").value=m.subject;el("text").value=m.text;lastFill=m;say("tpl","Terisi: "+(DESK[selTpl]||selTpl)+" · "+selEv.title+". Cek dulu, lalu isi alamat penerima di kolom Kepada.")};
  if(kotor)ask("Ganti isi pesan?","Subjek dan pesan yang sudah kamu tulis akan diganti dengan templat.").then(function(ok){if(ok)go();else say("tpl","Isi pesan dibiarkan seperti semula.")});else go();
}
function pilihTpl(id){
  selTpl=(selTpl===id)?"":id;try{if(selTpl)localStorage.setItem(TKEY,selTpl);else localStorage.removeItem(TKEY)}catch(e){}
  renderTpl();
  if(!selTpl){say("tpl","");return}
  if(!selEv){say("tpl","Sekarang pilih event, surat terisi otomatis.");loadEvents();setTimeout(function(){try{el("evq").focus()}catch(e){}},0)}else fill();
}
function pilihEv(i){selEv=evs[i]||null;renderPick();fill()}
try{var last=localStorage.getItem(TKEY);if(T&&last&&T.list.some(function(t){return t.id===last}))selTpl=last}catch(e){}
renderTpl();renderPick();
if(selTpl){say("tpl","Templat terakhir dipakai dipilih lagi. Pilih event untuk mengisi surat.")}
var evt;el("evq").addEventListener("input",function(){clearTimeout(evt);evt=setTimeout(function(){shown=SHOW;renderEv()},120)});
el("evq").addEventListener("keydown",function(ev){if(ev.key==="Enter"){ev.preventDefault();var f=el2("[data-evres] .ml-ev");if(f)pilihEv(+f.dataset.ei)}});
body.addEventListener("click",function(ev){
  var t=ev.target.closest("button[data-tp]");if(t)return pilihTpl(t.dataset.tp);
  var e=ev.target.closest("button[data-ei]");if(e)return pilihEv(+e.dataset.ei);
  var g=ev.target.closest("button[data-ep]");if(!g)return;
  if(g.dataset.ep==="ganti"){selEv=null;renderPick();try{el("evq").focus()}catch(x){}}
  else if(g.dataset.ep==="lagi"){shown+=SHOW;renderEv()}
});
function load(){
  if(!el("dest").value)window.sb.rpc("email_notif_get").then(function(r){if(r.data&&!el("dest").value)el("dest").value=r.data.email||""},function(){});
  var box=body.querySelector("[data-list]");box.textContent="Memuat…";
  call({aksi:"daftar"}).then(function(j){
    rules=j.rules;box.textContent=rules.length?"":"Belum ada aturan.";
    rules.forEach(function(x,i){
      var p=document.createElement("p");p.textContent=x.from+" → "+x.to+(x.enabled?" ":" (mati) ");
      [["ubah",x.enabled?"Matikan":"Nyalakan"],["hapus","Hapus"]].forEach(function(a){
        var b=document.createElement("button");b.type="button";b.className="btn ghost sm";b.dataset.a=a[0];b.dataset.i=i;b.textContent=a[1];p.appendChild(b);p.appendChild(document.createTextNode(" "))});
      box.appendChild(p)});
  }).catch(function(e){box.textContent="Gagal memuat: "+e.message});
}
function logs(){
  var box=body.querySelector("[data-log]");box.textContent="Memuat…";
  window.sb.rpc("email_log_list",{p_limit:50,p_q:el("q").value.trim()||null}).then(function(r){
    if(r.error)throw r.error;var L=r.data||[];box.textContent=L.length?"":"Belum ada riwayat.";
    L.forEach(function(x){
      var d=document.createElement("div");d.className="card";
      [x.subject||"(tanpa subjek)",x.to_email,new Date(x.at).toLocaleString("id-ID")+" · "+x.kind+" · "+x.status,x.error||""].forEach(function(t,i){
        if(!t)return;var p=document.createElement(i?"p":"b");if(i)p.className="meta";p.textContent=t;d.appendChild(p)});
      if(x.can_resend){var b=document.createElement("button");b.type="button";b.className="btn ghost sm";b.dataset.log=x.id;b.textContent="Pakai lagi";d.appendChild(b)}
      box.appendChild(d)});
  }).catch(function(e){box.textContent="Gagal memuat: "+(e.message||e)+" (pastikan supabase/email_log.sql sudah dijalankan)"});
}
function tab(t){
  [].forEach.call(body.querySelectorAll("[data-t]"),function(b){b.classList.toggle("on",b.dataset.t===t)});
  [].forEach.call(body.querySelectorAll("[data-p]"),function(p){p.hidden=p.dataset.p!==t});
  if(t==="riwayat")logs();
}
var timer;el("q").addEventListener("input",function(){clearTimeout(timer);timer=setTimeout(logs,300)});
body.addEventListener("click",function(ev){
  var t=ev.target.closest("button[data-t]");if(t)return tab(t.dataset.t);
  var l=ev.target.closest("button[data-log]");
  if(l)return window.sb.rpc("email_log_get",{p_id:l.dataset.log}).then(function(r){
    var m=r.data;if(!m)return;el("to").value=m.to_email;el("subject").value=m.subject||"";el("text").value=m.body||"";tab("kirim");say("send","Terisi dari riwayat. Cek lalu tekan Kirim.")});
  var b=ev.target.closest("button[data-a]");if(!b)return;
  var a=b.dataset.a,x=rules[b.dataset.i],k=a==="kirim"?"send":"rule",d={aksi:a};
  if(a==="kirim"){d.to=el("to").value;d.subject=el("subject").value;d.text=el("text").value}
  else if(a==="tambah"){d.from=el("from").value;d.to=el("dest").value}
  else{d.id=x.id;d.enabled=!x.enabled}
  var q=a==="kirim"?ask("Kirim email?","Dikirim ke "+d.to):a==="hapus"?ask("Hapus aturan?",x.from):Promise.resolve(true);
  q.then(function(ok){if(!ok)return;
  b.disabled=true;say(k,"Memproses…");
  (a==="kirim"?window.IBMail.send({kind:"manual",to:d.to,subject:d.subject,text:d.text,ref:(selTpl&&selEv?selEv.id:null)}):call(d)).then(function(){
    if(a==="kirim"){el("subject").value="";el("text").value="";lastFill=null;selEv=null;renderPick();say(k,"Diserahkan ke Brevo untuk dikirim. Pilih event berikutnya bila mau kirim lagi.")}
    else{say(k,"Tersimpan.");if(a==="tambah")el("from").value="";load()}
  }).catch(function(e){say(k,"Gagal: "+e.message)}).then(function(){b.disabled=false});
  });
});
new MutationObserver(function(){if(!view.hidden){load();loadEvents()}}).observe(view,{attributes:true,attributeFilter:["hidden"]});
})();
