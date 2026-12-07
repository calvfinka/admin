/* Jalankan: node tests/push-panel.test.js — memastikan menu Notifikasi merender tanpa galat dengan data berbentuk asli (DOM palsu),
   dan alur tab Perangkat / Template / Pengumuman memanggil RPC dan Edge Function dengan argumen yang benar. */
const assert=require("assert"),fs=require("fs"),vm=require("vm");
const CORE=fs.readFileSync(__dirname+"/../js/push-stats-core.js","utf8"),TPL=fs.readFileSync(__dirname+"/../js/push-tpl-core.js","utf8"),PANEL=fs.readFileSync(__dirname+"/../js/admin-push.js","utf8");
let n=0;const out=[];const t=(name,fn)=>out.push(Promise.resolve().then(fn).then(()=>{n++;console.log("ok  "+name)},e=>{console.error("GAGAL "+name+"\n  "+e.stack);process.exitCode=1}));
const J=x=>x===undefined?x:JSON.parse(JSON.stringify(x));
const tick=()=>new Promise(r=>setImmediate(r));
const settle=async()=>{for(let i=0;i<30;i++)await tick()};

const OVERVIEW={total:2,failing:0,mine:1,due:0,subs:[],tests:[]};
const PEOPLE={accounts:12,accounts_on:2,devices:2,new_days:[{day:"2026-12-01",n:1},{day:"2026-11-30",n:1}],cities:[{city:"Bandung",n:2}],people:[
  {mine:true,email:"ka***@icloud.com",devices:1,hosts:["fcm.googleapis.com"],city:"Bandung",radius_km:50,categories:["festival","konser"],first_at:"2026-12-01T04:44:29Z",last_at:"2026-12-01T04:44:29Z",failing:0},
  {mine:false,email:"yb***@gmail.com",devices:1,hosts:["fcm.googleapis.com"],city:"Bandung",radius_km:50,categories:["festival","konser"],first_at:"2026-11-29T23:16:25Z",last_at:"2026-11-29T23:16:25Z",failing:0}]};
const SUBS={total:2,cities:[{city:"Bandung",n:2}],rows:[
  {id:15,city:"Bandung",radius_km:50,categories:["festival","konser"],lang:"id",created_at:"2026-12-01T04:44:29Z",last_sent_at:"2026-12-01T04:44:29Z",fail_count:0,host:"fcm.googleapis.com",mine:true,email:"ka***@icloud.com"},
  {id:13,city:"Bandung",radius_km:50,categories:["festival","konser"],lang:"id",created_at:"2026-11-29T23:16:25Z",last_sent_at:"2026-11-29T23:16:25Z",fail_count:2,host:"fcm.googleapis.com",mine:false,email:"yb***@gmail.com"}]};

function mount(handlers,opt){
  opt=opt||{};
  const body={innerHTML:"",listeners:{},addEventListener(e,f){this.listeners[e]=f}};
  const box={hidden:true};const g={};g.window=g;
  const calls={rpc:[],invoke:[]};
  const navBtn={hidden:false,clicked:0,click(){this.clicked++;if(g.obsCb)g.obsCb()}};g.navBtn=navBtn;g.replaced=[];
  g.document={getElementById:id=>id==="v_push"?box:id==="pushBody"?body:id==="admNavPush"?navBtn:null,querySelector:()=>null};
  g.location={search:opt.search||"",pathname:"/",hash:""};g.history={replaceState:(a,b,u)=>g.replaced.push(u)};g.URLSearchParams=URLSearchParams;g.setInterval=setInterval;g.clearInterval=clearInterval;
  g.fetch=opt.fetch||(async()=>({ok:false}));
  g.Intl=Intl;g.Date=Date;g.Promise=Promise;g.console=console;g.setTimeout=setTimeout;g.clearTimeout=clearTimeout;g.Object=Object;g.Number=Number;g.String=String;g.Array=Array;g.JSON=JSON;
  g.MutationObserver=function(cb){this.observe=()=>{box.hidden=false;g.obsCb=cb;cb()}};
  g.sb={rpc:async(fn,a)=>{calls.rpc.push([fn,J(a)]);const h=handlers[fn];if(!h)return{error:{message:"Could not find the function public."+fn+" in the schema cache"}};return h(a)},
    functions:{invoke:async(name,o)=>{calls.invoke.push([name,J(o.body)]);return(opt.invoke||(()=>({data:{}})))(o.body)}}};
  const RB=require("../js/rbac-core.js");g.RBAC=RB;g.IB_ADMIN=opt.admin||{active:true,owner:true,perms:RB.ALL};
  g.admAsk=async()=>opt.confirm!==false;
  vm.createContext(g);vm.runInContext(CORE,g);vm.runInContext(TPL,g);vm.runInContext(PANEL,g);
  const click=(a,ds,extra)=>body.listeners.click({target:{closest:()=>Object.assign({dataset:Object.assign({a},ds||{}),closest:()=>null},extra||{})}});
  return{body,g,calls,click};
}
const ok=d=>async()=>({data:d,error:null});
const base=()=>({admin_push_overview:ok(OVERVIEW),admin_push_stats:ok({days:[],since:null}),admin_push_people:ok(PEOPLE),admin_push_subs:ok(SUBS),admin_push_templates:ok([]),admin_push_template_save:ok(null),admin_push_activity:ok([]),admin_push_queue:ok({pending:0,sent_24h:0,saved_total:0,jobs:[],rows:[]})});

t("tab Ringkasan: penjelasan, siapa yang mengaktifkan, tes per jenis (8 tombol + berurutan)",async()=>{
  const m=mount(base());await settle();
  const h=m.body.innerHTML;
  assert.ok(h.includes("Cara kerja notifikasi")&&h.includes("Siapa yang mengaktifkan"));
  assert.ok(h.includes("2 dari 12")&&h.includes("16.7%"));
  assert.ok(h.includes("ka***@icloud.com")&&h.includes("(akunmu)")&&h.includes("Chrome / Android")&&h.includes("Per kota:"));
  assert.strictEqual((h.match(/data-a="test" data-k=/g)||[]).length,8);
  assert.ok(h.includes('data-a="testall"')&&h.includes("Pengumuman")&&h.includes("Template teks")&&h.includes("Riwayat"));
  assert.ok(!h.includes("https://"),"tidak ada alamat endpoint penuh");
});
t("tes per jenis memanggil push-digest dengan kind yang benar dan menampilkan hasil",async()=>{
  const m=mount(base(),{invoke:()=>({data:{kind:"status_ok",subs:1,sent:1,dead:0,failed:0,preview:"[TEST] Eventmu sudah terbit | X"}})});await settle();
  await m.click("test",{k:"status_ok"});await settle();
  assert.deepStrictEqual(m.calls.invoke[0],["push-digest",{test:true,kind:"status_ok"}]);
  assert.ok(m.body.innerHTML.includes("Terkirim ke 1 dari 1 perangkat")&&m.body.innerHTML.includes("Eventmu sudah terbit"));
});
t("galat 403 dari Edge Function dibaca isinya, bukan 'non-2xx'",async()=>{
  const m=mount(base(),{invoke:()=>({error:{message:"Edge Function returned a non-2xx status code",context:{status:403,json:async()=>({error:"tidak punya izin push.test"})}}})});await settle();
  await m.click("test",{k:"ping"});await settle();
  assert.ok(m.body.innerHTML.includes("tidak punya izin push.test"));
});
t("admin_push_people belum dipasang: pesan petunjuk, bagian lain tetap tampil",async()=>{
  const h0=base();delete h0.admin_push_people;const m=mount(h0);await settle();
  assert.ok(m.body.innerHTML.includes("admin_push_people.sql")&&m.body.innerHTML.includes("Tes kirim ke akunmu"));
});
t("akun lain ditolak database: pesan galat, tidak ada data bocor",async()=>{
  const no=async()=>({error:{message:"Hanya pemilik."}});
  const m=mount({admin_push_overview:no,admin_push_stats:no,admin_push_people:no});await settle();
  assert.ok(m.body.innerHTML.includes("Hanya pemilik.")&&!m.body.innerHTML.includes("@"));
});
t("belum ada yang mengaktifkan: pesan kosong yang jelas",async()=>{
  const h0=base();h0.admin_push_overview=ok({total:0,failing:0,mine:0,due:0,subs:[],tests:[]});h0.admin_push_people=ok({accounts:12,accounts_on:0,devices:0,new_days:[],cities:[],people:[]});
  const m=mount(h0);await settle();assert.ok(m.body.innerHTML.includes("Belum ada yang mengaktifkan."));
});

t("tab Perangkat: memuat lewat admin_push_subs, daftar + saringan kota + status",async()=>{
  const m=mount(base());await settle();
  await m.click("tab",{t:"perangkat"});await settle();
  const c=m.calls.rpc.filter(x=>x[0]==="admin_push_subs").pop();
  assert.deepStrictEqual(c[1],{p_q:"",p_city:"",p_status:"all",p_limit:25,p_offset:0});
  const h=m.body.innerHTML;
  assert.ok(h.includes("Menampilkan 1–2 dari 2 perangkat")&&h.includes("#15")&&h.includes("#13")&&h.includes("gagal 2x"));
  assert.ok(h.includes('data-f="q"')&&h.includes("Bandung (2)")&&h.includes("Bermasalah"));
});
t("pencarian memakai jeda lalu memanggil admin_push_subs dengan kata kunci; ganti kota kembali ke halaman 1",async()=>{
  const m=mount(base());await settle();await m.click("tab",{t:"perangkat"});await settle();
  m.body.listeners.input({target:{dataset:{f:"q"},value:"yb"}});
  await new Promise(r=>setTimeout(r,450));await settle();
  assert.strictEqual(m.calls.rpc.filter(x=>x[0]==="admin_push_subs").pop()[1].p_q,"yb");
  m.body.listeners.change({target:{dataset:{f:"city"},value:"Bandung"}});await settle();
  const c=m.calls.rpc.filter(x=>x[0]==="admin_push_subs").pop()[1];assert.strictEqual(c.p_city,"Bandung");assert.strictEqual(c.p_offset,0);
});
t("centang → 'Tes ke terpilih (n)' mengirim sub_ids + kind; 'Pilih yang gagal' hanya yang gagal",async()=>{
  const m=mount(base(),{invoke:()=>({data:{subs:1,sent:1,dead:0,failed:0}})});await settle();await m.click("tab",{t:"perangkat"});await settle();
  await m.click("pickfail");await settle();
  assert.ok(m.body.innerHTML.includes("Tes ke terpilih (1)"));
  m.body.listeners.change({target:{dataset:{f:"pickkind"},value:"digest"}});
  m.body.listeners.change({target:{dataset:{s:"15"},checked:true,closest:()=>null}});await settle();
  assert.ok(m.body.innerHTML.includes("Tes ke terpilih (2)"));
  await m.click("picktest");await settle();
  assert.deepStrictEqual(m.calls.invoke[0][1],{test:true,kind:"digest",sub_ids:[13,15]});
});
t("centang lama untuk langganan yang tidak ada di halaman tidak mengubah panggilan hapus",async()=>{
  const m=mount(base());await settle();await m.click("tab",{t:"perangkat"});await settle();
  m.body.listeners.change({target:{dataset:{s:"13"},checked:true,closest:()=>null}});await settle();
  await m.click("delsubs");await settle();
  assert.deepStrictEqual(m.calls.rpc.filter(x=>x[0]==="admin_push_delete_subs").pop()[1],{p_ids:[13]});
});
t("hapus dibatalkan (konfirmasi tidak): RPC hapus tidak dipanggil",async()=>{
  const m=mount(base(),{confirm:false});await settle();await m.click("tab",{t:"perangkat"});await settle();
  m.body.listeners.change({target:{dataset:{s:"13"},checked:true,closest:()=>null}});await settle();
  await m.click("delsubs");await settle();
  assert.ok(!m.calls.rpc.some(x=>x[0]==="admin_push_delete_subs"));
});

t("tab Template: 7 jenis, placeholder bawaan, template tersimpan tampil + pratinjau",async()=>{
  const h0=base();h0.admin_push_templates=ok([{key:"digest_one",lang:"id",title:"Baru: {judul}",body:"",updated_at:"2026-12-06T03:00:00Z"}]);
  const m=mount(h0);await settle();await m.click("tab",{t:"template"});await settle();
  const h=m.body.innerHTML;
  assert.strictEqual((h.match(/data-a="tplsave"/g)||[]).length,7);
  assert.ok(h.includes('value="Baru: {judul}"')&&h.includes("Baru: Konser Contoh Jakarta")&&h.includes("sudah diubah"));
  assert.ok(h.includes('placeholder="{jumlah} event baru di {kota}"'));
});
t("template: ganti bahasa menampilkan bawaan English; simpan memanggil admin_push_template_save",async()=>{
  const m=mount(base());await settle();await m.click("tab",{t:"template"});await settle();
  await m.click("tpllang",{l:"en"});await settle();
  assert.ok(m.body.innerHTML.includes('placeholder="Your event is now live"'));
  const fields={title:{value:"Live: {judul}"},body:{value:""}};
  const card={dataset:{k:"status_ok"},querySelector:s=>{const f=/data-tf="(\w+)"/.exec(s);return f?fields[f[1]]:null}};
  await m.body.listeners.click({target:{closest:()=>({dataset:{a:"tplsave"},closest:()=>card})}});await settle();
  assert.deepStrictEqual(m.calls.rpc.filter(x=>x[0]==="admin_push_template_save").pop()[1],{p_key:"status_ok",p_lang:"en",p_title:"Live: {judul}",p_body:""});
  assert.ok(m.body.innerHTML.includes("Template disimpan"));
});
t("template: staf tanpa push.manage hanya melihat (kolom nonaktif, tanpa tombol simpan)",async()=>{
  const RB=require("../js/rbac-core.js");
  const m=mount(base(),{admin:{active:true,owner:false,perms:RB.expand(["push.view"])}});await settle();await m.click("tab",{t:"template"});await settle();
  const h=m.body.innerHTML;assert.ok(h.includes("disabled")&&!h.includes('data-a="tplsave"')&&!h.includes('data-a="tplvar"'));
});

t("Pengumuman: tab hanya untuk Pemilik",async()=>{
  const RB=require("../js/rbac-core.js");
  const m=mount(base(),{admin:{active:true,owner:false,perms:RB.expand(["push.view","push.test","push.manage"])}});await settle();
  assert.ok(!m.body.innerHTML.includes('data-t="umumkan"'));
  await m.click("annsend");await settle();
  assert.ok(m.body.innerHTML.includes("khusus Pemilik"));assert.strictEqual(m.calls.invoke.length,0);
});
t("Pengumuman: wajib hitung penerima dulu; kirim memakai expect = jumlah terhitung; segmen berubah menghapus hitungan",async()=>{
  const h0=base();h0.admin_push_segment_count=ok({devices:7,accounts:5});
  const m=mount(h0,{invoke:()=>({data:{recipients:7,sent:7,dead:0,failed:0,codes:[]}})});await settle();
  await m.click("tab",{t:"umumkan"});await settle();
  assert.ok(m.body.innerHTML.includes("Hitung penerima")&&m.body.innerHTML.includes("Bandung (2)"));
  m.body.listeners.input({target:{dataset:{af:"title"},value:"Halo Bandung"}});
  m.body.listeners.input({target:{dataset:{af:"body"},value:"Ada konser besar akhir pekan ini"}});
  m.body.listeners.change({target:{dataset:{ag:"city"},value:"Bandung"}});await settle();
  await m.click("annsend");await settle();
  assert.strictEqual(m.calls.invoke.length,0,"tanpa hitungan tidak boleh kirim");
  await m.click("anncount");await settle();
  assert.deepStrictEqual(m.calls.rpc.filter(x=>x[0]==="admin_push_segment_count").pop()[1],{p_city:"Bandung",p_cats:[],p_lang:""});
  assert.ok(m.body.innerHTML.includes("7 perangkat dari 5 akun")&&m.body.innerHTML.includes("Kirim ke 7 perangkat"));
  m.body.listeners.change({target:{dataset:{ac:"konser"},checked:true}});await settle();
  assert.ok(!m.body.innerHTML.includes("7 perangkat dari 5 akun"),"hitungan dihapus saat segmen berubah");
  await m.click("annsend");await settle();assert.strictEqual(m.calls.invoke.length,0);
  await m.click("anncount");await settle();await m.click("annsend");await settle();
  assert.deepStrictEqual(m.calls.invoke[0][1],{announce:true,confirm:true,expect:7,title:"Halo Bandung",body:"Ada konser besar akhir pekan ini",path:"/id/event",city:"Bandung",categories:["konser"],lang:""});
  assert.ok(m.body.innerHTML.includes("Terkirim ke 7 dari 7 perangkat"));
});
t("Pengumuman: konfirmasi dibatalkan = tidak ada pengiriman; 409 menampilkan jumlah terbaru",async()=>{
  const h0=base();h0.admin_push_segment_count=ok({devices:3,accounts:3});
  const m=mount(h0,{confirm:false});await settle();await m.click("tab",{t:"umumkan"});await settle();
  m.body.listeners.input({target:{dataset:{af:"title"},value:"A"}});m.body.listeners.input({target:{dataset:{af:"body"},value:"B"}});
  await m.click("anncount");await settle();await m.click("annsend");await settle();assert.strictEqual(m.calls.invoke.length,0);
  const m2=mount(h0,{invoke:()=>({error:{message:"x",context:{status:409,json:async()=>({error:"jumlah penerima sekarang 4, tidak sama dengan yang dikonfirmasi. Hitung ulang dulu.",recipients:4})}}})});await settle();
  await m2.click("tab",{t:"umumkan"});await settle();
  m2.body.listeners.input({target:{dataset:{af:"title"},value:"A"}});m2.body.listeners.input({target:{dataset:{af:"body"},value:"B"}});
  await m2.click("anncount");await settle();await m2.click("annsend");await settle();
  assert.ok(m2.body.innerHTML.includes("Hitung ulang dulu")&&m2.body.innerHTML.includes("penerima sekarang 4"));
});
t("Pengumuman: alamat tujuan tidak valid menonaktifkan tes/kirim; tes memakai test:true tanpa segmen",async()=>{
  const m=mount(base(),{invoke:()=>({data:{test:true,subs:1,sent:1,dead:0,failed:0,preview:"[TEST] A | B"}})});await settle();await m.click("tab",{t:"umumkan"});await settle();
  m.body.listeners.input({target:{dataset:{af:"title"},value:"A"}});m.body.listeners.input({target:{dataset:{af:"body"},value:"B"}});
  m.body.listeners.input({target:{dataset:{af:"path"},value:"https://evil.example"}});await settle();
  assert.ok(m.body.innerHTML.includes("Alamat tujuan tidak valid"));
  await m.click("anntest");await settle();assert.strictEqual(m.calls.invoke.length,0);
  m.body.listeners.input({target:{dataset:{af:"path"},value:"/id/event"}});await settle();
  await m.click("anntest");await settle();
  assert.deepStrictEqual(m.calls.invoke[0][1],{announce:true,test:true,title:"A",body:"B",path:"/id/event"});
});

t("tab Riwayat: log tes/kiriman + antrean dan jadwal (termasuk 'belum pernah berjalan')",async()=>{
  const h0=base();
  h0.admin_push_activity=ok([{id:2,created_at:"2026-12-06T09:00:00Z",source:"test",kind:"digest",status:"ok",subs:1,sent:1,dead:0,failed:0,codes:[],note:"[TEST] X | Y",mine:true,email:"ka***@icloud.com"},
    {id:1,created_at:"2026-12-06T03:00:00Z",source:"announce",kind:"send",status:"error",subs:3,sent:0,dead:0,failed:3,codes:[429],note:"Halo",mine:false,email:"ka***@icloud.com"}]);
  h0.admin_push_queue=ok({pending:2,sent_24h:1,saved_total:9,jobs:[{name:"push_saved_daily",schedule:"30 2 * * *",active:true,last_at:null,last_status:null,last_msg:null}],rows:[]});
  const m=mount(h0);await settle();await m.click("tab",{t:"riwayat"});await settle();
  const h=m.body.innerHTML;
  assert.ok(h.includes("Tes · digest")&&h.includes("Pengumuman · send")&&h.includes("<b>gagal</b>")&&h.includes("kode 429"));
  assert.ok(h.includes("push_saved_daily")&&h.includes("belum pernah berjalan")&&h.includes("Antrean menunggu"));
});
t("semua isi dari server di-escape (XSS) di daftar, template, dan riwayat",async()=>{
  const h0=base();const evil='<img src=x onerror=alert(1)>';
  h0.admin_push_subs=ok({total:1,cities:[{city:evil,n:1}],rows:[{id:1,city:evil,radius_km:5,categories:[evil],lang:"id",created_at:null,last_sent_at:null,fail_count:0,host:evil,mine:false,email:evil}]});
  h0.admin_push_activity=ok([{id:1,created_at:null,source:evil,kind:evil,status:"ok",subs:0,sent:0,dead:0,failed:0,codes:[],note:evil,mine:false,email:evil}]);
  h0.admin_push_templates=ok([{key:"digest_one",lang:"id",title:evil,body:evil,updated_at:null}]);
  const m=mount(h0);await settle();
  for(const tb of["perangkat","template","riwayat","umumkan"]){await m.click("tab",{t:tb});await settle();assert.ok(!m.body.innerHTML.includes("<img src=x"),tb)}
});

/* ---- Ringkasan pembaruan ke HP ---- */
const RIWAYAT=[{tanggal:new Date().toISOString(),judul:"Panel Notifikasi: tab riwayat"},{tanggal:new Date(Date.now()-36e5).toISOString(),judul:"Perbaiki tombol"},{tanggal:"2020-01-01T00:00:00Z",judul:"Lama"}];
t("Riwayat: kartu ringkasan, tombol contoh (Pemilik) dan sumber 'ringkasan' diberi nama Indonesia",async()=>{
  const h0=base();h0.admin_push_activity=ok([{id:9,created_at:"2026-12-06T13:00:00Z",source:"ringkasan",kind:"harian",status:"ok",subs:1,sent:1,dead:0,failed:0,codes:[],note:"Pembaruan hari ini: 5 perubahan di 2 repo",mine:false,email:null}]);
  const m=mount(h0);await settle();await m.click("tab",{t:"riwayat"});await settle();
  const h=m.body.innerHTML;
  assert.ok(h.includes("Ringkasan pembaruan ke HP")&&h.includes("Kirim contoh ringkasan ke HP saya")&&h.includes("langsung dikirim"));
  assert.ok(h.includes("Terakhir:")&&h.includes("Ringkasan pembaruan · harian"));
});
t("Riwayat: staf non-Pemilik tidak melihat tombol contoh",async()=>{
  const RB=require("../js/rbac-core.js");
  const m=mount(base(),{admin:{active:true,owner:false,perms:RB.expand(["push.view"])}});await settle();await m.click("tab",{t:"riwayat"});await settle();
  assert.ok(m.body.innerHTML.includes("Ringkasan pembaruan ke HP")&&!m.body.innerHTML.includes('data-a="ringtes"'));
});
t("Tombol contoh: memanggil push-ringkasan dengan ringkasan_tes dan data dari riwayat.json, hasil ditampilkan",async()=>{
  const m=mount(base(),{fetch:async()=>({ok:true,json:async()=>RIWAYAT}),invoke:()=>({data:{test:true,subs:1,sent:1,dead:0,failed:0,preview:"[TEST] Pembaruan hari ini: 2 perubahan di 1 repo | admin 2"}})});
  await settle();await m.click("tab",{t:"riwayat"});await settle();await m.click("ringtes");await settle();
  assert.strictEqual(m.calls.invoke.length,1);
  const [fn,b]=m.calls.invoke[0];assert.strictEqual(fn,"push-ringkasan");
  assert.strictEqual(b.ringkasan_tes,true);assert.strictEqual(b.ringkasan.jenis,"harian");
  assert.strictEqual(b.ringkasan.repos[0].nama,"admin");assert.strictEqual(b.ringkasan.repos[0].jumlah,2);assert.strictEqual(b.ringkasan.repos[0].terbaru,"Panel Notifikasi: tab riwayat");
  assert.ok(!("url" in b)&&!("path" in b),"alamat tujuan tidak dikirim dari browser");
  assert.ok(m.body.innerHTML.includes("Contoh terkirim ke 1 dari 1 perangkat"));
});
t("Tombol contoh: tanpa riwayat.json tetap mengirim (server memakai contoh bawaan); Pemilik tanpa langganan aplikasi admin diberi petunjuk",async()=>{
  const m=mount(base(),{invoke:()=>({data:{test:true,subs:0,sent:0,dead:0,failed:0}})});
  await settle();await m.click("tab",{t:"riwayat"});await settle();await m.click("ringtes");await settle();
  assert.deepStrictEqual(m.calls.invoke[0][1],{ringkasan_tes:true});
  assert.ok(m.body.innerHTML.includes("belum mengaktifkan notifikasi")&&m.body.innerHTML.includes("Aktifkan notifikasi di aplikasi ini"));
});
t("Tombol contoh: 403 dan Edge Function belum terpasang menampilkan pesan jelas",async()=>{
  const m=mount(base(),{invoke:()=>({error:{message:"x",context:{status:403,json:async()=>({error:"tes ringkasan khusus Pemilik"})}}})});
  await settle();await m.click("tab",{t:"riwayat"});await settle();await m.click("ringtes");await settle();
  assert.ok(m.body.innerHTML.includes("Contoh gagal dikirim: tes ringkasan khusus Pemilik"));
});
t("Tautan notifikasi ?buka=push-riwayat: menekan menu Notifikasi, membuka tab Riwayat, parameter dibuang",async()=>{
  const m=mount(base(),{search:"?buka=push-riwayat&source=pwa"});
  await new Promise(r=>setTimeout(r,1000));
  assert.strictEqual(m.g.navBtn.clicked,1);
  assert.deepStrictEqual(m.g.replaced,["/?source=pwa"]);
  await settle();assert.ok(m.body.innerHTML.includes("Ringkasan pembaruan ke HP"),"tab Riwayat terbuka");
});
t("Tanpa parameter tautan, panel tidak berpindah sendiri",async()=>{
  const m=mount(base());await new Promise(r=>setTimeout(r,1000));assert.strictEqual(m.g.navBtn.clicked,0);
});
t("isi ringkasan dari server di-escape (XSS) di kartu ringkasan",async()=>{
  const h0=base();h0.admin_push_activity=ok([{id:1,created_at:null,source:"ringkasan",kind:"<b>x</b>",status:"ok",subs:0,sent:0,dead:0,failed:0,codes:[],note:'<img src=x onerror=alert(1)>',mine:false,email:null}]);
  const m=mount(h0);await settle();await m.click("tab",{t:"riwayat"});await settle();assert.ok(!m.body.innerHTML.includes("<img src=x")&&!m.body.innerHTML.includes("<b>x</b>"));
});
Promise.all(out).then(()=>console.log(n+" tes lolos"));
