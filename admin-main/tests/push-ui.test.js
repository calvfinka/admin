/* Jalankan: node tests/push-ui.test.js — memeriksa tombol menu Notifikasi mengikuti izin (tampilan saja; penegakan ada di database). Tanpa dependensi. */
const assert=require("assert"),fs=require("fs"),path=require("path"),vm=require("vm");
const R=require("../js/rbac-core.js");
const src=fs.readFileSync(path.join(__dirname,"..","js","admin-push.js"),"utf8");
let n=0;const t=(name,fn)=>{try{fn();n++;console.log("ok  "+name)}catch(e){console.error("GAGAL "+name+"\n  "+e.message);process.exitCode=1}};
const data={total:2,failing:1,mine:1,due:0,subs:[{id:1,city:"Bandung",radius_km:20,categories:["konser"],created_at:"2026-11-01T00:00:00Z",fail_count:1,host:"fcm.googleapis.com",mine:true,email:"ab***@x.id"}],tests:[{slug:"test-a",title:"[TEST] a",status:"draft",event_date:"2026-12-01"}]};
function html(admin){
  const body={innerHTML:"",addEventListener(){}},box={hidden:false};
  const els={v_push:box,pushBody:body};
  const win={sb:{rpc:(fn)=>Promise.resolve({data:fn==="admin_push_overview"?data:{days:[]},error:null}),functions:{invoke:()=>Promise.resolve({})}},RBAC:R,IB_ADMIN:admin,GWM_PushStats:require("../js/push-stats-core.js")};
  const ctx={window:win,document:{getElementById:i=>els[i]||null},MutationObserver:function(cb){this.observe=()=>setTimeout(cb,0)},Intl,Number,String,Object,Date,Promise,console};
  vm.createContext(ctx);vm.runInContext(src,ctx);
  return new Promise(r=>setTimeout(()=>r(body.innerHTML),30));
}
const as=(perms,owner)=>({active:true,owner:!!owner,perms:owner?R.ALL:R.expand(perms)});
(async()=>{
  const owner=await html(as([],true)),view=await html(as(["push.view"])),test=await html(as(["push.test"])),mng=await html(as(["push.manage"]));
  t("Pemilik: semua tombol",()=>{["data-a=\"test\"","data-a=\"delsubs\"","data-a=\"deltests\"","data-a=\"lock\""].forEach(x=>assert(owner.includes(x),x))});
  t("push.view saja: hanya melihat, tanpa tombol tes/hapus/kunci/centang",()=>{["data-a=\"test\"","data-a=\"delsubs\"","data-a=\"deltests\"","data-a=\"lock\"","type=\"checkbox\""].forEach(x=>assert(!view.includes(x),x));assert(view.includes("Langganan"))});
  t("push.test: ada tombol tes, tanpa tombol hapus/kunci",()=>{assert(test.includes("data-a=\"test\""));["data-a=\"delsubs\"","data-a=\"deltests\"","data-a=\"lock\""].forEach(x=>assert(!test.includes(x),x))});
  t("push.manage: ada hapus/kunci, tanpa tombol tes",()=>{["data-a=\"delsubs\"","data-a=\"deltests\"","data-a=\"lock\""].forEach(x=>assert(mng.includes(x),x));assert(!mng.includes("data-a=\"test\""))});
  console.log(n+" tes lolos");
})();
