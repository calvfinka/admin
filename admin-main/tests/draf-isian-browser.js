/* Jalankan: node tests/draf-isian-browser.js  (Playwright; PW=/jalur/playwright; SHOTS=1 simpan tangkapan).
   draf-artis.html dengan Supabase dan Worker Dea palsu: kartu per tautan, urutan isian, dan satu usulan tautan gabungan saat kirim. */
const {chromium}=require(process.env.PW||"/opt/npm-tools/node_modules/playwright");
const path=require("path"),fs=require("fs"),http=require("http"),root=path.join(__dirname,"..");
const TYPES={".html":"text/html",".js":"application/javascript",".css":"text/css"};
const srv=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split("?")[0]).replace(/\/$/,"/index.html"));fs.readFile(f.startsWith(root)?f:"/nope",(e,d)=>{if(e){r.statusCode=404;return r.end()}r.setHeader("Content-Type",TYPES[path.extname(f)]||"application/octet-stream");r.end(d)})});
let bad=0;const ok=(c,m)=>{if(!c){bad++;console.log("GAGAL  "+m)}else console.log("ok     "+m)};
const WIKI="https://id.wikipedia.org/wiki/Hindia",J=JSON.stringify;
const DRAFT=[
 {field:"songs",nilai_baru:J([{judul:"Secukupnya"}]),bukti_link:WIKI,alasan:"Draf Dea dari pencarian internet."},
 {field:"links",nilai_baru:J([{platform:"instagram",url:"https://www.instagram.com/hindia/",is_primary:false},{platform:"spotify",url:"https://open.spotify.com/artist/abc",is_primary:false},{platform:"youtube",url:"https://www.youtube.com/@hindia",is_primary:false}]),bukti_link:"https://www.instagram.com/hindia/",alasan:"Draf Dea: tautan dari hasil pencarian."},
 {field:"nama_asli",nilai_baru:"Baskara Putra",bukti_link:WIKI,alasan:"Draf Dea dari pencarian internet. Nama asli: pastikan sumbernya tepercaya."},
 {field:"alias",nilai_baru:J([{nama_lain:"Baskara",keterangan:"nama panggilan"}]),bukti_link:WIKI,alasan:"Draf Dea dari pencarian internet."},
 {field:"bio_singkat",nilai_baru:"Musisi asal Jakarta.",bukti_link:WIKI,alasan:"Draf Dea dari pencarian internet. Biografi diringkas AI: WAJIB dibandingkan dengan sumber."}];
const STUB=`window.supabase={createClient:function(){
 var T={artists:{id:"a1",name:"Hindia",nama_panggung:"Hindia",nama_asli:null,genre:null,kota_asal:null,label:null,tahun_aktif_mulai:null,tahun_aktif_selesai:null,bio_singkat:null},artist_members:[],artist_songs:[],artist_alias:[],artist_links:[],artist_edits:[]};
 window.__ins=[];
 function q(t){var c={t:t},r={select:function(){return r},eq:function(){return r},in:function(){return r},order:function(){return r},limit:function(){return r},
  maybeSingle:function(){return Promise.resolve({data:T[t],error:null})},
  insert:function(v){__ins.push([t,v]);return Promise.resolve({error:null})},
  then:function(f,g){return Promise.resolve({data:T[t],error:null}).then(f,g)}};return r}
 return {from:q,auth:{getSession:function(){return Promise.resolve({data:{session:{access_token:"tok"}}})}}}}};`;
(async()=>{
  await new Promise(r=>srv.listen(0,r));const base="http://localhost:"+srv.address().port;
  const b=await chromium.launch(),pg=await b.newPage({viewport:{width:390,height:900}});
  await pg.route("**/supabase.js*",r=>r.fulfill({contentType:"application/javascript",body:STUB}));
  await pg.route("**/artis-draft",r=>r.fulfill({contentType:"application/json",body:J({ok:true,ragu:false,draft:DRAFT,dropped:[],kandidat:[{platform:"tiktok",url:"https://www.tiktok.com/@akunlain",judul:"Akun"},{platform:"instagram",url:"https://www.instagram.com/lain/",judul:"x"}]})}));
  await pg.goto(base+"/draf-artis.html");
  await pg.fill("#slug","Hindia");await pg.click("#go");await pg.waitForSelector("#list li");
  const heads=await pg.$$eval("#list li .kepala b",e=>e.map(x=>x.textContent));
  ok(JSON.stringify(heads)===J(["Biografi singkat","Nama asli","Tautan Instagram","Tautan Spotify","Tautan YouTube","Tautan TikTok","Nama lain","Lagu"]),"kartu urut seperti formulir, tiap tautan kartu sendiri: "+heads.join(" | "));
  ok(await pg.locator("#list input:disabled").count()===0,"semua kartu bisa dicentang");
  ok(await pg.locator("#list .chip.lock",{hasText:"Belum pasti"}).count()===1&&!(await pg.locator("#list li",{has:pg.locator(".chip",{hasText:"Belum pasti"})}).locator("input").isChecked()),"TikTok belum pasti, tidak dicentang; Instagram kandidat tidak diulang");
  ok(/Tautan sosmed: 3 ditemukan, 1 belum pasti/.test(await pg.textContent("#status")),"status menjelaskan hasil tautan");
  if(process.env.SHOTS){fs.mkdirSync(path.join(__dirname,"shots"),{recursive:true});await pg.screenshot({path:path.join(__dirname,"shots/draf-isian.png"),fullPage:true})}
  /* centang Instagram + YouTube + Nama asli */
  for(const h of["Nama asli","Tautan Instagram","Tautan YouTube"])await pg.locator("#list li",{has:pg.locator(".kepala b",{hasText:new RegExp("^"+h+"$")})}).locator("input").check();
  ok((await pg.textContent("#send")).includes("Kirim 3 isian"),"tombol kirim menghitung 3");
  await pg.click("#send");await pg.waitForFunction(()=>/usulan masuk antrean/.test(document.getElementById("aksi").textContent));
  const ins=await pg.evaluate(()=>__ins.map(x=>x[1]));
  ok(ins.length===2,"2 usulan terkirim: nama asli + SATU usulan tautan gabungan ("+ins.map(x=>x.field).join(",")+")");
  const L=ins.find(x=>x.field==="links");
  ok(L&&JSON.stringify(JSON.parse(L.nilai_baru).map(x=>x.platform))==='["instagram","youtube"]',"usulan tautan hanya berisi yang dicentang");
  ok(L&&L.bukti_link==="https://www.instagram.com/hindia/"&&/Instagram, YouTube/.test(L.alasan),"bukti = tautan pertama; alasan menyebut platform");
  ok(await pg.locator("#list li.terkirim").count()===3,"3 kartu ditandai terkirim");
  await b.close();srv.close();process.exit(bad?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
