/* Menu Email (khusus Pemilik): kirim sebagai info@ dan atur penerusan. Lewat Worker gwm-mail. */
(function(){
var view=document.getElementById("v_email"),body=document.getElementById("mailBody");
if(!view||!body||!window.sb)return;
var API="https://gwm-mail.calvfinka.workers.dev";
body.innerHTML='<div class="card"><h3>Kirim email</h3><p class="meta">Pengirim: info@gowithdme.com. Satu penerima per kiriman.</p>'+
 '<p><label>Kepada<br><input type="email" data-f="to" style="width:100%"></label></p>'+
 '<p><label>Subjek<br><input type="text" data-f="subject" maxlength="150" style="width:100%"></label></p>'+
 '<p><label>Pesan<br><textarea data-f="text" rows="8" maxlength="5000" style="width:100%"></textarea></label></p>'+
 '<p><button class="btn pri sm" type="button" data-a="kirim">Kirim</button></p><p class="meta" data-m="send" role="status"></p></div>'+
 '<div class="card"><h3>Penerusan email masuk</h3><p class="meta">Alamat tujuan harus sudah Verified di Cloudflare.</p><div data-list></div>'+
 '<p><label>Alamat<br><input type="email" data-f="from" placeholder="nama@gowithdme.com" style="width:100%"></label></p>'+
 '<p><label>Teruskan ke<br><input type="email" data-f="dest" value="calvfinka@yahoo.com" style="width:100%"></label></p>'+
 '<p><button class="btn ghost sm" type="button" data-a="tambah">Tambah</button></p><p class="meta" data-m="rule" role="status"></p></div>';
function el(f){return body.querySelector('[data-f="'+f+'"]')}
function say(k,t){body.querySelector('[data-m="'+k+'"]').textContent=t}
function call(d){
  return window.sb.auth.getSession().then(function(r){
    var s=r.data&&r.data.session;if(!s)throw new Error("Sesi habis, masuk ulang.");
    return fetch(API,{method:"POST",headers:{authorization:"Bearer "+s.access_token,"content-type":"application/json"},body:JSON.stringify(d)})
  }).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||r.status);return j})})
}
var rules=[];
function load(){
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
body.addEventListener("click",function(ev){
  var b=ev.target.closest("button[data-a]");if(!b)return;
  var a=b.dataset.a,x=rules[b.dataset.i],k=a==="kirim"?"send":"rule",d={aksi:a};
  if(a==="kirim"){d.to=el("to").value;d.subject=el("subject").value;d.text=el("text").value;if(!confirm("Kirim email ke "+d.to+"?"))return}
  else if(a==="tambah"){d.from=el("from").value;d.to=el("dest").value}
  else{if(a==="hapus"&&!confirm("Hapus aturan "+x.from+"?"))return;d.id=x.id;d.enabled=!x.enabled}
  b.disabled=true;say(k,"Memproses…");
  call(d).then(function(){
    if(a==="kirim"){el("subject").value="";el("text").value="";say(k,"Diterima Brevo untuk dikirim.")}
    else{say(k,"Tersimpan.");if(a==="tambah")el("from").value="";load()}
  }).catch(function(e){say(k,"Gagal: "+e.message)}).then(function(){b.disabled=false});
});
new MutationObserver(function(){if(!view.hidden)load()}).observe(view,{attributes:true,attributeFilter:["hidden"]});
})();
