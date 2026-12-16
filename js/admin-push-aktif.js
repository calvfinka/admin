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
function off(){try{return window.localStorage.getItem("gwm_push_off")==="1"}catch(e){return false}}
function subscribe(g){
  return g.pushManager.getSubscription().then(function(s){return s||g.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:A.keyBytes((window.IB_CONFIG||{}).VAPID_PUBLIC_KEY)})})}
/* Izin sudah diberikan (mis. lewat Setelan aplikasi) -> daftar otomatis, kecuali sengaja dimatikan di perangkat ini. */
var busy=false;
function check(){
  if(busy||!window.IB_ADMIN)return;
  if(off()||window.Notification.permission!=="granted"){card.hidden=false;return}
  busy=true;
  reg().then(subscribe).then(save).then(function(){card.hidden=true},function(e){card.hidden=false;note.textContent="Gagal: "+(e.message||e)}).then(function(){busy=false});
}
document.addEventListener("visibilitychange",function(){if(!document.hidden)check()});
btn.addEventListener("click",function(){
  btn.disabled=true;try{window.localStorage.removeItem("gwm_push_off")}catch(e){}
  Promise.resolve(window.Notification.requestPermission()).then(function(p){
    if(p!=="granted")throw new Error("Izin notifikasi belum aktif. Nyalakan di Setelan HP, lalu buka lagi aplikasinya.");return reg()})
  .then(subscribe).then(save).then(function(){card.hidden=true},function(e){note.textContent="Gagal: "+(e.message||e)}).then(function(){btn.disabled=false});
});
var n=0,iv=setInterval(function(){if(window.IB_ADMIN){clearInterval(iv);check()}else if(++n>240)clearInterval(iv)},500);
})();
