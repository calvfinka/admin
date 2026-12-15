/* Panel Admin > Statistik > Situs Lain: tayangan, pengunjung, dan KLIK semua situs selain situs utama dalam satu tab
   (Browser, Toola, Blog, ditambah docs/search/artis/template/dea-statis/jurnal-koneksi/smartphone-empire lewat js/track-situs.js).
   Logika hitung ada di js/situs-core.js (diuji tests/situs.test.js). Data dari RPC yang sudah ada + admin_site_stats (supabase/schema_situs.sql).
   Tiap sumber dimuat sendiri-sendiri: satu yang gagal tidak merusak yang lain. Izin: stats.view (ditegakkan di database).
   Dihubungkan dari admin-stats.js lewat window.ADM_SITUS (view, ensure, reset). Tanpa pustaka grafik. */
(function(){
if(!window.sb||!$("v_stats")||!window.GWM_Situs)return;
var G=window.GWM_Situs,S={loaded:false,busy:false,gen:0,days:30,list:[],tot:null,ads:null,adsSt:"kosong",umumSt:"kosong",sel:"",cb:null};
var NF=new Intl.NumberFormat("id-ID"),MON=["Jan","Feb","Mar","Apr","Mei","Jun","Jul","Agu","Sep","Okt","Nov","Des"];
var DEV={mobile:"Ponsel",tablet:"Tablet",desktop:"Komputer"};
var ST={ok:["Aktif","pub"],kosong:["Belum ada data",""],belum:["SQL belum dipasang","adm"],izin:["Tidak ada izin","adm"],gagal:["Gagal dimuat","adm"]};
function n(x){return x==null?"-":NF.format(+x||0)}
function rdays(){var a=document.querySelector("#stRange .tab.on");return a&&+a.dataset.d||30}
function dm(s){var d=new Date(s+"T00:00:00");return isNaN(d)?s:d.getDate()+" "+MON[d.getMonth()]}
function wib(off){return new Date(Date.now()+252e5-(off||0)*864e5).toISOString().slice(0,10)}
function safe(p){try{return Promise.resolve(p).then(function(r){return r||{}},function(e){return{error:e}})}catch(e){return Promise.resolve({error:e})}}
function tr(t,d){if(!t)return"";if(t.dir==="new")return'<em class="tr up">baru</em>';if(t.dir==="same")return'<em class="tr">sama seperti periode lalu</em>';
  return'<em class="tr '+t.dir+'">'+(t.dir==="up"?"▲ ":"▼ ")+t.pct+"% dari "+d+" hari sebelumnya</em>"}
function kpi(l,v,sub,hint){return'<div class="kp"><small>'+esc(l)+"</small><b>"+n(v)+"</b>"+(sub||"")+(hint?'<span class="kn">'+esc(hint)+"</span>":"")+"</div>"}
function card(t,body,sub){return'<div class="card sc"><h3>'+esc(t)+"</h3>"+(sub?'<p class="meta">'+esc(sub)+"</p>":"")+body+"</div>"}
function badge(k){var s=ST[k]||ST.kosong;return'<span class="badge'+(s[1]?" "+s[1]:"")+'">'+s[0]+"</span>"}
function hbars(items,lab,total){var mx=Math.max.apply(null,items.map(function(i){return i.n}).concat([1]));
  return items.length?'<div class="hb">'+items.map(function(i){var w=Math.max(2,Math.round(i.n/mx*100));
    return'<div class="hr"><span class="hl">'+esc(lab(i))+'</span><span class="hv"><i style="width:'+w+'%"></i></span><b>'+n(i.n)+(total?" <small>"+Math.round(i.n/total*100)+"%</small>":"")+"</b></div>"}).join("")+"</div>":'<p class="meta">Belum ada data.</p>'}
/* isi hari kosong supaya batang harian tidak melompat (kecuali Blog yang memang hanya 7 hari) */
function fill(rows,days,fixed){if(fixed||!rows.length)return rows;var m={};rows.forEach(function(r){m[r.d]=r});var o=[];
  for(var i=days-1;i>=0;i--){var d=wib(i);o.push(m[d]||{d:d,v:0,c:null})}return o}
function daily(rows,hasClicks,l1,l2){if(!rows.length)return'<p class="meta">Belum ada data harian.</p>';
  var W=640,H=150,pl=34,pb=20,pt=8,w=W-pl,h=H-pb-pt,mx=Math.max.apply(null,rows.map(function(r){return Math.max(r.v||0,r.c||0)}).concat([1])),bw=w/rows.length,g=rows.length>45?0:1,o="";
  [0,.5,1].forEach(function(f){var y=pt+h-h*f;o+='<line x1="'+pl+'" x2="'+W+'" y1="'+y+'" y2="'+y+'" class="gl"/><text x="'+(pl-6)+'" y="'+(y+4)+'" text-anchor="end">'+NF.format(Math.round(mx*f))+"</text>"});
  rows.forEach(function(r,i){var x=pl+i*bw,a=(r.v||0)/mx*h,b=(r.c||0)/mx*h,bw2=Math.max(1,bw-g);
    o+="<g><title>"+dm(r.d)+": "+n(r.v||0)+" "+l1+(hasClicks&&r.c!=null?", "+n(r.c)+" "+l2:"")+'</title><rect x="'+(x+g/2)+'" y="'+(pt+h-a)+'" width="'+bw2+'" height="'+Math.max(0,a)+'" class="b1"/>'+
      (hasClicks&&r.c!=null?'<rect x="'+(x+g/2)+'" y="'+(pt+h-b)+'" width="'+bw2+'" height="'+Math.max(0,b)+'" class="b2"/>':"")+"</g>"});
  var step=rows.length>45?15:rows.length>14?7:1;
  rows.forEach(function(r,i){if(i%step===0||i===rows.length-1)o+='<text x="'+(pl+i*bw+bw/2)+'" y="'+(H-5)+'" text-anchor="middle">'+dm(r.d)+"</text>"});
  return'<div class="ch"><svg viewBox="0 0 '+W+" "+H+'" role="img" aria-label="Diagram harian '+esc(l1)+'">'+o+'</svg></div><p class="lg"><i class="b1"></i>'+esc(l1)+(hasClicks?' <i class="b2"></i>'+esc(l2):"")+"</p>"}

function load(){if(S.busy)return;S.busy=true;S.days=rdays();var gen=++S.gen,to=new Date(Date.now()+60000),from=new Date(Date.now()-S.days*864e5);
  Promise.all([safe(sb.rpc("admin_browser_stats",{p_days:S.days})),
    safe(sb.rpc("bb_analytics_summary",{p_from:from.toISOString(),p_to:to.toISOString(),p_tz:"Asia/Jakarta",p_bucket:"day"})),
    safe(sb.rpc("blog_traffic_admin")),safe(sb.rpc("blog_traffic_daily_admin")),safe(sb.rpc("admin_list_ads")),safe(sb.rpc("admin_site_stats",{p_days:S.days}))
  ]).then(function(r){if(gen!==S.gen)return;S.busy=false;
    S.umumSt=G.status(r[5].error,r[5].data);S.adsSt=G.status(r[4].error,r[4].data);S.ads=r[4].error?null:G.ads(r[4].data);
    S.list=G.SITES.map(function(s){var data,st;
      if(s.src==="browser"){data=G.fromBrowser(r[0].data);st=G.status(r[0].error,r[0].data)}
      else if(s.src==="toola"){data=G.fromToola(r[1].data);st=G.status(r[1].error,r[1].data)}
      else if(s.src==="blog"){data=G.fromBlog(r[2].data,r[3].data);st=G.status(r[2].error||r[3].error,r[2].data)}
      else{data=G.fromUmum(r[5].data,s.id);st=S.umumSt}
      if(st==="ok"&&(data.views||0)+(data.clicks||0)===0)st="kosong";
      return{site:s,data:data,st:st}});
    S.tot=G.totals(S.list);
    if(!S.sel||!S.list.some(function(x){return x.site.id===S.sel}))S.sel=(S.list.filter(function(x){return x.st==="ok"})[0]||S.list[0]).site.id;
    S.loaded=true;if(S.cb)S.cb()},function(){S.busy=false;S.loaded=true;if(S.cb)S.cb()})}

function figs(d,days){return'<span class="si-nums"><span><small>Tayangan</small><b>'+n(d.views)+"</b>"+tr(G.trend(d.views,d.prev.views),days)+"</span>"+
  "<span><small>Pengunjung</small><b>"+n(d.visitors)+"</b></span><span><small>Klik</small><b>"+n(d.clicks)+"</b>"+tr(G.trend(d.clicks,d.prev.clicks),days)+"</span></span>"}
function compare(){var mx=Math.max.apply(null,S.list.map(function(x){return x.data.views||0}).concat([1]));
  var rows=S.list.slice().sort(function(a,b){var A=(a.data.views||0)+(a.data.clicks||0),B=(b.data.views||0)+(b.data.clicks||0);return B-A});
  return card("Perbandingan per situs",'<div class="si-list">'+rows.map(function(x){var d=x.data,w=d.views?Math.max(2,Math.round(d.views/mx*100)):0;
    return'<button type="button" class="si-row'+(x.site.id===S.sel?" on":"")+'" data-si="'+esc(x.site.id)+'"><span class="si-top"><b>'+esc(x.site.nama)+"</b><small>"+esc(x.site.host)+"</small>"+badge(x.st)+"</span>"+
      (x.st==="ok"?figs(d,S.days)+'<span class="si-bar"><i style="width:'+w+'%"></i></span>':'<span class="si-off">'+(x.st==="belum"?"Jalankan SQL-nya dulu (lihat bagian Pasang di bawah).":x.st==="izin"?"Butuh izin stats.view.":x.st==="gagal"?"Coba muat ulang sebentar lagi.":"Belum ada kunjungan atau klik tercatat pada periode ini.")+"</span>")+"</button>"}).join("")+"</div>",
    "Urut dari yang paling ramai. Ketuk sebuah situs untuk melihat rincian di bawahnya. Tanda - berarti situs itu memang tidak mencatat angka tersebut.")}
function detail(){var x=S.list.filter(function(i){return i.site.id===S.sel})[0];if(!x)return"";var d=x.data,s=x.site,days=S.days,fx=d.fixed7;
  var head='<div class="si-dh"><h3>Rincian: '+esc(s.nama)+"</h3>"+badge(x.st)+"</div>";
  if(x.st!=="ok")return'<div class="card sc">'+head+'<p class="meta">'+(x.st==="belum"?"Data situs ini belum bisa dibaca karena SQL-nya belum dijalankan.":"Belum ada data untuk ditampilkan.")+" "+pasangHint(x)+"</p></div>";
  var hasC=d.clicks!=null,tgtT=s.id==="browser"?"Situs paling sering dibuka":"Klik terbanyak",pgT=s.id==="blog"?"Artikel paling banyak dibaca (7 hari)":"Halaman terpopuler";
  var dtot=d.devices.reduce(function(a,i){return a+i.n},0),ptot=d.pages.reduce(function(a,i){return a+i.n},0);
  var tgt=hasC?card(tgtT,hbars(d.targets,function(i){return i.k}),s.id==="browser"?"Hanya nama situs; kata pencarian tidak dicatat.":"Tombol bertanda data-track dan tautan keluar."):"";
  var pg=d.pages.length?card(pgT,hbars(d.pages,function(i){return i.k+(i.total?" · total "+NF.format(i.total):"")},ptot),s.id==="blog"?"Pembaca unik per hari dijumlahkan selama 7 hari. Total = sejak artikel terbit.":""):"";
  return'<div class="card sc">'+head+'<p class="meta">'+esc(d.note||"")+"</p>"+
    '<div class="kps">'+kpi(fx?"Pembaca 7 hari":"Tayangan",d.views,tr(G.trend(d.views,d.prev.views),days),fx?"Pembaca unik per hari dijumlahkan":s.id==="browser"?"Satu kunjungan = satu sesi":"Jumlah halaman dibuka")+
    kpi("Pengunjung unik",d.visitors,tr(G.trend(d.visitors,d.prev.visitors),days),d.visitors==null?"Situs ini tidak mencatatnya":"Perkiraan browser berbeda")+
    kpi("Klik",d.clicks,tr(G.trend(d.clicks,d.prev.clicks),days),hasC?s.klik||"":"Belum dicatat di situs ini")+"</div>"+
    daily(fill(d.daily,days,fx),hasC,fx?"pembaca":"tayangan","klik")+"</div>"+
    (tgt||pg?'<div class="g2s">'+pg+tgt+"</div>":"")+(dtot?card("Perangkat",hbars(d.devices,function(i){return DEV[i.k]||i.k},dtot)):"")}
function pasangHint(x){return x.site.src==="umum"?'Situs ini belum mengirim data, lihat langkah di bagian "Pasang pelacak".':""}
function adsCard(){var a=S.ads;
  if(S.adsSt==="belum"||S.adsSt==="izin"||S.adsSt==="gagal"||!a)return card("Klik iklan & lencana",'<p class="meta">'+(S.adsSt==="belum"?"Fungsi iklan belum ada. Jalankan <code>schema_iklan.sql</code> di Supabase.":S.adsSt==="izin"?"Butuh izin untuk melihat data iklan.":"Data iklan gagal dimuat.")+"</p>");
  return card("Klik iklan & lencana",'<div class="kps">'+kpi("Total klik",a.total,"","Seumur hidup, indikatif")+kpi("Lencana dibuat",a.count)+"</div>"+
    (a.top.length?'<h4 class="si-h4">Paling banyak diklik</h4>'+hbars(a.top,function(i){return i.k+(i.slot?" · "+i.slot:"")}):'<p class="meta">Belum ada lencana yang diklik.</p>'),
    "Lencana tampil di situs publik. Angkanya bertambah tiap lencana diketuk, bukan per periode di atas.")}
function pasang(){var miss=S.list.filter(function(x){return x.site.src==="umum"&&(x.st==="kosong"||x.st==="belum")});if(!miss.length)return"";
  var sql=S.umumSt==="belum";
  return card("Pasang pelacak di situs yang masih kosong",
    '<ol class="si-steps">'+(sql?"<li>Buka Supabase &gt; SQL Editor, jalankan isi <code>supabase/schema_situs.sql</code>.</li>":"")+
    "<li>Salin <code>js/track-situs.js</code> ke repo situs yang bersangkutan.</li>"+
    "<li>Tambahkan satu baris di <code>&lt;head&gt;</code> halaman (isi <code>data-site</code> sesuai situs):</li></ol>"+
    '<div class="si-code">'+miss.map(function(x){return"<code>&lt;script src=\"js/track-situs.js\" data-site=\""+esc(x.site.id)+"\" defer&gt;&lt;/script&gt;</code>"}).join("")+"</div>"+
    '<p class="meta">Agar sebuah tombol ikut terhitung sebagai klik, beri atribut <code>data-track="nama-tombol"</code>, misalnya <code>&lt;button data-track="unduh"&gt;</code>. Tautan ke situs lain otomatis terhitung sebagai klik keluar. Situs yang belum dipasang tampil "-", bukan 0.</p>',
    "Situs ini belum mengirim data: "+miss.map(function(x){return x.site.nama}).join(", ")+".")}
function baca(){return'<div class="card sc"><h3>Cara membaca angka ini</h3><ul class="si-ul">'+
  "<li><b>Tayangan</b>: berapa kali halaman dibuka. Di Browser dihitung per kunjungan (satu sesi); di Blog per pembaca unik per hari.</li>"+
  "<li><b>Klik</b>: aksi yang sengaja diketuk pengunjung. Browser: situs dibuka + pencarian. Situs lain: tombol <code>data-track</code> dan tautan keluar. Toola dan Blog belum mencatat klik, jadi tampil -.</li>"+
  "<li><b>Pengunjung unik</b>: dari kode acak di browser, jadi satu orang dengan dua perangkat terhitung dua. Total di atas hanyalah jumlah tiap situs, jadi orang yang sama di dua situs terhitung dua.</li>"+
  "<li><b>Tren</b>: dibandingkan periode sebelumnya yang sama panjang. Blog hanya menyimpan 7 hari, jadi tanpa tren.</li>"+
  "<li>Tidak ada IP, cookie, atau data akun yang disimpan. Pengunjung dengan Do Not Track tidak dihitung. Tanggal menurut WIB.</li></ul>"+
  '<div class="row"><button class="btn ghost sm" id="siRefresh" type="button">Muat ulang data</button></div></div>'}
function view(){if(!S.loaded)return window.SKEL||'<p class="meta">Memuat…</p>';var t=S.tot,d=S.days;
  return'<div class="card sc"><h3>Semua situs selain situs utama</h3><p class="meta">Tayangan, pengunjung, dan klik Browser, Toola, Blog, serta situs lain dalam satu tempat. Situs utama ada di tab Pengunjung. Periode mengikuti pilihan 7 / 30 / 90 hari di atas.</p></div>'+
    '<div class="kps">'+kpi("Tayangan semua situs",t.views,tr(G.trend(t.views,t.prevViews),d),"Total dari situs yang mencatatnya")+kpi("Klik semua situs",t.clicks,tr(G.trend(t.clicks,t.prevClicks),d),"Tombol dan tautan yang diketuk")+
    kpi("Pengunjung unik",t.visitors,'<em class="tr">dijumlah per situs</em>',"Orang yang sama di dua situs terhitung dua")+kpi("Situs aktif",t.active,'<em class="tr">dari '+t.total+" situs</em>","Ada tayangan atau klik pada periode ini")+"</div>"+
    compare()+detail()+adsCard()+pasang()+baca()}
document.addEventListener("click",function(ev){var b=ev.target.closest("button");if(!b)return;
  if(b.dataset.si){S.sel=b.dataset.si;if(S.cb)S.cb();var dt=document.querySelector("#stBody .si-dh");if(dt&&dt.scrollIntoView)dt.scrollIntoView({behavior:"smooth",block:"start"})}
  if(b.id==="siRefresh"){S.loaded=false;S.busy=false;S.gen++;if(S.cb)S.cb()}});
window.ADM_SITUS={view:view,ensure:function(cb){S.cb=cb;if(!S.loaded&&!S.busy)load()},reset:function(){S.loaded=false;S.busy=false;S.gen++}};
})();
