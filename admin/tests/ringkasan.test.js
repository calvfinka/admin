/* Jalankan: node tests/ringkasan.test.js — logika ringkasan pembaruan: pembersih pesan commit, penyaring bot, kegagalan alur,
   validasi dan teks di server (supabase/functions/push-ringkasan/ringkasan.js), kesamaan pembersih klien/server, runner, SQL, workflow. */
const assert=require("assert"),fs=require("fs"),path=require("path");
const R=require("../tools/ringkasan-core.js");
const root=path.join(__dirname,"..");
const read=f=>fs.readFileSync(path.join(root,f),"utf8");
let n=0;const out=[];
const t=(name,fn)=>out.push(Promise.resolve().then(fn).then(()=>{n++;console.log("ok  "+name)},e=>{console.error("GAGAL "+name+"\n  "+e.stack);process.exitCode=1}));
const C=(msg,over={})=>Object.assign({commit:{message:msg,committer:{date:"2026-12-06T10:00:00Z"},author:{name:"Kalfin"}},author:{login:"calvfinka"},parents:[{}]},over);
let S;   // modul server (ESM)
const SP=import(path.join(root,"supabase/functions/push-ringkasan/ringkasan.js")).then(m=>{S=m;return m});
const SITE="https://admin.gowithdme.com";

t("pesan commit: hanya baris pertama, dipotong 60, tanpa nama berkas/alamat/email/token",()=>{
  assert.strictEqual(R.bersih("Panel Notifikasi: tab riwayat\n\nUbah js/admin-push.js dan tests/x.js"),"Panel Notifikasi: tab riwayat");
  assert.strictEqual(R.bersih("perbaiki index.html dan icon-192.png"),"perbaiki dan");
  assert.strictEqual(R.bersih("ubah supabase/functions/push-digest/index.ts"),"ubah");
  assert.ok(!/https?:|example\.com/.test(R.bersih("lihat https://example.com/a?token=abc untuk info")));
  assert.ok(!R.bersih("kirim ke budi@gmail.com").includes("@"));
  assert.ok(!R.bersih("pakai ghp_abcdefghijklmnopqrstuvwxyz0123456789 dulu").includes("ghp_"));
  assert.ok(!R.bersih("token=abc123 dan password: rahasia").match(/abc123|rahasia/));
  assert.ok(!R.bersih("service_role eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.abc.def").includes("eyJ"));
  assert.ok(!R.bersih("hash a3f9c1d2e4b5a6978877665544332211aabbccdd selesai").includes("a3f9"));
  const panjang=R.bersih("kata ".repeat(50));assert.ok(panjang.length<=60&&panjang.endsWith("…"));
  assert.strictEqual(R.bersih("index.html"),"(pembaruan)");assert.strictEqual(R.bersih(null),"(pembaruan)");
  assert.strictEqual(R.bersih("a\u0007b\u0000c"),"a b c");
});
t("commit bot, merge, dan commit teknis tidak dihitung; sisanya dihitung dengan pesan terbaru",()=>{
  const r=R.ringkasRepo("admin",[
    C("Catat riwayat pembaruan",{author:{login:"github-actions[bot]"}}),
    C("Panel Notifikasi: tab riwayat"),C("Merge pull request #3"),C("Sinkron konten"),C("sync data",{author:{login:"gwm-search-bot"}}),
    C("Tambah ringkasan",{parents:[{},{}]}),C("Perbaiki tombol")]);
  assert.deepStrictEqual({n:r.nama,j:r.jumlah,t:r.terbaru},{n:"admin",j:2,t:"Panel Notifikasi: tab riwayat"});
  assert.strictEqual(R.ringkasRepo("docs",[C("sync data",{author:{login:"x[bot]"}})]),null);
  assert.strictEqual(R.ringkasRepo("docs",[]),null);assert.strictEqual(R.ringkasRepo("docs",null),null);
});
t("kegagalan: hanya selesai+gagal di cabang utama dalam jendela waktu; judul dibersihkan",()=>{
  const sejak="2026-12-06T07:00:00Z";
  const run=(o)=>Object.assign({id:1,status:"completed",conclusion:"failure",name:"Sinkron konten",head_branch:"main",updated_at:"2026-12-06T09:00:00Z",head_commit:{message:"Ubah js/x.js\nrinci"}},o);
  const k=R.kegagalan("gowithdme",[run(),run({id:2,conclusion:"success"}),run({id:3,head_branch:"fitur"}),run({id:4,updated_at:"2026-12-05T00:00:00Z"}),run({id:5,status:"in_progress"}),run({id:6,conclusion:"cancelled"}),run({id:7,conclusion:"timed_out"}),run({id:"x"})],sejak,"main");
  assert.deepStrictEqual(k.map(x=>x.run),[1,7]);
  assert.deepStrictEqual(k[0],{repo:"gowithdme",run:1,alur:"Sinkron konten",cabang:"main",pesan:"Ubah"});
});
t("badan permintaan: kosong = null (tidak ada kiriman); urut jumlah terbanyak; gagal maks 20",()=>{
  assert.strictEqual(R.badanHarian([],"2026-12-06"),null);assert.strictEqual(R.badanGagal([]),null);
  const b=R.badanHarian([{nama:"docs",jumlah:1},{nama:"admin",jumlah:4}],"2026-12-06");assert.deepStrictEqual(b.repos.map(x=>x.nama),["admin","docs"]);
  assert.strictEqual(R.badanGagal(Array.from({length:30},(_,i)=>({run:i+1}))).gagal.length,20);
  assert.strictEqual(R.tanggalWIB(new Date("2026-12-06T18:30:00Z")),"2026-12-07");assert.strictEqual(R.tanggalWIB(new Date("2026-12-06T12:00:00Z")),"2026-12-06");
});
t("daftar repo pantauan = 8 repo calvfinka",()=>{
  assert.deepStrictEqual(R.REPOS,["admin","gowithdme","search","gowithdme-blog","template-gowithdme","dea-statis","docs","gowithdme-artis"]);assert.strictEqual(R.OWNER,"calvfinka");
});

t("server: pembersih sama persis dengan klien pada semua contoh",async()=>{
  await SP;
  ["Panel Notifikasi: tab riwayat\nbaris dua","perbaiki index.html dan icon-192.png","ubah supabase/functions/push-digest/index.ts","lihat https://example.com/a?token=abc",
   "kirim ke budi@gmail.com","pakai ghp_abcdefghijklmnopqrstuvwxyz0123456789","token=abc123 dan password: rahasia","kata ".repeat(50),"index.html","","a\u0007b",
   "hash a3f9c1d2e4b5a6978877665544332211aabbccdd selesai","service_role eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.abc.def"].forEach(x=>assert.strictEqual(S.bersih(x),R.bersih(x),x));
});
t("server: validasi menolak repo di luar daftar, jenis asing, tanggal buruk, jumlah buruk; mem-bersihkan ulang teks",async()=>{await SP;
  assert.strictEqual(S.validasi(null),null);assert.strictEqual(S.validasi({jenis:"lain"}),null);
  assert.strictEqual(S.validasi({jenis:"harian",tanggal:"besok",repos:[{nama:"admin",jumlah:1,terbaru:"x"}]}),null);
  assert.strictEqual(S.validasi({jenis:"harian",tanggal:"2026-12-06",repos:[{nama:"evil-repo",jumlah:3,terbaru:"x"},{nama:"admin",jumlah:0,terbaru:"x"},{nama:"docs",jumlah:1.5,terbaru:"x"}]}),null);
  const v=S.validasi({jenis:"harian",tanggal:"2026-12-06",repos:[{nama:"admin",jumlah:2,terbaru:"ubah js/a.js https://x.io/s token=abc",waktu:"bukan tanggal"},{nama:"admin",jumlah:9,terbaru:"dobel"}]});
  assert.deepStrictEqual(v.repos,[{nama:"admin",jumlah:2,terbaru:"ubah",waktu:""}]);
  const g=S.validasi({jenis:"gagal",gagal:[{repo:"docs",run:12,alur:"CI",cabang:"main",pesan:"a/b/c.js"},{repo:"docs",run:12,alur:"CI"},{repo:"x",run:1},{repo:"docs",run:-1},"x"]});
  assert.strictEqual(g.gagal.length,1);assert.strictEqual(g.gagal[0].pesan,"(pembaruan)");
  assert.strictEqual(S.validasi({jenis:"gagal",gagal:[]}),null);
});
t("server: teks harian = jumlah per repo + pesan terbaru; tujuan tetap tab Riwayat admin; batas panjang",async()=>{await SP;
  const v=S.validasi({jenis:"harian",tanggal:"2026-12-06",repos:[
    {nama:"docs",jumlah:1,terbaru:"Rapikan dokumen",waktu:"2026-12-06T05:00:00Z"},
    {nama:"admin",jumlah:4,terbaru:"Panel Notifikasi: tab riwayat",waktu:"2026-12-06T10:00:00Z"},
    {nama:"gowithdme",jumlah:2,terbaru:"Beranda",waktu:"2026-12-06T08:00:00Z"}]});
  const p=S.susunTeks(v,SITE);
  assert.strictEqual(p.title,"Pembaruan hari ini: 7 perubahan di 3 repo");
  assert.strictEqual(p.body,"admin 4 · gowithdme 2 · docs 1 — Terbaru: Panel Notifikasi: tab riwayat");
  assert.strictEqual(p.url,SITE+"/?buka=push-riwayat");assert.strictEqual(p.tag,"gwm-ringkasan");
  assert.ok(p.title.length<=90&&p.body.length<=230);
  const semua=S.validasi({jenis:"harian",tanggal:"2026-12-06",repos:S.REPOS.map((r,i)=>({nama:r,jumlah:i+1,terbaru:"x".repeat(200)}))});
  assert.ok(S.susunTeks(semua,SITE).body.length<=230);
  assert.strictEqual(S.susunTeks(v,"http://admin.gowithdme.com"),null,"hanya https");
  assert.strictEqual(S.susunTeks(S.validasi({jenis:"harian",tanggal:"2026-12-06",repos:[{nama:"docs",jumlah:1,terbaru:"x"}]}),SITE,{test:true}).title.startsWith("[TEST] "),true);
});
t("server: teks kegagalan satu dan beberapa; kunci anti-ganda",async()=>{await SP;
  const g1=S.validasi({jenis:"gagal",gagal:[{repo:"gowithdme",run:99,alur:"Sinkron konten",cabang:"main",pesan:"Tambah event"}]});
  const p=S.susunTeks(g1,SITE);
  assert.strictEqual(p.title,"Deploy gagal: gowithdme");assert.strictEqual(p.body,"Sinkron konten · main · Tambah event");assert.strictEqual(p.tag,"gwm-deploy-gagal");assert.strictEqual(p.url,SITE+"/?buka=push-riwayat");
  const g2=S.validasi({jenis:"gagal",gagal:["admin","docs","search","dea-statis","gowithdme"].map((r,i)=>({repo:r,run:i+1,alur:"CI",cabang:"main",pesan:"x"}))});
  const p2=S.susunTeks(g2,SITE);assert.strictEqual(p2.title,"5 deploy gagal");assert.ok(p2.body.includes("admin (CI)")&&p2.body.includes("+1 lainnya"));
  assert.deepStrictEqual(S.kunci(g1),["gagal:gowithdme:99"]);
  assert.deepStrictEqual(S.kunci(S.validasi({jenis:"harian",tanggal:"2026-12-06",repos:[{nama:"docs",jumlah:1,terbaru:"x"}]})),["harian:2026-12-06"]);
});
t("server: contoh bawaan valid (dipakai tombol tes tanpa data)",async()=>{await SP;const v=S.contoh("2026-12-06");assert.ok(v&&v.repos.length===2);assert.ok(S.susunTeks(v,SITE,{test:true}).title.includes("6 perubahan"))});

t("runner: harian mengumpulkan per repo; repo tak terbaca (404) dilewati tanpa menghentikan yang lain; token tidak dicetak",async()=>{
  const M=await import(path.join(root,"tools/ringkasan.mjs"));
  const logs=[],urls=[];
  const ambil=async(p,token)=>{urls.push([p,token]);
    if(p==="/repos/calvfinka/docs"){const e=new Error("HTTP 404");e.status=404;throw e}
    if(/\/commits\?/.test(p))return p.includes("/admin/")?[C("Panel baru"),C("Sinkron konten")]:[];
    return{private:p.endsWith("admin"),default_branch:"main"}};
  const r=await M.kumpul("harian",{token:"TOKEN-RAHASIA",sejak:"2026-12-05T13:00:00Z",ambil,log:m=>logs.push(m)});
  assert.deepStrictEqual(r.hasil.map(x=>[x.nama,x.jumlah]),[["admin",1]]);assert.deepStrictEqual(r.tak,["docs"]);
  assert.ok(logs.some(l=>l.includes("::warning::docs")&&l.includes("GH_PANTAU_TOKEN")));
  assert.ok(!logs.join("\n").includes("TOKEN-RAHASIA"));
  assert.ok(urls.every(u=>u[1]==="TOKEN-RAHASIA"));assert.ok(urls.some(u=>u[0].includes("since=2026-12-05T13%3A00%3A00Z")));
  const g=await M.kumpul("gagal",{token:"t",sejak:"2026-12-06T07:00:00Z",repos:["admin"],ambil:async p=>/actions\/runs/.test(p)?{workflow_runs:[{id:5,status:"completed",conclusion:"failure",name:"CI",head_branch:"main",updated_at:"2026-12-06T09:00:00Z",head_commit:{message:"x"}}]}:{private:true,default_branch:"main"}});
  assert.deepStrictEqual(g.hasil.map(x=>x.run),[5]);
});
t("runner: kirim memakai header rahasia, badan {ringkasan}, dry/ulang hanya bila diminta; rahasia tidak ada di badan",async()=>{
  const M=await import(path.join(root,"tools/ringkasan.mjs"));
  let seen;const f=async(u,o)=>{seen={u,o};return{ok:true,status:200,json:async()=>({sent:1})}};
  const r=await M.kirim({jenis:"harian"},{url:"https://x.supabase.co/functions/v1/push-ringkasan",secret:"S3CR3T",dry:true,fetcher:f});
  assert.strictEqual(seen.o.headers["x-cron-secret"],"S3CR3T");assert.ok(!seen.o.body.includes("S3CR3T"));
  assert.deepStrictEqual(JSON.parse(seen.o.body),{ringkasan:{jenis:"harian"},dry:true});assert.ok(r.ok);
  await M.kirim({jenis:"gagal"},{url:"u",secret:"s",fetcher:f});assert.deepStrictEqual(JSON.parse(seen.o.body),{ringkasan:{jenis:"gagal"}});
});

t("SQL: constraint source memuat 'ringkasan' di SEMUA berkas yang mendefinisikannya (bug lama)",()=>{
  for(const f of fs.readdirSync(path.join(root,"supabase")).filter(x=>x.endsWith(".sql"))){
    const s=read("supabase/"+f);
    (s.match(/push_activity_source_check check \(source in \([^)]*\)\)/g)||[]).forEach(c=>assert.ok(c.includes("'ringkasan'"),f+": "+c));
  }
  assert.ok(read("supabase/admin_push_ringkasan.sql").includes("'ringkasan'"));
});
t("SQL: fungsi hanya untuk service_role; penerima hanya akun Pemilik; ada baris uji bukti constraint",()=>{
  const s=read("supabase/admin_push_ringkasan.sql");
  ["push_ringkasan_klaim(text[])","push_ringkasan_lepas(text[])","push_owner_subs()"].forEach(f=>{
    assert.ok(s.includes("revoke all on function "+f+" from public, anon, authenticated"),f);assert.ok(s.includes("grant execute on function "+f+" to service_role"),f)});
  assert.ok(/from push_subscriptions s[\s\S]*profiles p where p\.id = s\.user_id and p\.role = 'admin'/.test(s));
  assert.ok(s.includes("enable row level security")&&s.includes("baris_uji_terbaca")&&s.includes("delete from push_activity where source = 'ringkasan' and kind = 'uji-pasang'"));
});
t("Edge Function: tanpa rahasia/token = 401; tujuan tetap; hanya tes yang boleh lewat Bearer; penerima dari push_owner_subs",()=>{
  const s=read("supabase/functions/push-ringkasan/index.ts");
  assert.ok(s.includes('if (!cronOk && !bearer) return json({ error: "unauthorized" }, 401)'));
  assert.ok(s.includes('if (body.ringkasan_tes !== true) return json({ error: "unauthorized" }, 401)'));
  assert.ok(s.includes('rpc("push_owner_subs")')&&s.includes('rpc("admin_push_is_owner"'));
  assert.ok(!/body\.(url|path|to)\b/.test(s),"alamat tujuan tidak boleh dari pemanggil");
  assert.ok(s.includes('.eq("user_id", uid)'),"tes hanya ke perangkat pemanggil");
  assert.ok(!/SERVICE_KEY\s*[,)]\s*console|console\.log\([^)]*(SECRET|KEY)/.test(s));
});
t("workflow: hanya manual (tanpa jadwal; kabar seketika dikerjakan notif-push.yml), izin minimal, tidak ada rahasia di berkas",()=>{
  const w=read(".github/workflows/ringkasan.yml");
  assert.ok(!/schedule:|cron:/.test(w)&&w.includes("workflow_dispatch:")&&w.includes("contents: read"));
  assert.ok(w.includes("secrets.RINGKASAN_SECRET")&&w.includes("secrets.GH_PANTAU_TOKEN"));
  assert.ok(!/sb_secret|ghp_|github_pat_|eyJ/.test(w+read("tools/ringkasan.mjs")+read("supabase/functions/push-ringkasan/index.ts")));
});
Promise.all(out).then(()=>console.log(n+" tes lolos"));
