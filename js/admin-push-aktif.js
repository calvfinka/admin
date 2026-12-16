/* Kartu di Beranda: semua admin aktif bisa mengaktifkan notifikasi di perangkatnya (penegakan di push_admin_save). */
(function(){
var A=window.GWM_PushApp,dash=document.getElementById("v_dash");
if(!A||!dash||!window.sb||!A.supported(window))return;
var card=document.createElement("div");card.className="card";card.id="pushAktif";card.hidden=true;
card.innerHTML='<h3>Aktifkan notifikasi di HP ini</h3><p class="meta" role="status">Kabar pembaruan dan kejadian penting akan masuk ke perangkat ini.</p><button class="btn pri" type="button" style="width:100%;min-height:44px">Aktifkan notifikasi</button>';
dash.insertBefore(card,dash.firstChild);
var btn=card.querySelector("button"),note=card.querySelector("p");
function reg(){return window.navigator.serviceWorker.ready}
function save(sub){var args=A.toArgs(sub);if(!args)return Promise.reject(new Error("langganan tidak lengkap"));
  return window.sb.rpc("push_admin_save",args).then(function(r){if(r.error)throw r.error})}
function check(){
  reg().then(function(g){return g.pushManager.getSubscription()}).then(function(sub){
    if(!sub){card.hidden=false;return}
    return save(sub).then(function(){card.hidden=true})}).catch(function(){card.hidden=false});
}
btn.addEventListener("click",function(){
  var key=(window.IB_CONFIG||{}).VAPID_PUBLIC_KEY;btn.disabled=true;
  Promise.resolve(window.Notification.requestPermission()).then(function(p){
    if(p!=="granted")throw new Error("Izin notifikasi ditolak. Izinkan lewat pengaturan situs.");return reg()})
  .then(function(g){return g.pushManager.getSubscription().then(function(s){return s||g.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:A.keyBytes(key)})})})
  .then(save).then(function(){card.hidden=true},function(e){note.textContent="Gagal: "+(e.message||e)}).then(function(){btn.disabled=false});
});
var n=0,iv=setInterval(function(){if(window.IB_ADMIN){clearInterval(iv);check()}else if(++n>240)clearInterval(iv)},500);
})();
