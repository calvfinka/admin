/* Jalankan: node tests/artis-tambah-foto-browser.js  (Playwright; PW=/jalur/playwright)
   Menguji Admin > Artis > Tambah foto: cari artis, pilih foto, unggah + setujui sekali ketuk. Supabase dipalsukan. */
const {chromium}=require(process.env.PW||"/opt/npm-tools/node_modules/playwright");
const fs=require("fs"),path=require("path"),root=path.join(__dirname,"..");
let bad=0;const ok=(c,m)=>{if(!c){bad++;console.log("GAGAL  "+m)}else console.log("ok     "+m)};
const sec=fs.readFileSync(path.join(root,"index.html"),"utf8").match(/<section id="v_artis"[\s\S]*?<\/section>/)[0];
(async()=>{
  const b=await chromium.launch(),pg=await b.newPage({viewport:{width:390,height:800}});
  await pg.setContent('<!doctype html><html><head><style>:root{--line:#ccc;--s1:#fff;--s2:#eee;--mute:#666;--ok:#1a8f5f;--err:#c62828;--sel:#ddd;--accent:#e4501a}</style></head><body>'+sec+'</body></html>');
  await pg.addStyleTag({content:fs.readFileSync(path.join(root,"css/admin-artis.css"),"utf8")});
  await pg.evaluate(()=>{
    window.__log=[];window.__failApprove=false;
    window.esc=s=>String(s==null?"":s);window.admAsk=o=>Promise.resolve(true);
    window.IB_ADMIN={owner:true};window.IB_ADMIN_P=Promise.resolve({a:{owner:true}});
    const ART=[{id:"a1",slug:"newjeans",nama_panggung:"NewJeans"},{id:"a2",slug:"feast",nama_panggung:"Feast"}];
    const q=(t)=>{const c={t};const r={select(){return r},eq(){return r},order(){return r},limit(){return r},in(){return Promise.resolve({data:[]})},
      ilike(k,v){c.like=v.replace(/%/g,"").toLowerCase();return r},
      insert(row){__log.push(["insert",t,row.artist_id,row.sumber]);c.ins=1;return r},
      single(){return Promise.resolve({data:{id:"q1"},error:null})},
      then(f,g){const d=t==="artists"?ART.filter(a=>a.nama_panggung.toLowerCase().includes(c.like||"")):[];return Promise.resolve({data:d,error:null}).then(f,g)}};return r};
    const bucket=(n)=>({upload:(p,f)=>{__log.push(["upload",n,p.split(".").pop()]);return Promise.resolve({data:{},error:null})},
      copy:(a,b2,o)=>{__log.push(["copy",a.split(".").pop(),b2,o.destinationBucket]);return Promise.resolve({error:null})},
      remove:(l)=>{__log.push(["remove",n,l.length]);return Promise.resolve({})},createSignedUrls:()=>Promise.resolve({data:[]})});
    window.sb={from:q,storage:{from:bucket},auth:{getSession:()=>Promise.resolve({data:{session:{user:{id:"u1"}}}})},
      rpc:(n,a)=>{__log.push(["rpc",n,a.p_id,a.p_approve,a.p_public_path,a.p_main]);return Promise.resolve({data:{},error:__failApprove?{message:"foto_tidak_ditemukan"}:null})}};
  });
  for(const f of["js/artis-diff.js","js/artis-batch.js","js/admin-artis.js"])await pg.addScriptTag({content:fs.readFileSync(path.join(root,f),"utf8")});
  await pg.evaluate(()=>{document.getElementById("v_artis").hidden=false});
  await pg.waitForSelector("#arTabs");
  ok(await pg.locator('[data-tab="tambah"]').count()===1,"tab + Tambah foto ada");
  await pg.click('[data-tab="tambah"]');
  ok(await pg.isVisible("#arAdd")&&!(await pg.isVisible("#artList")),"form tampil, daftar antrean disembunyikan");
  ok(await pg.isDisabled("#arAddGo")&&(await pg.textContent("#arAddGo"))==="Pilih artis dulu","tombol terkunci sebelum artis dipilih");
  await pg.fill("#arAddQ","new");await pg.waitForSelector(".ar-hasil");
  ok(await pg.locator(".ar-hasil").count()===1&&(await pg.textContent(".ar-hasil"))==="NewJeans","pencarian menemukan NewJeans");
  await pg.click(".ar-hasil");
  ok((await pg.textContent("#arAddCur")).includes("NewJeans")&&!(await pg.isVisible("#arAddQ")),"artis terpilih, kolom cari tersembunyi");
  // foto: 1 JPEG sintetis 3000x2000 (besar) + 1 file salah tipe
  await pg.evaluate(async()=>{
    const c=document.createElement("canvas");c.width=3000;c.height=2000;const x=c.getContext("2d");
    for(let i=0;i<400;i++){x.fillStyle="hsl("+(i*37%360)+",70%,50%)";x.fillRect(Math.random()*3000,Math.random()*2000,300,300)}
    const blob=await new Promise(r=>c.toBlob(r,"image/jpeg",0.98));
    const dt=new DataTransfer();dt.items.add(new File([blob],"IMG_001.jpg",{type:"image/jpeg"}));dt.items.add(new File(["x"],"dok.pdf",{type:"application/pdf"}));
    const i=document.getElementById("arAddFile");i.files=dt.files;i.dispatchEvent(new Event("change"));
    window.__asli=blob.size;
  });
  await pg.waitForSelector("#arAddPv li");
  ok(await pg.locator("#arAddPv li").count()===1,"hanya 1 foto valid masuk (PDF ditolak)");
  ok((await pg.textContent("#arAddSt")).includes("dok.pdf"),"pesan menyebut berkas yang ditolak");
  ok((await pg.textContent("#arAddGo")).includes("Unggah 1 foto"),"tombol: Unggah 1 foto & tayangkan");
  await pg.click("#arAddGo");
  ok((await pg.textContent("#arAddSt")).includes("sumber"),"wajib isi sumber");
  await pg.fill("#arAddSumber","Instagram @newjeans");await pg.click("#arAddGo");
  ok((await pg.textContent("#arAddSt")).includes("hak foto"),"wajib centang hak foto");
  await pg.check("#arAddMilik");await pg.check("#arAddMain");await pg.click("#arAddGo");
  await pg.waitForFunction(()=>/sudah tayang/.test(document.getElementById("arAddSt").textContent));
  const L=await pg.evaluate(()=>__log);const kinds=L.map(x=>x[0]+":"+(x[1]||""));
  ok(L.some(x=>x[0]==="upload"&&x[1]==="artist-photos-queue"&&x[2]==="jpg"),"unggah ke bucket antrean (JPEG)");
  ok(L.some(x=>x[0]==="insert"&&x[2]==="a1"&&x[3]==="Instagram @newjeans"),"baris antrean dibuat untuk artis a1 dengan sumber");
  const rp=L.find(x=>x[0]==="rpc");
  ok(rp&&rp[1]==="artist_review_photo"&&rp[2]==="q1"&&rp[3]===true&&/^newjeans\/q1\.jpg$/.test(rp[4])&&rp[5]===true,"langsung disetujui sebagai foto utama: newjeans/q1.jpg");
  ok(L.some(x=>x[0]==="copy"&&x[3]==="artist-photos"),"file disalin ke bucket publik");
  ok((await pg.textContent("#arAddSt")).includes("1 foto sudah tayang di halaman NewJeans"),"pesan sukses jelas");
  ok(await pg.locator("#arAddPv li").count()===0,"pratinjau dibersihkan setelah sukses");
  // kegagalan persetujuan: foto tetap di antrean + pesan jelas
  await pg.evaluate(()=>{__failApprove=true;__log.length=0});
  await pg.evaluate(async()=>{const c=document.createElement("canvas");c.width=800;c.height=800;c.getContext("2d").fillRect(0,0,800,800);
    const blob=await new Promise(r=>c.toBlob(r,"image/png"));const dt=new DataTransfer();dt.items.add(new File([blob],"a.png",{type:"image/png"}));
    const i=document.getElementById("arAddFile");i.files=dt.files;i.dispatchEvent(new Event("change"))});
  await pg.waitForSelector("#arAddPv li");await pg.check("#arAddMilik");await pg.click("#arAddGo");
  await pg.waitForFunction(()=>/Berhenti/.test(document.getElementById("arAddSt").textContent));
  ok((await pg.textContent("#arAddSt")).includes("setujui manual"),"jika gagal tayang: dijelaskan foto ada di antrean");
  if(process.env.SHOTS){fs.mkdirSync(path.join(__dirname,"shots"),{recursive:true});await pg.screenshot({path:path.join(__dirname,"shots/artis-tambah.png"),fullPage:true})}
  await b.close();console.log(bad?bad+" GAGAL":"semua lulus");process.exit(bad?1:0);
})();
