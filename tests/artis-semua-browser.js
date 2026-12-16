/* Jalankan: node tests/artis-semua-browser.js  (Playwright; PW=/jalur/playwright; SHOTS=1 simpan tangkapan).
   Menguji tab Edit teks: kelompok per artis, Setujui semua, penahanan usulan berisiko, berhenti saat gagal. Supabase dipalsukan. */
const {chromium}=require(process.env.PW||"/opt/npm-tools/node_modules/playwright");
const fs=require("fs"),path=require("path"),root=path.join(__dirname,"..");
let bad=0;const ok=(c,m)=>{if(!c){bad++;console.log("GAGAL  "+m)}else console.log("ok     "+m)};
const sec=fs.readFileSync(path.join(root,"index.html"),"utf8").match(/<section id="v_artis"[\s\S]*?<\/section>/)[0];
const A=(s,n)=>({slug:s,nama_panggung:n});
const E=(id,s,n,field,lama,baru,x)=>Object.assign({id,artist_id:s,artists:A(s,n),field,nilai_lama:lama,nilai_baru:baru,alasan:"Dari pengunjung",bukti_link:"https://example.com/b",dibuat_oleh:null,created_at:"2026-11-29T10:0"+id+":00Z",status:"pending"},x||{});
const J=JSON.stringify;
const DATA=[E(1,"feast","Feast","bio_singkat","",".Feast band"),E(2,"feast","Feast","members",J([{nama:"Adam"}]),J([{nama:"Adam"},{nama:"Baskara",peran:"vokal"}])),E(3,"feast","Feast","songs",J([{judul:"A"},{judul:"B"}]),J([{judul:"A"}])),
  E(4,"perunggu","Perunggu","genre","","Rock"),E(5,"perunggu","Perunggu","label","","Indie"),E(6,"solo","Solo","genre","","Pop")];
(async()=>{
  const b=await chromium.launch(),pg=await b.newPage({viewport:{width:390,height:800}});
  await pg.setContent('<!doctype html><html><head><style>:root{--line:#ccc;--s1:#fff;--s2:#eee;--mute:#666;--ok:#1a8f5f;--err:#c62828;--sel:#ddd;--accent:#e4501a}</style></head><body>'+sec+'</body></html>');
  await pg.addStyleTag({content:fs.readFileSync(path.join(root,"css/admin-artis.css"),"utf8")});
  await pg.evaluate(({data})=>{
    window.__rpc=[];window.__fail=null;window.__asks=[];window.__data=data.slice();
    window.esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
    window.admAsk=o=>{__asks.push(o);return Promise.resolve(o.input?"":true)};
    window.IB_ADMIN={owner:true};window.IB_ADMIN_P=Promise.resolve({a:{owner:true}});
    const q=(t)=>{const c={};const r={select(){return r},eq(k,v){c.eq=v;return r},order(){return r},limit(){return r},in(col,ids){const TB={artist_links:"links",artist_members:"members",artist_alias:"alias",artist_songs:"songs",artist_discography:"discography"};let d=[];
        if(TB[t]){__data.filter(x=>x.field===TB[t]&&ids.includes(x.artist_id)).forEach(x=>{try{JSON.parse(x.nilai_lama||"[]").forEach((i,n)=>d.push(Object.assign({artist_id:x.artist_id,urutan:n+1},i)))}catch(e){}})}
        else if(t==="artists"){__data.filter(x=>x.status==="pending"&&ids.includes(x.artist_id)&&!/^(links|members|alias|songs|discography)$/.test(x.field)).forEach(x=>{let o=d.find(y=>y.id===x.artist_id);if(!o){o={id:x.artist_id};d.push(o)}o[x.field]=x.nilai_lama})}
        return Promise.resolve({data:d,error:null})},then(f,g){
      const d=t==="artist_edits"?__data.filter(x=>x.status==="pending"):[];return Promise.resolve({data:d,error:null}).then(f,g)}};return r};
    window.sb={from:q,storage:{from:()=>({createSignedUrls:()=>Promise.resolve({data:[]})})},rpc:(n,a)=>{__rpc.push([n,a.p_id,a.p_approve]);
      if(__fail&&a.p_id===__fail)return Promise.resolve({data:null,error:{message:"sudah_diproses"}});
      const x=__data.find(r=>r.id===a.p_id);if(x)x.status="done";return Promise.resolve({data:{},error:null})}};
  },{data:DATA});
  for(const f of["js/artis-diff.js","js/artis-batch.js","js/admin-artis.js"])await pg.addScriptTag({content:fs.readFileSync(path.join(root,f),"utf8")});
  await pg.evaluate(()=>{document.getElementById("v_artis").hidden=false});
  await pg.waitForSelector(".ar-item");
  ok(await pg.locator(".ar-grp").count()===2,"2 kelompok (Feast, Perunggu); Solo satu edit tampil biasa");
  ok(await pg.locator('[data-a="egrp"]').count()===2,"tombol Setujui semua per artis (Feast 2 aman, Perunggu 2)");
  ok((await pg.locator('[data-g="0"]').textContent()).includes("(2)"),"Feast: 2 aman dari 3 (usulan menghapus lagu ditahan)");
  ok((await pg.locator(".ar-item .badge.warn").first().textContent()).includes("menghapus item"),"edit penghapus bertanda cek manual");
  ok(await pg.locator(".ar-add").count()>=1&&await pg.locator(".ar-del").count()>=1,"daftar tampil sebagai + / − ringkas");
  ok((await pg.locator(".ar-all").textContent()).includes("5 perubahan aman"),"bilah global: 5 aman, 1 ditahan");
  if(process.env.SHOTS){fs.mkdirSync(path.join(__dirname,"shots"),{recursive:true});await pg.screenshot({path:path.join(__dirname,"shots/artis-semua.png"),fullPage:true})}
  await pg.click('[data-g="1"]');await pg.waitForFunction(()=>__rpc.length===2);await pg.waitForFunction(()=>/2 dari 2/.test(document.getElementById("arMsg").textContent));
  ok(JSON.stringify(await pg.evaluate(()=>__rpc.map(x=>x[1])))==="[4,5]"&&await pg.evaluate(()=>__rpc.every(x=>x[2]===true)),"Perunggu: edit 4 lalu 5 disetujui berurutan");
  ok((await pg.textContent("#arMsg")).includes("2 dari 2 perubahan disetujui"),"pesan hasil tetap terlihat setelah muat ulang");
  ok(await pg.locator(".ar-grp").count()===1,"antrean ter-segarkan: Perunggu hilang");
  await pg.evaluate(()=>{__rpc.length=0;__fail=2});
  await pg.click('[data-a="egrp"]');await pg.waitForFunction(()=>/Berhenti/.test(document.getElementById("arMsg").textContent));
  ok(await pg.evaluate(()=>__rpc.map(x=>x[1]).join())==="1,2","gagal di edit 2: berhenti, tidak lanjut ke berikutnya");
  ok((await pg.textContent("#arMsg")).includes("Sudah diproses"),"alasan gagal dijelaskan dalam bahasa Indonesia");
  await b.close();process.exit(bad?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
