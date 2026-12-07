/* Obrolan grup antar admin: tombol di menu kiri (grup "Tim"), jendela obrolan melayang di kiri-bawah (HP: lembar dari bawah). Tabel admin_chat_messages (supabase/patch_obrolan_admin.sql); RLS: hanya admin.
   Pesan baru lewat Realtime, dengan cadangan polling bila Realtime tidak aktif. Nama pengirim = nickname profil. */
(function(){
var side=document.getElementById("admSide"),foot=document.getElementById("admSFoot");
if(!side||!window.sb)return;
/* CSS obrolan ikut berkas ini, supaya tampilan tidak pernah tak cocok dengan skrip (mis. CSS lama tertahan di cache). */
if(!document.getElementById("admChatCss")){var st=document.createElement("style");st.id="admChatCss";st.textContent='\n.adm-chat{position:fixed;z-index:70;left:16px;bottom:16px;width:min(380px,calc(100vw - 32px));height:min(560px,calc(100vh - 110px));display:flex;flex-direction:column;background:var(--bg,#fff);color:var(--ink,#1d1d1f);border:1px solid var(--line,#e5e5ea);border-radius:16px;box-shadow:0 18px 50px -12px rgba(0,0,0,.45);overflow:hidden;font-family:inherit;text-align:left}\n.adm-chat[hidden],#acTop[hidden],.adm-sgrp[hidden]{display:none!important}\n.adm-chat *{box-sizing:border-box}\n.adm-chat-hd{display:flex;align-items:center;gap:10px;padding:12px 12px 12px 16px;background:linear-gradient(135deg,#0a3d31,#0e5a46);color:#fff}\n.adm-chat-ti{display:flex;flex-direction:column;gap:1px;flex:1;min-width:0}\n.adm-chat-ti b{font-size:15px;line-height:1.25}\n.adm-chat-ti span{font-size:12px;color:rgba(255,255,255,.78);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.adm-chat-x{flex:none;width:34px;height:34px;min-height:0;padding:0;border:0;border-radius:99px;background:rgba(255,255,255,.16);color:#fff;font-size:14px;line-height:1;cursor:pointer}\n.adm-chat-x:hover{background:rgba(255,255,255,.28)}\n.adm-chat-ls{flex:1;min-height:0;overflow-y:auto;padding:12px 14px;display:flex;flex-direction:column;gap:3px;overscroll-behavior:contain;background:var(--bg,#fff)}\n.adm-chat-em{margin:auto;text-align:center;max-width:30ch;font-size:13.5px;color:var(--mute,#6e6e73)}\n.adm-chat-em code{font-size:12px;word-break:break-all}\n.adm-chat-dy{text-align:center;margin:10px 0 6px}\n.adm-chat-dy span{display:inline-block;padding:2px 10px;border-radius:99px;background:var(--field,#ededf0);font-size:11.5px;font-weight:600;color:var(--mute,#6e6e73)}\n.adm-chat-ms{display:flex;flex-direction:column;align-items:flex-start;max-width:88%;margin-top:6px}\n.adm-chat-ms.cont{margin-top:0}\n.adm-chat-ms.me{align-self:flex-end;align-items:flex-end}\n.adm-chat-nm{font-size:12px;font-weight:700;color:var(--brand,#0e5a46);margin:0 4px 2px}\n.adm-chat-bu{background:var(--field,#ededf0);color:inherit;padding:7px 11px 5px;border-radius:12px 12px 12px 4px;word-break:break-word}\n.adm-chat-ms.me .adm-chat-bu{background:#0e5a46;color:#fff;border-radius:12px 12px 4px 12px}\n.adm-chat-tx{white-space:pre-wrap;font-size:14.5px;line-height:1.4}\n.adm-chat-tm{display:block;text-align:right;font-size:10.5px;opacity:.72;margin-top:2px}\n.adm-chat-dl{font:inherit;font-size:10.5px;color:inherit;text-decoration:underline;background:none;border:0;padding:0;min-height:0;cursor:pointer}\n.adm-chat-fm{display:flex;gap:8px;align-items:flex-end;padding:10px 12px 4px;border-top:1px solid var(--line,#e5e5ea);background:var(--bg,#fff)}\n.adm-chat-fm textarea{flex:1;min-width:0;resize:none;min-height:42px;max-height:120px;padding:10px 12px;border-radius:12px;border:1px solid var(--cloud,#aeb9c4);background:var(--bg,#fff);color:inherit;font:inherit;font-size:15px;line-height:1.35}\n.adm-chat-fm textarea:focus{outline:2px solid var(--brand,#0e5a46);outline-offset:1px}\n.adm-chat-fm button{flex:none;min-height:42px;padding:0 16px;border:0;border-radius:12px;background:#E4501A;color:#fff;font:inherit;font-weight:700;cursor:pointer}\n.adm-chat-fm button:disabled{opacity:.55;cursor:default}\n.adm-chat-ft{margin:0;padding:2px 14px 10px;font-size:11px;color:var(--mute,#6e6e73);background:var(--bg,#fff)}\n.adm-chat-bd{min-width:20px;padding:1px 6px;border-radius:99px;background:#D32F2F;color:#fff;font-size:11.5px;font-weight:700;text-align:center;line-height:1.5}\n#acLaunch .adm-chat-bd{margin-left:auto}\n#acTop{position:relative}\n#acTop .adm-chat-bd{position:absolute;top:-5px;right:-5px;font-size:10.5px;min-width:18px;padding:0 4px;box-shadow:0 0 0 2px var(--bg,#fff)}\n@media(max-width:899px){\n  .adm-chat{left:8px;right:8px;width:auto;bottom:calc(68px + env(safe-area-inset-bottom,0px));height:min(72vh,600px)}\n}\n';document.head.appendChild(st)}
var MAX=1000,LIMIT=60,POLL=20000;
var RK="adm_chat_read",online=0,meId=null,msgs=[],seen={},open=false,unread=0,sending=false,timer=0,chan=null,failed=false;
function lastRead(){try{return+localStorage.getItem(RK)||0}catch(e){return 0}}
function markRead(){var m=msgs.length?msgs[msgs.length-1].id:0;if(m&&m>lastRead()){try{localStorage.setItem(RK,String(m))}catch(e){}}unread=0;setBadge()}
function setBadge(){var t=unread>99?"99+":unread;[badge,badgeT].forEach(function(b){if(b){b.textContent=t;b.hidden=!unread}})}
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
box.hidden=true;document.body.appendChild(box);
/* tombol pembuka di menu kiri */
var grp=document.createElement("div");grp.className="adm-sgrp";
grp.innerHTML='<div class="adm-slbl">Tim</div><button type="button" id="acLaunch" aria-haspopup="dialog" aria-expanded="false"><svg class="i" viewBox="0 0 24 24"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.3A8 8 0 1 1 21 12z"/></svg><span>Obrolan Admin</span><b class="adm-chat-bd" id="acBadge" hidden>0</b></button>';
side.insertBefore(grp,foot||null);
/* tombol obrolan di bilah atas (terlihat di semua halaman, desktop dan HP) */
var top=null,themeBtn=document.getElementById("theme");
if(themeBtn&&themeBtn.parentNode){top=document.createElement("button");top.type="button";top.id="acTop";top.className="ico-btn";top.setAttribute("aria-label","Obrolan admin");top.setAttribute("aria-haspopup","dialog");top.setAttribute("aria-expanded","false");
  top.innerHTML='<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.3A8 8 0 1 1 21 12z"/></svg><b class="adm-chat-bd" id="acBadgeT" hidden>0</b>';
  themeBtn.parentNode.insertBefore(top,themeBtn)}
grp.hidden=true;if(top)top.hidden=true;/* baru tampil setelah login admin berhasil */
var list=box.querySelector("#acList"),ta=box.querySelector("#acText"),form=box.querySelector("#acForm"),sendBtn=box.querySelector("#acSend"),badge=grp.querySelector("#acBadge"),badgeT=top&&top.querySelector("#acBadgeT"),launch=grp.querySelector("#acLaunch"),sub=box.querySelector("#acSub");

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
  open=v;box.hidden=!v;[launch,top].forEach(function(b){if(b){b.setAttribute("aria-expanded",v);b.classList.toggle("on",v)}});
  if(v){markRead();var sc=document.getElementById("admScrim");if(document.body.classList.contains("nav-open")&&sc)sc.click();
    draw(true);load(false);setTimeout(function(){try{ta.focus({preventScroll:true})}catch(e){}},60)}}
launch.addEventListener("click",function(){setOpen(!open)});
if(top)top.addEventListener("click",function(){setOpen(!open)});
box.querySelector("#acClose").addEventListener("click",function(){setOpen(false);try{launch.focus({preventScroll:true})}catch(e){}});
document.addEventListener("keydown",function(e){if(e.key==="Escape"&&open){setOpen(false)}});
document.addEventListener("visibilitychange",function(){if(!document.hidden){if(open)markRead();load(false)}});

function start(){
  sb.auth.getSession().then(function(r){
    meId=r.data&&r.data.session&&r.data.session.user.id;if(!meId)return;grp.hidden=false;if(top)top.hidden=false;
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
