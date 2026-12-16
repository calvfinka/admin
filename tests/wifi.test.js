/* Jalankan: node tests/wifi.test.js — inti Panel Admin > WiFi Gratis. Tanpa dependensi. */
const assert=require("assert");const W=require("../js/wifi-core.js");
const t=(n,f)=>{try{f();console.log("ok  "+n)}catch(e){console.error("GAGAL "+n+"\n  "+e.message);process.exitCode=1}};
t("bytes: satuan dan koma Indonesia",()=>{assert.equal(W.bytes(0),"0 B");assert.equal(W.bytes(1536),"1,5 KB");assert.equal(W.bytes(5*1024*1024),"5 MB");assert.equal(W.bytes(1024**3*2.5),"2,5 GB");assert.equal(W.bytes(null),"0 B");assert.equal(W.bytes(-4),"0 B")});
t("dur: detik, menit, jam, hari",()=>{assert.equal(W.dur(30),"30 dtk");assert.equal(W.dur(125),"2 mnt");assert.equal(W.dur(3600),"1 j");assert.equal(W.dur(5400),"1 j 30 mnt");assert.equal(W.dur(90000),"1 hr 1 j")});
t("signal: tiga tingkat dan tidak diketahui",()=>{assert.equal(W.signal(-50).c,"ok");assert.equal(W.signal(-65).c,"");assert.equal(W.signal(-80).c,"warn");assert.equal(W.signal(null).t,"-")});
t("ago & left",()=>{const n=Date.now();assert.equal(W.ago(new Date(n-2000).toISOString(),n),"baru saja");assert.equal(W.ago(new Date(n-120000).toISOString(),n),"2 mnt lalu");assert.equal(W.ago(null),"-");assert.equal(W.left(new Date(n+150000).toISOString(),n),"2 mnt");assert.equal(W.left(new Date(n-1).toISOString(),n),"habis")});
t("ctr",()=>{assert.equal(W.ctr(200,5),2.5);assert.equal(W.ctr(0,5),0)});
t("status iklan",()=>{const T="2026-12-16";assert.equal(W.adStatus({active:false},T),"off");assert.equal(W.adStatus({active:true,starts_on:"2026-12-20"},T),"scheduled");assert.equal(W.adStatus({active:true,ends_on:"2026-12-01"},T),"ended");assert.equal(W.adStatus({active:true},T),"live")});
t("checkAd sama dengan aturan SQL",()=>{const ok={slot:"top",title:"Promo kopi",body:"",url:"https://kopi.example.com/a",weight:5};assert.equal(W.checkAd(ok),"");
  assert.ok(W.checkAd({...ok,slot:"x"}));assert.ok(W.checkAd({...ok,title:"a"}));assert.ok(W.checkAd({...ok,title:"x".repeat(61)}));assert.ok(W.checkAd({...ok,body:"x".repeat(141)}));
  assert.ok(W.checkAd({...ok,url:"http://a.com"}));assert.ok(W.checkAd({...ok,url:"https://a.com/ b"}));assert.ok(W.checkAd({...ok,url:"javascript:alert(1)"}));assert.ok(W.checkAd({...ok,weight:0}));assert.ok(W.checkAd({...ok,weight:11}));assert.ok(W.checkAd({...ok,weight:2.5}));
  assert.ok(W.checkAd({...ok,starts_on:"2026-12-10",ends_on:"2026-12-01"}))});
t("normDomain: URL ditempel tetap dikenali, sampah ditolak",()=>{assert.equal(W.normDomain("https://www.Contoh.com/path?x=1"),"contoh.com");assert.equal(W.normDomain("sub.contoh.co.id"),"sub.contoh.co.id");assert.equal(W.normDomain("localhost"),"");assert.equal(W.normDomain("a b.com"),"");assert.equal(W.normDomain(""),"");assert.equal(W.normDomain("-a.com"),"")});
t("normMac",()=>{assert.equal(W.normMac("AA-BB-CC-DD-EE-FF"),"aa:bb:cc:dd:ee:ff");assert.equal(W.normMac("aa:bb"),"")});
t("who & summary",()=>{assert.equal(W.who({nickname:"Budi",mac:"m"}),"Budi");assert.equal(W.who({email:"a@b.c"}),"a@b.c");assert.equal(W.who({}),"Perangkat");
  assert.deepEqual(W.summary([{code:"x"},{code:null},{code:"y",blocked_user:true}]),{all:3,login:2,guest:1,blocked:1});assert.deepEqual(W.summary(null),{all:0,login:0,guest:0,blocked:0})});
