/* Menu Email (khusus Pemilik): Kirim sebagai info@, Riwayat (email_log), Penerusan email masuk.
   Kirim lewat js/mail-client.js (window.IBMail); aturan penerusan lewat Worker gwm-mail. */
(function(){
var view=document.getElementById("v_email"),body=document.getElementById("mailBody");
if(!view||!body||!window.sb)return;
var API=(window.IBMail&&window.IBMail.API)||"https://gwm-mail.calvfinka.workers.dev";
var BATAS=300; /* batas harian paket gratis Brevo; ubah bila paket berbeda */
var KIND={manual:"Manual",resi:"Tanda terima",undangan:"Undangan",notif:"Notifikasi",tes:"Tes"};
var STAT={diserahkan:["Diserahkan","badge"],terkirim:["Terkirim","badge ok"],gagal:["Gagal","badge ml-bad"],bounce:["Ditolak penerima","badge ml-bad"]};
function E(s){return window.esc?window.esc(s):String(s==null?"":s).replace(/[&<>"']/g,function(c){return"&#"+c.charCodeAt(0)+";"})}
function ask(o){return window.admAsk(o)}
function opts(m,all){return'<option value="">'+all+'</option>'+Object.keys(m).map(function(k){return'<option value="'+k+'">'+(Array.isArray(m[k])?m[k][0]:m[k])+'</option>'}).join("")}
body.innerHTML='<div class="seg" data-tabs><button class="on tab" type="button" data-t="kirim">Kirim</button><button class="tab" type="button" data-t="riwayat">Riwayat</button><button class="tab" type="button" data-t="rute">Penerusan</button></div>'+
 '<div class="card" data-p="kirim"><h3>Kirim email</h3><p class="meta">Pengirim: info@gowithdme.com. Satu penerima per kiriman, teks biasa. Tercatat di Riwayat.</p>'+
 '<div class="ml-tpl"><p><label>Templat<br><select data-tpl style="width:100%"><option value="">Tanpa templat (tulis sendiri)</option>'+
 ((window.IBMailTpl&&window.IBMailTpl.list)||[]).map(function(t){return'<option value="'+t.id+'">'+E(t.label)+'</option>'}).join("")+'</select></label></p>'+
 '<div data-evbox hidden><p><label>Event<br><input type="search" data-evq placeholder="Cari nama event, penyelenggara, atau tempat" style="width:100%"></label></p>'+
 '<div data-evres class="ml-evres"></div><div data-evsel></div></div></div>'+
 '<p><label>Kepada<br><input type="email" data-f="to" autocomplete="off" style="width:100%"></label></p>'+
 '<p><label>Subjek <small class="meta" data-c="subject"></small><br><input type="text" data-f="subject" maxlength="150" style="width:100%"></label></p>'+
 '<p><label>Pesan <small class="meta" data-c="text"></small><br><textarea data-f="text" rows="8" maxlength="5000" style="width:100%"></textarea></label></p>'+
 '<p><button class="btn pri sm" type="button" data-a="kirim">Kirim</button></p><p class="meta" data-m="send" role="status"></p></div>'+
 '<div data-p="riwayat" hidden><div class="card"><p class="meta" data-stats>Memuat ringkasan…</p>'+
 '<div class="ml-filter"><input type="search" data-q placeholder="Cari penerima atau subjek"><select data-k>'+opts(KIND,"Semua jenis")+'</select><select data-s>'+opts(STAT,"Semua status")+'</select></div>'+
 '<p class="meta">"Diserahkan" berarti Brevo menerima permintaan kirim; belum tentu sudah masuk kotak penerima. Riwayat disimpan 90 hari. Isi tanda terima dan undangan tidak disimpan.</p></div>'+
 '<div data-log></div><p class="row"><button class="btn ghost sm" type="button" data-a="more" hidden>Muat lagi</button></p></div>'+
 '<div class="card" data-p="rute" hidden><h3>Penerusan email masuk</h3><p class="meta">Alamat tujuan harus sudah Verified di Cloudflare.</p><div data-list></div>'+
 '<p><label>Alamat<br><input type="email" data-f="from" placeholder="nama@gowithdme.com" style="width:100%"></label></p>'+
 '<p><label>Teruskan ke<br><input type="email" data-f="dest" style="width:100%"></label></p>'+
 '<p><button class="btn ghost sm" type="button" data-a="tambah">Tambah</button></p><p class="meta" data-m="rule" role="status"></p></div>';
function q(s){return body.querySelector(s)}
function el(f){return q('[data-f="'+f+'"]')}
function say(k,t){q('[data-m="'+k+'"]').textContent=t}
function rpc(fn,a){return Promise.resolve(window.sb.rpc(fn,a||{})).then(function(r){if(r.error)throw r.error;return r.data})}
function emsg(e){return window.friendlyErr?window.friendlyErr(e):(e&&e.message)||String(e)}
function dt(s){try{return new Date(s).toLocaleString("id-ID",{timeZone:"Asia/Jakarta",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}catch(_){return s}}
/* --- tab --- */
var tab="kirim",loaded={};
function show(t){tab=t;[].forEach.call(body.querySelectorAll("[data-tabs] button"),function(b){b.classList.toggle("on",b.dataset.t===t)});
  [].forEach.call(body.querySelectorAll("[data-p]"),function(p){p.hidden=p.dataset.p!==t});
  if(t==="riwayat")reload();if(t==="rute"&&!loaded.rute){loaded.rute=1;load();fillDest()}}
q("[data-tabs]").addEventListener("click",function(ev){var b=ev.target.closest("button[data-t]");if(b)show(b.dataset.t)});
/* --- kirim --- */
function count(f,max){var c=q('[data-c="'+f+'"]');if(c)c.textContent=el(f).value.length+"/"+max}
el("subject").addEventListener("input",function(){count("subject",150)});el("text").addEventListener("input",function(){count("text",5000)});
var sending=false;
function kirim(b){
  if(sending)return;
  var d={kind:"manual",to:el("to").value.trim(),subject:el("subject").value.trim(),text:el("text").value.trim(),ref:ev?"event:"+ev.id:null};
  var bad=window.IBMail?window.IBMail.check(d):"Modul kirim belum dimuat. Muat ulang halaman.";if(bad)return say("send",bad);
  ask({title:"Kirim email?",text:"Ke "+d.to+" · "+d.subject,ok:"Kirim"}).then(function(ok){if(ok===null||ok===false)return;
    sending=true;b.disabled=true;say("send","Mengirim…");
    window.IBMail.send(d).then(function(r){el("subject").value="";el("text").value="";if(d.ref)el("to").value="";resetTpl();count("subject",150);count("text",5000);
      say("send","Diserahkan ke Brevo untuk dikirim ke "+d.to+"."+(r.logged?" Tercatat di Riwayat.":" (Catatan riwayat gagal disimpan.)"))})
    .catch(function(e){say("send","Gagal: "+e.message+". Isi pesan tetap di formulir, coba lagi.")})
    .then(function(){sending=false;b.disabled=false;loaded.stats=0})})}
/* --- templat ke penyelenggara --- */
var ev=null,evRows=[],evSeq=0,evT,filled="";
var EVCOLS="id,title,category,venue,event_date,end_date,organizer,source_ig,ticket_url,contact_wa,mountain,status,cities(name)";
function tglEv(e){return window.IBMailTpl?window.IBMailTpl.tgl(e.event_date,e.end_date):e.event_date}
function today(){var d=new Date(Date.now()+7*3600e3);return d.toISOString().slice(0,10)}
function evSearch(){
  var my=++evSeq,t=q("[data-evq]").value.replace(/[,()*%\\]/g," ").trim(),box=q("[data-evres]");box.innerHTML='<p class="meta">Mencari…</p>';
  var r=window.sb.from("events").select(EVCOLS);
  r=t?r.or("title.ilike.%"+t+"%,organizer.ilike.%"+t+"%,venue.ilike.%"+t+"%").order("event_date",{ascending:false}).limit(10)
     :r.gte("event_date",today()).order("event_date",{ascending:true}).limit(8);
  Promise.resolve(r).then(function(x){if(my!==evSeq)return;if(x.error)throw x.error;evRows=x.data||[];
    box.innerHTML=(t?"":'<p class="meta">Event terdekat:</p>')+(evRows.length?evRows.map(function(e,i){
      return'<button type="button" class="ml-ev" data-a="pickev" data-i="'+i+'"><b>'+E(e.title)+'</b><span class="meta">'+E([tglEv(e),e.cities&&e.cities.name,e.organizer].filter(Boolean).join(" · "))+(e.status!=="published"?" · draf":"")+'</span></button>'}).join(""):'<p class="meta">Tidak ada event yang cocok.</p>')},
    function(e){if(my===evSeq)box.innerHTML='<p class="meta ml-err">Gagal mencari: '+E(emsg(e))+'</p>'})}
function contactHint(e){var L=[],h=window.IBMailTpl?window.IBMailTpl.ig(e):"";
  if(h)L.push('<a href="https://instagram.com/'+encodeURIComponent(h.slice(1))+'" target="_blank" rel="noopener">IG '+E(h)+'</a>');
  if(e.ticket_url&&/^https?:\/\//i.test(e.ticket_url))L.push('<a href="'+E(e.ticket_url)+'" target="_blank" rel="noopener">situs tiket/info</a>');
  if(e.contact_wa)L.push("WA "+E(e.contact_wa));
  return L.length?"Email penyelenggara belum ada di data. Cek di: "+L.join(" · "):"Email penyelenggara belum ada di data; isi manual."}
function fill(){
  var id=q("[data-tpl]").value;if(!id||!ev||!window.IBMailTpl)return;
  var go=function(){var m=window.IBMailTpl.build(id,ev);el("subject").value=m.subject;el("text").value=m.text;filled=m.text;count("subject",150);count("text",5000);
    say("send","Templat terisi. Isi alamat email penyelenggara, periksa, lalu Kirim.");if(!el("to").value)el("to").focus()};
  var cur=el("text").value.trim();
  if(cur&&cur!==filled.trim())ask({title:"Ganti isi pesan?",text:"Pesan yang sudah diketik akan diganti dengan templat.",ok:"Ganti"}).then(function(ok){if(ok!==null&&ok!==false)go()});else go()}
function pick(e){ev=e;q("[data-evres]").innerHTML="";q("[data-evq]").value="";
  q("[data-evsel]").innerHTML='<div class="ml-evpick"><div><b>'+E(e.title)+'</b><div class="meta">'+E([tglEv(e),window.IBMailTpl?window.IBMailTpl.lokasi(e):"",e.organizer].filter(Boolean).join(" · "))+'</div>'+
    '<div class="meta">'+contactHint(e)+'</div></div><button type="button" class="btn ghost sm" data-a="unpick">Ganti</button></div>';fill()}
function resetTpl(){ev=null;filled="";q("[data-tpl]").value="";q("[data-evbox]").hidden=true;q("[data-evsel]").innerHTML="";q("[data-evres]").innerHTML=""}
q("[data-tpl]").addEventListener("change",function(){var on=!!this.value;q("[data-evbox]").hidden=!on;if(!on)return resetTpl();if(ev)fill();else evSearch()});
q("[data-evq]").addEventListener("input",function(){clearTimeout(evT);evT=setTimeout(evSearch,350)});
/* --- riwayat --- */
var rows=[],more=false,seq=0,tq;
function filters(){return{p_kind:q("[data-k]").value||null,p_status:q("[data-s]").value||null,p_q:q("[data-q]").value.trim()||null}}
var INFO={diserahkan:"Brevo menerima permintaan kirim. Belum ada kabar sampai atau tidak.",terkirim:"Brevo melaporkan email sudah masuk ke server penerima.",
  gagal:"Email tidak diterima Brevo, jadi tidak dikirim.",bounce:"Server penerima menolak email ini."};
function dtl(s){try{return new Date(s).toLocaleString("id-ID",{timeZone:"Asia/Jakarta",weekday:"long",day:"numeric",month:"long",year:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit"})+" WIB"}catch(_){return s}}
function kv(k,v){return v?'<div class="ml-kv"><span>'+k+'</span><b>'+E(v)+'</b></div>':""}
function row(x){var s=STAT[x.status]||[x.status,"badge"];
  var meta=[x.to_email,KIND[x.kind]||x.kind,dt(x.at)].join(" · ");
  return'<details class="it ml-row" data-id="'+E(x.id)+'"><summary><div class="ib"><b>'+E(x.subject||"(tanpa subjek)")+'</b> <span class="'+s[1]+'">'+s[0]+'</span><div class="meta">'+E(meta)+'</div>'+
    (x.error?'<div class="meta ml-err">'+E(x.error)+'</div>':"")+'</div></summary><div class="ml-det" data-det></div></details>'}
function detail(x){
  var h='<p class="meta">'+E(INFO[x.status]||"")+'</p>'+kv("Waktu",dtl(x.at))+kv("Jenis",KIND[x.kind]||x.kind)+kv("Penerima",x.to_email)+kv("Subjek",x.subject)+
    kv("Dikirim oleh",x.sent_by_name||(x.kind==="notif"?"Sistem (otomatis)":"-"))+kv("Galat",x.error)+
    kv(x.kind==="resi"?"No. transaksi":x.kind==="undangan"?"ID undangan":"Referensi",x.ref)+
    kv("ID Brevo",x.provider_id||(x.kind==="notif"?"":"belum tercatat (Worker versi lama)"))+
    '<div data-isi><p class="meta">'+(x.kind==="manual"?"Memuat isi pesan…":x.kind==="notif"?"Isi notifikasi otomatis tidak dicatat.":"Isi tidak disimpan karena memuat "+(x.kind==="resi"?"kunci lisensi":"tautan kata sandi")+".")+'</p></div>';
  var b='<button class="btn ghost sm" type="button" data-a="copy" data-v="'+E(x.to_email)+'">Salin alamat</button>';
  if(x.kind==="manual")b+='<button class="btn ghost sm" type="button" data-a="draft" data-id="'+E(x.id)+'">Pakai sebagai draf</button>';
  if(x.status==="gagal"&&x.can_resend)b+='<button class="btn pri sm" type="button" data-a="resend" data-id="'+E(x.id)+'">Kirim ulang</button>';
  if(x.status==="gagal"&&x.kind==="resi")h+='<p class="meta">Kirim ulang lewat menu Transaksi › Kirim ulang tanda terima.</p>';
  if(x.status==="gagal"&&x.kind==="undangan")h+='<p class="meta">Kirim ulang lewat Admin &amp; Akses › Undangan.</p>';
  return h+'<div class="row ml-act">'+b+'</div>'}
var bodies={};
function getBody(id){return bodies[id]?Promise.resolve(bodies[id]):rpc("email_log_get",{p_id:id}).then(function(x){bodies[id]=x;return x})}
body.addEventListener("toggle",function(ev){
  var d=ev.target;if(!d.classList||!d.classList.contains("ml-row")||!d.open)return;
  var box=d.querySelector("[data-det]");if(box.dataset.done)return;box.dataset.done=1;
  var x=rows.filter(function(r){return r.id===d.dataset.id})[0];if(!x)return;
  box.innerHTML=detail(x);if(x.kind!=="manual")return;
  getBody(x.id).then(function(g){box.querySelector("[data-isi]").innerHTML=g&&g.body?'<div class="ml-kv"><span>Isi pesan</span></div><pre class="ml-body">'+E(g.body)+'</pre>':'<p class="meta">Isi pesan tidak tersimpan.</p>'},
    function(e){box.querySelector("[data-isi]").innerHTML='<p class="meta ml-err">Isi gagal dimuat: '+E(emsg(e))+'</p>'})},true);
function draft(id){getBody(id).then(function(x){if(!x)return;el("to").value=x.to_email||"";el("subject").value=x.subject||"";el("text").value=x.body||"";
  count("subject",150);count("text",5000);show("kirim");say("send","Draf dimuat dari Riwayat. Periksa lalu tekan Kirim.");el("to").focus()},function(e){(window.toast||alert)(emsg(e))})}
function copy(v){var done=function(){(window.toast||alert)("Alamat disalin.")};
  if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(v).then(done,function(){prompt("Salin alamat:",v)});else prompt("Salin alamat:",v)}
function draw(){var box=q("[data-log]");box.innerHTML=rows.length?rows.map(row).join(""):'<p class="meta card">Belum ada catatan yang cocok.</p>';q('[data-a="more"]').hidden=!more}
function page(reset){
  var my=++seq,a=filters();a.p_limit=30;
  if(!reset&&rows.length){var l=rows[rows.length-1];a.p_before=l.at;a.p_before_id=l.id}
  if(reset){rows=[];q("[data-log]").innerHTML='<p class="meta">Memuat…</p>'}
  return rpc("email_log_list",a).then(function(d){if(my!==seq)return;d=d||[];rows=rows.concat(d);more=d.length===30;draw()},
    function(e){if(my!==seq)return;q("[data-log]").innerHTML='<p class="meta card">Gagal memuat riwayat: '+E(emsg(e))+'</p>'})}
function stats(){rpc("email_log_stats").then(function(s){
  q("[data-stats]").textContent="Hari ini: "+s.hari_ini+" email (batas paket gratis Brevo "+BATAS+"/hari) · notifikasi otomatis: "+s.notif_hari_ini+" · gagal 7 hari: "+s.gagal_7h+" · 30 hari: "+s.total_30h},
  function(e){q("[data-stats]").textContent="Ringkasan tidak termuat: "+emsg(e)})}
function reload(){stats();page(true)}
q("[data-q]").addEventListener("input",function(){clearTimeout(tq);tq=setTimeout(function(){page(true)},350)});
q("[data-k]").addEventListener("change",function(){page(true)});q("[data-s]").addEventListener("change",function(){page(true)});
function resend(b){
  rpc("email_log_get",{p_id:b.dataset.id}).then(function(x){
    if(!x||!x.body)throw new Error("Isi pesan tidak tersimpan, tidak bisa dikirim ulang.");
    return ask({title:"Kirim ulang?",text:"Ke "+x.to_email+" · "+x.subject,ok:"Kirim ulang"}).then(function(ok){if(ok===null||ok===false)return;
      b.disabled=true;b.textContent="Mengirim…";
      return window.IBMail.send({kind:"manual",to:x.to_email,subject:x.subject,text:x.body}).then(function(){(window.toast||alert)("Diserahkan ke Brevo untuk "+x.to_email+".")})
        .catch(function(e){(window.toast||alert)("Gagal lagi: "+e.message)}).then(reload)})
  }).catch(function(e){(window.toast||alert)(emsg(e))})}
/* --- penerusan --- */
function call(d){
  return window.sb.auth.getSession().then(function(r){
    var s=r.data&&r.data.session;if(!s)throw new Error("Sesi habis, masuk ulang.");
    return fetch(API,{method:"POST",headers:{authorization:"Bearer "+s.access_token,"content-type":"application/json"},body:JSON.stringify(d)})
  }).then(function(r){return r.json().catch(function(){return{}}).then(function(j){if(!r.ok)throw new Error(j.error||r.status);return j})})}
function fillDest(){if(el("dest").value)return;rpc("email_notif_get").then(function(n){if(n&&n.email&&!el("dest").value)el("dest").value=n.email},function(){})}
var rules=[];
function load(){
  var box=q("[data-list]");box.textContent="Memuat…";
  call({aksi:"daftar"}).then(function(j){
    rules=j.rules||[];box.textContent=rules.length?"":"Belum ada aturan.";
    rules.forEach(function(x,i){
      var p=document.createElement("p");p.textContent=x.from+" → "+x.to+(x.enabled?" ":" (mati) ");
      [["ubah",x.enabled?"Matikan":"Nyalakan"],["hapus","Hapus"]].forEach(function(a){
        var b=document.createElement("button");b.type="button";b.className="btn ghost sm";b.dataset.a=a[0];b.dataset.i=i;b.textContent=a[1];p.appendChild(b);p.appendChild(document.createTextNode(" "))});
      box.appendChild(p)});
  }).catch(function(e){box.textContent="Gagal memuat: "+e.message});
}
function rule(b,a){
  var x=rules[b.dataset.i],d={aksi:a};
  if(a==="tambah"){d.from=el("from").value.trim();d.to=el("dest").value.trim();if(!d.from||!d.to)return say("rule","Isi alamat dan tujuan.")}
  else{d.id=x.id;d.enabled=!x.enabled}
  var go=function(){b.disabled=true;say("rule","Memproses…");
    call(d).then(function(){say("rule","Tersimpan.");if(a==="tambah")el("from").value="";load()}).catch(function(e){say("rule","Gagal: "+e.message)}).then(function(){b.disabled=false})};
  if(a==="hapus")ask({title:"Hapus aturan?",text:x.from+" → "+x.to,ok:"Hapus"}).then(function(ok){if(ok!==null&&ok!==false)go()});else go()}
body.addEventListener("click",function(ev){
  var b=ev.target.closest("button[data-a]");if(!b)return;var a=b.dataset.a;
  if(a==="kirim")kirim(b);else if(a==="more")page(false);else if(a==="pickev")pick(evRows[b.dataset.i]);else if(a==="unpick"){ev=null;q("[data-evsel]").innerHTML="";evSearch();q("[data-evq]").focus()}else if(a==="copy")copy(b.dataset.v);else if(a==="draft")draft(b.dataset.id);else if(a==="resend")resend(b);else rule(b,a)});
new MutationObserver(function(){if(view.hidden)return;if(tab==="riwayat")reload();if(tab==="rute")load()}).observe(view,{attributes:true,attributeFilter:["hidden"]});
})();
