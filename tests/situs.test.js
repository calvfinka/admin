/* Jalankan: node tests/situs.test.js — memeriksa ringkasan statistik situs selain situs utama. Tanpa dependensi. */
const assert=require("assert");const S=require("../js/situs-core.js");
const t=(name,fn)=>{try{fn();console.log("ok  "+name)}catch(e){console.error("GAGAL "+name+"\n  "+e.message);process.exitCode=1}};

t("data kosong/rusak tidak melempar dan angkanya null (bukan 0)",()=>{
  for(const f of [S.fromBrowser,S.fromToola,(x)=>S.fromBlog(x,x),(x)=>S.fromUmum(x,"docs")])
    for(const x of [null,undefined,{},"x",[]]){const e=f(x);assert.equal(e.views,null);assert.equal(e.clicks,null);assert.deepEqual(e.daily,[])}
});
t("browser: tayangan = sesi, klik = situs dibuka + pencarian",()=>{
  const e=S.fromBrowser({sessions:50,visitors:30,navs:120,searches:15,prev_sessions:40,prev_visitors:20,prev_navs:100,daily:[{d:"2026-12-01",sessions:5,navs:9}],hosts:[{k:"a.com",n:3},{k:"b.com",n:9}]});
  assert.equal(e.views,50);assert.equal(e.visitors,30);assert.equal(e.clicks,135);assert.equal(e.prev.clicks,100);
  assert.deepEqual(e.daily,[{d:"2026-12-01",v:5,c:9}]);assert.equal(e.targets[0].k,"b.com");
});
t("toola: hanya tayangan, klik null",()=>{
  const e=S.fromToola({totals:{views:10,visitors:4},prev:{views:5,visitors:2},series:[{t:"2026-12-01T00:00",views:3,visitors:1}],pages:[{k:"/",views:7}]});
  assert.equal(e.views,10);assert.equal(e.clicks,null);assert.equal(e.daily[0].d,"2026-12-01");assert.equal(e.pages[0].n,7);
});
t("blog: jumlah pembaca 7 hari, artikel diurut menurut 7 hari",()=>{
  const e=S.fromBlog([{k:"a",v:100,d:{"2026-12-14":1}},{k:"b",v:5,d:{"2026-12-14":4,"2026-12-15":2}}],{"2026-12-15":6,"2026-12-14":5});
  assert.equal(e.views,11);assert.equal(e.fixed7,true);assert.equal(e.pages[0].k,"b");assert.equal(e.pages[0].n,6);assert.equal(e.pages[1].total,100);
  assert.deepEqual(e.daily.map(r=>r.d),["2026-12-14","2026-12-15"]);
});
t("pelacak umum: dipilah per situs",()=>{
  const d={sites:[{site:"docs",views:20,visitors:8,clicks:5,prev_views:10,prev_visitors:4,prev_clicks:0,last_at:"x"},{site:"search",views:1,visitors:1,clicks:0}],
    daily:[{site:"docs",d:"2026-12-02",views:2,clicks:1},{site:"search",d:"2026-12-02",views:1,clicks:0}],
    pages:[{site:"docs",k:"/a",n:9},{site:"docs",k:"/b",n:12}],targets:[{site:"docs",k:"unduh",n:5}],devices:[{site:"docs",k:"mobile",n:15}]};
  const e=S.fromUmum(d,"docs");assert.equal(e.views,20);assert.equal(e.clicks,5);assert.equal(e.daily.length,1);assert.equal(e.pages[0].k,"/b");assert.equal(e.targets[0].k,"unduh");
  assert.equal(S.fromUmum(d,"artis").views,null);   // belum ada data = null, bukan 0
});
t("total lintas situs mengabaikan null dan menghitung situs aktif",()=>{
  const a=S.fromBrowser({sessions:10,visitors:5,navs:20,searches:0,prev_sessions:5,prev_navs:10}),b=S.fromToola({totals:{views:7,visitors:3},prev:{views:7}}),c=S.empty();
  const T=S.totals([{data:a},{data:b},{data:c}]);
  assert.equal(T.views,17);assert.equal(T.clicks,20);assert.equal(T.visitors,8);assert.equal(T.active,2);assert.equal(T.total,3);assert.equal(T.prevViews,12);
});
t("tren: null bila tidak bisa dibandingkan, baru bila periode lalu 0",()=>{
  assert.equal(S.trend(null,5),null);assert.equal(S.trend(5,null),null);assert.equal(S.trend(0,0),null);
  assert.deepEqual(S.trend(5,0),{pct:null,dir:"new"});assert.deepEqual(S.trend(15,10),{pct:50,dir:"up"});assert.deepEqual(S.trend(5,10),{pct:50,dir:"down"});assert.deepEqual(S.trend(10,10),{pct:0,dir:"same"});
});
t("klik iklan: total dan urutan teratas",()=>{
  const r=S.ads([{title:"A",clicks:3,slot:"home_rail"},{title:"B",clicks:9},{title:"C",clicks:0}]);
  assert.equal(r.total,12);assert.equal(r.count,3);assert.equal(r.top[0].k,"B");assert.equal(r.top.length,2);assert.equal(S.ads(null).total,0);
});
t("status sumber",()=>{
  assert.equal(S.status({message:"Could not find the function public.admin_site_stats"},null),"belum");
  assert.equal(S.status({message:"forbidden",code:"42501"},null),"izin");assert.equal(S.status({message:"timeout"},null),"gagal");
  assert.equal(S.status(null,null),"kosong");assert.equal(S.status(null,{}),"ok");
});
t("daftar situs: id unik, tanpa situs utama",()=>{
  const ids=S.SITES.map(x=>x.id);assert.equal(new Set(ids).size,ids.length);assert.ok(!ids.includes("gowithdme"));assert.ok(ids.includes("browser")&&ids.includes("blog"));
});
