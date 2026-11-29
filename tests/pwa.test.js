/* Uji PWA: node tests/pwa.test.js */
var fs=require("fs"),path=require("path"),root=path.join(__dirname,"..");var bad=0;
function ok(c,m){console.log((c?"ok     ":"GAGAL  ")+m);if(!c)bad++}
var h=fs.readFileSync(path.join(root,"index.html"),"utf8"),m=JSON.parse(fs.readFileSync(path.join(root,"manifest.json"),"utf8"));
ok(/rel="manifest" href="manifest\.json"/.test(h),"index.html menautkan manifest");
ok(/js\/pwa\.js/.test(h),"index.html memuat js/pwa.js");
ok(m.display==="standalone"&&!!m.start_url&&!!m.scope,"manifest standalone + start_url + scope");
ok(m.icons.some(i=>i.sizes==="192x192")&&m.icons.some(i=>i.sizes==="512x512")&&m.icons.some(i=>i.purpose==="maskable"),"ikon 192, 512, maskable");
m.icons.forEach(i=>ok(fs.existsSync(path.join(root,i.src)),"ikon ada: "+i.src));
var sw=fs.readFileSync(path.join(root,"sw.js"),"utf8");
ok(/u\.origin\s*!==\s*self\.location\.origin\)\s*return/.test(sw),"sw.js tidak menyentuh permintaan lintas-origin (Supabase)");
ok(/r\.method\s*!==\s*"GET"/.test(sw),"sw.js hanya GET");
process.exit(bad?1:0);
