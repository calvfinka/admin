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
var m2=m.icons.find(i=>i.purpose==="maskable");
ok(m2&&m2.src!==m.icons.find(i=>i.purpose==="any"&&i.sizes==="512x512").src,"ikon maskable memakai berkas sendiri");
ok(m.background_color==="#FFFFFF","background_color putih (ikon logo penuh)");
ok(/dme-admin-v(\d+)/.test(sw)&&+sw.match(/dme-admin-v(\d+)/)[1]>=23,"VERSI cache dinaikkan (>= v21)");
ok(/notificationclick/.test(sw)&&/showNotification/.test(sw),"sw.js menangani notifikasi + klik");
ok(/pwa-notif\.js/.test(h)&&/supabase-config\.js/.test(h),"index.html memuat pwa-notif.js dan supabase-config.js");
ok(fs.existsSync(path.join(root,"js/pwa-notif.js"))&&fs.existsSync(path.join(root,"js/supabase-config.js")),"berkas notifikasi dan config ada");
var cfg2=fs.readFileSync(path.join(root,"js/supabase-config.js"),"utf8");
ok(!/service_role/i.test(fs.readFileSync(path.join(root,"js/pwa-notif.js"),"utf8")),"tidak ada service_role di kode notifikasi");
ok(/URL:\s*""/.test(cfg2)&&/ANON_KEY:\s*""/.test(cfg2),"supabase-config.js tidak berisi kunci (kosong = pakai config.js)");
process.exit(bad?1:0);
