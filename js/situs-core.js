/* Ringkasan statistik SEMUA situs selain situs utama, untuk Panel Admin > Statistik > Situs Lain (murni, tanpa DOM, diuji di tests/situs.test.js).
   Tiap sumber data punya bentuk berbeda (browser, Toola, blog, pelacak umum). Berkas ini menyeragamkannya menjadi:
   {views, visitors, clicks, prev:{views,visitors,clicks}, daily:[{d:"YYYY-MM-DD",v,c}], pages:[{k,n}], targets:[{k,n}], devices:[{k,n}], note}
   views/visitors/clicks bernilai null bila sumbernya memang tidak mencatat angka itu (tampil "-", bukan 0, supaya tidak menyesatkan). */
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();else root.GWM_Situs=factory();
})(typeof window!=="undefined"?window:this,function(){
  /* Daftar situs. src: dari mana datanya. "umum" = tabel site_events (supabase/schema_situs.sql) yang diisi js/track-situs.js */
  var SITES=[
    {id:"browser",nama:"Browser",host:"browser.gowithdme.com",src:"browser",klik:"situs dibuka + pencarian"},
    {id:"toola",nama:"Toola (Boombastis)",host:"toola",src:"toola",klik:null},
    {id:"blog",nama:"Blog",host:"blog.gowithdme.com",src:"blog",klik:null},
    {id:"docs",nama:"Docs",host:"docs",src:"umum",klik:"tombol & tautan keluar"},
    {id:"search",nama:"Search",host:"search",src:"umum",klik:"tombol & tautan keluar"},
    {id:"artis",nama:"Artis",host:"artis.gowithdme.com",src:"umum",klik:"tombol & tautan keluar"},
    {id:"template",nama:"Template",host:"template.gowithdme.com",src:"umum",klik:"tombol & tautan keluar"},
    {id:"dea-statis",nama:"Dea (statis)",host:"dea-statis",src:"umum",klik:"tombol & tautan keluar"},
    {id:"jurnal-koneksi",nama:"Jurnal Koneksi",host:"jurnal-koneksi",src:"umum",klik:"tombol & tautan keluar"},
    {id:"smartphone-empire",nama:"Smartphone Empire",host:"smartphone-empire",src:"umum",klik:"tombol & tautan keluar"}
  ];
  function num(x){x=Number(x);return isFinite(x)&&x>0?Math.floor(x):0}
  function arr(x){return Array.isArray(x)?x:[]}
  function kv(a,kk,nk){return arr(a).map(function(r){return{k:String(r&&r[kk]==null?"":r[kk]),n:num(r&&r[nk])}}).filter(function(r){return r.k&&r.n}).sort(function(a,b){return b.n-a.n})}
  function empty(note){return{views:null,visitors:null,clicks:null,prev:{views:null,visitors:null,clicks:null},daily:[],pages:[],targets:[],devices:[],note:note||""}}
  function trend(cur,prev){if(cur==null||prev==null)return null;if(!prev)return cur?{pct:null,dir:"new"}:null;var p=Math.round((cur-prev)/prev*100);return{pct:Math.abs(p),dir:p>0?"up":p<0?"down":"same"}}

  /* Browser: kunjungan = sesi, klik = situs dibuka + pencarian (aksi sengaja yang dilakukan pengunjung) */
  function fromBrowser(b){if(!b||typeof b!=="object"||(b.sessions==null&&b.navs==null&&b.visitors==null))return empty();
    var e=empty("Tayangan = kunjungan (satu sesi). Klik = situs dibuka + pencarian di dalam browser.");
    e.views=num(b.sessions);e.visitors=num(b.visitors);e.clicks=num(b.navs)+num(b.searches);
    e.prev={views:num(b.prev_sessions),visitors:num(b.prev_visitors),clicks:num(b.prev_navs)};
    e.daily=arr(b.daily).map(function(r){return{d:String(r.d||""),v:num(r.sessions),c:num(r.navs)}}).filter(function(r){return r.d});
    e.targets=kv(b.hosts,"k","n");e.devices=kv(b.devices,"k","n");return e}

  /* Toola: hanya tayangan halaman; tabelnya tidak mencatat klik */
  function fromToola(s){if(!s||typeof s!=="object"||!s.totals)return empty();var t=s.totals||{},p=s.prev||{};
    var e=empty("Toola hanya mencatat tayangan halaman, belum ada pencatatan klik.");
    e.views=num(t.views);e.visitors=num(t.visitors);e.prev={views:num(p.views),visitors:num(p.visitors),clicks:null};
    e.daily=arr(s.series).map(function(r){return{d:String(r.t||"").slice(0,10),v:num(r.views),c:null}}).filter(function(r){return r.d});
    e.pages=kv(s.pages,"k","views");e.devices=kv(s.devices,"k","views");return e}

  /* Blog: database hanya menyimpan pembaca unik per hari selama 7 hari, jadi periode 7/30/90 hari tidak berlaku di sini */
  function fromBlog(posts,daily){var ps=arr(posts),dm=(daily&&typeof daily==="object")?daily:{};
    var e=empty("Blog hanya menyimpan pembaca unik per hari selama 7 hari terakhir, jadi pilihan 30/90 hari tidak berlaku di sini. Belum ada pencatatan klik.");
    if(!ps.length&&!Object.keys(dm).length)return e;
    var ds=Object.keys(dm).sort();e.daily=ds.map(function(d){return{d:d,v:num(dm[d]),c:null}});
    e.views=e.daily.reduce(function(s,r){return s+r.v},0);e.visitors=null;
    e.pages=ps.map(function(p){var d7=0,o=p&&p.d||{};Object.keys(o).forEach(function(k){d7+=num(o[k])});return{k:String(p&&p.k||""),n:d7,total:num(p&&p.v)}}).filter(function(p){return p.k&&(p.n||p.total)}).sort(function(a,b){return b.n-a.n||b.total-a.total});
    e.fixed7=true;return e}

  /* Pelacak umum (site_events): dipisah per situs. d = hasil rpc admin_site_stats */
  function fromUmum(d,site){if(!d||typeof d!=="object")return empty();
    var s=arr(d.sites).filter(function(x){return x&&x.site===site})[0];if(!s)return empty();
    var e=empty("Klik = tombol bertanda data-track dan tautan keluar situs.");
    e.views=num(s.views);e.visitors=num(s.visitors);e.clicks=num(s.clicks);e.prev={views:num(s.prev_views),visitors:num(s.prev_visitors),clicks:num(s.prev_clicks)};
    e.last_at=s.last_at||null;
    e.daily=arr(d.daily).filter(function(r){return r.site===site}).map(function(r){return{d:String(r.d||""),v:num(r.views),c:num(r.clicks)}});
    e.pages=kv(arr(d.pages).filter(function(r){return r.site===site}),"k","n");
    e.targets=kv(arr(d.targets).filter(function(r){return r.site===site}),"k","n");
    e.devices=kv(arr(d.devices).filter(function(r){return r.site===site}),"k","n");return e}

  /* Total lintas situs. Pengunjung unik hanya dijumlahkan per situs (orang yang sama di dua situs terhitung dua). */
  function totals(list){var t={views:0,visitors:0,clicks:0,prevViews:0,prevClicks:0,active:0,total:list.length};
    list.forEach(function(x){var s=x.data;if(!s)return;if(s.views!=null){t.views+=s.views;t.prevViews+=s.prev.views||0}
      if(s.visitors!=null)t.visitors+=s.visitors;if(s.clicks!=null){t.clicks+=s.clicks;t.prevClicks+=s.prev.clicks||0}
      if((s.views||0)+(s.clicks||0)>0)t.active++});return t}

  /* Klik lencana iklan (ad_badges.clicks, seumur hidup, indikatif). rows = hasil rpc admin_list_ads */
  function ads(rows){var r=arr(rows),all=0,live=0;
    var list=r.map(function(x){var c=num(x&&x.clicks);all+=c;return{k:String(x&&x.title||"(tanpa judul)"),n:c,slot:String(x&&x.slot||"")}}).filter(function(x){return x.n}).sort(function(a,b){return b.n-a.n});
    return{total:all,count:r.length,top:list.slice(0,8)}}

  /* Status sumber untuk label: ok | kosong | belum (SQL belum dipasang) | izin | gagal */
  function status(err,data){if(err){var m=String(err.message||err||"");
      if(/forbidden|42501|permission/i.test(m))return"izin";
      if(/schema cache|does not exist|Could not find|PGRST202|42883|admin_site_stats|admin_browser_stats|bb_analytics|blog_traffic/i.test(m))return"belum";return"gagal"}
    if(!data)return"kosong";return"ok"}
  return{SITES:SITES,fromBrowser:fromBrowser,fromToola:fromToola,fromBlog:fromBlog,fromUmum:fromUmum,totals:totals,ads:ads,trend:trend,status:status,empty:empty}
});
