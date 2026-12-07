/* Kartu "Notifikasi Email" di menu Notifikasi (khusus Pemilik). Data: supabase/email_notif.sql */
(function(){
var view=document.getElementById("v_push");
if(!view||!window.sb)return;
var box=document.createElement("div");box.className="card";view.appendChild(box);
box.innerHTML='<h3>Notifikasi Email</h3><p class="meta">Aksi dari akun Pemilik tidak dikirim. Alamat baru harus diverifikasi dulu di Cloudflare.</p>'+
  '<p><label>Kirim ke<input type="email" data-f="email"></label></p>'+
  '<p><label><input type="checkbox" data-f="event"> Pengajuan event</label></p>'+
  '<p><label><input type="checkbox" data-f="artis"> Usulan dan laporan artis</label></p>'+
  '<p><label><input type="checkbox" data-f="blog"> Draf blog</label></p>'+
  '<p><button class="btn pri sm" type="button" data-a="save" disabled>Simpan</button> <button class="btn ghost sm" type="button" data-a="test" disabled>Kirim tes</button></p><p class="meta" data-m></p>';
function el(f){return box.querySelector('[data-f="'+f+'"]')}
function say(t){box.querySelector("[data-m]").textContent=t}
function ready(on){[].forEach.call(box.querySelectorAll("button"),function(b){b.disabled=!on})}
function rpc(fn,a){return window.sb.rpc(fn,a||{}).then(function(r){if(r.error)throw r.error;return r.data})}
function load(){rpc("email_notif_get").then(function(d){
  el("email").value=d.email;["event","artis","blog"].forEach(function(f){el(f).checked=d[f]});ready(true);say("")
}).catch(function(e){ready(false);say("Gagal memuat: "+e.message)})}
box.addEventListener("click",function(ev){
  var a=ev.target.dataset&&ev.target.dataset.a;if(!a)return;
  ready(false);say("Memproses…");
  var p=a==="save"?rpc("email_notif_set",{p_email:el("email").value.trim(),p_event:el("event").checked,p_artis:el("artis").checked,p_blog:el("blog").checked}):rpc("email_notif_test");
  p.then(function(){say(a==="save"?"Tersimpan.":"Permintaan tes dikirim. Cek Yahoo, termasuk folder Spam.")}).catch(function(e){say("Gagal: "+e.message)}).then(function(){ready(true)});
});
new MutationObserver(function(){if(!view.hidden)load()}).observe(view,{attributes:true,attributeFilter:["hidden"]});
if(!view.hidden)load();
})();
