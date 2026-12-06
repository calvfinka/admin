import json, sys, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
import os
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
H=functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
srv=socketserver.TCPServer(("127.0.0.1",0),H); port=srv.server_address[1]
threading.Thread(target=srv.serve_forever,daemon=True).start()
KAP="https://musik.kapanlagi.com/berita/fakta-fakta-perjalanan-karir-for-revenge-band-dengan-narasi-patah-hati-paling-berpengaruh-di-indonesia-4eeaba.html"
INI="https://inimusik.com/profil-lengkap-band-for-revenge-dari-awal-pembentukan-hingga-karya-terkini"
M=json.dumps([{"nama":n,"peran":p} for n,p in [("Boniex Noer","vokal"),("Arief Ismail","gitar"),("Izha Muhammad","bass"),("Archims Pribadi","drum"),("Abie Nugraha","bass"),("Hagie Juliandri","gitar")]])
S=json.dumps([{"judul":j} for j in ["Serana","Museum Duka","I Miss You Every Brand New Day","Saat Kubenci Dunia dan Seisinya"]])
DRAFT={"draft":[
 {"field":"genre","nilai_baru":"emo/rock alternatif","bukti_link":KAP,"alasan":"Draf Dea dari pencarian internet."},
 {"field":"label","nilai_baru":"Sony Music Indonesia","bukti_link":"https://www.sonymusic.id/artist/for-revenge","alasan":"Draf Dea dari pencarian internet."},
 {"field":"bio_singkat","nilai_baru":"for Revenge adalah grup musik emo dan rock alternatif asal Bandung yang dibentuk pada tahun 2006.","bukti_link":KAP,"alasan":"Draf Dea dari pencarian internet. Biografi diringkas AI: WAJIB dibandingkan dengan sumber."},
 {"field":"members","nilai_baru":M,"bukti_link":KAP,"alasan":"Draf Dea dari pencarian internet. Peran yang sama disebut untuk Arief Ismail (gitar) dan Hagie Juliandri (gitar): bisa pergantian personel, cek siapa yang aktif. Periksa peran tiap anggota. Sumber lain: "+KAP+" "+INI},
 {"field":"songs","nilai_baru":S,"bukti_link":"https://www.kapanlagi.com/showbiz/selebriti/fenomena-for-revenge-penanda-kebangkitan-skena-emo-di-industri-musik-tanah-air-353340.html","alasan":"Draf Dea dari pencarian internet. Sumber lain: https://www.sonymusic.id/artist/for-revenge"}],"dropped":["a","b"],"ragu":False}
STUB_SB="""window.__ins=[];window.__app=[];window.__gagal=%s;window.__rpcgagal=false;
const ok_=()=>window.__app.length>0;
window.sb={auth:{getSession:async()=>({data:{session:{access_token:'t'}}})},
rpc:async(n,a)=>{ if(n==='artist_review_edit'){ if(window.__rpcgagal) return {data:null,error:{message:'row-level security'}}; window.__app.push(a.p_id); return {data:null,error:null}; }
  if(n==='email_notif_artis_otomatis'||n==='dea_log_tulis') return {data:null,error:null};
  return {data:null,error:{message:'rpc tidak ada di stub: '+n}}; },
from(t){const q={_t:t,select(){return q},eq(){return q},in(){return q},order(){return q},limit(){return q},
 maybeSingle:async()=>({data:{id:1,name:'For Revenge',nama_panggung:null,genre:ok_()?'emo/rock alternatif':null,kota_asal:null,label:ok_()?'Sony Music Indonesia':null,tahun_aktif_mulai:null,bio_singkat:ok_()?'for Revenge adalah grup musik emo.':null}}),
 insert(r){window.__ins.push(r.field);const res=window.__gagal&&window.__ins.length>1?{data:null,error:{message:'terlalu_banyak'}}:{data:{id:'e'+window.__ins.length},error:null};
  const o={select(){return o},single:async()=>res,then(f,g){return Promise.resolve(res).then(f,g)}};return o},
 then(f){f({data:ok_()?[{nama:'x',judul:'y',platform:'p',url:'u',nama_lain:'a'}]:[],error:null})}};return q}};"""
res=[]
def cek(n,ok,info=""):
    res.append(ok); print(("OK   " if ok else "GAGAL"),n,info)
with sync_playwright() as p:
    b=p.chromium.launch()
    for w,h in [(360,780),(1000,800)]:
      for sch in ["light","dark"]:
        for gagal in ["false","true"]:
            ctx=b.new_context(viewport={"width":w,"height":h},color_scheme=sch); pg=ctx.new_page(); errs=[]
            pg.on("pageerror",lambda e:errs.append(str(e)))
            pg.route("**/supabase.js",lambda r:r.fulfill(body="",content_type="text/javascript"))
            pg.route("**/js/supa.js",lambda r,rq,g=gagal:r.fulfill(body=STUB_SB%g,content_type="text/javascript"))
            pg.route("**/js/config.js",lambda r:r.fulfill(body="",content_type="text/javascript"))
            pg.route("**/artis-draft",lambda r:r.fulfill(body=json.dumps(DRAFT),content_type="application/json",headers={"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"POST,OPTIONS"}))
            pg.goto(f"http://127.0.0.1:{port}/draf-artis.html"); pg.fill("#slug","for revenge")
            if gagal=="false":
                c=pg.evaluate("(()=>{const r=document.getElementById('hero').getBoundingClientRect();return [(r.top+r.bottom)/2/innerHeight, r.width, document.documentElement.scrollHeight<=innerHeight+1]})()")
                cek(f"{w}/{sch} awal: form di tengah layar (vertikal 35-60%)",0.35<=c[0]<=0.6,f"{c[0]:.2f}")
                cek(f"{w}/{sch} awal: lebar form wajar & tanpa scroll",c[1]<=640 and c[2],f"{c[1]:.0f}px")
            pg.click("#go")
            if gagal=="false":
                pg.wait_for_function("!document.body.classList.contains('awal')",timeout=5000)
                n=pg.evaluate("document.getAnimations().length")
                cek(f"{w}/{sch} ada animasi perpindahan saat hasil muncul",n>0,str(n))
            
            try: pg.wait_for_selector("#list li",timeout=5000)
            except Exception: print("STATUS:",pg.inner_text("#status"),errs); raise
            tag=f"{w}/{sch}/{'gagal' if gagal=='true' else 'normal'}"
            if gagal=="false":
                one=pg.evaluate("[...document.querySelectorAll('.src:not(.alt)')].every(a=>a.getBoundingClientRect().height<26)")
                cek(tag+" tautan sumber satu baris",one)
                pg.wait_for_timeout(900)
                top=pg.evaluate("document.getElementById('hero').getBoundingClientRect().top")
                cek(tag+" setelah animasi: form pindah ke atas",top<150,f"{top:.0f}px")
                cek(tag+" peringatan ada kotak 'Perlu dicek'",pg.locator(".cek").count()==2)
                cek(tag+" tak ada scroll samping",pg.evaluate("document.documentElement.scrollWidth<=innerWidth"))
                cek(tag+" tombol kirim nonaktif sebelum centang",pg.is_disabled("#send"))
                vis=pg.evaluate("(()=>{const r=document.getElementById('send').getBoundingClientRect();return r.bottom<=innerHeight&&r.top>=0})()")
                cek(tag+" tombol kirim terlihat tanpa scroll",vis)
                if w==1000:
                    xs=pg.evaluate("[...document.querySelectorAll('#list li')].map(l=>Math.round(l.getBoundingClientRect().left))")
                    cek(tag+" dua kolom di desktop",len(set(xs))==2,str(sorted(set(xs))))
                pg.screenshot(path=f"/tmp/shot_{w}_{sch}_a.png")
            pg.uncheck("#auto")
            pg.locator("#list li.kartu input").nth(0).check(); pg.locator("#list li.kartu input").nth(1).check()
            cek(tag+" tombol jadi 'Kirim 2'",pg.inner_text("#send")=="Kirim 2 isian ke antrean" and not pg.is_disabled("#send"))
            pg.click("#send"); pg.wait_for_function("document.getElementById('aksi').textContent.length>0 && !document.getElementById('send').textContent.startsWith('Kirim 2')" ) if False else pg.wait_for_timeout(300)
            msg=pg.inner_text("#aksi"); inview=pg.evaluate("(()=>{const r=document.getElementById('aksi').getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight})()")
            if gagal=="false":
                cek(tag+" pesan sukses di bar & terlihat",msg.startswith("2 usulan masuk antrean") and inview,msg)
                cek(tag+" kartu terkirim bertanda",pg.locator("li.terkirim").count()==2 and "✓ Masuk antrean" in pg.inner_text("li.terkirim"))
            else:
                cek(tag+" gagal sebagian: pesan jelas & terlihat","1 usulan masuk antrean" in msg and "Batas 20 usulan per jam" in msg and inview,msg)
                cek(tag+" yang gagal tetap bisa dicoba lagi",pg.locator("li.kartu input:checked").count()==1)
            pg.screenshot(path=f"/tmp/shot_{w}_{sch}_{'g' if gagal=='true' else 'b'}.png")
            if gagal=="true":
                pg.wait_for_timeout(1800)
                cek(tag+" gagal sebagian: TIDAK pindah halaman",pg.url.endswith("/draf-artis.html"),pg.url[-20:])
            cek(tag+" tanpa galat JS",not errs,str(errs)); ctx.close()
    ctx=b.new_context(viewport={"width":360,"height":780},reduced_motion="reduce"); pg=ctx.new_page()
    pg.route("**/supabase.js",lambda r:r.fulfill(body="",content_type="text/javascript"))
    pg.route("**/js/supa.js",lambda r,rq:r.fulfill(body=STUB_SB%"false",content_type="text/javascript"))
    pg.route("**/js/config.js",lambda r:r.fulfill(body="",content_type="text/javascript"))
    pg.route("**/artis-draft",lambda r:r.fulfill(body=json.dumps(DRAFT),content_type="application/json",headers={"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"POST,OPTIONS"}))
    pg.goto(f"http://127.0.0.1:{port}/draf-artis.html"); pg.fill("#slug","for revenge"); pg.click("#go"); pg.wait_for_selector("#list li"); pg.wait_for_timeout(100)
    cek("kurangi-animasi: tanpa animasi sama sekali",pg.evaluate("document.getAnimations().length")==0)
    ctx.close()
    ctx=b.new_context(viewport={"width":360,"height":780}); pg=ctx.new_page()
    pg.route("**/supabase.js",lambda r:r.fulfill(body="",content_type="text/javascript"))
    pg.route("**/js/supa.js",lambda r,rq:r.fulfill(body=STUB_SB%"false",content_type="text/javascript"))
    pg.route("**/js/config.js",lambda r:r.fulfill(body="",content_type="text/javascript"))
    pg.route("**/artis-draft",lambda r:r.fulfill(status=403,body=json.dumps({"message":"Khusus Pemilik"}),content_type="application/json",headers={"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"POST,OPTIONS"}))
    pg.goto(f"http://127.0.0.1:{port}/draf-artis.html"); pg.fill("#slug","for revenge"); pg.click("#go"); pg.wait_for_function("document.getElementById('status').textContent.includes('Khusus')"); pg.wait_for_timeout(100)
    cek("galat dari Dea: form tetap di tengah & pesan terlihat",pg.evaluate("document.body.classList.contains('awal')") and "Khusus Pemilik" in pg.inner_text("#status"))
    ctx.close()
    def siap(ctx):
        pg=ctx.new_page()
        pg.route("**/supabase.js",lambda r:r.fulfill(body="",content_type="text/javascript"))
        pg.route("**/js/supa.js",lambda r,rq:r.fulfill(body=STUB_SB%"false",content_type="text/javascript"))
        pg.route("**/js/config.js",lambda r:r.fulfill(body="",content_type="text/javascript"))
        pg.route("**/artis-draft",lambda r:r.fulfill(body=json.dumps(DRAFT),content_type="application/json",headers={"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"POST,OPTIONS"}))
        pg.route(f"http://127.0.0.1:{port}/",lambda r:r.fulfill(body="<title>beranda-admin</title>",content_type="text/html"))
        pg.goto(f"http://127.0.0.1:{port}/draf-artis.html"); pg.fill("#slug","for revenge"); pg.click("#go"); pg.wait_for_selector("#list li.kartu")
        pg.uncheck("#auto"); pg.locator("#list li.kartu input").nth(0).check(); pg.click("#send"); return pg
    for w,h in [(360,780),(1000,800)]:
        ctx=b.new_context(viewport={"width":w,"height":h}); pg=siap(ctx)
        pg.wait_for_url(f"http://127.0.0.1:{port}/",timeout=4000)
        cek(f"{w} setelah kirim: pindah ke beranda admin",pg.title()=="beranda-admin",pg.title()); ctx.close()
    ctx=b.new_context(viewport={"width":360,"height":780}); pg=siap(ctx)
    pg.click("a.batal"); pg.wait_for_timeout(1900)
    cek("tombol 'Tetap di sini': batal pindah, pesan jadi tetap",pg.url.endswith("/draf-artis.html") and "Setujui di panel admin" in pg.inner_text("#aksi") and pg.locator("a.batal").count()==0)
    ctx.close()
    # Mode terbit otomatis (default): usulan disimpan lalu langsung disetujui lewat RPC, diverifikasi dengan baca ulang database.
    def siap_auto(ctx, rpc_gagal):
        pg=ctx.new_page()
        pg.route("**/supabase.js",lambda r:r.fulfill(body="",content_type="text/javascript"))
        pg.route("**/js/supa.js",lambda r,rq:r.fulfill(body=STUB_SB%"false",content_type="text/javascript"))
        pg.route("**/js/config.js",lambda r:r.fulfill(body="",content_type="text/javascript"))
        pg.route("**/artis-draft",lambda r:r.fulfill(body=json.dumps(DRAFT),content_type="application/json",headers={"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"POST,OPTIONS"}))
        pg.route(f"http://127.0.0.1:{port}/",lambda r:r.fulfill(body="<title>beranda-admin</title>",content_type="text/html"))
        pg.goto(f"http://127.0.0.1:{port}/draf-artis.html"); pg.fill("#slug","for revenge"); pg.click("#go"); pg.wait_for_selector("#list li.kartu")
        if rpc_gagal: pg.evaluate("window.__rpcgagal=true")
        cek("otomatis: kotak 'Terbitkan otomatis' tercentang bawaan",pg.is_checked("#auto"))
        pg.locator("#list li.kartu input").nth(0).check()
        cek("otomatis: tombol berlabel 'Terbitkan 1 isian sekarang'",pg.inner_text("#send")=="Terbitkan 1 isian sekarang",pg.inner_text("#send"))
        pg.click("#send"); return pg
    ctx=b.new_context(viewport={"width":360,"height":780}); pg=siap_auto(ctx,False)
    pg.wait_for_url(f"http://127.0.0.1:{port}/",timeout=6000)
    cek("otomatis berhasil: pindah ke beranda admin",pg.title()=="beranda-admin",pg.title()); ctx.close()
    ctx=b.new_context(viewport={"width":360,"height":780}); pg=siap_auto(ctx,False)
    pg.wait_for_function("document.getElementById('aksi').textContent.includes('tayang')",timeout=4000)
    msg=pg.inner_text("#aksi")
    cek("otomatis berhasil: pesan 'isian tayang' & terverifikasi di database","1 isian tayang" in msg and "Terverifikasi di database: 1 dari 1" in msg,msg)
    cek("otomatis berhasil: RPC setujui dipanggil sekali",pg.evaluate("window.__app.length")==1)
    cek("otomatis berhasil: kartu bertanda Tayang & Terverifikasi","✓ Tayang" in pg.inner_text("li.terkirim") and "✓ Terverifikasi" in pg.inner_text("li.terkirim"))
    ctx.close()
    ctx=b.new_context(viewport={"width":360,"height":780}); pg=siap_auto(ctx,True)
    pg.wait_for_function("document.getElementById('aksi').textContent.includes('antrean')",timeout=4000)
    msg=pg.inner_text("#aksi"); pg.wait_for_timeout(1900)
    cek("otomatis, persetujuan gagal: jatuh ke antrean dengan alasan",("masuk antrean" in msg) and ("Alasan masuk antrean" in msg) and "Belum ada yang tayang" in msg,msg)
    cek("otomatis, persetujuan gagal: TIDAK pindah halaman",pg.url.endswith("/draf-artis.html"),pg.url[-20:])
    cek("otomatis, persetujuan gagal: kartu bertanda Masuk antrean","✓ Masuk antrean" in pg.inner_text("li.terkirim"))
    ctx.close()
    b.close()
print(f"\nTOTAL: {sum(res)}/{len(res)}", "semua lulus" if all(res) else "ADA YANG GAGAL")
