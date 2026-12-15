/* Pelacak ringan untuk situs selain situs utama (docs, search, artis, template, dea-statis, jurnal-koneksi, smartphone-empire).
   Mencatat tayangan halaman dan klik ke tabel site_events (supabase/schema_situs.sql). Salin berkas ini ke repo situs lalu pasang:
     <script src="js/track-situs.js" data-site="docs" defer></script>
   data-site harus salah satu nama di daftar di fungsi site_track() pada schema_situs.sql. URL dan kunci publik Supabase diambil dari
   window.IB_CONFIG (js/config.js) atau window.GWM_TRACK = {url, key}. Klik yang dihitung: elemen bertanda data-track="nama-tombol"
   dan tautan keluar ke situs lain. Menghormati Do Not Track dan penanda gwm_notrack. Tanpa cookie, tanpa IP, tidak pernah memunculkan galat. */
(function(){
  try{
    var sc=document.currentScript,site=(sc&&sc.getAttribute("data-site"))||(window.GWM_TRACK&&window.GWM_TRACK.site)||"";
    var cfg=window.GWM_TRACK||{},ib=window.IB_CONFIG||{},url=(cfg.url||ib.SUPABASE_URL||"").replace(/\/+$/,""),key=cfg.key||ib.SUPABASE_ANON_KEY||"";
    if(!site||!url||!key)return;
    if(navigator.doNotTrack==="1"||window.doNotTrack==="1")return;
    try{if(localStorage.getItem("gwm_notrack")==="1")return}catch(e){}
    var vid="";try{vid=localStorage.getItem("gwm_sv")||"";if(!/^[A-Za-z0-9_-]{8,40}$/.test(vid)){vid=(Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2)+Date.now().toString(36)).slice(0,22);localStorage.setItem("gwm_sv",vid)}}catch(e){return}
    var w=window.innerWidth||1024,device=w<600?"mobile":w<1024?"tablet":"desktop",lang=(navigator.language||"").slice(0,2).toLowerCase(),ref="";
    try{if(document.referrer){var h=new URL(document.referrer).hostname;if(h!==location.hostname)ref=h}}catch(e){}
    function send(kind,target){
      try{var p=(location.pathname||"/").slice(0,200);if(p.charAt(0)!=="/")p="/"+p;
        fetch(url+"/rest/v1/rpc/site_track",{method:"POST",keepalive:true,headers:{"Content-Type":"application/json",apikey:key,Authorization:"Bearer "+key},
          body:JSON.stringify({p_site:site,p_kind:kind,p_path:p,p_target:target||null,p_vid:vid,p_device:device,p_lang:lang||null,p_ref:ref||null})}).catch(function(){})}catch(e){}}
    send("view");
    var last="",lastAt=0;
    document.addEventListener("click",function(ev){
      try{var el=ev.target&&ev.target.closest?ev.target.closest("[data-track],a[href]"):null;if(!el)return;var t=el.getAttribute("data-track");
        if(!t){var a=el.tagName==="A"?el:null;if(!a)return;var u=new URL(a.href,location.href);if(!/^https?:$/.test(u.protocol)||u.hostname===location.hostname)return;t="keluar: "+u.hostname}
        var now=Date.now();if(t===last&&now-lastAt<1500)return;last=t;lastAt=now;send("click",t)}catch(e){}
    },true);
  }catch(e){}
})();
