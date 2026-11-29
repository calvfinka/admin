/* Obrolan grup antar admin: tombol di menu kiri (grup "Tim"), jendela obrolan melayang di kiri-bawah (HP: lembar dari bawah). Tabel admin_chat_messages (supabase/patch_obrolan_admin.sql); RLS: hanya admin.
   Pesan baru lewat Realtime, dengan cadangan polling bila Realtime tidak aktif. Nama pengirim = nickname profil. */
(function(){
var side=document.getElementById("admSide"),foot=document.getElementById("admSFoot");
if(!side||!window.sb)return;
var MAX=1000,LIMIT=60,POLL=20000;
var RK="adm_chat_read",online=0,meId=null,msgs=[],seen={},open=false,unread=0,sending=false,timer=0,chan=null,failed=false;
function lastRead(){try{return+localStorage.getItem(RK)||0}catch(e){return 0}}
function markRead(){var m=msgs.length?msgs[msgs.length-1].id:0;if(m&&m>lastRead()){try{localStorage.setItem(RK,String(m))}catch(e){}}unread=0;badge.hidden=true}
function setBadge(){badge.textContent=unread>99?"99+":unread;badge.hidden=!unread}
function subText(){sub.textContent=online>1?online+" admin sedang online":msgs.length?"Terakhir "+hm(msgs[msgs.length-1].created_at)+" WIB":"Ruang diskusi khusus admin"}
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function one(x){return Array.isArray(x)?x[0]:x}
function hm(s){try{return new Intl.DateTimeFormat("id-ID",{timeZone:"Asia/Jakarta",hour:"2-digit",minute:"2-digit",hour12:false}).format(new Date(s)).replace(".",":")}catch(e){return""}}
function dayKey(s){try{return new Intl.DateTimeFormat("id-ID",{timeZone:"Asia/Jakarta",day:"numeric",month:"long",year:"numeric"}).format(new Date(s))}catch(e){return""}}
function dayLabel(s){var k=dayKey(s),t=dayKey(new Date().toISOString()),y=dayKey(new Date(Date.now()-864e5).toISOString());return k===t?"Hari ini":k===y?"Kemarin":k}

var box=document.createElement("section");
box.className="adm-chat";box.id="admChat";box.setAttribute("role","dialog");box.setAttribute("aria-label","Obrolan grup admin");
box.innerHTML='<div class="adm-chat-hd"><span class="adm-chat-ti"><b>Obrolan Admin</b><span class="meta" id="acSub">Ruang diskusi khusus admin</span></span>'+
  '<button class="adm-chat-x" type="button" id="acClose" aria-label="Tutup obrolan">✕</button></div>'+
  '<div class="adm-chat-ls" id="acList" role="log" aria-live="polite" tabindex="0"><p class="meta adm-chat-em">Memuat obrolan…</p></div>'+
  '<form class="adm-chat-fm" id="acForm" autocomplete="off"><label for="acText" style="position:absolute;left:-9999px">Tulis pesan</label>'+
  '<textarea id="acText" rows="1" maxlength="'+MAX+'" placeholder="Tulis pesan untuk admin lain…"></textarea>'+
  '<button class="btn pri sm" type="submit" id="acSend">Kirim</button></form>'+
  '<p class="meta adm-chat-ft"><span id="acCount">0</span>/'+MAX+' · Enter kirim, Shift+Enter baris baru. Hanya terlihat oleh admin.</p>';
document.body.appendChild(box);
/* tombol pembuka di menu kiri */
var grp=document.createElement("div");grp.className="adm-sgrp";
grp.innerHTML='<div class="adm-slbl">Tim</div><button type="button" id="acLaunch" aria-haspopup="dialog" aria-expanded="false"><svg class="i" viewBox="0 0 24 24"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.3A8 8 0 1 1 21 12z"/></svg><span>Obrolan Admin</span><b class="adm-chat-bd" id="acBadge" hidden>0</b></button>';
side.insertBefore(grp,foot||null);
var list=box.querySelector("#acList"),ta=box.querySelector("#acText"),form=box.querySelector("#acForm"),sendBtn=box.querySelector("#acSend"),badge=grp.querySelector("#acBadge"),launch=grp.querySelector("#acLaunch"),sub=box.querySelector("#acSub");

function bubble(m,prev){
  var mine=m.user_id===meId,name=mine?"Anda":((one(m.profiles)||{}).nickname||"Admin");
  var same=prev&&prev.user_id===m.user_id&&dayKey(prev.created_at)===dayKey(m.created_at)&&(new Date(m.created_at)-new Date(prev.created_at))<300000;
  var h="";
  if(!prev||dayKey(prev.created_at)!==dayKey(m.created_at))h+='<div class="adm-chat-dy"><span>'+esc(dayLabel(m.created_at))+'</span></div>';
  h+='<div class="adm-chat-ms'+(mine?" me":"")+(same?" cont":"")+'" data-id="'+m.id+'">'+
    (same?"":'<span class="adm-chat-nm">'+esc(name)+'</span>')+
    '<div class="adm-chat-bu"><span class="adm-chat-tx">'+esc(m.body)+'</span>'+
    '<span class="adm-chat-tm">'+esc(hm(m.created_at))+(mine?' · <button type="button" class="lnk adm-chat-dl" data-del="'+m.id+'" aria-label="Hapus pesan">hapus</button>':"")+'</span></div></div>';
  return h}
function draw(stick){
  var near=list.scrollHeight-list.scrollTop-list.clientHeight<80;
  if(!msgs.length){list.innerHTML='<p class="meta adm-chat-em">'+(failed?"Obrolan belum aktif. Jalankan <code>supabase/patch_obrolan_admin.sql</code> di Supabase SQL Editor, lalu muat ulang.":"Belum ada pesan. Mulai percakapan dengan admin lain.")+'</p>';return}
  list.innerHTML=msgs.map(function(m,i){return bubble(m,msgs[i-1])}).join("");
  if(stick||near)list.scrollTop=list.scrollHeight}
function add(rows,notify){
  var fresh=0;
  rows.forEach(function(m){if(seen[m.id])return;seen[m.id]=1;msgs.push(m);if(m.user_id!==meId)fresh++});
  msgs.sort(function(a,b){return a.id-b.id});
  if(msgs.length>LIMIT*3){msgs.slice(0,msgs.length-LIMIT*3).forEach(function(m){delete seen[m.id]});msgs=msgs.slice(-LIMIT*3)}
  if(notify&&fresh){if(open&&!document.hidden)markRead();else{unread+=fresh;setBadge()}}
  subText()}
var COLS="id,user_id,body,created_at,profiles(nickname)";
function load(first){
  return sb.from("admin_chat_messages").select(COLS).order("id",{ascending:false}).limit(LIMIT).then(function(r){
    if(r.error){failed=true;if(first)draw();return}
    failed=false;var before=msgs.length;add((r.data||[]).reverse(),!first);
    if(first){var lr=lastRead();unread=msgs.filter(function(m){return m.id>lr&&m.user_id!==meId}).length;if(!lr&&msgs.length)unread=0;if(unread)setBadge();else markRead()}
    if(first||msgs.length!==before)draw(first)})}
function fetchOne(id){
  return sb.from("admin_chat_messages").select(COLS).eq("id",id).single().then(function(r){if(!r.error&&r.data){add([r.data],true);draw()}})}
function send(){
  var t=ta.value.trim();if(!t||sending)return;
  sending=true;sendBtn.disabled=true;
  sb.from("admin_chat_messages").insert({body:t}).select(COLS).single().then(function(r){
    sending=false;sendBtn.disabled=false;
    if(r.error){if(window.msg)msg(/does not exist|schema cache/i.test(r.error.message||"")?"Obrolan belum aktif: jalankan supabase/patch_obrolan_admin.sql di Supabase.":(window.friendlyErr?friendlyErr(r.error):r.error.message),"err");return}
    ta.value="";fit();count();add([r.data],false);draw(true);ta.focus()})}
function fit(){ta.style.height="auto";ta.style.height=Math.min(ta.scrollHeight,120)+"px"}
function count(){box.querySelector("#acCount").textContent=ta.value.length}

form.addEventListener("submit",function(e){e.preventDefault();send()});
ta.addEventListener("input",function(){fit();count()});
ta.addEventListener("keydown",function(e){if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing){e.preventDefault();send()}});
list.addEventListener("click",function(e){
  var b=e.target.closest("[data-del]");if(!b)return;
  var id=+b.dataset.del;
  var go=function(){sb.from("admin_chat_messages").delete().eq("id",id).then(function(r){
    if(r.error){if(window.msg)msg(r.error.message,"err");return}
    msgs=msgs.filter(function(m){return m.id!==id});draw()})};
  if(window.admAsk)admAsk({title:"Hapus pesan",text:"Hapus pesan ini untuk semua admin?",ok:"Hapus"}).then(function(ok){if(ok)go()});else go()});
function setOpen(v){
  open=v;box.classList.toggle("open",v);launch.setAttribute("aria-expanded",v);launch.classList.toggle("on",v);
  if(v){markRead();var sc=document.getElementById("admScrim");if(document.body.classList.contains("nav-open")&&sc)sc.click();
    draw(true);load(false);setTimeout(function(){try{ta.focus({preventScroll:true})}catch(e){}},60)}}
launch.addEventListener("click",function(){setOpen(!open)});
box.querySelector("#acClose").addEventListener("click",function(){setOpen(false);try{launch.focus({preventScroll:true})}catch(e){}});
document.addEventListener("keydown",function(e){if(e.key==="Escape"&&open){setOpen(false)}});
document.addEventListener("visibilitychange",function(){if(!document.hidden){if(open)markRead();load(false)}});

function start(){
  sb.auth.getSession().then(function(r){
    meId=r.data&&r.data.session&&r.data.session.user.id;if(!meId)return;
    load(true).then(function(){
      if(failed)return;
      try{chan=sb.channel("admin-chat",{config:{presence:{key:String(meId)}}});chan.on("presence",{event:"sync"},function(){try{online=Object.keys(chan.presenceState()).length}catch(e){online=0}subText()}).on("postgres_changes",{event:"INSERT",schema:"public",table:"admin_chat_messages"},function(p){if(p.new&&!seen[p.new.id])fetchOne(p.new.id)})
        .on("postgres_changes",{event:"DELETE",schema:"public",table:"admin_chat_messages"},function(p){var id=p.old&&p.old.id;if(id){msgs=msgs.filter(function(m){return m.id!==id});draw()}}).subscribe(function(st){if(st==="SUBSCRIBED"){try{chan.track({at:Date.now()})}catch(e){}}})}catch(e){}
      timer=setInterval(function(){if(!document.hidden)load(false)},POLL)})})}
/* mulai hanya setelah panel admin terbuka (login admin berhasil) */
var panel=document.getElementById("panel");
if(!panel||!panel.hidden)start();
else if(window.MutationObserver){var mo=new MutationObserver(function(){if(!panel.hidden){mo.disconnect();start()}});mo.observe(panel,{attributes:true,attributeFilter:["hidden"]})}
})();
