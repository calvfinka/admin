/* Pesan Resmi: kotak masuk balasan untuk akun resmi GoWithDME (verified) yang menyapa pengguna baru lewat halaman Pesan.
   Tombol di menu kiri (grup "Akun Resmi") + jendela melayang. Semua lewat RPC admin_official_* (dicek is_admin() di database;
   supabase/official_account.sql). Balasan admin tampil di Pesan pengguna sebagai pesan dari akun GoWithDME. */
(function(){
var side=document.getElementById("admSide"),foot=document.getElementById("admSFoot");
if(!side||!window.sb)return;
if(!document.getElementById("admOffCss")){var st=document.createElement("style");st.id="admOffCss";st.textContent=
".adm-off{position:fixed;z-index:71;right:16px;bottom:16px;width:min(400px,calc(100vw - 32px));height:min(580px,calc(100vh - 110px));display:flex;flex-direction:column;background:var(--bg,#fff);color:var(--ink,#1d1d1f);border:1px solid var(--line,#e5e5ea);border-radius:16px;box-shadow:0 18px 50px -12px rgba(0,0,0,.45);overflow:hidden;text-align:left}"+
".adm-off[hidden]{display:none!important}.adm-off *{box-sizing:border-box}"+
".adm-off-hd{display:flex;align-items:center;gap:8px;padding:12px 12px 12px 14px;background:linear-gradient(135deg,#0a3d31,#0e5a46);color:#fff}"+
".adm-off-ti{flex:1;min-width:0;display:flex;flex-direction:column}.adm-off-ti b{font-size:15px;line-height:1.25;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.adm-off-ti span{font-size:12px;color:rgba(255,255,255,.78)}"+
".adm-off-hd button{flex:none;min-width:34px;height:34px;padding:0 10px;border:0;border-radius:99px;background:rgba(255,255,255,.16);color:#fff;font-size:13px;cursor:pointer}.adm-off-hd button:hover{background:rgba(255,255,255,.28)}.adm-off-hd button[hidden]{display:none}"+
".adm-off-tabs{display:flex;gap:6px;padding:8px 12px;border-bottom:1px solid var(--line,#e5e5ea)}.adm-off-tabs button{flex:1;padding:7px 10px;border:1px solid var(--line,#e5e5ea);border-radius:99px;background:transparent;color:inherit;font:600 13px/1.2 inherit;cursor:pointer}.adm-off-tabs button[aria-pressed=true]{background:#0e5a46;border-color:#0e5a46;color:#fff}"+
".adm-off-bd{flex:1;min-height:0;overflow-y:auto;padding:8px 12px;overscroll-behavior:contain}"+
".adm-off-em{margin:24px auto;text-align:center;max-width:32ch;font-size:13.5px;color:var(--mute,#6e6e73)}"+
".adm-off-row{display:flex;gap:10px;align-items:center;width:100%;padding:9px 6px;border:0;border-bottom:1px solid var(--line,#eee);background:transparent;color:inherit;text-align:left;cursor:pointer;font:inherit}.adm-off-row:hover{background:rgba(14,90,70,.07)}"+
".adm-off-av{flex:none;width:38px;height:38px;border-radius:50%;background:#0e5a46;color:#fff;display:grid;place-items:center;font-weight:700;overflow:hidden}.adm-off-av img{width:100%;height:100%;object-fit:cover}"+
".adm-off-rb{flex:1;min-width:0;display:flex;flex-direction:column}.adm-off-rb b{font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.adm-off-rb small{font-size:12.5px;color:var(--mute,#6e6e73);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}"+
".adm-off-n{flex:none;min-width:20px;padding:1px 6px;border-radius:99px;background:#e11d48;color:#fff;font:700 11px/1.6 inherit;text-align:center}"+
".adm-off-ms{display:flex;flex-direction:column;max-width:84%;margin:3px 0;padding:8px 11px;border-radius:14px;background:var(--card,#f2f2f7);font-size:14px;line-height:1.4;white-space:pre-wrap;word-break:break-word}.adm-off-ms.me{margin-left:auto;background:#0e5a46;color:#fff}.adm-off-ms time{margin-top:3px;font-size:10.5px;opacity:.7}"+
".adm-off-fm{display:flex;gap:8px;align-items:flex-end;padding:8px 10px;border-top:1px solid var(--line,#e5e5ea)}.adm-off-fm textarea{flex:1;min-height:38px;max-height:120px;resize:none;padding:8px 10px;border:1px solid var(--line,#d1d1d6);border-radius:12px;background:var(--bg,#fff);color:inherit;font:inherit}.adm-off-fm[hidden]{display:none}"+
".adm-off-bd2{display:inline-block;min-width:18px;margin-left:6px;padding:0 6px;border-radius:99px;background:#e11d48;color:#fff;font:700 11px/1.7 inherit;text-align:center}.adm-off-bd2[hidden]{display:none}"+
"@media(max-width:700px){.adm-off{right:0;bottom:0;left:0;width:100%;height:88vh;border-radius:16px 16px 0 0}}";
document.head.appendChild(st)}
var POLL=25000,tab="open",cur=null,open=false,meId=null,timer=0,busy=false,pendT=0;
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function hm(s){try{return new Intl.DateTimeFormat("id-ID",{timeZone:"Asia/Jakarta",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",hour12:false}).format(new Date(s)).replace(".",":")}catch(e){return""}}
function err(e){var m=(e&&e.message)||"Gagal.";if(/official_|does not exist|schema cache/i.test(m))m="Pesan Resmi belum aktif: jalankan supabase/official_account.sql, supabase/admin_perluas.sql, lalu supabase/admin_pengguna.sql di Supabase.";if(window.msg)msg(m,"err")}
function av(u){var n=(u.nickname||"?").trim().charAt(0).toUpperCase();return'<span class="adm-off-av">'+(u.avatar_url?'<img src="'+esc(u.avatar_url)+'" alt="" loading="lazy" referrerpolicy="no-referrer">':esc(n))+'</span>'}

var box=document.createElement("section");box.className="adm-off";box.id="admOff";box.setAttribute("role","dialog");box.setAttribute("aria-label","Pesan Resmi GoWithDME");box.hidden=true;
box.innerHTML='<div class="adm-off-hd"><button type="button" id="aoBack" hidden aria-label="Kembali">←</button><span class="adm-off-ti"><b id="aoTi">Pesan Resmi</b><span id="aoSub">Balasan untuk pengguna dari akun GoWithDME</span></span><button type="button" id="aoDone" hidden>Selesai</button><button type="button" id="aoClose" aria-label="Tutup">✕</button></div>'+
 '<div class="adm-off-tabs" id="aoTabs"><button type="button" data-t="open" aria-pressed="true">Belum dibalas</button><button type="button" data-t="all" aria-pressed="false">Semua</button><button type="button" data-t="new" aria-pressed="false">Pesan baru</button></div>'+
 '<div class="adm-off-bd" id="aoBd" role="log" aria-live="polite"><p class="adm-off-em">Memuat…</p></div>'+
 '<form class="adm-off-fm" id="aoFm" hidden autocomplete="off"><label for="aoTx" style="position:absolute;left:-9999px">Tulis balasan</label><textarea id="aoTx" rows="1" maxlength="1000" placeholder="Balas sebagai GoWithDME…"></textarea><button class="btn pri sm" type="submit" id="aoSend">Kirim</button></form>';
document.body.appendChild(box);
var grp=document.createElement("div");grp.className="adm-sgrp";
grp.innerHTML='<div class="adm-slbl">Akun Resmi</div><button type="button" id="aoLaunch" aria-haspopup="dialog" aria-expanded="false"><svg class="i" viewBox="0 0 24 24"><path d="M4 5h16v11H8l-4 4z"/></svg><span>Pesan Resmi</span><b class="adm-off-bd2" id="aoBadge" hidden>0</b></button>';
grp.hidden=true;side.insertBefore(grp,foot||null);
var bd=box.querySelector("#aoBd"),fm=box.querySelector("#aoFm"),tx=box.querySelector("#aoTx"),sendB=box.querySelector("#aoSend"),back=box.querySelector("#aoBack"),done=box.querySelector("#aoDone"),ti=box.querySelector("#aoTi"),sub=box.querySelector("#aoSub"),tabs=box.querySelector("#aoTabs"),badge=grp.querySelector("#aoBadge"),launch=grp.querySelector("#aoLaunch");

function setBadge(n){pendT=n||0;badge.textContent=pendT>99?"99+":pendT;badge.hidden=!pendT}
function unread(){sb.rpc("admin_official_unread").then(function(r){if(!r.error)setBadge(r.data)})}
function loadList(){
  tabs.hidden=false;fm.hidden=true;back.hidden=true;done.hidden=true;ti.textContent="Pesan Resmi";sub.textContent="Balasan untuk pengguna dari akun GoWithDME";
  if(tab==="new"){if(!bd.querySelector("#aoQ"))renderNew();return}
  sb.rpc("admin_official_threads",{p_status:tab,p_limit:100}).then(function(r){
    if(r.error){bd.innerHTML='<p class="adm-off-em">'+esc(r.error.message)+'</p>';return err(r.error)}
    var a=r.data||[];
    if(tab==="open")setBadge(a.reduce(function(s,x){return s+(x.pending||0)},0));
    if(cur)return;
    bd.innerHTML=a.length?a.map(function(x){return'<button type="button" class="adm-off-row" data-u="'+esc(x.user_id)+'" data-n="'+esc(x.nickname||"Pengguna")+'">'+av(x)+'<span class="adm-off-rb"><b>'+esc(x.nickname||"Pengguna")+'</b><small>'+(x.last_from_official?"Anda: ":"")+esc((x.last_body||"").slice(0,80))+' · '+esc(hm(x.last_at))+'</small></span>'+(x.pending?'<span class="adm-off-n">'+x.pending+'</span>':"")+'</button>'}).join(""):'<p class="adm-off-em">'+(tab==="open"?"Tidak ada pesan yang menunggu balasan.":"Belum ada percakapan.")+'</p>'})}
var findT=0;
function renderNew(){
  bd.innerHTML='<input type="search" id="aoQ" autocomplete="off" maxlength="60" placeholder="Cari nama panggilan pengguna…" style="width:100%;padding:9px 11px;border:1px solid var(--line,#d1d1d6);border-radius:12px;background:var(--bg,#fff);color:inherit;font:inherit;margin:4px 0 8px"><div id="aoRes"><p class="adm-off-em">Ketik minimal 2 huruf. Pesan dikirim sebagai GoWithDME (✓ resmi) dan tercatat di audit.</p></div>';
  var q=bd.querySelector("#aoQ");
  q.addEventListener("input",function(){clearTimeout(findT);var v=q.value.trim(),res=bd.querySelector("#aoRes");
    if(v.length<2){res.innerHTML='<p class="adm-off-em">Ketik minimal 2 huruf.</p>';return}
    findT=setTimeout(function(){sb.rpc("admin_official_find",{p_q:v}).then(function(r){
      if(r.error)return err(r.error);var a=r.data||[];
      res.innerHTML=a.length?a.map(function(x){return'<button type="button" class="adm-off-row" data-u="'+esc(x.id)+'" data-n="'+esc(x.nickname||"Pengguna")+'">'+av(x)+'<span class="adm-off-rb"><b>'+esc(x.nickname||"Pengguna")+'</b><small>'+(x.verified?'✓ Terverifikasi · ':'')+'Mulai / lanjutkan chat</small></span></button>'}).join(""):'<p class="adm-off-em">Tidak ada pengguna yang cocok.</p>'})},250)});
  try{q.focus({preventScroll:true})}catch(e){}
}
function loadThread(keep){
  if(!cur)return;
  sb.rpc("admin_official_thread",{p_user:cur.id,p_limit:200}).then(function(r){
    if(!cur)return;if(r.error)return err(r.error);
    var a=r.data||[],atEnd=bd.scrollHeight-bd.scrollTop-bd.clientHeight<80;
    bd.innerHTML=a.map(function(m){return'<div class="adm-off-ms'+(m.from_official?" me":"")+'">'+esc(m.body)+'<time>'+esc(hm(m.created_at))+(m.from_official&&m.read_at?" · dibaca":"")+'</time></div>'}).join("")||'<p class="adm-off-em">Belum ada pesan.</p>';
    if(!keep||atEnd)bd.scrollTop=bd.scrollHeight;
    if(a.some(function(m){return!m.from_official&&!m.read_at}))sb.rpc("admin_official_done",{p_user:cur.id}).then(unread)})}
function openThread(id,name){cur={id:id,name:name};tabs.hidden=true;fm.hidden=false;back.hidden=false;done.hidden=true;ti.textContent=name;sub.textContent="Membalas sebagai GoWithDME (✓ resmi)";bd.innerHTML='<p class="adm-off-em">Memuat…</p>';loadThread(false);setTimeout(function(){try{tx.focus({preventScroll:true})}catch(e){}},60)}
function toList(){cur=null;loadList()}
bd.addEventListener("click",function(e){var b=e.target.closest("[data-u]");if(b)openThread(b.dataset.u,b.dataset.n)});
tabs.addEventListener("click",function(e){var b=e.target.closest("[data-t]");if(!b)return;tab=b.dataset.t;[].forEach.call(tabs.children,function(x){x.setAttribute("aria-pressed",x===b)});loadList()});
back.addEventListener("click",toList);
fm.addEventListener("submit",function(e){e.preventDefault();var t=tx.value.trim();if(!t||!cur||busy)return;busy=true;sendB.disabled=true;
  sb.rpc("admin_official_reply",{p_user:cur.id,p_body:t}).then(function(r){busy=false;sendB.disabled=false;if(r.error)return err(r.error);tx.value="";tx.style.height="auto";loadThread(false);unread()})});
tx.addEventListener("input",function(){tx.style.height="auto";tx.style.height=Math.min(tx.scrollHeight,120)+"px"});
tx.addEventListener("keydown",function(e){if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing){e.preventDefault();fm.requestSubmit?fm.requestSubmit():fm.dispatchEvent(new Event("submit",{cancelable:true}))}});
function setOpen(v){open=v;box.hidden=!v;launch.setAttribute("aria-expanded",v);launch.classList.toggle("on",v);
  if(v){var sc=document.getElementById("admScrim");if(document.body.classList.contains("nav-open")&&sc)sc.click();cur?loadThread(true):loadList()}}
launch.addEventListener("click",function(){setOpen(!open)});
window.ADM_OFFICIAL={open:function(id,name){openThread(id,name);setOpen(true)}};
box.querySelector("#aoClose").addEventListener("click",function(){setOpen(false);try{launch.focus({preventScroll:true})}catch(e){}});
document.addEventListener("keydown",function(e){if(e.key==="Escape"&&open)setOpen(false)});
function tick(){if(document.hidden)return;if(open){cur?loadThread(true):loadList()}else unread()}
document.addEventListener("visibilitychange",function(){if(!document.hidden)tick()});
function allowed(){var R=window.RBAC;return Promise.resolve(window.IB_ADMIN_P).then(function(x){var a=x&&x.a;return!R||!a||R.can(a,"official.chat")},function(){return true})}
function start(){sb.auth.getSession().then(function(r){meId=r.data&&r.data.session&&r.data.session.user.id;if(!meId)return;
  allowed().then(function(ok){if(!ok)return;grp.hidden=false;unread();timer=setInterval(tick,POLL)})})}
var panel=document.getElementById("panel");
if(!panel||!panel.hidden)start();
else if(window.MutationObserver){var mo=new MutationObserver(function(){if(!panel.hidden){mo.disconnect();start()}});mo.observe(panel,{attributes:true,attributeFilter:["hidden"]})}
})();
