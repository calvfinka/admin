/* Panel Admin > WiFi Gratis (free.gowithdme.com): pantau perangkat tersambung, ambil tindakan, atur aturan, kelola iklan portal.
   Data hanya lewat RPC admin_wifi_* (supabase/wifi_admin.sql di repo free-gowithdme). Hanya PEMILIK (database menolak yang lain).
   Logika hitung/validasi ada di js/wifi-core.js (diuji tests/wifi.test.js). Tab: Langsung, Riwayat, Aturan, Iklan. */
(function(){
var box=document.getElementById("v_wifi"),W=window.GWM_Wifi;if(!box||!window.sb||!W)return;
var $=function(i){return document.getElementById(i)},NF=new Intl.NumberFormat("id-ID");
var S={tab:"live",live:null,daily:null,events:null,hist:null,hq:"",hd:7,hoff:0,rules:null,set:null,ads:null,ad:null,open:{},err:"",busy:false,t:0};
var DEVICON={};
function n(x){return NF.format(+x||0)}
function eh(e){var m=String(e&&e.message||e||"");
  if(/schema cache|Could not find|does not exist|PGRST202|42883/i.test(m))return"Fungsi belum ada di Supabase. Jalankan supabase/wifi_admin.sql (repo free-gowithdme) di SQL Editor.";
  if(/42501|Hanya pemilik|forbidden/i.test(m))return"Hanya pemilik yang boleh membuka WiFi Gratis.";return m||"Gagal memuat"}
function rpc(fn,a){return Promise.resolve(sb.rpc(fn,a||{})).then(function(r){if(r.error)throw r.error;return r.data})}
function say(t,bad){var m=$("wfMsg");if(m){m.textContent=t||"";m.className="meta"+(bad?" wf-bad":"")}}
function ask(o){return window.admAsk?admAsk(o):Promise.resolve(window.confirm((o.title||"")+"\n"+(o.text||"")))}
function badge(t,c){return'<span class="badge'+(c?" "+c:"")+'">'+esc(t)+"</span>"}
function kpi(l,v,sub){return'<div class="kp"><small>'+esc(l)+"</small><b>"+v+"</b>"+(sub?'<span class="kn">'+esc(sub)+"</span>":"")+"</div>"}
function card(t,body,sub){return'<div class="card sc"><h3>'+esc(t)+"</h3>"+(sub?'<p class="meta">'+sub+"</p>":"")+body+"</div>"}
function dm(s){var d=new Date(s+"T00:00:00"),M=["Jan","Feb","Mar","Apr","Mei","Jun","Jul","Agu","Sep","Okt","Nov","Des"];return isNaN(d)?s:d.getDate()+" "+M[d.getMonth()]}
function ft(iso){var d=new Date(iso);return isNaN(d)?"-":d.toLocaleString("id-ID",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}
function today(){return new Date(Date.now()+252e5).toISOString().slice(0,10)}
function hbars(items,total){var mx=Math.max.apply(null,items.map(function(i){return i[1]}).concat([1]));
  return items.length?'<div class="hb">'+items.map(function(i){return'<div class="hr"><span class="hl">'+esc(i[0])+'</span><span class="hv"><i style="width:'+Math.max(2,Math.round(i[1]/mx*100))+'%"></i></span><b>'+n(i[1])+(total?" <small>"+Math.round(i[1]/total*100)+"%</small>":"")+"</b></div>"}).join("")+"</div>":'<p class="meta">Belum ada data.</p>'}
function daily(rows){if(!rows||!rows.length)return"";var Wd=640,H=140,pl=30,pb=18,pt=6,w=Wd-pl,h=H-pb-pt,mx=Math.max.apply(null,rows.map(function(r){return Math.max(r.sessions,r.users)}).concat([1])),bw=w/rows.length,o="";
  [0,.5,1].forEach(function(f){var y=pt+h-h*f;o+='<line x1="'+pl+'" x2="'+Wd+'" y1="'+y+'" y2="'+y+'" class="gl"/><text x="'+(pl-5)+'" y="'+(y+4)+'" text-anchor="end">'+Math.round(mx*f)+"</text>"});
  rows.forEach(function(r,i){var x=pl+i*bw,a=r.sessions/mx*h,b=r.users/mx*h;o+="<g><title>"+dm(r.d)+": "+r.sessions+" sesi, "+r.users+" akun, unduh "+W.bytes(r.tx)+", unggah "+W.bytes(r.rx)+'</title><rect x="'+(x+1)+'" y="'+(pt+h-a)+'" width="'+Math.max(1,bw-2)+'" height="'+a+'" class="b1"/><rect x="'+(x+1)+'" y="'+(pt+h-b)+'" width="'+Math.max(1,bw-2)+'" height="'+b+'" class="b2"/></g>'});
  rows.forEach(function(r,i){if(i%Math.ceil(rows.length/7)===0||i===rows.length-1)o+='<text x="'+(pl+i*bw+bw/2)+'" y="'+(H-4)+'" text-anchor="middle">'+dm(r.d)+"</text>"});
  return'<div class="ch"><svg viewBox="0 0 '+Wd+" "+H+'" role="img" aria-label="Sesi dan akun per hari">'+o+'</svg></div><p class="lg"><i class="b1"></i>Sesi login <i class="b2"></i>Akun unik</p>'}

/* ---------- Langsung ---------- */
function devCard(d,now){var blk=d.blocked_mac||d.blocked_user,sg=W.signal(d.signal),open=S.open["d"+d.mac];
  var top=d.top||[],id=esc(d.mac);
  var meta=[d.email&&d.nickname?esc(d.email):"",d.hostname?esc(d.hostname):"",'<span class="wf-mono">'+id+"</span>",d.ip?esc(d.ip):""].filter(Boolean).join(" · ");
  var acts=d.code?'<button class="btn sm" data-wf="kick" data-code="'+esc(d.code)+'" type="button">Putuskan</button><button class="btn sm" data-wf="ext" data-code="'+esc(d.code)+'" data-min="30" type="button">+30 mnt</button><button class="btn sm" data-wf="ext" data-code="'+esc(d.code)+'" data-min="60" type="button">+60 mnt</button>':"";
  acts+=d.blocked_mac?'<button class="btn sm" data-wf="unblock_mac" data-mac="'+id+'" type="button">Buka blokir perangkat</button>':'<button class="btn ghost sm" data-wf="block_mac" data-mac="'+id+'" data-name="'+esc(W.who(d))+'" type="button">Blokir perangkat</button>';
  if(d.user_id)acts+=d.blocked_user?'<button class="btn sm" data-wf="unblock_user" data-user="'+esc(d.user_id)+'" type="button">Buka blokir akun</button>':'<button class="btn ghost sm" data-wf="block_user" data-user="'+esc(d.user_id)+'" data-name="'+esc(W.who(d))+'" type="button">Blokir akun</button>';
  return'<div class="wf-dev'+(blk?" blk":"")+'"><div class="wf-dh"><b>'+esc(W.who(d))+"</b>"+(d.code?badge("Sudah login","pub"):badge("Belum login"))+(blk?badge("Diblokir","adm"):"")+"</div><p class=\"meta\">"+meta+"</p>"+
    '<div class="wf-nums"><span><small>Unduh</small><b>'+W.bytes(d.tx)+"</b></span><span><small>Unggah</small><b>"+W.bytes(d.rx)+"</b></span><span><small>Tersambung</small><b>"+W.dur(d.connected_s)+"</b></span><span><small>Sisa sesi</small><b>"+(d.code?W.left(d.exp,now):"-")+'</b></span><span><small>Sinyal</small><b class="'+sg.c+'">'+esc(sg.t)+"</b></span><span><small>Permintaan DNS</small><b>"+n(d.dns)+(d.dns_blocked?" <small>("+n(d.dns_blocked)+" diblokir)</small>":"")+"</b></span></div>"+
    (d.code&&top.length?'<button class="lnk" data-wf="tog" data-k="d'+id+'" type="button">'+(open?"Sembunyikan":"Lihat")+" situs yang dibuka ("+top.length+")</button>"+(open?hbars(top):""):"")+
    '<div class="row wf-acts">'+acts+"</div></div>"}
function viewLive(){var L=S.live,now=Date.now();if(!L)return'<p class="meta">Memuat…</p>';
  var sm=W.summary(L.devices),st=L.stats||{},t=L.today||{};
  var gw=card("Gateway",'<div class="wf-gw">'+(L.online?badge("Online","pub"):badge("Offline","adm"))+'<span class="meta">Laporan terakhir '+esc(W.ago(L.updated_at))+(st.versi?" · agen v"+esc(st.versi):"")+(st.iface?" · kartu "+esc(st.iface):"")+(st.uptime_s?" · hidup "+W.dur(st.uptime_s):"")+"</span></div>"+
    (L.online?"":'<p class="meta">Gateway tidak melapor. Cek apakah perangkatnya menyala dan agen jalan: <code>sudo systemctl status wifi-gateway</code>. Pastikan agen versi 2 terpasang (<code>sudo bash install.sh</code>).</p>'));
  var k='<div class="kps">'+kpi("Tersambung sekarang",n(sm.all),n(sm.login)+" login · "+n(sm.guest)+" belum")+kpi("Sesi hari ini",n(t.sessions),n(t.users)+" akun unik")+kpi("Unduh hari ini",W.bytes(t.tx),"Dikirim ke HP tamu")+kpi("Unggah hari ini",W.bytes(t.rx),"Diterima dari HP tamu")+"</div>";
  var list=L.devices.length?L.devices.map(function(d){return devCard(d,now)}).join(""):'<p class="meta">Belum ada perangkat tersambung ke "GoWithDME Free".</p>';
  var head='<div class="wf-lh"><h3>Perangkat tersambung</h3>'+(sm.login?'<button class="btn ghost sm" data-wf="kick_all" type="button">Putuskan semua</button>':"")+"</div>";
  return gw+k+'<div class="card sc">'+head+'<p class="meta">Diperbarui otomatis tiap 10 detik. Unduh dan unggah dihitung sejak sesi login dibuka. Situs yang dibuka diringkas per domain induk dan hanya dicatat untuk yang sudah login.</p>'+list+"</div>"+
    (S.daily?card("14 hari terakhir",daily(S.daily),"Jumlah sesi login dan akun unik per hari (WIB)."):"")}

/* ---------- Riwayat ---------- */
var KIND={masuk:["Masuk","pub"],putus:["Putus",""],idle:["Idle",""],ditolak:["Ditolak","adm"],gateway_mulai:["Gateway menyala",""]};
function evRow(e){var k=KIND[e.kind]||[e.kind.replace(/^admin_/,"Admin: ").replace(/_/g," "),e.kind.indexOf("admin_")===0?"adm":""];
  var det=e.detail||{};var tx=det.alasan?det.alasan:(e.kind.indexOf("admin_")===0?(det.alasan||""):"");
  return'<div class="wf-ev"><span class="wf-t">'+esc(ft(e.at))+"</span>"+badge(k[0],k[1])+'<span class="wf-w">'+esc(e.nickname||e.email||e.mac||"")+(e.ip?' <small>'+esc(e.ip)+"</small>":"")+(tx?' <small>'+esc(tx)+"</small>":"")+"</span></div>"}
function sesRow(r){var op=S.open["s"+r.code],ts=Date.parse(r.started_at),te=r.ended_at?Date.parse(r.ended_at):Date.parse(r.last_seen),active=!r.ended_at&&Date.now()-Date.parse(r.last_seen)<60000;
  return'<div class="wf-ses"><button class="wf-sh" data-wf="tog" data-k="s'+esc(r.code)+'" type="button"><span><b>'+esc(r.nickname||r.email||r.hostname||r.mac||"Perangkat")+"</b>"+(active?badge("Aktif","pub"):"")+'<small>'+esc(ft(r.started_at))+" · "+W.dur((te-ts)/1000)+(r.end_reason?" · "+esc(r.end_reason):"")+"</small></span><span class=\"wf-sz\">"+W.bytes(r.tx_bytes)+" <small>unduh</small></span></button>"+
    (op?'<div class="wf-sd"><p class="meta">'+[r.email&&r.nickname?esc(r.email):"",r.hostname?esc(r.hostname):"",'<span class="wf-mono">'+esc(r.mac||"")+"</span>",esc(r.ip||"")].filter(Boolean).join(" · ")+"</p>"+
      '<div class="wf-nums"><span><small>Unduh</small><b>'+W.bytes(r.tx_bytes)+"</b></span><span><small>Unggah</small><b>"+W.bytes(r.rx_bytes)+"</b></span><span><small>DNS</small><b>"+n(r.dns_queries)+"</b></span><span><small>Diblokir</small><b>"+n(r.dns_blocked)+"</b></span></div>"+
      "<h4 class=\"si-h4\">Situs yang dibuka</h4>"+hbars((r.top_domains||[]).slice(0,15))+"</div>":"")+"</div>"}
function viewHist(){var H=S.hist;
  var bar='<div class="wf-fl"><label class="f"><span>Cari akun, perangkat, MAC, atau IP</span><input id="wfQ" type="search" maxlength="60" value="'+esc(S.hq)+'" autocomplete="off"></label><div class="bar" id="wfD">'+[7,30,90].map(function(d){return'<button class="tab'+(S.hd===d?" on":"")+'" data-wf="days" data-d="'+d+'" type="button">'+d+" hari</button>"}).join("")+"</div></div>";
  var rows=H?H.rows.map(sesRow).join(""):'<p class="meta">Memuat…</p>';
  var more=H&&H.total>S.hoff+H.rows.length?'<button class="btn ghost sm" data-wf="more" type="button">Muat lebih banyak</button>':"";
  var evs=S.events?(S.events.length?S.events.map(evRow).join(""):'<p class="meta">Belum ada kejadian.</p>'):'<p class="meta">Memuat…</p>';
  return card("Riwayat sesi",bar+(H?'<p class="meta">'+n(H.total)+" sesi pada periode ini. Ketuk satu sesi untuk rincian."+"</p>":"")+'<div id="wfRows">'+rows+"</div>"+more)+card("Kejadian terbaru",'<div class="wf-evs">'+evs+"</div>","Masuk, putus, idle, ditolak, dan tindakan admin.")}

/* ---------- Aturan ---------- */
function setRow(k,label,hint,unit){var v=(S.set||{})[k];return'<label class="f"><span>'+esc(label)+'</span><span class="wf-in"><input data-wset="'+k+'" type="number" inputmode="numeric" min="1" value="'+esc(v==null?"":v)+'"><em>'+unit+"</em></span><small>"+esc(hint)+"</small></label>"}
function swRow(k,label,hint){var on=(S.set||{})[k]==="1";return'<label class="wf-sw"><input type="checkbox" data-wsw="'+k+'"'+(on?" checked":"")+'><span><b>'+esc(label)+"</b><small>"+esc(hint)+"</small></span></label>"}
function viewRules(){var R=S.rules;if(!R||!S.set)return'<p class="meta">Memuat…</p>';
  var set=card("Pengaturan sesi",setRow("ttl_minutes","Durasi sesi","Setelah ini tamu wajib login lagi (10 sampai 1440).","menit")+setRow("idle_minutes","Putus bila diam","Sesi diputus bila tidak ada aktivitas (2 sampai 240).","menit")+setRow("retention_days","Simpan riwayat","Riwayat sesi dan kejadian yang lebih lama dihapus otomatis (1 sampai 365).","hari")+
    swRow("log_domains","Catat situs yang dibuka","Ringkasan domain induk per sesi login (mis. youtube.com 120x). Matikan bila tidak mau mencatat sama sekali.")+swRow("ads_walled","Buka tautan iklan sebelum login","Domain tautan iklan yang tayang ikut digratiskan di DNS agar bisa diketuk sebelum login."),"Perubahan tersimpan otomatis dan dipakai gateway dalam ±10 detik.");
  var dom=R.domains.map(function(r){return'<div class="wf-rl">'+badge(r.kind==="block"?"Blokir":"Gratis",r.kind==="block"?"adm":"pub")+"<b>"+esc(r.domain)+"</b><small>"+esc(r.note||"")+'</small><button class="btn ghost sm" data-wf="rdel" data-d="'+esc(r.domain)+'" type="button">Hapus</button></div>'}).join("")||'<p class="meta">Belum ada aturan domain.</p>';
  var rule=card("Aturan domain",'<div class="wf-add"><label class="f"><span>Domain</span><input id="wfDom" maxlength="100" placeholder="contoh.com" autocapitalize="none" autocomplete="off" spellcheck="false"></label><label class="f"><span>Jenis</span><select id="wfKind"><option value="block">Blokir (tidak bisa dibuka)</option><option value="allow">Gratis tanpa login</option></select></label><label class="f"><span>Catatan (opsional)</span><input id="wfNote" maxlength="120"></label><button class="btn pri sm" data-wf="radd" type="button">Tambah</button></div>'+dom,
    "Blokir berlaku untuk semua subdomain dan semua tamu. Gratis = bisa dibuka sebelum login (hati-hati, situs itu jadi terbuka untuk siapa saja).");
  var bl=R.blocks.map(function(b){var nm=b.kind==="mac"?(b.hostname?esc(b.hostname)+' <span class="wf-mono">'+esc(b.value)+"</span>":'<span class="wf-mono">'+esc(b.value)+"</span>"):esc(b.nickname||b.email||b.value);
    return'<div class="wf-rl">'+badge(b.kind==="mac"?"Perangkat":"Akun","adm")+"<b>"+nm+"</b><small>"+esc(b.reason||"")+" "+esc(ft(b.created_at))+'</small><button class="btn sm" data-wf="'+(b.kind==="mac"?"unblock_mac":"unblock_user")+'" data-'+(b.kind==="mac"?"mac":"user")+'="'+esc(b.value)+'" type="button">Buka blokir</button></div>'}).join("")||'<p class="meta">Tidak ada perangkat atau akun yang diblokir.</p>';
  return set+rule+card("Diblokir","<div>"+bl+"</div>","Blokir perangkat memutus semua sesi di perangkat itu dan menolak sesi baru. Blokir akun berlaku di semua perangkat akun itu.")}

/* ---------- Iklan ---------- */
var STT={live:["Tayang","pub"],scheduled:["Terjadwal",""],ended:["Berakhir",""],off:["Nonaktif",""]};
function adPrev(a){var L={ad:"Iklan",sponsor:"Sponsor",partner:"Partner",promo:"Promo"};return'<div class="wf-adp" data-t="'+esc(a.tone||"brand")+'"><span class="lb">'+esc(L[a.label]||"Iklan")+"</span><span><b>"+esc(a.title||"Judul iklan")+"</b>"+(a.body?"<small>"+esc(a.body)+"</small>":"")+"</span></div>"}
function adRow(a){var s=W.adStatus(a,today()),st=STT[s];return'<div class="wf-ad">'+adPrev(a)+'<div class="wf-am"><div>'+badge(st[0],st[1])+badge(a.slot==="top"?"Atas":"Bawah login")+'<small>Bobot '+a.weight+(a.starts_on||a.ends_on?" · "+esc(a.starts_on||"…")+" s/d "+esc(a.ends_on||"…"):"")+"</small></div>"+
  '<div class="wf-nums"><span><small>Tayang 7 hari</small><b>'+n(a.views_7)+"</b></span><span><small>Klik 7 hari</small><b>"+n(a.clicks_7)+"</b></span><span><small>Rasio klik</small><b>"+W.ctr(a.views_7,a.clicks_7)+"%</b></span><span><small>Total klik</small><b>"+n(a.clicks)+'</b></span></div>'+
  '<div class="row"><button class="btn sm" data-wf="aedit" data-id="'+esc(a.id)+'" type="button">Ubah</button><button class="btn sm" data-wf="atog" data-id="'+esc(a.id)+'" type="button">'+(a.active?"Nonaktifkan":"Aktifkan")+'</button><button class="btn ghost sm" data-wf="adel" data-id="'+esc(a.id)+'" type="button">Hapus</button></div></div></div>'}
function adForm(a){a=a||{slot:"top",label:"ad",tone:"brand",weight:5,active:true};
  var opt=function(l,v){return l.map(function(x){return'<option value="'+x[0]+'"'+(x[0]===v?" selected":"")+">"+x[1]+"</option>"}).join("")};
  return'<div class="card sc" id="wfAdForm"><h3>'+(a.id?"Ubah iklan":"Iklan baru")+'</h3><input type="hidden" id="wfAid" value="'+esc(a.id||"")+'">'+
    '<label class="f"><span>Tempat</span><select id="wfAs">'+W.SLOTS.map(function(s){return'<option value="'+s.key+'"'+(s.key===a.slot?" selected":"")+">"+esc(s.name)+"</option>"}).join("")+'</select><small>'+esc((W.SLOTS.filter(function(s){return s.key===a.slot})[0]||W.SLOTS[0]).desc)+"</small></label>"+
    '<label class="f"><span>Judul (2 sampai 60)</span><input id="wfAt" maxlength="60" value="'+esc(a.title||"")+'"></label><label class="f"><span>Teks pendukung (opsional, maks 140)</span><input id="wfAb" maxlength="140" value="'+esc(a.body||"")+'"></label>'+
    '<label class="f"><span>Tautan (https://)</span><input id="wfAu" maxlength="500" inputmode="url" autocapitalize="none" value="'+esc(a.url||"")+'" placeholder="https://"></label>'+
    '<div class="wf-2"><label class="f"><span>Label</span><select id="wfAl">'+opt(W.LABELS,a.label)+'</select></label><label class="f"><span>Warna</span><select id="wfAc">'+opt(W.TONES,a.tone)+'</select></label><label class="f"><span>Bobot (1-10)</span><input id="wfAw" type="number" min="1" max="10" value="'+esc(a.weight)+'"></label></div>'+
    '<div class="wf-2"><label class="f"><span>Mulai (opsional)</span><input id="wfAst" type="date" value="'+esc(a.starts_on||"")+'"></label><label class="f"><span>Selesai (opsional)</span><input id="wfAen" type="date" value="'+esc(a.ends_on||"")+'"></label></div>'+
    '<label class="wf-sw"><input type="checkbox" id="wfAa"'+(a.active!==false?" checked":"")+'><span><b>Aktif</b><small>Tayang di portal dalam ±5 menit setelah disimpan.</small></span></label>'+
    '<p class="meta">Pratinjau:</p><div id="wfAp">'+adPrev(a)+'</div><p class="meta wf-bad" id="wfAe"></p><div class="row"><button class="btn pri" data-wf="asave" type="button">Simpan</button><button class="btn ghost" data-wf="acancel" type="button">Batal</button></div></div>'}
function viewAds(){var A=S.ads;if(!A)return'<p class="meta">Memuat…</p>';
  var tv=0,tc=0;A.forEach(function(a){tv+=+a.views_7||0;tc+=+a.clicks_7||0});
  var k='<div class="kps">'+kpi("Iklan tayang",n(A.filter(function(a){return W.adStatus(a,today())==="live"}).length),"dari "+n(A.length)+" iklan")+kpi("Tayang 7 hari",n(tv),"Kali tampil di portal")+kpi("Klik 7 hari",n(tc),W.ctr(tv,tc)+"% rasio klik")+"</div>";
  return k+(S.ad?adForm(S.ad==="new"?null:S.ad):'<div class="row"><button class="btn pri" data-wf="anew" type="button">+ Iklan baru</button></div>')+card("Daftar iklan",A.map(adRow).join("")||'<p class="meta">Belum ada iklan. Ketuk Iklan baru.</p>',"Selalu berlabel (Iklan/Sponsor/Partner/Promo). Satu iklan dipilih acak menurut bobot tiap portal dibuka. Tautan memakai https:// dan tanpa gambar, supaya ringan dan tetap aman di WiFi.")}

/* ---------- kerangka ---------- */
function render(){var b=$("wfBody");if(!b)return;
  [].forEach.call(document.querySelectorAll("#wfTabs .tab"),function(x){x.classList.toggle("on",x.dataset.t===S.tab)});
  if(S.err){b.innerHTML='<div class="card sc"><p class="wf-bad">'+esc(S.err)+'</p><div class="row"><button class="btn sm" data-wf="reload" type="button">Coba lagi</button></div></div>';return}
  var keep=document.activeElement&&document.activeElement.id==="wfQ";
  b.innerHTML=S.tab==="live"?viewLive():S.tab==="hist"?viewHist():S.tab==="rules"?viewRules():viewAds();
  if(keep&&$("wfQ")){var q=$("wfQ");q.focus();q.setSelectionRange(q.value.length,q.value.length)}}
function load(){var t=S.tab,P;S.err="";
  if(t==="live")P=Promise.all([rpc("admin_wifi_live"),S.daily?Promise.resolve(S.daily):rpc("admin_wifi_daily",{p_days:14})]).then(function(r){S.live=r[0];S.daily=r[1]});
  else if(t==="hist")P=Promise.all([rpc("admin_wifi_history",{p_days:S.hd,p_q:S.hq||null,p_limit:40,p_offset:0}),rpc("admin_wifi_events",{p_limit:40})]).then(function(r){S.hist=r[0];S.hoff=0;S.events=r[1]});
  else if(t==="rules")P=Promise.all([rpc("admin_wifi_rules"),rpc("admin_wifi_settings")]).then(function(r){S.rules=r[0];S.set=r[1]});
  else P=rpc("admin_wifi_ads").then(function(r){S.ads=r});
  return P.then(render,function(e){S.err=eh(e);render()})}
function act(a,args,okMsg){return rpc("admin_wifi_action",{p_action:a,p_args:args}).then(function(){say(okMsg||"Tersimpan.");S.daily=null;S.rules=null;return load()},function(e){say(eh(e),true)})}
function adVals(){return{id:$("wfAid").value||null,slot:$("wfAs").value,title:$("wfAt").value,body:$("wfAb").value,label:$("wfAl").value,url:$("wfAu").value,tone:$("wfAc").value,weight:+$("wfAw").value,starts_on:$("wfAst").value||null,ends_on:$("wfAen").value||null,active:$("wfAa").checked}}

box.addEventListener("click",function(ev){var b=ev.target.closest("button");if(!b)return;
  if(b.closest("#wfTabs")&&b.dataset.t){S.tab=b.dataset.t;S.ad=null;load();return}
  var a=b.dataset.wf;if(!a)return;
  if(a==="reload"){load()}
  else if(a==="tog"){S.open[b.dataset.k]=!S.open[b.dataset.k];render()}
  else if(a==="kick")ask({title:"Putuskan sesi?",text:"Perangkat ini harus login lagi untuk memakai internet.",ok:"Putuskan"}).then(function(ok){if(ok)act("kick",{code:b.dataset.code},"Sesi diputus.")});
  else if(a==="kick_all")ask({title:"Putuskan semua sesi?",text:"Semua tamu yang sedang login harus login lagi.",ok:"Putuskan semua"}).then(function(ok){if(ok)act("kick_all",{},"Semua sesi diputus.")});
  else if(a==="ext")act("extend",{code:b.dataset.code,minutes:+b.dataset.min},"Sesi diperpanjang "+b.dataset.min+" menit.");
  else if(a==="block_mac")ask({title:"Blokir perangkat",text:'Blokir "'+b.dataset.name+'"? Semua sesinya diputus dan tidak bisa memakai WiFi sampai dibuka.',input:true,ph:"Alasan (opsional)",ok:"Blokir"}).then(function(why){if(why!==false&&why!==null&&why!==undefined)act("block_mac",{mac:b.dataset.mac,reason:typeof why==="string"?why:""},"Perangkat diblokir.")});
  else if(a==="block_user")ask({title:"Blokir akun",text:'Blokir "'+b.dataset.name+'" dari WiFi gratis di semua perangkat?',input:true,ph:"Alasan (opsional)",ok:"Blokir"}).then(function(why){if(why!==false&&why!==null&&why!==undefined)act("block_user",{user_id:b.dataset.user,reason:typeof why==="string"?why:""},"Akun diblokir.")});
  else if(a==="unblock_mac")act("unblock_mac",{mac:b.dataset.mac},"Blokir perangkat dibuka.");
  else if(a==="unblock_user")act("unblock_user",{user_id:b.dataset.user},"Blokir akun dibuka.");
  else if(a==="days"){S.hd=+b.dataset.d;load()}
  else if(a==="more"){S.hoff+=40;rpc("admin_wifi_history",{p_days:S.hd,p_q:S.hq||null,p_limit:40,p_offset:S.hoff}).then(function(r){S.hist.rows=S.hist.rows.concat(r.rows);S.hist.total=r.total;S.hoff=S.hist.rows.length-r.rows.length;render()},function(e){say(eh(e),true)})}
  else if(a==="radd"){var d=W.normDomain($("wfDom").value);if(!d||d==="gowithdme.com"&&$("wfKind").value==="block")return say("Isi nama domain yang sah, contoh: contoh.com",true);
    rpc("admin_wifi_rule_save",{p_domain:d,p_kind:$("wfKind").value,p_note:$("wfNote").value||null}).then(function(){say("Aturan ditambahkan.");return load()},function(e){say(eh(e),true)})}
  else if(a==="rdel")rpc("admin_wifi_rule_delete",{p_domain:b.dataset.d}).then(function(){say("Aturan dihapus.");return load()},function(e){say(eh(e),true)});
  else if(a==="anew"){S.ad="new";render()}
  else if(a==="acancel"){S.ad=null;render()}
  else if(a==="aedit"){S.ad=S.ads.filter(function(x){return x.id===b.dataset.id})[0]||null;render();var f=$("wfAdForm");if(f&&f.scrollIntoView)f.scrollIntoView({behavior:"smooth",block:"start"})}
  else if(a==="atog"){var ad=S.ads.filter(function(x){return x.id===b.dataset.id})[0];if(ad)rpc("admin_wifi_ad_toggle",{p_id:ad.id,p_active:!ad.active}).then(function(){return load()},function(e){say(eh(e),true)})}
  else if(a==="adel"){var d2=S.ads.filter(function(x){return x.id===b.dataset.id})[0];if(d2)ask({title:"Hapus iklan?",text:'"'+d2.title+'" dihapus permanen beserta statistiknya. Untuk berhenti sementara, pakai Nonaktifkan.',ok:"Hapus"}).then(function(ok){if(ok)rpc("admin_wifi_ad_delete",{p_id:d2.id}).then(function(){return load()},function(e){say(eh(e),true)})})}
  else if(a==="asave"){var v=adVals(),er=W.checkAd(v);$("wfAe").textContent=er;if(er)return;
    rpc("admin_wifi_ad_save",{p_id:v.id,p_slot:v.slot,p_title:v.title,p_body:v.body,p_label:v.label,p_url:v.url,p_tone:v.tone,p_weight:v.weight,p_starts:v.starts_on,p_ends:v.ends_on,p_active:v.active}).then(function(){S.ad=null;say("Iklan tersimpan.");return load()},function(e){$("wfAe").textContent=eh(e)})}});
box.addEventListener("input",function(ev){var t=ev.target;
  if(t.id==="wfQ"){clearTimeout(S.qt);S.qt=setTimeout(function(){S.hq=t.value.trim();rpc("admin_wifi_history",{p_days:S.hd,p_q:S.hq||null,p_limit:40,p_offset:0}).then(function(r){S.hist=r;S.hoff=0;render()},function(e){say(eh(e),true)})},350)}
  else if(t.closest&&t.closest("#wfAdForm")){var p=$("wfAp");if(p)p.innerHTML=adPrev(adVals())}});
box.addEventListener("change",function(ev){var t=ev.target,k=t.dataset.wset||t.dataset.wsw;
  if(t.id==="wfAs"){var d=W.SLOTS.filter(function(s){return s.key===t.value})[0];var sm=t.parentNode.querySelector("small");if(sm&&d)sm.textContent=d.desc;return}
  if(!k)return;var val=t.dataset.wsw?(t.checked?"1":"0"):String(t.value).trim();
  rpc("admin_wifi_setting_set",{p_key:k,p_value:val}).then(function(){S.set[k]=val;say("Pengaturan tersimpan.")},function(e){say(eh(e),true);return load()})});
document.addEventListener("click",function(ev){var b=ev.target.closest("button[data-v]");if(b&&b.dataset.v==="wifi")setTimeout(function(){S.live=null;load()},0)});
setInterval(function(){if(!box.hidden&&S.tab==="live"&&!document.hidden&&!S.busy&&!S.err){S.busy=true;rpc("admin_wifi_live").then(function(r){S.live=r;S.busy=false;if(S.tab==="live"&&!box.hidden)render()},function(){S.busy=false})}},10000);
window.ADM_WIFI={reload:load};
})();
