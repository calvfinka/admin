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
console.log(n+" tes lolos");
