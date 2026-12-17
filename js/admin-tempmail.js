/* Menu Temp Mail (khusus Pemilik): ringkasan, daftar kotak masuk, batas & daftar blokir.
   Lewat Worker tempmail-inbox1 (POST /admin). Worker memeriksa Pemilik lewat Supabase, sama seperti menu Email. */
(function(){
var view=document.getElementById("v_tempmail"),body=document.getElementById("tmBody");
if(!view||!body||!window.sb)return;
var API=(window.IB_CONFIG&&window.IB_CONFIG.TEMPMAIL_API)||"https://tempmail-inbox1.calvfinka.workers.dev/admin";
var CATS={otp:"Kode",verify:"Verifikasi",promo:"Promo",other:"Lainnya"};
var tab="ringkas",cursor=null,loaded=false;

var st=document.createElement("style");
st.textContent=".tm-kpi{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin-bottom:12px}"+
".tm-kpi div{background:var(--s1);border:1px solid var(--line);border-radius:14px;padding:12px 14px}"+
".tm-kpi b{display:block;font-size:24px;letter-spacing:-.02em}.tm-kpi small{color:var(--mute);font-size:12px}"+
".tm-day{display:grid;grid-template-columns:78px 1fr 44px;gap:10px;align-items:center;padding:6px 0;font-size:13px}"+
".tm-bar{display:flex;height:10px;border-radius:99px;overflow:hidden;background:var(--s1);border:1px solid var(--line)}"+
".tm-bar i{display:block;height:100%}.tm-otp{background:#f59e0b}.tm-verify{background:#3b82f6}.tm-promo{background:#a855f7}.tm-other{background:#a8a29e}"+
".tm-leg{display:flex;flex-wrap:wrap;gap:12px;font-size:12px;color:var(--mute);margin:4px 0 10px}"+
".tm-leg span:before{content:'';display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:5px;background:currentColor}"+
".tm-row{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--line);flex-wrap:wrap}"+
".tm-row>div{min-width:0;flex:1 1 200px}.tm-row b{display:block;word-break:break-all;font-size:14px}.tm-row small{color:var(--mute);font-size:12px}"+
".tm-sub{margin:6px 0 2px 10px;padding-left:10px;border-left:2px solid var(--line);font-size:13px}.tm-sub p{margin:4px 0}"+
".tm-tag{display:inline-block;font-size:11px;font-weight:600;padding:2px 8px;border-radius:99px;background:var(--s1);border:1px solid var(--line);margin-left:6px}"+
".tm-f{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));margin-bottom:12px}"+
".tm-f label,.tm-w label{display:block;font-size:13px;font-weight:600}.tm-f input[type=number]{width:100%;margin-top:4px}.tm-w textarea{width:100%;margin-top:4px;min-height:84px;font:inherit;font-size:13px}"+
".tm-w{margin-bottom:12px}.tm-w small{display:block;color:var(--mute);font-weight:400;font-size:12px}";
document.head.appendChild(st);

body.innerHTML='<div class="seg" id="tmTabs"><button class="tab on" data-t="ringkas" type="button">Ringkasan</button>'+
 '<button class="tab" data-t="kunjung" type="button">Pengunjung</button><button class="tab" data-t="kotak" type="button">Kotak masuk</button><button class="tab" data-t="atur" type="button">Batas &amp; blokir</button></div>'+
 '<div id="tmPane"><p class="meta">Memuat…</p></div>';
var pane=document.getElementById("tmPane"),tabs=document.getElementById("tmTabs");

function h(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e}
function call(d){
  return window.sb.auth.getSession().then(function(r){
    var s=r.data&&r.data.session;if(!s)throw new Error("Sesi habis, masuk ulang.");
    return fetch(API,{method:"POST",headers:{authorization:"Bearer "+s.access_token,"content-type":"application/json"},body:JSON.stringify(d)})
  }).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||r.status);return j})});
}
function dt(t){try{return new Date(t).toLocaleString("id-ID",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}catch(e){return""}}
function left(t){if(!t)return"";var m=Math.round((t-Date.now())/60000);return m<=0?"segera hilang":m<60?m+" mnt lagi":Math.round(m/60)+" jam lagi"}
function subj(s){
  return String(s||"(tanpa subjek)").replace(/(\?=)\s+(=\?)/g,"$1$2").replace(/=\?([\w-]+)\?([bBqQ])\?([^?]*)\?=/g,function(x,cs,e,t){
    try{
      if(e.toLowerCase()==="b"){var b=atob(t);return new TextDecoder(cs).decode(Uint8Array.from(b,function(c){return c.charCodeAt(0)}))}
      var q=t.replace(/_/g," "),a=[];
      for(var i=0;i<q.length;i++){if(q[i]==="="&&/^[0-9A-Fa-f]{2}$/.test(q.substr(i+1,2))){a.push(parseInt(q.substr(i+1,2),16));i+=2}else a.push(q.charCodeAt(i)&255)}
      return new TextDecoder(cs).decode(new Uint8Array(a));
    }catch(err){return x}
  });
}
function fail(e){pane.textContent="";pane.appendChild(h("p","meta","Gagal memuat: "+e.message))}
function tag(c){var t=h("span","tm-tag",CATS[c]||CATS.other);return t}

/* ---- Pengunjung ---- */
function drawVisits(j){
  pane.textContent="";
  if(j.error){pane.appendChild(h("p","meta",j.error));return}
  var tot=j.days.reduce(function(a,d){return a+d.n},0);
  pane.appendChild(h("p","meta",tot+" kunjungan dalam 30 hari terakhir"));
  var nama;try{nama=new Intl.DisplayNames(["id"],{type:"region"})}catch(e){}
  [["Per hari",j.days],["Negara teratas",j.countries],["Halaman",j.pages]].forEach(function(g){
    pane.appendChild(h("h3","",g[0]));
    var max=Math.max.apply(null,[1].concat(g[1].map(function(x){return x.n})));
    g[1].forEach(function(x){
      var label=x.k;
      if(g[0]==="Negara teratas")try{label=nama.of(x.k)||x.k}catch(e){}
      var r=h("div","tm-day"),bar=h("div","tm-bar"),i=h("i","tm-verify");
      i.style.width=(x.n/max*100)+"%";bar.appendChild(i);
      r.appendChild(h("span","",label));r.appendChild(bar);r.appendChild(h("b","",x.n));pane.appendChild(r);
    });
  });
}

/* ---- Ringkasan ---- */
function drawSummary(j){
  pane.textContent="";
  var tot=0,blk=0,max=1;
  j.stats.forEach(function(d){tot+=d.total;blk+=d.blocked;if(d.total>max)max=d.total});
  var k=h("div","tm-kpi");
  [[j.active+(j.more?"+":""),"Kotak masuk aktif"],[j.stats[0].total,"Pesan hari ini"],[tot,"Pesan 7 hari"],[blk,"Diblokir 7 hari"]].forEach(function(x){
    var d=h("div");d.appendChild(h("b","",String(x[0])));d.appendChild(h("small","",x[1]));k.appendChild(d)});
  pane.appendChild(k);
  var c=h("div","card");c.appendChild(h("h3","","Pesan masuk per hari"));
  var lg=h("div","tm-leg");
  [["otp","#f59e0b"],["verify","#3b82f6"],["promo","#a855f7"],["other","#a8a29e"]].forEach(function(x){var s=h("span","",CATS[x[0]]);s.style.color=x[1];lg.appendChild(s)});
  c.appendChild(lg);
  j.stats.forEach(function(d){
    var r=h("div","tm-day");r.appendChild(h("span","",d.day.slice(5)));
    var bar=h("div","tm-bar");
    ["otp","verify","promo","other"].forEach(function(cat){if(d[cat]){var i=h("i","tm-"+cat);i.style.width=(d[cat]/max*100)+"%";i.title=CATS[cat]+": "+d[cat];bar.appendChild(i)}});
    r.appendChild(bar);r.appendChild(h("b","",String(d.total)));c.appendChild(r)});
  pane.appendChild(c);
  var s=j.settings;
  pane.appendChild(h("p","meta","Batas aktif: maks "+s.maxPerInbox+" pesan per alamat · hapus otomatis "+s.ttlHours+" jam · isi pesan maks "+s.maxBodyKB+" KB · "+(s.enabled?"layanan menyala":"LAYANAN MATI")+"."));
}

/* ---- Kotak masuk ---- */
function drawRows(rows,append){
  if(!append)pane.textContent="";
  var box=pane.querySelector("[data-rows]");
  if(!box){box=h("div","card");box.dataset.rows="1";box.appendChild(h("h3","","Kotak masuk aktif"));
    box.appendChild(h("p","meta","Hanya metadata (pengirim, subjek, kategori). Isi pesan tidak ditampilkan."));pane.appendChild(box)}
  if(!rows.length&&!append)box.appendChild(h("p","meta","Belum ada kotak masuk aktif."));
  rows.forEach(function(x){
    var r=h("div","tm-row"),d=h("div");
    var b=h("b","",x.email);b.appendChild(tag(x.cat));d.appendChild(b);
    d.appendChild(h("small","",x.n+" pesan · terakhir "+dt(x.last)+" · "+left(x.expires)));
    r.appendChild(d);
    var a=h("div");a.style.cssText="flex:none;display:flex;gap:6px";
    var o=h("button","btn ghost sm","Buka");o.type="button";o.dataset.a="buka";o.dataset.e=x.email;
    var z=h("button","btn ghost sm","Hapus");z.type="button";z.dataset.a="hapus";z.dataset.e=x.email;
    a.appendChild(o);a.appendChild(z);r.appendChild(a);
    var sub=h("div","tm-sub");sub.hidden=true;r.style.position="relative";
    box.appendChild(r);box.appendChild(sub);r._sub=sub;r.dataset.e=x.email;
  });
  var old=pane.querySelector("[data-more]");if(old)old.remove();
  if(cursor){var m=h("button","btn ghost sm","Muat lebih banyak");m.type="button";m.dataset.a="more";m.dataset.more="1";m.style.marginTop="10px";pane.appendChild(m)}
}
function loadRows(append){
  call({aksi:"kotak",cursor:append?cursor:undefined}).then(function(j){cursor=j.cursor;drawRows(j.rows,append)}).catch(fail);
}

/* ---- Batas & blokir ---- */
function drawSettings(s){
  pane.textContent="";
  var c=h("div","card");c.appendChild(h("h3","","Batas & daftar blokir"));
  c.appendChild(h("p","meta","Berlaku untuk email yang masuk setelah disimpan. Alamat dengan nama di daftar \"nama terlarang\" tidak bisa dipakai."));
  var f=h("div","tm-f");
  function num(id,label,min,max,v){var l=h("label","",label);var i=document.createElement("input");i.type="number";i.min=min;i.max=max;i.value=v;i.dataset.f=id;l.appendChild(i);l.appendChild(h("small","","antara "+min+" dan "+max));f.appendChild(l)}
  num("maxPerInbox","Pesan per alamat",1,50,s.maxPerInbox);
  num("ttlHours","Hapus otomatis (jam)",1,72,s.ttlHours);
  num("maxBodyKB","Isi pesan maks (KB)",5,100,s.maxBodyKB);
  c.appendChild(f);
  function area(id,label,hint,v){var w=h("div","tm-w"),l=h("label","",label);l.appendChild(h("small","",hint));var t=document.createElement("textarea");t.dataset.f=id;t.value=v.join("\n");t.spellcheck=false;l.appendChild(t);w.appendChild(l);c.appendChild(w)}
  area("blocked","Pengirim diblokir","Satu per baris: alamat (a@b.com) atau domain (spam.com). Domain juga mencakup subdomainnya.",s.blocked);
  area("reserved","Nama terlarang","Satu per baris. Bagian sebelum @ yang tidak boleh dipakai pengguna.",s.reserved);
  var l=h("label");l.style.cssText="display:flex;gap:8px;align-items:center;margin-bottom:12px";
  var cb=document.createElement("input");cb.type="checkbox";cb.dataset.f="enabled";cb.checked=!!s.enabled;l.appendChild(cb);l.appendChild(document.createTextNode("Layanan menyala (matikan untuk menolak semua email masuk)"));c.appendChild(l);
  var sv=h("button","btn pri sm","Simpan");sv.type="button";sv.dataset.a="simpan";c.appendChild(sv);
  var m=h("p","meta");m.dataset.m="1";m.setAttribute("role","status");c.appendChild(m);
  pane.appendChild(c);
}
function readForm(){
  function f(id){return pane.querySelector('[data-f="'+id+'"]')}
  return{enabled:f("enabled").checked,maxPerInbox:+f("maxPerInbox").value,ttlHours:+f("ttlHours").value,maxBodyKB:+f("maxBodyKB").value,
    blocked:f("blocked").value.split(/[\s,;]+/).filter(Boolean),reserved:f("reserved").value.split(/[\s,;]+/).filter(Boolean)};
}

function show(){
  pane.textContent="";pane.appendChild(h("p","meta","Memuat…"));
  if(tab==="kunjung")call({aksi:"kunjungan"}).then(drawVisits).catch(fail);
  else if(tab==="ringkas")call({aksi:"ringkas"}).then(drawSummary).catch(fail);
  else if(tab==="kotak"){cursor=null;loadRows(false)}
  else call({aksi:"ringkas"}).then(function(j){drawSettings(j.settings)}).catch(fail);
}

tabs.addEventListener("click",function(ev){
  var b=ev.target.closest("button[data-t]");if(!b)return;
  tab=b.dataset.t;[].forEach.call(tabs.children,function(x){x.classList.toggle("on",x===b)});show();
});
pane.addEventListener("click",function(ev){
  var b=ev.target.closest("button[data-a]");if(!b)return;
  var a=b.dataset.a,e=b.dataset.e;
  if(a==="more"){loadRows(true);return}
  if(a==="buka"){
    var sub=b.closest(".tm-row")._sub;
    if(!sub.hidden){sub.hidden=true;b.textContent="Buka";return}
    sub.hidden=false;sub.textContent="Memuat…";b.textContent="Tutup";
    call({aksi:"buka",email:e}).then(function(j){
      sub.textContent="";if(!j.mails.length)sub.appendChild(h("p","meta","Kosong."));
      j.mails.forEach(function(m){var p=h("p");p.appendChild(h("b","",subj(m.subject)));p.appendChild(tag(m.cat));
        p.appendChild(h("br"));p.appendChild(h("small","",String(m.from)+" · "+dt(m.at)));sub.appendChild(p)});
    }).catch(function(er){sub.textContent="Gagal: "+er.message});
    return;
  }
  if(a==="hapus"){
    if(!confirm("Hapus semua pesan di "+e+"?"))return;
    b.disabled=true;call({aksi:"hapus",email:e}).then(function(){show()}).catch(function(er){b.disabled=false;alert(er.message)});
    return;
  }
  if(a==="simpan"){
    var m=pane.querySelector("[data-m]");m.textContent="Menyimpan…";b.disabled=true;
    call({aksi:"atur_simpan",settings:readForm()}).then(function(j){m.textContent="Tersimpan. Berlaku untuk email berikutnya.";drawSettings(j.settings);
      var n=pane.querySelector("[data-m]");if(n)n.textContent="Tersimpan. Berlaku untuk email berikutnya."})
    .catch(function(er){m.textContent="Gagal: "+er.message;b.disabled=false});
  }
});
new MutationObserver(function(){if(!view.hidden){if(!loaded){loaded=true}show()}}).observe(view,{attributes:true,attributeFilter:["hidden"]});
})();
