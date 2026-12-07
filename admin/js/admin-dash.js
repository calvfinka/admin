/* Beranda admin: kartu ringkasan toko & konten, grafik mini 7 hari, 5 artikel ramai, 5 produk terbaru.
   Hanya MEMBACA data yang sudah ada (tpl_products, tpl_versions, tpl_transactions, blog_posts, RPC blog_traffic_admin,
   blog_traffic_daily_admin, admin_list_sponsor_leads). Bagian yang gagal dimuat tampil "-" tanpa merusak halaman. */
(function(){
if(!window.sb)return;
var $=function(i){return document.getElementById(i)},esc=window.esc||function(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})};
var DAYN=["Min","Sen","Sel","Rab","Kam","Jum","Sab"],busy=false,built=false;
function wib(off){return new Date(Date.now()+252e5-(off||0)*864e5).toISOString().slice(0,10)}
function wibOf(iso){return new Date(new Date(iso).getTime()+252e5).toISOString().slice(0,10)}
function nf(n){return String(Math.round(n||0)).replace(/\B(?=(\d{3})+(?!\d))/g,".")}
function rp(n){return"Rp "+nf(n)}
function ok(r){return r&&!r.error?r.data:null}
function safe(p){try{return Promise.resolve(p).then(function(r){return r},function(e){return{error:e}})}catch(e){return Promise.resolve({error:e})}}
function build(){
  if(built)return true;var kd=$("kpiDash");if(!kd)return false;
  var anchor=kd.previousElementSibling;if(!anchor)return false;
  var w=document.createElement("div");w.id="dsBox";
  w.innerHTML='<h3 class="sh">Ringkasan toko &amp; konten</h3><div class="bk-sums ds-sums" id="dsSum"></div>'
   +'<div class="ds-two"><div class="card"><h3>Traffic blog 7 hari</h3><p class="meta">Pembaca unik per hari (WIB)</p><div id="dsCh1"></div></div>'
   +'<div class="card"><h3>Pesanan &amp; lead 7 hari</h3><p class="meta">Transaksi template + lead sponsor baru</p><div id="dsCh2"></div></div></div>'
   +'<div class="card"><h3>Aktivitas terbaru</h3><div class="bk-lb">5 artikel paling ramai</div><div id="dsTop"></div><div class="bk-lb" style="margin-top:14px">5 produk terbaru</div><div id="dsNew"></div></div>';
  anchor.parentNode.insertBefore(w,anchor);built=true;return true}
function chart(days){
  var mx=1;days.forEach(function(x){if(x.n>mx)mx=x.n});
  return'<div class="bk-ch" role="img">'+days.map(function(x,i){var h=x.n?Math.max(8,Math.round(x.n/mx*100)):3,dw=new Date(x.d+"T00:00:00Z").getUTCDay();
    return'<div class="bk-col'+(i===6?" now":"")+'"><span class="bk-n">'+x.n+'</span><span class="bk-tr"><span class="bk-bar'+(x.n?"":" z")+'" style="height:'+h+'%"></span></span><span class="bk-d">'+DAYN[dw]+'</span></div>'}).join("")+'</div>'}
function days7(map){var o=[];for(var i=6;i>=0;i--){var d=wib(i);o.push({d:d,n:+map[d]||0})}return o}
function load(){
  if(busy||!build())return;busy=true;
  Promise.all([
    safe(sb.from("tpl_products").select("slug,name,price_idr,is_active,created_at").order("created_at",{ascending:false}).limit(200)),
    safe(sb.from("tpl_versions").select("slug,is_latest").limit(500)),
    safe(sb.from("blog_posts").select("title,slug,category,status").eq("status","published").limit(1000)),
    safe(sb.rpc("blog_traffic_admin")),
    safe(sb.rpc("blog_traffic_daily_admin")),
    safe(sb.from("tpl_transactions").select("status,total_idr,created_at").limit(1000)),
    safe(sb.rpc("admin_list_sponsor_leads",{p_status:null,p_limit:500}))
  ]).then(function(r){
    var prod=ok(r[0]),ver=ok(r[1]),posts=ok(r[2]),tr=ok(r[3]),daily=ok(r[4]),trx=ok(r[5]),leads=ok(r[6]);
    var dash="-";
    var tplN=ver?Object.keys(ver.filter(function(v){return v.is_latest}).reduce(function(a,v){a[v.slug]=1;return a},{})).length:null;
    var views=tr?tr.reduce(function(a,x){return a+(+x.v||0)},0):null;
    var orders=(trx?trx.length:0)+(leads?leads.length:0),hasOrd=!!(trx||leads);
    var rev=(trx?trx.filter(function(t){return t.status==="sudah_bayar"||t.status==="selesai"}).reduce(function(a,t){return a+(+t.total_idr||0)},0):0)
           +(leads?leads.filter(function(l){return l.paid_at}).reduce(function(a,l){return a+(+l.paid_idr||0)},0):0);
    var cards=[["Total produk",prod?nf(prod.length):dash,prod?prod.filter(function(p){return p.is_active}).length+" aktif":""],
      ["Template terbit",tplN==null?dash:nf(tplN),"punya versi terbaru"],
      ["Artikel terbit",posts?nf(posts.length):dash,""],
      ["Total dilihat blog",views==null?dash:nf(views),"semua artikel"],
      ["Pesanan & lead",hasOrd?nf(orders):dash,trx?trx.length+" transaksi":""],
      ["Pendapatan",hasOrd?rp(rev):dash,"transaksi lunas + lead dibayar"]];
    $("dsSum").innerHTML=cards.map(function(c){return'<div class="bk-s"><span>'+esc(c[0])+'</span><b>'+esc(c[1])+'</b>'+(c[2]?'<em>'+esc(c[2])+'</em>':'')+'</div>'}).join("");
    $("dsCh1").innerHTML=daily?chart(days7(daily)):'<p class="meta">Jalankan supabase/blog_traffic_daily_admin.sql agar grafik tampil.</p>';
    var oc={};(trx||[]).forEach(function(t){var d=wibOf(t.created_at);oc[d]=(oc[d]||0)+1});(leads||[]).forEach(function(l){var d=wibOf(l.created_at);oc[d]=(oc[d]||0)+1});
    $("dsCh2").innerHTML=hasOrd?chart(days7(oc)):'<p class="meta">Data pesanan belum bisa dibaca.</p>';
    var top=[];if(tr&&posts){var pm={};posts.forEach(function(p){pm[p.category+"/"+p.slug]=p});
      top=tr.filter(function(x){return pm[x.k]&&x.v>0}).sort(function(a,b){return b.v-a.v}).slice(0,5).map(function(x){return{p:pm[x.k],v:x.v}})}
    $("dsTop").innerHTML=top.length?top.map(function(x,i){return'<button type="button" class="ds-row" data-v="blog"><span class="ds-n">'+(i+1)+'</span><span class="ds-t">'+esc(x.p.title)+'</span><b>'+nf(x.v)+' 👁️</b></button>'}).join(""):'<p class="meta">Belum ada data view.</p>';
    $("dsNew").innerHTML=prod&&prod.length?prod.slice(0,5).map(function(p){return'<button type="button" class="ds-row" data-v="tpljual"><span class="ds-n">•</span><span class="ds-t">'+esc(p.name)+' <small>'+(p.is_active?"Aktif":"Nonaktif")+'</small></span><b>'+(p.price_idr>0?rp(p.price_idr):"Gratis")+'</b></button>'}).join(""):'<p class="meta">Belum ada produk.</p>';
  }).then(function(){busy=false},function(){busy=false})}
var tries=0,iv=setInterval(function(){tries++;var p=$("panel");if(p&&!p.hidden){clearInterval(iv);load()}else if(tries>60)clearInterval(iv)},500);
document.addEventListener("click",function(e){var b=e.target.closest&&e.target.closest("button");if(b&&b.dataset.v==="dash")setTimeout(load,50)});
})();
