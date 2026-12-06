/* Tombol DEBUG panel admin: tampilkan akun yang sedang login, status owner, dan jawaban my_admin() langsung dari database.
   Hanya membaca; tidak mengubah data. Tetap muncul di layar kunci supaya bisa dipakai saat "Akun ini bukan admin". */
(function(){
  var btn=document.createElement("button");
  btn.type="button";btn.id="dbgBtn";btn.textContent="DEBUG";btn.setAttribute("aria-label","Debug akses admin");
  btn.style.cssText="position:fixed;left:10px;bottom:calc(env(safe-area-inset-bottom,0px) + 74px);z-index:2147483000;padding:6px 10px;font:600 11px/1 system-ui,sans-serif;letter-spacing:.06em;border-radius:999px;border:1px solid rgba(128,128,128,.5);background:rgba(20,20,20,.82);color:#fff;opacity:.8";
  document.body.appendChild(btn);

  var ov=document.createElement("div");
  ov.id="dbgOv";ov.hidden=true;
  ov.style.cssText="position:fixed;inset:0;z-index:2147483001;background:rgba(0,0,0,.55);display:flex;align-items:flex-end;justify-content:center";
  var card=document.createElement("div");
  card.style.cssText="width:100%;max-width:560px;max-height:86vh;overflow:auto;background:#fff;color:#111;border-radius:16px 16px 0 0;padding:16px 16px calc(env(safe-area-inset-bottom,0px) + 16px);font:14px/1.45 system-ui,sans-serif";
  ov.appendChild(card);document.body.appendChild(ov);
  ov.addEventListener("click",function(e){if(e.target===ov)ov.hidden=true});

  var report="";
  function row(k,v,bad){
    var d=document.createElement("div");d.style.cssText="display:flex;gap:10px;padding:6px 0;border-bottom:1px solid #eee";
    var a=document.createElement("b");a.style.cssText="flex:0 0 138px";a.textContent=k;
    var b=document.createElement("span");b.style.cssText="flex:1;word-break:break-all;"+(bad?"color:#c0392b;font-weight:600":"");b.textContent=v;
    d.appendChild(a);d.appendChild(b);card.appendChild(d);report+=k+": "+v+"\n";
  }
  function act(label,fn){
    var b=document.createElement("button");b.type="button";b.textContent=label;
    b.style.cssText="margin:10px 8px 0 0;padding:8px 12px;border-radius:8px;border:1px solid #bbb;background:#f4f4f4;color:#111;font:600 13px system-ui,sans-serif";
    b.addEventListener("click",function(){fn(b)});card.appendChild(b);
  }
  function yn(v){return v===true?"true":v===false?"false":String(v)}

  function draw(){
    card.innerHTML="";report="";
    var h=document.createElement("h3");h.textContent="Debug akses admin";h.style.cssText="margin:0 0 8px;font-size:17px";card.appendChild(h);
    var wait=document.createElement("p");wait.textContent="Membaca data…";card.appendChild(wait);
    var sbOk=!!window.sb;
    if(!sbOk){card.removeChild(wait);row("Supabase client","tidak ada (config.js / CDN gagal dimuat)",true);foot();return}
    sb.auth.getSession().then(function(r){
      var s=r.data&&r.data.session,u=s&&s.user;
      return Promise.all([
        u?sb.from("profiles").select("role").eq("id",u.id).maybeSingle():Promise.resolve({data:null}),
        u?sb.rpc("my_admin"):Promise.resolve({data:null,error:null})
      ]).then(function(x){return{u:u,prof:x[0],rpc:x[1]}});
    }).then(function(o){
      card.removeChild(wait);
      var A=window.IB_ADMIN,D=window.IB_ADMIN_DBG||{};
      row("Email login",o.u&&o.u.email||"(belum login)",!o.u);
      row("User ID",o.u&&o.u.id||"-");
      row("profiles.role",o.prof&&o.prof.error?"galat: "+o.prof.error.message:String(o.prof&&o.prof.data&&o.prof.data.role||"(kosong)"),o.prof&&o.prof.data&&o.prof.data.role!=="admin");
      row("IB_ADMIN.owner",A?yn(!!A.owner):"IB_ADMIN kosong (akun tidak dikenali sebagai admin)",!A||!A.owner);
      row("Peran (role)",A?String(A.role||"-")+" / "+String(A.label||"-"):"-");
      row("Jumlah izin",A?String((A.perms||[]).length):"-");
      row("Pemilik via cadangan",D.fallback?"ya (profiles.role=admin, my_admin tidak menjawab pemilik)":"tidak");
      row("my_admin() sekarang",o.rpc&&o.rpc.error?"galat: "+(o.rpc.error.message||o.rpc.error.code):JSON.stringify(o.rpc&&o.rpc.data).slice(0,300));
      row("Panel Penjualan",document.getElementById("v_tpljual")?"ada di halaman":"TIDAK ada di halaman",!document.getElementById("v_tpljual"));
      foot();
    }).catch(function(e){card.removeChild(wait);row("Galat",String(e&&e.message||e),true);foot()});
  }
  function foot(){
    act("Muat ulang",draw);
    act("Salin laporan",function(b){
      var done=function(){b.textContent="Tersalin"};
      if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(report).then(done,function(){window.prompt("Salin:",report)});else window.prompt("Salin:",report)});
    act("Bersihkan cache & muat ulang",function(b){
      b.textContent="Membersihkan…";
      var p=[];
      if(navigator.serviceWorker&&navigator.serviceWorker.getRegistrations)p.push(navigator.serviceWorker.getRegistrations().then(function(rs){return Promise.all(rs.map(function(r){return r.unregister()}))}));
      if(window.caches&&caches.keys)p.push(caches.keys().then(function(ks){return Promise.all(ks.map(function(k){return caches.delete(k)}))}));
      Promise.all(p).catch(function(){}).then(function(){location.reload()});
    });
    act("Tutup",function(){ov.hidden=true});
  }
  btn.addEventListener("click",function(){ov.hidden=false;draw()});
})();
