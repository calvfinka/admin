/* Jalankan: node tests/push-panel.test.js — memastikan menu Notifikasi merender tanpa galat dengan data berbentuk asli (DOM palsu). */
const assert=require("assert"),fs=require("fs"),vm=require("vm");
const CORE=fs.readFileSync(__dirname+"/../js/push-stats-core.js","utf8"),PANEL=fs.readFileSync(__dirname+"/../js/admin-push.js","utf8");
let n=0;const out=[];const t=(name,fn)=>out.push(Promise.resolve().then(fn).then(()=>{n++;console.log("ok  "+name)},e=>{console.error("GAGAL "+name+"\n  "+e.message);process.exitCode=1}));
const tick=()=>new Promise(r=>setImmediate(r));

const OVERVIEW={total:2,failing:0,mine:1,due:0,subs:[
  {id:15,city:"Bandung",radius_km:50,categories:["festival","konser"],lang:"id",created_at:"2026-12-01T04:44:29Z",last_sent_at:"2026-12-01T04:44:29Z",fail_count:0,host:"fcm.googleapis.com",mine:true,email:"ka***@icloud.com"},
  {id:13,city:"Bandung",radius_km:50,categories:["festival","konser"],lang:"id",created_at:"2026-11-29T23:16:25Z",last_sent_at:"2026-11-29T23:16:25Z",fail_count:0,host:"fcm.googleapis.com",mine:false,email:"yb***@gmail.com"}],tests:[]};
const PEOPLE={accounts:12,accounts_on:2,devices:2,new_days:[{day:"2026-12-01",n:1},{day:"2026-11-30",n:1}],cities:[{city:"Bandung",n:2}],people:[
  {mine:true,email:"ka***@icloud.com",devices:1,hosts:["fcm.googleapis.com"],city:"Bandung",radius_km:50,categories:["festival","konser"],first_at:"2026-12-01T04:44:29Z",last_at:"2026-12-01T04:44:29Z",failing:0},
  {mine:false,email:"yb***@gmail.com",devices:1,hosts:["fcm.googleapis.com"],city:"Bandung",radius_km:50,categories:["festival","konser"],first_at:"2026-11-29T23:16:25Z",last_at:"2026-11-29T23:16:25Z",failing:0}]};

function mount(handlers){
  const body={innerHTML:"",listeners:{},addEventListener(e,f){this.listeners[e]=f}};
  const box={hidden:true};const g={};g.window=g;
  g.document={getElementById:id=>id==="v_push"?box:id==="pushBody"?body:null};
  g.Intl=Intl;g.Date=Date;g.Promise=Promise;g.console=console;
  g.MutationObserver=function(cb){this.observe=()=>{box.hidden=false;cb()}};
  g.sb={rpc:async(fn)=>{const h=handlers[fn];if(!h)return{error:{message:"Could not find the function public."+fn+" in the schema cache"}};return h()},functions:{invoke:async()=>({data:{}})}};
  const RB=require("../js/rbac-core.js");g.RBAC=RB;g.IB_ADMIN={active:true,owner:true,perms:RB.ALL}; /* Pemilik: tombol tampil mengikuti izin */
  vm.createContext(g);vm.runInContext(CORE,g);vm.runInContext(PANEL,g);
  return{body,g};
}
const ok=d=>async()=>({data:d,error:null});

t("render lengkap: penjelasan, siapa yang mengaktifkan, daftar perangkat",async()=>{
  const m=mount({admin_push_overview:ok(OVERVIEW),admin_push_stats:ok({days:[],since:null}),admin_push_people:ok(PEOPLE)});
  for(let i=0;i<5;i++)await tick();
  const h=m.body.innerHTML;
  assert.ok(h.includes("Cara kerja notifikasi"));
  assert.ok(h.includes("Siapa yang mengaktifkan"));
  assert.ok(h.includes("2 dari 12"),"akun aktif dari semua akun");
  assert.ok(h.includes("16.7%"),"persen akun");
  assert.ok(h.includes("ka***@icloud.com")&&h.includes("(akunmu)")&&h.includes("yb***@gmail.com"));
  assert.ok(h.includes("Chrome / Android"));
  assert.ok(h.includes("Per kota:")&&h.includes("Bandung 2"));
  assert.ok(h.includes("Daftar perangkat (2)"));
  assert.ok(!h.includes("https://"),"tidak ada alamat endpoint penuh");
});
t("admin_push_people belum dipasang: pesan petunjuk, bagian lain tetap tampil",async()=>{
  const m=mount({admin_push_overview:ok(OVERVIEW),admin_push_stats:ok({days:[],since:null})});
  for(let i=0;i<5;i++)await tick();
  const h=m.body.innerHTML;
  assert.ok(h.includes("admin_push_people.sql"));
  assert.ok(h.includes("Daftar perangkat (2)"),"daftar langganan tetap tampil");
});
t("akun lain ditolak database: pesan galat, tidak ada data bocor",async()=>{
  const m=mount({admin_push_overview:async()=>({error:{message:"Hanya pemilik."}}),admin_push_stats:async()=>({error:{message:"Hanya pemilik."}}),admin_push_people:async()=>({error:{message:"Hanya pemilik."}})});
  for(let i=0;i<5;i++)await tick();
  assert.ok(m.body.innerHTML.includes("Hanya pemilik."));
  assert.ok(!m.body.innerHTML.includes("@"));
});
t("belum ada yang mengaktifkan: pesan kosong yang jelas",async()=>{
  const m=mount({admin_push_overview:ok({total:0,failing:0,mine:0,due:0,subs:[],tests:[]}),admin_push_stats:ok({days:[]}),admin_push_people:ok({accounts:12,accounts_on:0,devices:0,new_days:[],cities:[],people:[]})});
  for(let i=0;i<5;i++)await tick();
  assert.ok(m.body.innerHTML.includes("Belum ada yang mengaktifkan."));
});
t("centang lama untuk langganan yang sudah tidak ada tidak ikut terhitung di 'Hapus terpilih'",async()=>{
  const m=mount({admin_push_overview:ok(OVERVIEW),admin_push_stats:ok({days:[]}),admin_push_people:ok(PEOPLE)});
  for(let i=0;i<5;i++)await tick();
  m.body.listeners.change({target:{dataset:{s:"99"},checked:true,closest:()=>null}});   // id 99 tidak ada di daftar
  m.body.listeners.change({target:{dataset:{s:"13"},checked:true,closest:()=>null}});
  m.body.listeners.click({target:{closest:()=>({dataset:{a:"reload"}})}});
  for(let i=0;i<5;i++)await tick();
  assert.ok(m.body.innerHTML.includes("Hapus terpilih (1)"),"hanya #13 yang masih ada");
});
Promise.all(out).then(()=>console.log(n+" tes lolos"));
