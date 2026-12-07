/* Jalankan: node tests/push-ui.test.js — memeriksa tombol menu Notifikasi mengikuti izin (tampilan saja; penegakan ada di database). Tanpa dependensi. */
const assert=require("assert"),fs=require("fs"),path=require("path"),vm=require("vm");
const R=require("../js/rbac-core.js");
const src=fs.readFileSync(path.join(__dirname,"..","js","admin-push.js"),"utf8"),tplSrc=fs.readFileSync(path.join(__dirname,"..","js","push-tpl-core.js"),"utf8");
let n=0;const t=(name,fn)=>{try{fn();n++;console.log("ok  "+name)}catch(e){console.error("GAGAL "+name+"\n  "+e.message);process.exitCode=1}};
const overview={total:2,failing:1,mine:1,due:0,subs:[],tests:[{slug:"test-a",title:"[TEST] a",status:"draft",event_date:"2026-12-01"}]};
const subs={total:1,cities:[{city:"Bandung",n:1}],rows:[{id:1,city:"Bandung",radius_km:20,categories:["konser"],lang:"id",created_at:"2026-11-01T00:00:00Z",fail_count:1,host:"fcm.googleapis.com",mine:true,email:"ab***@x.id"}]};
const DATA={admin_push_overview:overview,admin_push_subs:subs,admin_push_templates:[],admin_push_activity:[],admin_push_queue:{pending:0,sent_24h:0,saved_total:0,jobs:[]}};
/* mengambil HTML tiap tab dengan peran tertentu */
function tabs(admin){
  const body={innerHTML:"",listeners:{},addEventListener(e,f){this.listeners[e]=f}},box={hidden:false};
  const els={v_push:box,pushBody:body};
  const win={sb:{rpc:(fn)=>Promise.resolve({data:DATA[fn]!==undefined?DATA[fn]:{days:[]},error:null}),functions:{invoke:()=>Promise.resolve({})}},RBAC:R,IB_ADMIN:admin,GWM_PushStats:require("../js/push-stats-core.js")};
  const ctx={window:win,document:{getElementById:i=>els[i]||null},MutationObserver:function(cb){this.observe=()=>setTimeout(cb,0)},Intl,Number,String,Object,Date,Promise,console,setTimeout,clearTimeout,JSON,Array};
  vm.createContext(ctx);vm.runInContext(tplSrc,ctx);vm.runInContext(src,ctx);
  const wait=()=>new Promise(r=>setTimeout(r,40));
  const open=async tb=>{await body.listeners.click({target:{closest:()=>({dataset:{a:"tab",t:tb},closest:()=>null})}});await wait();return body.innerHTML};
  return(async()=>{await wait();const o={ringkas:body.innerHTML};for(const tb of["perangkat","template","umumkan","riwayat"])o[tb]=await open(tb);return o})();
}
const as=(perms,owner)=>({active:true,owner:!!owner,perms:owner?R.ALL:R.expand(perms)});
(async()=>{
  const owner=await tabs(as([],true)),view=await tabs(as(["push.view"])),test=await tabs(as(["push.test"])),mng=await tabs(as(["push.manage"]));
  const all=o=>Object.values(o).join("\n");
  t("Pemilik: semua tombol di semua tab",()=>{
    ["data-a=\"test\"","data-a=\"testall\"","data-a=\"deltests\"","data-a=\"lock\""].forEach(x=>assert(owner.ringkas.includes(x),x));
    ["data-a=\"delsubs\"","data-a=\"picktest\"","data-a=\"pickfail\""].forEach(x=>assert(owner.perangkat.includes(x),x));
    assert(owner.template.includes("data-a=\"tplsave\""));assert(owner.umumkan.includes("data-a=\"anncount\"")&&owner.umumkan.includes("data-a=\"annsend\""));
  });
  t("push.view saja: hanya melihat, tanpa tombol tes/hapus/kunci/simpan/pengumuman/centang",()=>{
    ["data-a=\"test\"","data-a=\"testall\"","data-a=\"picktest\"","data-a=\"delsubs\"","data-a=\"deltests\"","data-a=\"lock\"","data-a=\"tplsave\"","data-a=\"annsend\"","type=\"checkbox\""].forEach(x=>assert(!all(view).includes(x),x));
    assert(view.ringkas.includes("Langganan"));assert(view.perangkat.includes("#1"));assert(view.template.includes("Digest")||view.template.includes("Ringkasan harian"));
    assert(!view.ringkas.includes('data-t="umumkan"'),"tab Pengumuman disembunyikan");
  });
  t("push.test: tes (ringkasan + template) tanpa hapus/kunci/simpan",()=>{
    assert(test.ringkas.includes("data-a=\"test\"")&&test.template.includes("data-a=\"test\""));
    ["data-a=\"delsubs\"","data-a=\"deltests\"","data-a=\"lock\"","data-a=\"tplsave\"","data-a=\"picktest\""].forEach(x=>assert(!all(test).includes(x),x));
  });
  t("push.manage: hapus/kunci/simpan/tes-terpilih, tanpa tes akun sendiri dan tanpa pengumuman",()=>{
    ["data-a=\"deltests\"","data-a=\"lock\""].forEach(x=>assert(mng.ringkas.includes(x),x));
    ["data-a=\"delsubs\"","data-a=\"picktest\""].forEach(x=>assert(mng.perangkat.includes(x),x));
    assert(mng.template.includes("data-a=\"tplsave\""));
    assert(!mng.ringkas.includes("data-a=\"test\"")&&!mng.ringkas.includes("data-a=\"testall\""));
    assert(!all(mng).includes("data-a=\"annsend\""));
  });
  console.log(n+" tes lolos");
})();
