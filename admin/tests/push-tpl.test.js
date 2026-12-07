/* Jalankan: node tests/push-tpl.test.js — pratinjau template notifikasi harus sama dengan teks bawaan di Edge Function (digest.js). */
const assert=require("assert");
const P=require("../js/push-tpl-core.js");
let n=0;const t=(name,fn)=>{try{fn();n++;console.log("ok  "+name)}catch(e){console.error("GAGAL "+name+"\n  "+e.message);process.exitCode=1}};

t("teks bawaan (template kosong) persis seperti kiriman asli, tiap jenis (id)",()=>{
  const want={
    digest_one:["Konser Contoh Jakarta","Jakarta · 12 Des"],
    digest_many:["5 event baru di Jakarta","Konser A · Festival B · Konser C +2 lainnya"],
    status_ok:["Eventmu sudah terbit","Konser Contoh Jakarta"],
    status_no:["Pengajuan eventmu belum bisa terbit","Konser Contoh Jakarta · Poster belum jelas"],
    saved_start:["Besok: Konser Contoh Jakarta","Jakarta · 7 Des"],
    saved_end:["Berakhir besok: Festival Contoh","Bandung · 6 Des"],
    saved_many:["4 event tersimpanmu segera tiba","Konser A · Festival B · Konser C +1 lainnya"]};
  P.KINDS.forEach(k=>{const p=P.preview(k.key,"id","","");assert.deepStrictEqual([p.title,p.body],want[k.key],k.key);assert.ok(p.defTitle&&p.defBody)});
});
t("teks bawaan bahasa Inggris",()=>{
  assert.deepStrictEqual(Object.values(P.preview("status_ok","en","","")).slice(0,2),["Your event is now live","Sample Concert Jakarta"]);
  assert.strictEqual(P.preview("digest_many","en","","").title,"5 new events in Jakarta");
  assert.strictEqual(P.preview("saved_many","en","","").title,"4 saved events coming up");
});
t("template mengganti judul dan/atau isi; kolom kosong tetap bawaan",()=>{
  let p=P.preview("digest_one","id","Baru! {judul}","");
  assert.strictEqual(p.title,"Baru! Konser Contoh Jakarta");assert.strictEqual(p.body,"Jakarta · 12 Des");assert.ok(!p.defTitle&&p.defBody);
  p=P.preview("digest_one","id","","Tiket di {kota} mulai {tanggal}");
  assert.strictEqual(p.title,"Konser Contoh Jakarta");assert.strictEqual(p.body,"Tiket di Jakarta mulai 12 Des");assert.ok(p.defTitle&&!p.defBody);
});
t("hasil isian kosong (variabel kosong) kembali ke bawaan; pemisah dirapikan",()=>{
  assert.ok(P.preview("digest_many","id","","{judul}{lainnya}").body.length>0);
  assert.strictEqual(P.preview("status_no","id","","{judul} · {alasan_salah}").body,"Konser Contoh Jakarta");
  assert.strictEqual(P.tidy("A ·  · B"),"A · B");assert.strictEqual(P.tidy(" · A · "),"A");
});
t("variabel tidak dikenal / tidak berlaku terdeteksi",()=>{
  assert.deepStrictEqual(P.unknownVars("digest_one","{judul} {alasan} {xyz}"),["alasan","xyz"]);
  assert.deepStrictEqual(P.unknownVars("status_no","{alasan} {judul}"),[]);
});
t("batas panjang mengikuti server: judul 90, isi 230",()=>{
  const p=P.preview("digest_one","id","x".repeat(200),"y".repeat(400));
  assert.ok(p.title.length<=90&&p.body.length<=230);
});
t("index() dari hasil rpc",()=>{
  const m=P.index([{key:"digest_one",lang:"id",title:"A",body:"B",updated_at:"2026-12-06T00:00:00Z"},{bogus:1}]);
  assert.deepStrictEqual(Object.keys(m),["digest_one:id"]);assert.strictEqual(m["digest_one:id"].title,"A");
  assert.deepStrictEqual(P.index(null),{});
});
t("semua jenis punya bawaan dan sampel untuk dua bahasa, variabel terdaftar",()=>{
  P.KINDS.forEach(k=>["id","en"].forEach(l=>{assert.ok(k.def[l].title&&k.sample[l]);k.vars.forEach(v=>assert.ok(P.VARS[v],v+" tanpa keterangan"))}));
});
console.log(n+" tes lolos");
