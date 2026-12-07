/* Jalankan: node tests/push-stats.test.js — memeriksa ringkasan pengukuran notifikasi. Tanpa dependensi. */
const assert=require("assert");const S=require("../js/push-stats-core.js");
let n=0;const t=(name,fn)=>{try{fn();n++;console.log("ok  "+name)}catch(e){console.error("GAGAL "+name+"\n  "+e.message);process.exitCode=1}};
const day=(d,o)=>Object.assign({day:d,sent:0,failed:0,dead:0,runs:0,taps:0},o);

t("kosong/rusak: tanpa data, tidak melempar",()=>{
  for(const x of [null,undefined,{},{days:"x"},{days:[]}]){const m=S.summarize(x);assert.equal(m.hasData,false);assert.equal(m.rate,null);assert.equal(m.problem,null);assert.deepEqual(m.rows,[])}
});
t("total dan rasio ketuk dihitung dari hari-hari",()=>{
  const m=S.summarize({days:[day("2026-12-02",{sent:40,taps:6,runs:1}),day("2026-12-01",{sent:60,taps:4,runs:1,failed:3,dead:2}),day("2026-11-30")]});
  assert.deepEqual(m.total,{sent:100,failed:3,dead:2,runs:2,taps:10});
  assert.equal(m.rate,10);
  assert.equal(m.problem,4.8);            // 5 dari 105 percobaan
  assert.equal(m.rows.length,2);           // hari kosong tidak ditampilkan
  assert.equal(m.hasData,true);
});
t("ketuk tanpa kiriman di hari itu tetap tampil; rasio tidak melebihi 100%",()=>{
  const m=S.summarize({days:[day("2026-12-03",{taps:5}),day("2026-12-02",{sent:2,runs:1,taps:9})]});
  assert.equal(m.rows.length,2);
  assert.equal(m.rate,100);
});
t("belum ada kiriman tapi sudah ada ketuk: rasio '-' (null), bukan pembagian nol",()=>{
  const m=S.summarize({days:[day("2026-12-03",{taps:2})]});
  assert.equal(m.rate,null);assert.equal(m.hasData,true);
});
t("angka aneh (teks, negatif, NaN) dianggap 0",()=>{
  const m=S.summarize({days:[{day:"2026-12-01",sent:"12",failed:-3,dead:"abc",runs:1,taps:null}]});
  assert.deepEqual(m.total,{sent:12,failed:0,dead:0,runs:1,taps:0});
});
t("since diteruskan; baris tanpa tanggal dibuang",()=>{
  const m=S.summarize({since:"2026-12-01T03:00:00Z",days:[{sent:5,runs:1},day("2026-12-01",{sent:1,runs:1})]});
  assert.equal(m.since,"2026-12-01T03:00:00Z");assert.equal(m.rows.length,1);
});
/* ---- siapa yang mengaktifkan ---- */
t("deviceLabel: layanan push dikenali, host asing dipertahankan, kosong aman",()=>{
  assert.equal(S.deviceLabel("fcm.googleapis.com"),"Chrome / Android");
  assert.equal(S.deviceLabel("web.push.apple.com"),"Safari / iPhone atau iPad");
  assert.equal(S.deviceLabel("updates.push.services.mozilla.com"),"Firefox");
  assert.equal(S.deviceLabel("wns2-par02p.notify.windows.com"),"Edge / Windows");
  assert.equal(S.deviceLabel("push.contoh.id"),"push.contoh.id");
  assert.equal(S.deviceLabel(null),"Tidak diketahui");
});
t("people: kosong/rusak tidak melempar",()=>{
  for(const x of [null,undefined,{},{people:"x",cities:5,new_days:{}}]){const m=S.people(x);assert.equal(m.hasData,false);assert.equal(m.pct,null);assert.equal(m.rows.length,0);assert.equal(m.perAccount,null)}
});
t("people: persen akun, rata-rata perangkat, baru 14 hari",()=>{
  const m=S.people({accounts:12,accounts_on:3,devices:5,new_days:[{day:"2026-12-01",n:2},{day:"2026-11-30",n:1},{n:9}],cities:[{city:"Bandung",n:2},{city:"",n:4}],people:[]});
  assert.equal(m.pct,25);assert.equal(m.perAccount,1.7);assert.equal(m.newTotal,3);assert.equal(m.newDays.length,2);
  assert.deepEqual(m.cities,[{city:"Bandung",n:2}]);assert.equal(m.hasData,true);
});
t("people: persen tidak melebihi 100 walau jumlah akun lebih kecil dari yang aktif",()=>{
  assert.equal(S.people({accounts:2,accounts_on:5,devices:5}).pct,100);
});
t("people: baris akun diberi label perangkat unik dan status sehat/sebagian/gagal",()=>{
  const m=S.people({accounts:10,accounts_on:3,devices:6,people:[
    {mine:true,email:"ka***@icloud.com",devices:2,hosts:["fcm.googleapis.com","fcm.googleapis.com"],city:"Bandung",radius_km:50,categories:["konser"],failing:0},
    {email:"yb***@gmail.com",devices:2,hosts:["fcm.googleapis.com","web.push.apple.com"],city:"Jakarta",radius_km:25,categories:[],failing:1},
    {email:null,devices:2,hosts:[],city:"",failing:9}]});
  assert.equal(m.rows[0].mine,true);assert.deepEqual(m.rows[0].labels,["Chrome / Android"]);assert.equal(m.rows[0].status,"sehat");
  assert.deepEqual(m.rows[1].labels,["Chrome / Android","Safari / iPhone atau iPad"]);assert.equal(m.rows[1].status,"sebagian");
  assert.equal(m.rows[2].email,"-");assert.equal(m.rows[2].failing,2,"gagal tidak boleh melebihi jumlah perangkat");assert.equal(m.rows[2].status,"gagal");
});
t("people: tidak membawa data lain selain yang disamarkan (tanpa endpoint/koordinat)",()=>{
  const m=S.people({accounts:1,accounts_on:1,devices:1,people:[{email:"ka***@icloud.com",devices:1,hosts:["fcm.googleapis.com"],city:"Bandung",endpoint:"https://rahasia",lat:-6.9,lng:107.6}]});
  const j=JSON.stringify(m);assert.ok(j.indexOf("rahasia")<0&&j.indexOf("-6.9")<0&&j.indexOf("107.6")<0);
});

console.log(n+" tes lolos");
