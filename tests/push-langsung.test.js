/* Jalankan: node tests/push-langsung.test.js — notifikasi push SEKETIKA ke aplikasi admin: validasi/teks "langsung" di server, inti langganan aplikasi,
   penanganan push dan ketukan di sw.js (DOM palsu), SQL (tabel terpisah, hak akses), Edge Function (hanya push_admin_subs), dan workflow tiap repo. */
const assert=require("assert"),fs=require("fs"),path=require("path"),vm=require("vm"),cp=require("child_process"),crypto=require("crypto");
const root=path.join(__dirname,"..");const read=f=>fs.readFileSync(path.join(root,f),"utf8");
let n=0;const out=[];
const t=(name,fn)=>out.push(Promise.resolve().then(fn).then(()=>{n++;console.log("ok  "+name)},e=>{console.error("GAGAL "+name+"\n  "+e.stack);process.exitCode=1}));
const SITE="https://admin.gowithdme.com",SHA="0123456789abcdef0123456789abcdef01234567";
let S;const SP=import(path.join(root,"supabase/functions/push-ringkasan/ringkasan.js")).then(m=>{S=m});
const A=require("../js/push-app-core.js");
const REPOS=["admin","gowithdme","search","gowithdme-blog","template-gowithdme","dea-statis","docs","gowithdme-artis"];

t("server: langsung hanya menerima repo dari daftar, sha heksadesimal, jumlah 1..999 (bawaan 1)",async()=>{
  await SP;
  const ok=S.validasi({jenis:"langsung",repo:"dea-statis",sha:SHA.toUpperCase(),jumlah:3,pesan:"Perbaiki chat"});
  assert.deepStrictEqual(ok,{jenis:"langsung",repo:"dea-statis",sha:SHA,jumlah:3,pesan:"Perbaiki chat"});
  assert.strictEqual(S.validasi({jenis:"langsung",repo:"repo-orang-lain",sha:SHA,pesan:"x"}),null);
  assert.strictEqual(S.validasi({jenis:"langsung",repo:"admin",sha:"xyz",pesan:"x"}),null);
  assert.strictEqual(S.validasi({jenis:"langsung",repo:"admin",sha:"abc123",pesan:"x"}),null);   // terlalu pendek (<7)
  assert.strictEqual(S.validasi({jenis:"langsung",sha:SHA,pesan:"x"}),null);
  assert.strictEqual(S.validasi({jenis:"langsung",repo:"admin",sha:SHA,jumlah:-5,pesan:"x"}).jumlah,1);
  assert.strictEqual(S.validasi({jenis:"langsung",repo:"admin",sha:SHA,jumlah:100000,pesan:"x"}).jumlah,1);
  for(const r of REPOS)assert.ok(S.validasi({jenis:"langsung",repo:r,sha:SHA,pesan:"x"}),r);
});
t("server: pesan langsung dibersihkan ulang (alamat, email, token, nama berkas, baris kedua) dan dipotong 60",async()=>{
  await SP;
  const p=S.validasi({jenis:"langsung",repo:"admin",sha:SHA,pesan:"Ubah js/admin-push.js lihat https://x.id/a?token=abc kirim ke a@b.com ghp_abcdefghijklmnopqrstuvwxyz0123456789\nbaris dua"}).pesan;
  assert.ok(!/https?:|@|ghp_|admin-push|baris dua|token/.test(p),p);
  assert.ok(S.validasi({jenis:"langsung",repo:"admin",sha:SHA,pesan:"kata ".repeat(40)}).pesan.length<=60);
  assert.strictEqual(S.validasi({jenis:"langsung",repo:"admin",sha:SHA,pesan:""}).pesan,"(pembaruan)");
});
t("server: pesan commit pengguna sendiri tidak disaring (Add files via upload / Update berkas tetap dikabari)",async()=>{
  await SP;
  assert.ok(S.validasi({jenis:"langsung",repo:"docs",sha:SHA,pesan:"Add files via upload"}));
  assert.ok(S.validasi({jenis:"langsung",repo:"docs",sha:SHA,pesan:"Update README.md"}));
});
t("server: kunci anti-ganda per repo+sha; teks, tujuan tetap tab Riwayat, tag unik, awalan [TEST]",async()=>{
  await SP;
  const v=S.validasi({jenis:"langsung",repo:"gowithdme-blog",sha:SHA,jumlah:1,pesan:"Artikel baru"});
  assert.deepStrictEqual(S.kunci(v),["langsung:gowithdme-blog:"+SHA]);
  const p=S.susunTeks(v,SITE);
  assert.strictEqual(p.title,"Pembaruan di gowithdme-blog");assert.strictEqual(p.body,"Artikel baru");
  assert.strictEqual(p.url,SITE+"/?buka=push-riwayat");assert.strictEqual(p.tag,"gwm-langsung-0123456");
  const banyak=S.susunTeks(S.validasi({jenis:"langsung",repo:"admin",sha:SHA,jumlah:4,pesan:"Patch"}),SITE);
  assert.strictEqual(banyak.body,"4 perubahan · Patch");
  const tes=S.susunTeks(v,SITE,{test:true});assert.ok(tes.title.startsWith("[TEST] "));assert.strictEqual(tes.tag,"gwm-test");
  assert.ok(p.title.length<=90&&p.body.length<=230);
  assert.strictEqual(S.susunTeks(v,"http://admin.gowithdme.com"),null);   // hanya https
});
t("server: jenis lama (harian, gagal) tetap bekerja",async()=>{
  await SP;
  assert.ok(S.validasi({jenis:"harian",tanggal:"2026-12-06",repos:[{nama:"admin",jumlah:2,terbaru:"x",waktu:"2026-12-06T10:00:00Z"}]}));
  assert.ok(S.validasi({jenis:"gagal",gagal:[{repo:"admin",run:5,alur:"CI",cabang:"main",pesan:"x"}]}));
  assert.strictEqual(S.validasi({jenis:"lain"}),null);
});

/* ---- inti langganan aplikasi ---- */
const KEY=crypto.randomBytes(65).toString("base64").replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
t("inti: kunci VAPID 65 byte valid, selain itu ditolak",()=>{
  assert.ok(A.validKey(KEY));assert.strictEqual(A.keyBytes(KEY).length,65);
  for(const k of ["",null,undefined,"abc",KEY+"A".repeat(10),KEY.slice(0,40),"!".repeat(87)])assert.ok(!A.validKey(k)&&A.keyBytes(k)===null,String(k));
});
t("inti: argumen RPC dari langganan; tanpa kunci atau bukan https ditolak",()=>{
  const sub={toJSON:()=>({endpoint:"https://fcm.googleapis.com/fcm/send/abc",keys:{p256dh:"P".repeat(87),auth:"A".repeat(22)}})};
  assert.deepStrictEqual(A.toArgs(sub),{p_endpoint:"https://fcm.googleapis.com/fcm/send/abc",p_p256dh:"P".repeat(87),p_auth:"A".repeat(22)});
  assert.strictEqual(A.toArgs({toJSON:()=>({endpoint:"http://x",keys:{p256dh:"a",auth:"b"}})}),null);
  assert.strictEqual(A.toArgs({toJSON:()=>({endpoint:"https://x"})}),null);
  assert.strictEqual(A.toArgs(null),null);assert.strictEqual(A.toArgs({toJSON(){throw new Error("x")}}),null);
});
t("inti: dukungan peramban dan status",()=>{
  assert.ok(A.supported({Notification:1,PushManager:1,navigator:{serviceWorker:{}}}));
  assert.ok(!A.supported({Notification:1,navigator:{serviceWorker:{}}}));assert.ok(!A.supported(null));
  assert.strictEqual(A.status({supported:false}).kode,"tidak-didukung");
  assert.strictEqual(A.status({supported:true,perm:"denied"}).kode,"ditolak");
  assert.strictEqual(A.status({supported:true,perm:"granted",sub:"https://x"}).kode,"aktif");
  assert.strictEqual(A.status({supported:true,perm:"default",sub:""}).kode,"mati");
});

/* ---- sw.js ---- */
function swEnv(clients){
  const L={},shown=[],opened=[],g={};
  g.self=g;g.location={origin:"https://admin.gowithdme.com"};g.URL=URL;g.Promise=Promise;g.JSON=JSON;g.String=String;
  g.addEventListener=(e,f)=>{L[e]=f};g.skipWaiting=()=>Promise.resolve();g.caches={open:async()=>({addAll:async()=>{},put:()=>{}}),keys:async()=>[],match:async()=>undefined,delete:async()=>true};
  g.registration={showNotification:(t,o)=>{shown.push([t,o]);return Promise.resolve()}};
  g.clients={matchAll:async()=>clients||[],openWindow:async u=>{opened.push(u)},claim:()=>Promise.resolve()};
  vm.runInNewContext(read("sw.js"),g);
  const run=async(e,data)=>{let p;const ev=Object.assign({waitUntil:x=>{p=x},notification:{close(){this.closed=true},data}},e);L[e.type||"x"]=L[e.type||"x"];return ev};
  return{L,shown,opened,g};
}
t("sw: push menampilkan notifikasi dengan judul/isi/tag dan alamat dari server",async()=>{
  const w=swEnv();let p;
  w.L.push({data:{json:()=>({title:"Pembaruan di admin",body:"Patch",tag:"gwm-langsung-abc",url:"https://admin.gowithdme.com/?buka=push-riwayat"})},waitUntil:x=>{p=x}});await p;
  assert.strictEqual(w.shown.length,1);const [ti,o]=w.shown[0];
  assert.strictEqual(ti,"Pembaruan di admin");assert.strictEqual(o.body,"Patch");assert.strictEqual(o.tag,"gwm-langsung-abc");
  assert.strictEqual(o.data.url,"https://admin.gowithdme.com/?buka=push-riwayat");assert.ok(o.icon&&o.badge);
});
t("sw: push tanpa data / data rusak tetap menampilkan notifikasi (syarat userVisibleOnly)",async()=>{
  const w=swEnv();let p;
  w.L.push({data:null,waitUntil:x=>{p=x}});await p;
  w.L.push({data:{json:()=>{throw new Error("bukan json")},text:()=>"halo"},waitUntil:x=>{p=x}});await p;
  assert.strictEqual(w.shown.length,2);assert.strictEqual(w.shown[1][1].body,"halo");
});
t("sw: ketukan membuka panel di origin sendiri; alamat origin lain jatuh ke beranda panel",async()=>{
  const w=swEnv();let p;
  w.L.notificationclick({notification:{close(){},data:{url:"https://admin.gowithdme.com/?buka=push-riwayat"}},waitUntil:x=>{p=x}});await p;
  w.L.notificationclick({notification:{close(){},data:{url:"https://situs-jahat.example/x"}},waitUntil:x=>{p=x}});await p;
  w.L.notificationclick({notification:{close(){},data:{url:"javascript:alert(1)"}},waitUntil:x=>{p=x}});await p;
  w.L.notificationclick({notification:{close(){},data:null},waitUntil:x=>{p=x}});await p;
  assert.deepStrictEqual(w.opened,["https://admin.gowithdme.com/?buka=push-riwayat","https://admin.gowithdme.com/","https://admin.gowithdme.com/","https://admin.gowithdme.com/"]);
});
t("sw: panel yang sudah terbuka dipakai ulang (fokus lalu navigasi), tidak membuka jendela baru",async()=>{
  const nav=[];const c={url:"https://admin.gowithdme.com/?source=pwa",focus:async()=>({navigate:async u=>{nav.push(u)}})};
  const w=swEnv([c]);let p;
  w.L.notificationclick({notification:{close(){},data:{url:"https://admin.gowithdme.com/?buka=push-riwayat"}},waitUntil:x=>{p=x}});await p;
  assert.deepStrictEqual(nav,["https://admin.gowithdme.com/?buka=push-riwayat"]);assert.strictEqual(w.opened.length,0);
});
t("sw: versi cache dinaikkan dan fetch tetap tidak menyentuh lintas-origin",()=>{
  const s=read("sw.js");assert.ok(/dme-admin-v\d+/.test(s));assert.ok(/u\.origin !== self\.location\.origin\) return/.test(s));
});

/* ---- SQL & Edge Function ---- */
t("SQL: tabel push_admin_subs terpisah, RLS aktif tanpa policy, tanpa akses langsung; fungsi khusus Pemilik",()=>{
  const q=read("supabase/admin_push_langsung.sql");
  assert.ok(/create table if not exists push_admin_subs/.test(q));
  assert.ok(/alter table push_admin_subs enable row level security/.test(q));
  assert.ok(!/create policy/i.test(q));
  assert.ok(/revoke all on push_admin_subs from public, anon, authenticated/.test(q));
  assert.ok(/admin_push_is_owner\(uid\) is not true then raise exception/.test(q));
  assert.ok(/grant execute on function push_admin_save\(text, text, text\) to authenticated/.test(q));
  assert.ok(/grant execute on function push_owner_subs\(\) to service_role/.test(q));
  assert.ok(!/grant execute on function push_owner_subs\(\) to (authenticated|anon|public)/.test(q));
  const own=q.slice(q.indexOf("create or replace function push_owner_subs"));
  assert.ok(/from push_admin_subs s/.test(own)&&!/from push_subscriptions/.test(own)&&/p\.role = 'admin'/.test(own));
});
t("Edge Function: kiriman memakai push_admin_subs saja (situs utama push_subscriptions tidak disentuh), jenis langsung dipakai",()=>{
  const f=read("supabase/functions/push-ringkasan/index.ts");
  assert.ok(/const TABEL = "push_admin_subs"/.test(f));
  assert.ok(!/from\("push_subscriptions"\)/.test(f));
  assert.ok(/x-cron-secret/.test(f)&&/sameSecret/.test(f));
  assert.ok(/const kind = v\.jenis/.test(f)&&/mendesak/.test(f));
});

/* ---- workflow tiap repo ---- */
const WF=REPOS.map(r=>[r,read("tools/notif-push/"+r+".yml")]);
t("workflow: delapan repo punya notif-push.yml; salinan repo admin sama dengan yang dipasang",()=>{
  assert.strictEqual(WF.length,8);
  assert.strictEqual(read(".github/workflows/notif-push.yml"),read("tools/notif-push/admin.yml"));
});
t("workflow: rahasia hanya dari secrets, tidak dicetak; push hanya cabang main; izin baca saja; kegagalan saja untuk workflow_run",()=>{
  for(const [r,y] of WF){
    assert.ok(/RINGKASAN_SECRET: \$\{\{ secrets\.RINGKASAN_SECRET \}\}/.test(y),r);
    assert.ok(/x-cron-secret: \$RINGKASAN_SECRET/.test(y),r);
    assert.ok(!/echo[^\n]*\$RINGKASAN_SECRET/.test(y)&&!/set -x/.test(y),r);
    assert.ok(/branches: \[main\]/.test(y)&&/permissions:\n  contents: read/.test(y),r);
    assert.ok(/failure.*timed_out.*startup_failure/.test(y),r);
    assert.ok(/https:\/\/jhqkylnqvhrljpaknjcg\.supabase\.co\/functions\/v1\/push-ringkasan/.test(y),r);
    assert.ok(!/\$\{\{ *github\.event\.(head_commit|workflow_run)/.test(y),r+": pesan commit tidak boleh disisipkan langsung ke skrip (injeksi)");
  }
});
t("workflow: dea-statis memantau CI; blog/artis/search memantau sinkron + deploy Pages",()=>{
  const w=Object.fromEntries(WF);
  assert.ok(/workflows: \["CI"\]/.test(w["dea-statis"]));
  assert.ok(/"Sinkron blog"/.test(w["gowithdme-blog"])&&/"Sinkron artis"/.test(w["gowithdme-artis"])&&/"Sinkron data"/.test(w.search));
  for(const r of REPOS.filter(x=>x!=="dea-statis"))assert.ok(/pages build and deployment/.test(w[r]),r);
});
t("workflow: tanpa secret langkah dilewati (keluar 0); commit bot dilewati tanpa memanggil jaringan",()=>{
  const y=read("tools/notif-push/dea-statis.yml");
  const run=y.slice(y.indexOf("run: |")+7).replace(/^ {10}/gm,"");
  const sh=(env)=>cp.spawnSync("/bin/bash",["-c",run],{env:Object.assign({PATH:"/usr/bin:/bin"},env),cwd:require("os").tmpdir(),encoding:"utf8"});
  const a=sh({RINGKASAN_SECRET:"",EVENT:"push",ACTOR:"calvfinka"});assert.strictEqual(a.status,0);assert.ok(/lewati/.test(a.stdout));
  for(const bot of ["dependabot[bot]","github-actions[bot]","gwm-bot","gwm-search-bot"]){
    const b=sh({RINGKASAN_SECRET:"rahasia-uji",EVENT:"push",ACTOR:bot,PATH:"/nonexistent"});   // tanpa curl/jq: bila lanjut, akan gagal
    assert.strictEqual(b.status,0,bot);assert.ok(/commit bot/.test(b.stdout),bot);
  }
});
t("panel: kartu aplikasi admin, tombol aktifkan/matikan, kunci VAPID di config, skrip inti dimuat sebelum panel",()=>{
  const p=read("js/admin-push.js");
  for(const s of ["push_admin_save","push_admin_hapus","push_admin_saya",'data-a="appon"','data-a="appoff"',"requestPermission","applicationServerKey","userVisibleOnly"])assert.ok(p.includes(s),s);
  assert.ok(/VAPID_PUBLIC_KEY/.test(read("js/config.js")));
  const h=read("index.html");assert.ok(h.indexOf("js/push-app-core.js")>0&&h.indexOf("js/push-app-core.js")<h.indexOf("js/admin-push.js"));
});
Promise.all([SP,...out]).then(()=>console.log(n+" tes lolos"+(process.exitCode?" (ADA YANG GAGAL)":"")));
