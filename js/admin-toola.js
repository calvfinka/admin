/* Panel Admin > Statistik > Toola: statistik pengunjung Boombastis (toola) dari tabel bb_page_views di Supabase yang sama.
   Data dari supabase/schema_toola.sql (bb_analytics_summary, bb_analytics_recent). Membaca: izin stats.view (ditegakkan di database).
   Dihubungkan dari admin-stats.js lewat window.ADM_TOOLA (view, ensure, reset). */
(function(){
if(!window.sb||!$("v_stats"))return;
var S={loaded:false,busy:false,fail:"",d:null,feed:[],cb:null,days:30};
var NF=new Intl.NumberFormat("id-ID"),MON=["Jan","Feb","Mar","Apr","Mei","Jun","Jul","Agu","Sep","Okt","Nov","Des"];
var DEV={mobile:"Ponsel",tablet:"Tablet",desktop:"Komputer"};
function n(x){return NF.format(+x||0)}
function rdays(){var a=document.querySelector("#stRange .tab.on");return a&&+a.dataset.d||30}
function dm(t){var d=new Date(t.slice(0,10)+"T00:00:00");return d.getDate()+" "+MON[d.getMonth()]}
function hm(ts){try{return new Date(ts).toLocaleString("id-ID",{timeZone:"Asia/Jakarta",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}catch(e){return""}}
function kpi(l,v,s){return'<div class="kp"><small>'+esc(l)+'</small><b>'+n(v)+'</b>'+(s||"")+'</div>'}
function trend(cur,prev,d){if(!prev)return cur?'<em class="tr up">baru</em>':"";var p=Math.round((cur-prev)/prev*100);if(!p)return'<em class="tr">sama seperti periode lalu</em>';
  return'<em class="tr '+(p>0?"up":"down")+'">'+(p>0?"▲ ":"▼ ")+Math.abs(p)+"% dari "+d+" hari sebelumnya</em>"}
function hbars(items,lab,total){var mx=Math.max.apply(null,items.map(function(i){return i.views}).concat([1]));
  return items.length?'<div class="hb">'+items.map(function(i){var w=Math.max(2,Math.round(i.views/mx*100));
    return'<div class="hr"><span class="hl">'+esc(lab(i))+'</span><span class="hv"><i style="width:'+w+'%"></i></span><b>'+n(i.views)+(total?" <small>"+Math.round(i.views/total*100)+"%</small>":"")+"</b></div>"}).join("")+"</div>":'<p class="meta">Belum ada data.</p>'}
function card(t,body,sub){return'<div class="card sc"><h3>'+esc(t)+"</h3>"+(sub?'<p class="meta">'+esc(sub)+"</p>":"")+body+"</div>"}
function daily(rows){var W=640,H=150,pl=34,pb=20,pt=8,w=W-pl,h=H-pb-pt,mx=Math.max.apply(null,rows.map(function(r){return r.views}).concat([1])),bw=w/Math.max(rows.length,1),g=rows.length>45?0:1,o="";
  [0,.5,1].forEach(function(f){var y=pt+h-h*f;o+='<line x1="'+pl+'" x2="'+W+'" y1="'+y+'" y2="'+y+'" class="gl"/><text x="'+(pl-6)+'" y="'+(y+4)+'" text-anchor="end">'+n(Math.round(mx*f))+"</text>"});
  rows.forEach(function(r,i){var x=pl+i*bw,a=r.views/mx*h,b=r.visitors/mx*h;
    o+='<g><title>'+dm(r.t)+": "+n(r.views)+" tayangan, "+n(r.visitors)+' pengunjung</title><rect x="'+(x+g/2)+'" y="'+(pt+h-a)+'" width="'+Math.max(1,bw-g)+'" height="'+Math.max(0,a)+'" class="b1"/><rect x="'+(x+g/2)+'" y="'+(pt+h-b)+'" width="'+Math.max(1,bw-g)+'" height="'+Math.max(0,b)+'" class="b2"/></g>'});
  var step=rows.length>45?15:rows.length>14?7:1;
  rows.forEach(function(r,i){if(i%step===0||i===rows.length-1)o+='<text x="'+(pl+i*bw+bw/2)+'" y="'+(H-5)+'" text-anchor="middle">'+dm(r.t)+"</text>"});
  return'<div class="ch"><svg viewBox="0 0 '+W+" "+H+'" role="img" aria-label="Diagram harian tayangan Toola">'+o+'</svg></div><p class="lg"><i class="b1"></i>Tayangan <i class="b2"></i>Pengunjung unik</p>'}
function view(){
  if(S.fail){var miss=/bb_analytics|bb_page_views|schema cache|does not exist|Could not find/i.test(S.fail),deny=/forbidden|42501|permission/i.test(S.fail);
    return'<div class="card"><h3>'+(miss?"Statistik Toola belum dipasang di Supabase":deny?"Tidak ada izin":"Statistik Toola gagal dimuat")+"</h3><p>"+
      (miss?"Buka Supabase &gt; SQL Editor, jalankan isi file <code>supabase/schema_toola.sql</code>, lalu muat ulang halaman ini.":deny?"Statistik Toola butuh izin <code>stats.view</code>. Pemilik wajib sudah verifikasi passkey.":esc(S.fail))+'</p><button class="btn" id="tlRetry" type="button">Coba lagi</button></div>'}
  if(!S.loaded)return'<p class="meta">Memuat…</p>';
  var d=S.d||{},t=d.totals||{},p=d.prev||{},nd=S.days;
  var kp='<div class="kps">'+kpi("Tayangan",t.views,trend(t.views,p.views,nd))+kpi("Pengunjung unik",t.visitors,trend(t.visitors,p.visitors,nd))+kpi("Sesi",t.sessions,trend(t.sessions,p.sessions,nd))+kpi("Aktif 5 menit terakhir",d.live)+"</div>";
  var tot=t.views||0;
  var feed=(S.feed||[]).slice(0,30).map(function(r){return'<div class="us"><span class="ua">▶</span><div class="ub"><b>'+esc(r.path)+'</b><div class="meta">'+[hm(r.t),r.country||"??",DEV[r.device]||r.device,r.browser,r.os,r.referrer].filter(Boolean).map(esc).join(" · ")+"</div></div></div>"}).join("")||'<p class="meta">Belum ada kunjungan.</p>';
  return kp+card("Tayangan harian",daily(d.series||[]),"Toola (Boombastis). Tanggal menurut WIB.")+
    card("Halaman teratas",hbars(d.pages||[],function(i){return i.k},tot))+
    card("Negara",hbars(d.countries||[],function(i){return i.k},tot))+
    card("Asal kunjungan",hbars(d.referrers||[],function(i){return i.k},tot))+
    card("Perangkat",hbars(d.devices||[],function(i){return DEV[i.k]||i.k},tot))+
    card("Browser",hbars(d.browsers||[],function(i){return i.k},tot))+
    card("Sistem operasi",hbars(d.os||[],function(i){return i.k},tot))+
    card("Bahasa",hbars(d.langs||[],function(i){return i.k},tot))+
    card("Kunjungan terbaru",feed)}
function load(){if(S.busy)return;S.busy=true;S.fail="";S.days=rdays();
  var to=new Date(Date.now()+60000),from=new Date(Date.now()-S.days*864e5);
  Promise.all([sb.rpc("bb_analytics_summary",{p_from:from.toISOString(),p_to:to.toISOString(),p_tz:"Asia/Jakarta",p_bucket:"day"}),sb.rpc("bb_analytics_recent",{p_limit:30})]).then(function(r){
    S.busy=false;
    if(r[0].error){S.fail=r[0].error.message||"Gagal";S.loaded=false}
    else{S.d=r[0].data;S.feed=r[1].error?[]:(r[1].data||[]);S.loaded=true}
    if(S.cb)S.cb()},function(e){S.busy=false;S.fail=(e&&e.message)||"Koneksi bermasalah";if(S.cb)S.cb()})}
document.addEventListener("click",function(ev){var b=ev.target.closest("button");if(b&&b.id==="tlRetry"){S.fail="";S.loaded=false;if(S.cb)S.cb()}});
window.ADM_TOOLA={view:view,ensure:function(cb){S.cb=cb;if(!S.loaded&&!S.busy&&!S.fail)load()},reset:function(){S.loaded=false;S.fail=""}};
})();
