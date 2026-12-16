/* Jalankan: node tests/artis-diskografi-browser.js  (Playwright; PW=/jalur/playwright). Supabase dipalsukan.
   Menguji usulan diskografi di antrean: tampil per item (+ / ~ / −), peringatan data berubah, escape, dan Setujui yang diperiksa ulang. */
const {chromium}=require(process.env.PW||"/opt/npm-tools/node_modules/playwright");
const fs=require("fs"),path=require("path"),root=path.join(__dirname,"..");
let bad=0;const ok=(c,m)=>{if(!c){bad++;console.log("GAGAL  "+m)}else console.log("ok     "+m)};
const sec=fs.readFileSync(path.join(root,"index.html"),"utf8").match(/<section id="v_artis"[\s\S]*?<\/section>/)[0];
const J=JSON.stringify;
const lama=[{judul:"Lagu A",jenis:"single",tahun:2019,catatan:null},{judul:"Album B",jenis:"album",tahun:2021,catatan:null}];
const baru=[{judul:"Lagu A",jenis:"ep",tahun:2019,catatan:null},{judul:"<img src=x onerror=window.__xss=1>",jenis:"single",tahun:null,catatan:"<b>x</b>"}];
const E=(id,artist,nama,lm,bw,x)=>Object.assign({id,artist_id:artist,artists:{slug:artist,nama_panggung:nama},field:"discography",nilai_lama:lm,nilai_baru:bw,alasan:"Dari pengunjung",bukti_link:null,dibuat_oleh:null,created_at:"2026-12-16T10:0"+id+":00Z",status:"pending"},x||{});
(async()=>{
  const b=await chromium.launch(),pg=await b.newPage({viewport:{width:390,height:800}});
  await pg.setContent('<!doctype html><html><head><style>:root{--line:#ccc;--mute:#666;--ok:#1a8f5f;--err:#c62828}</style></head><body>'+sec+'</body></html>');
  await pg.addStyleTag({content:fs.readFileSync(path.join(root,"css/admin-artis.css"),"utf8")});
  await pg.evaluate(({lama,baru})=>{
    window.__rpc=[];window.__asks=[];window.__live={kale:JSON.stringify(lama),hindia:JSON.stringify(lama.slice(0,1))};
    const rows=(a)=>a.map(x=>x);
    window.__data=[
      {id:"1",artist_id:"kale",artists:{slug:"kale",nama_panggung:"Kale"},field:"discography",nilai_lama:JSON.stringify(lama),nilai_baru:JSON.stringify(baru),alasan:"a",bukti_link:null,dibuat_oleh:null,created_at:"2026-12-16T10:01:00Z",status:"pending"},
      {id:"2",artist_id:"hindia",artists:{slug:"hindia",nama_panggung:"Hindia"},field:"discography",nilai_lama:JSON.stringify(lama),nilai_baru:JSON.stringify(lama.concat([{judul:"Baru",jenis:"single",tahun:2026,catatan:null}])),alasan:"a",bukti_link:null,dibuat_oleh:null,created_at:"2026-12-16T10:02:00Z",status:"pending"}];
    window.esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
    window.admAsk=o=>{__asks.push(o);return Promise.resolve(true)};
    window.IB_ADMIN={owner:true};window.IB_ADMIN_P=Promise.resolve({a:{owner:true}});
    const q=(t)=>{const r={select(){return r},eq(){return r},order(){return r},limit(){return r},
      in(col,ids){let d=[];if(t==="artist_discography")ids.forEach(id=>{if(__live[id])JSON.parse(__live[id]).forEach(i=>d.push(Object.assign({artist_id:id},i)))});return Promise.resolve({data:d,error:null})},
      then(f,g){return Promise.resolve({data:t==="artist_edits"?__data.filter(x=>x.status==="pending"):[],error:null}).then(f,g)}};return r};
    window.sb={from:q,storage:{from:()=>({createSignedUrls:()=>Promise.resolve({data:[]})})},rpc:(n,a)=>{__rpc.push([n,a.p_id,a.p_approve]);const x=__data.find(r=>r.id===a.p_id);if(x)x.status="done";return Promise.resolve({data:{ok:true},error:null})}};
  },{lama,baru});
  for(const f of["js/artis-diff.js","js/artis-batch.js","js/admin-artis.js"])await pg.addScriptTag({content:fs.readFileSync(path.join(root,f),"utf8")});
  await pg.evaluate(()=>{document.getElementById("v_artis").hidden=false});
  await pg.waitForSelector(".ar-item");
  const t0=await pg.locator(".ar-item").first().innerText();
  ok(/Diskografi/.test(t0),"label Diskografi tampil");
  ok(/1 ditambah · 1 diubah · 1 dihapus/.test(t0),"ringkasan tambah/ubah/hapus");
  ok(await pg.locator(".ar-chg").count()===1&&/jenis: Single → EP/.test(await pg.locator(".ar-chg").innerText()),"item diubah ditandai dengan rinci kolom");
  ok(/Album B · Album · 2021/.test(await pg.locator(".ar-del").first().innerText()),"item dihapus ditandai");
  ok(/MENGHAPUS/.test(t0),"peringatan penghapusan tampil");
  ok(!/\{"judul"/.test(t0),"bukan JSON mentah");
  ok(await pg.evaluate(()=>!window.__xss&&!document.querySelector("#artList img")),"isi usulan di-escape (tidak ada <img> hidup)");
  ok(await pg.locator(".ar-stale").count()===1,"Hindia: data live beda dari saat diajukan -> peringatan stale (Kale tidak)");
  ok(/Hindia/.test(await pg.locator(".ar-item",{has:pg.locator(".ar-stale")}).first().innerText()),"peringatan stale ada di kartu Hindia");
  ok(await pg.locator('[data-a="eall"]').count()===0,"stale/penghapus tidak masuk Setujui semua");
  /* data Kale berubah setelah halaman dimuat: Setujui memeriksa ulang dan memperingatkan */
  await pg.evaluate(()=>{__live.kale=JSON.stringify([{judul:"Lain",jenis:"single",tahun:2000,catatan:null}])});
  await pg.locator('[data-a="eok"][data-id="1"]').click();
  await pg.waitForFunction(()=>__asks.length>0);
  const ask=await pg.evaluate(()=>__asks[0]);
  ok(/sudah berubah/.test(ask.title+ask.text),"dialog setujui memperingatkan data berubah (diperiksa sebelum RPC)");
  await pg.waitForFunction(()=>__rpc.length>0);
  ok(await pg.evaluate(()=>__rpc[0][0]==="artist_review_edit"&&__rpc[0][1]==="1"&&__rpc[0][2]===true),"RPC artist_review_edit dipanggil setelah konfirmasi");
  await b.close();process.exitCode=bad?1:0;
})().catch(e=>{console.log("GAGAL  "+e.message);process.exit(1)});
