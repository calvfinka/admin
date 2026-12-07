/* Uji lapisan poles: node tests/polish-browser.js  (butuh Playwright; ubah PW bila lokasinya beda)
   Mengecek pencarian cepat (Ctrl/⌘ K), kepatuhan izin (RBAC), menu foto profil, umpan aktivitas, HP 390px, dan mode gelap.
   Tangkapan layar -> tests/shots/polish-*.png */
const PW = process.env.PW || "/opt/npm-tools/node_modules/playwright";
const { chromium } = require(PW);
const http = require("http"), fs = require("fs"), path = require("path");
const root = path.resolve(__dirname, ".."); const R = require(root + "/js/rbac-core.js");
const SH = path.join(__dirname, "shots"); fs.mkdirSync(SH, { recursive: true });
const srv = http.createServer((q, s) => {
  let p = path.join(root, decodeURIComponent(q.url.split("?")[0])); if (p.endsWith("/")) p += "index.html";
  if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } const ext = path.extname(p);
  s.writeHead(200, { "content-type": { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml" }[ext] || "application/octet-stream" }); s.end(fs.readFileSync(p));
}).listen(0);

const T = ["Soundrenaline Bandung Festival 2026", "Pendakian Gunung Prau via Patak Banteng", "Stand Up Comedy Night", "Pameran Seni Rupa Kota", "Meetup Developer Bandung"];
const EV = T.map((t, i) => ({ id: "e" + (i + 1), title: t, category: ["konser", "naikgunung", "komedi", "pameran", "meetup"][i], city_id: 5, cities: { name: "Bandung" },
  event_date: "2027-0" + (i + 1) + "-15", status: i == 3 ? "draft" : "published", poster_url: "", genre: "Rock", mountain: "Prau", altitude_mdpl: 2565, event_submissions: null, created_at: "2026-11-01" }));
const AUDIT = [
  { at: new Date(Date.now() - 5 * 60e3).toISOString(), action: "event.lengkapi.apply", actor: "Kalfin", target: null, detail: {} },
  { at: new Date(Date.now() - 3 * 3600e3).toISOString(), action: "staff_add", actor: "Kalfin", target: "Rina", detail: { role: "moderator" } },
  { at: new Date(Date.now() - 6 * 86400e3).toISOString(), action: "aksi.baru_tak_dikenal", actor: null, target: null, detail: {} }];
const stub = (role) => `
window.__calls=[];
window.supabase={createClient:function(){
 var perms=${JSON.stringify(role.perms)},me=${JSON.stringify(role)},EV=${JSON.stringify(EV)},AUDIT=${JSON.stringify(AUDIT)};
 function R(d){return Promise.resolve({data:d,error:null})}
 function q(t){var d=t==="events"?EV:[];var o=new Proxy({single:()=>R({id:"me",nickname:"Kalfin",role:me.owner?"admin":"user"}),maybeSingle:()=>R(null),then:(f,g)=>R(d).then(f,g)},{get:(x,k)=>k in x?x[k]:()=>o});return o}
 return{auth:{getSession:()=>R({session:{user:{id:"me",email:"t@x.id"}}}),signOut:()=>R(null),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
  from:q,storage:{from:()=>({upload:()=>R(null),getPublicUrl:()=>({data:{publicUrl:""}})})},
  rpc:function(n,a){window.__calls.push(n);
   if(n==="my_admin")return R({active:true,owner:me.owner,role:me.owner?"owner":"moderator",label:me.label,perms:perms});
   if(n==="admin_stats")return R({days:30,traffic:{views:653,prev_views:500,visitors:135,prev_visitors:120},users:{total:6,new:2}});
   if(n==="admin_audit_list")return me.owner?R(AUDIT):Promise.resolve({data:null,error:{message:"Hanya pemilik"}});
   if(n==="admin_search_events"){var s=String((a&&a.p_q)||"").toLowerCase();return R({total:0,rows:EV.filter(e=>e.title.toLowerCase().indexOf(s)>=0)})}
   return R([])}}}};`;

(async () => {
  let fail = 0; const ok = (c, m) => { console.log((c ? "ok   " : "GAGAL ") + m); if (!c) fail = 1; };
  const b = await chromium.launch(); const url = "http://localhost:" + srv.address().port + "/";
  async function open(role, vp, opt) {
    const ctx = await b.newContext(Object.assign({ viewport: vp, deviceScaleFactor: 1, locale: "id-ID" }, opt || {})); const pg = await ctx.newPage();
    pg.errs = []; pg.on("pageerror", e => pg.errs.push(e.message));
    await pg.route("**/*", r => { const u = r.request().url();
      if (/supabase\.js|supabase-js/.test(u)) return r.fulfill({ contentType: "text/javascript", body: stub(role) });
      if (u.startsWith(url)) return r.continue(); return r.fulfill({ status: 200, body: "" }); });
    await pg.route("**/functions/v1/admin-passkey/**", r => r.fulfill({ status: 403, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ error: "Hanya pemilik" }) }));
    await pg.goto(url); await pg.waitForTimeout(1500); return pg;
  }
  const owner = { owner: true, label: "Pemilik", perms: R.ALL };
  const D = { width: 1366, height: 820 };
  const vis = (pg, sel) => pg.evaluate(s => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.visibility !== "hidden" && c.display !== "none"; }, sel);

  /* ===== Desktop, Pemilik ===== */
  let pg = await open(owner, D);
  ok(pg.errs.length === 0, "desktop: tanpa galat JS" + (pg.errs.length ? " -> " + pg.errs.join(" | ") : ""));
  ok(await vis(pg, "#palBtn"), "desktop: tombol Cari tampil di bilah atas");
  ok(await pg.evaluate(() => /Ctrl K|⌘K/.test(document.querySelector("#palBtn kbd").textContent)), "desktop: tombol Cari menampilkan petunjuk pintasan");
  await pg.screenshot({ path: path.join(SH, "polish-1-beranda.png") });

  await pg.keyboard.press("Control+k"); await pg.waitForTimeout(150);
  ok(await vis(pg, "#pal .pal-box"), "Ctrl+K membuka pencarian cepat");
  ok(await pg.evaluate(() => document.activeElement && document.activeElement.id === "palQ"), "fokus langsung ke kolom cari");
  const nMenu = await pg.evaluate(() => [].filter.call(document.querySelectorAll("#admSide .adm-sgrp button[data-v]"), b => !b.closest("[hidden]")).length);
  const nShown = await pg.evaluate(() => [].filter.call(document.querySelectorAll("#palList .pal-it"), () => true).length);
  const grp = await pg.evaluate(() => [].map.call(document.querySelectorAll("#palList .pal-g"), g => g.textContent));
  console.log("     grup:", grp.join(" | "), "| menu terlihat:", nMenu, "| butir:", nShown);
  ok(grp.join() === "Buat baru,Pindah ke,Tindakan", "kosong: grup Buat baru, Pindah ke, Tindakan");
  ok(await pg.evaluate(n => document.querySelectorAll('#palList .pal-it').length >= n, nMenu), "semua menu yang terlihat ada di daftar (" + nMenu + ")");
  ok(await pg.evaluate(() => document.querySelector("#palList .pal-it").getAttribute("aria-selected") === "true"), "butir pertama terpilih");
  await pg.screenshot({ path: path.join(SH, "polish-2-palet-kosong.png") });

  /* panah + wrap */
  await pg.keyboard.press("ArrowUp"); await pg.waitForTimeout(50);
  ok(await pg.evaluate(() => { const o = document.querySelectorAll("#palList .pal-it"); return o[o.length - 1].getAttribute("aria-selected") === "true"; }), "ArrowUp dari atas pindah ke butir terakhir");
  await pg.keyboard.press("ArrowDown");

  /* cari event */
  await pg.keyboard.type("prau", { delay: 25 }); await pg.waitForTimeout(600);
  const evs = await pg.evaluate(() => [].map.call(document.querySelectorAll("#palList .pal-it b"), b => b.textContent));
  console.log("     hasil 'prau':", evs.join(" | "));
  ok(evs.some(t => /Prau/.test(t)), "mengetik 'prau' menampilkan event Gunung Prau dari Supabase");
  ok(await pg.evaluate(() => [].some.call(document.querySelectorAll("#palList .pal-g"), g => g.textContent === "Event")), "ada grup Event");
  await pg.screenshot({ path: path.join(SH, "polish-3-palet-event.png") });
  await pg.evaluate(() => { const o = [].filter.call(document.querySelectorAll("#palList .pal-it"), x => /Prau/.test(x.textContent) && /Terbit|Konser|Naik/.test(x.textContent)); o.length && o[0].dispatchEvent(new MouseEvent("mousemove", { bubbles: true })); });
  const idxPrau = await pg.evaluate(() => [].findIndex.call(document.querySelectorAll("#palList .pal-it"), x => /Pendakian Gunung Prau/.test(x.textContent)));
  for (let i = 0; i < idxPrau; i++) await pg.keyboard.press("ArrowDown");
  await pg.keyboard.press("Enter"); await pg.waitForTimeout(500);
  ok(await pg.evaluate(() => document.getElementById("pal").hidden), "Enter menutup pencarian");
  ok(await pg.evaluate(() => !document.getElementById("v_form").hidden && /Prau/.test(document.getElementById("f_title").value)), "Enter pada event membuka form edit dengan judul 'Pendakian Gunung Prau…'");

  /* pindah menu lewat palet */
  await pg.keyboard.press("Control+k"); await pg.waitForTimeout(100); await pg.keyboard.type("statis", { delay: 20 }); await pg.waitForTimeout(150);
  ok(await pg.evaluate(() => /Statistik/.test(document.querySelector("#palList .pal-it b").textContent)), "'statis' menemukan menu Statistik (tahan salah ketik sebagian)");
  await pg.keyboard.press("Enter"); await pg.waitForTimeout(400);
  ok(await pg.evaluate(() => !document.getElementById("v_stats").hidden), "Enter membuka halaman Statistik");

  /* buat baru dari halaman lain */
  await pg.keyboard.press("Control+k"); await pg.waitForTimeout(100); await pg.keyboard.type("buat konser", { delay: 20 }); await pg.waitForTimeout(150);
  await pg.keyboard.press("Enter"); await pg.waitForTimeout(500);
  ok(await pg.evaluate(() => !document.getElementById("v_form").hidden), "'Buat Konser' dari halaman lain membuka form event baru");

  /* tanpa hasil + Esc + fokus kembali */
  await pg.evaluate(() => document.querySelector('#admSide [data-v="list"]').click()); await pg.waitForTimeout(300);
  await pg.focus("#flQ"); await pg.keyboard.press("Control+k"); await pg.waitForTimeout(100);
  await pg.keyboard.type("zzzxqj", { delay: 15 }); await pg.waitForTimeout(500);
  ok(await pg.evaluate(() => /Tidak ada hasil/.test(document.getElementById("palList").textContent)), "kata ngawur: pesan 'Tidak ada hasil'");
  await pg.keyboard.press("Escape"); await pg.waitForTimeout(100);
  ok(await pg.evaluate(() => document.getElementById("pal").hidden && document.activeElement.id === "flQ"), "Esc menutup dan mengembalikan fokus ke kolom sebelumnya");

  /* klik di luar menutup */
  await pg.click("#palBtn"); await pg.waitForTimeout(100);
  ok(await vis(pg, "#pal .pal-box"), "klik tombol Cari membuka pencarian");
  await pg.mouse.click(20, 400); await pg.waitForTimeout(150);
  ok(await pg.evaluate(() => document.getElementById("pal").hidden), "klik di luar kotak menutup pencarian");

  /* ===== Beranda: umpan aktivitas, dedupe, hero ===== */
  await pg.evaluate(() => document.querySelector('#admSide [data-v="dash"]').click()); await pg.waitForTimeout(500);
  const feed = await pg.evaluate(() => { const c = document.getElementById("polAct"); return c && !c.hidden ? [].map.call(c.querySelectorAll("li"), l => l.textContent.replace(/\s+/g, " ").trim()) : null; });
  console.log("     aktivitas:", JSON.stringify(feed));
  ok(feed && feed.length === 3, "Pemilik: 3 baris aktivitas tampil di Beranda");
  ok(feed && /Kalfin menerapkan isian Dea pada event.*5 menit lalu/.test(feed[0]), "label aksi dikenal diterjemahkan + waktu relatif");
  ok(feed && /Kalfin menambah admin · Rina.*3 jam lalu/.test(feed[1]), "aksi + target Rina");
  ok(feed && /Sistem aksi baru tak dikenal/.test(feed[2]), "aksi baru yang belum dikenal tetap terbaca, pelaku kosong = Sistem");
  ok(await pg.evaluate(() => { const c = document.getElementById("polAct"), s = document.querySelector("#v_dash .st5"); return c.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING; }), "kartu aktivitas berada di atas Ringkasan inventaris");
  ok(await pg.evaluate(() => [].every.call(document.querySelectorAll('#v_dash .qa>button[data-new]'), b => getComputedStyle(b).display === "none")), "Aksi cepat: pintasan kembar (konser/pendakian) disembunyikan");
  ok(await pg.evaluate(() => document.querySelectorAll('#qStart [data-new]').length === 8 && getComputedStyle(document.querySelector('#qStart [data-new="konser"]')).display !== "none"), "Mulai cepat tetap utuh (8 jenis event)");
  const hero = await pg.evaluate(() => [document.querySelector("#v_dash .adm-hd h2").textContent, document.querySelector("#v_dash .adm-hd .meta").textContent]);
  ok(hero[0] !== hero[1].replace(/^.*: /, "").replace(/\.$/, "") && !/Prioritas hari ini/.test(hero[1]), "banner tidak lagi mengulang kalimat yang sama (" + hero[1] + ")");
  await pg.screenshot({ path: path.join(SH, "polish-4-beranda-bawah.png"), fullPage: false });
  await pg.evaluate(() => scrollTo(0, document.body.scrollHeight)); await pg.waitForTimeout(250);
  await pg.screenshot({ path: path.join(SH, "polish-5-beranda-aktivitas.png") });

  /* ===== Menu foto profil ===== */
  ok(await pg.evaluate(() => document.body.classList.contains("pol-av")), "foto profil tampil -> penanda pol-av aktif");
  ok(await pg.evaluate(() => [].every.call(document.querySelectorAll(".adm-top-in>a.btn.ghost.sm,#admOut"), e => getComputedStyle(e).display === "none")), "desktop: Lihat situs / Profil / Keluar tidak lagi memenuhi bilah atas");
  await pg.click("#avBtn"); await pg.waitForTimeout(150);
  const avItems = await pg.evaluate(() => [].map.call(document.querySelectorAll("#avMenu .pol-i"), e => e.textContent));
  ok(avItems.join() === "Lihat situs,Profil,Keluar", "menu foto profil memuat Lihat situs, Profil, Keluar");
  await pg.screenshot({ path: path.join(SH, "polish-6-menu-profil.png"), clip: { x: 900, y: 0, width: 466, height: 260 } });
  await pg.evaluate(() => { window.__out = 0; document.getElementById("admOut").addEventListener("click", e => { window.__out++; e.stopImmediatePropagation(); }, true); });
  await pg.click("#polOut"); await pg.waitForTimeout(150);
  ok(await pg.evaluate(() => window.__out === 1), "Keluar di menu profil memanggil tombol keluar yang lama");

  /* ===== Daftar event: filter & kartu ===== */
  pg = await open(owner, D);
  await pg.evaluate(() => document.querySelector('#admSide [data-v="list"]').click()); await pg.waitForTimeout(600);
  const fl = await pg.evaluate(() => { const q = document.getElementById("flQ").getBoundingClientRect(); const hs = [].map.call(document.querySelectorAll(".flt select,.flt input"), e => Math.round(e.getBoundingClientRect().height)); return { qw: Math.round(q.width), hs }; });
  console.log("     filter:", JSON.stringify(fl));
  ok(new Set(fl.hs).size === 1 && fl.hs[0] === 42, "filter: semua kontrol sama tinggi (42px)");
  ok(fl.qw >= 250, "filter: kolom cari lebar, placeholder tidak terpotong (" + fl.qw + "px)");
  const rowBtns = await pg.evaluate(() => { const b = document.querySelector("#items .it .row"); return [].map.call(b.querySelectorAll(".btn"), x => x.textContent); });
  ok(rowBtns[0] === "Edit" && rowBtns[rowBtns.length - 1] === "Hapus", "urutan tombol kartu tetap: Edit ... Hapus");
  ok(await pg.evaluate(() => { const d = document.querySelector('#items .it [data-a="del"]'), e = document.querySelector('#items .it [data-a="edit"]'); return getComputedStyle(d).color !== getComputedStyle(e).color && getComputedStyle(d).marginLeft !== "0px"; }), "Hapus dibedakan dari Edit dan dijauhkan (anti salah ketuk)");
  ok(await pg.evaluate(() => document.querySelector("#v_list .adm-hd .row [data-v=form]").getBoundingClientRect().left < document.querySelector("#v_list .adm-hd .row #flCsv").getBoundingClientRect().left), "'+ Event baru' jadi tombol pertama");
  await pg.screenshot({ path: path.join(SH, "polish-7-daftar.png") });

  /* ===== Peran terbatas (RBAC) ===== */
  const lim = { owner: false, label: "Moderator", perms: ["events.view", "events.edit", "forum.view"] };
  const pl = await open(lim, D);
  await pl.keyboard.press("Control+k"); await pl.waitForTimeout(200);
  const lm = await pl.evaluate(() => [].map.call(document.querySelectorAll("#palList .pal-it b"), b => b.textContent));
  console.log("     menu moderator:", lm.join(" | "));
  const visMenus = await pl.evaluate(() => [].filter.call(document.querySelectorAll("#admSide .adm-sgrp button[data-v]"), b => !b.closest("[hidden]")).map(b => b.textContent.trim()));
  ok(!lm.some(t => /Admin & Akses|AI \(Dea\)|Notifikasi|Email/.test(t)), "RBAC: menu yang tak diizinkan TIDAK muncul di pencarian");
  ok(visMenus.every(t => lm.some(x => x === t)), "RBAC: setiap menu yang diizinkan muncul");
  ok(await pl.evaluate(() => { const c = document.getElementById("polAct"); return !c || c.hidden; }), "RBAC: umpan aktivitas tidak tampil untuk non-Pemilik");
  ok(await pl.evaluate(() => window.__calls.indexOf("admin_audit_list") < 0), "RBAC: admin_audit_list tidak dipanggil untuk non-Pemilik");
  await pl.keyboard.press("Escape");
  const noEv = await open({ owner: false, label: "Tamu", perms: ["forum.view"] }, D);
  await noEv.keyboard.press("Control+k"); await noEv.waitForTimeout(100); await noEv.keyboard.type("prau", { delay: 15 }); await noEv.waitForTimeout(600);
  ok(await noEv.evaluate(() => window.__calls.indexOf("admin_search_events") < 0), "RBAC: tanpa izin events.view, pencarian event tidak memanggil Supabase");

  /* ===== HP 390px ===== */
  const mob = await open(owner, { width: 390, height: 844 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const mb = await mob.evaluate(() => { const r = document.getElementById("palBtn").getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), vis: !document.getElementById("palBtn").hidden }; });
  console.log("     tombol cari HP:", JSON.stringify(mb));
  ok(mb.vis && mb.w >= 44 && mb.h >= 44, "HP: tombol Cari ikon 44px+");
  ok(await mob.evaluate(() => document.documentElement.scrollWidth <= 390), "HP: tidak ada geser horizontal");
  ok(await mob.evaluate(() => getComputedStyle(document.querySelector(".adm-top .logo .badge")).display === "none"), "HP: lencana 'Admin' tak lagi menimpa ikon");
  ok(await mob.evaluate(() => { const a = [].map.call(document.querySelectorAll(".adm-top-in > *"), e => { const r = e.getBoundingClientRect(); return getComputedStyle(e).display === "none" || r.width === 0 ? null : r; }).filter(Boolean); for (let i = 1; i < a.length; i++) if (a[i].left < a[i - 1].right - 1.5) return false; return true; }), "HP: isi bilah atas tidak saling menimpa");
  await mob.screenshot({ path: path.join(SH, "polish-8-hp-beranda.png") });
  await mob.tap("#palBtn"); await mob.waitForTimeout(250);
  const pb = await mob.evaluate(() => { const r = document.querySelector("#pal .pal-box").getBoundingClientRect(); return { x: Math.round(r.x), w: Math.round(r.width), r: Math.round(r.right), fs: getComputedStyle(document.getElementById("palQ")).fontSize }; });
  console.log("     palet HP:", JSON.stringify(pb));
  ok(pb.x >= 0 && pb.r <= 390 && pb.w >= 360, "HP: palet muat selebar layar");
  ok(parseFloat(pb.fs) >= 16, "HP: huruf kolom cari >=16px (iOS tidak memperbesar layar sendiri)");
  await mob.screenshot({ path: path.join(SH, "polish-9-hp-palet.png") });
  await mob.keyboard.type("blog", { delay: 20 }); await mob.waitForTimeout(150);
  await mob.tap("#palList .pal-it"); await mob.waitForTimeout(400);
  ok(await mob.evaluate(() => !document.getElementById("v_blog").hidden), "HP: ketuk hasil membuka Artikel Blog (laci menu juga ikut tertutup)");

  /* ===== Mode gelap ===== */
  const dk = await open(owner, D, { colorScheme: "dark" });
  await dk.keyboard.press("Control+k"); await dk.waitForTimeout(200); await dk.keyboard.type("pra", { delay: 20 }); await dk.waitForTimeout(600);
  await dk.screenshot({ path: path.join(SH, "polish-10-gelap-palet.png") });
  await dk.keyboard.press("Escape");
  await dk.evaluate(() => document.querySelector('#admSide [data-v="list"]').click()); await dk.waitForTimeout(500);
  await dk.screenshot({ path: path.join(SH, "polish-11-gelap-daftar.png") });

  await b.close(); srv.close();
  console.log(fail ? "\nADA YANG GAGAL" : "\nsemua lulus"); process.exit(fail);
})();
