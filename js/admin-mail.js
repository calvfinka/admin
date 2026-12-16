/* Menu Email (khusus Pemilik): kirim sebagai info@ dan atur penerusan. Lewat Worker gwm-mail. */
(function(){
var view=document.getElementById("v_email"),body=document.getElementById("mailBody");
if(!view||!body||!window.sb)return;
var API="https://gwm-mail.calvfinka.workers.dev";
function ask(t,x){return window.admAsk?window.admAsk({title:t,text:x,ok:"Lanjut"}).then(function(v){return v!==null&&v!==false}):Promise.resolve(false)}
body.innerHTML='<div class="seg"><button class="on" type="button" data-t="kirim">Kirim</button><button type="button" data-t="riwayat">Riwayat</button></div><div data-p="riwayat" hidden><div class="ml-filter"><input type="search" data-f="q" placeholder="Cari penerima atau subjek…"></div><div data-log></div></div><div data-p="kirim"><div class="card"><h3>Kirim email</h3><p class="meta">Pengirim: info@gowithdme.com. Satu penerima per kiriman.</p>'+
 '<p><label>Template<br><select data-f="tpl" style="width:100%"><option value="">Tulis sendiri</option></select></label></p>'+
 '<p><label>Untuk event<br><select data-f="ev" style="width:100%"><option value="">Pilih event…</option></select></label></p><p class="meta" data-m="tpl" role="status"></p>'+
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
/* templat penyelenggara (js/mail-templates.js): isi Subjek + Pesan, tetap bisa diedit sebelum kirim */
var T=window.IBMailTpl,evs=[],evLoaded=false;
function opt(s,v,t){var o=document.createElement("option");o.value=v;o.textContent=t;s.appendChild(o)}
if(T)T.list.forEach(function(t){opt(el("tpl"),t.id,t.label)});else say("tpl","Templat belum termuat, muat ulang halaman.");
function loadEvents(){
  if(evLoaded)return;evLoaded=true;
  window.sb.from("events").select("*,cities(name)").order("event_date",{ascending:false}).limit(300).then(function(r){
    if(r.error){evLoaded=false;say("tpl","Gagal memuat event: "+r.error.message);return}
    evs=r.data||[];evs.forEach(function(e,i){opt(el("ev"),i,e.title+(e.event_date?" ("+e.event_date+")":""))});
    if(!evs.length)say("tpl","Belum ada event.");
  });
}
function fill(){
  var e=evs[el("ev").value],id=el("tpl").value;
  if(!T||!id||!e)return;
  var m=T.build(id,e);if(!m)return;
  el("subject").value=m.subject;el("text").value=m.text;say("tpl","Templat terisi. Cek dulu, lalu isi alamat penerima.");
}
el("tpl").addEventListener("change",fill);el("ev").addEventListener("change",fill);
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
  (a==="kirim"?window.IBMail.send({kind:"manual",to:d.to,subject:d.subject,text:d.text}):call(d)).then(function(){
    if(a==="kirim"){el("subject").value="";el("text").value="";say(k,"Diserahkan ke Brevo untuk dikirim.")}
    else{say(k,"Tersimpan.");if(a==="tambah")el("from").value="";load()}
  }).catch(function(e){say(k,"Gagal: "+e.message)}).then(function(){b.disabled=false});
  });
});
new MutationObserver(function(){if(!view.hidden){load();loadEvents()}}).observe(view,{attributes:true,attributeFilter:["hidden"]});
})();
