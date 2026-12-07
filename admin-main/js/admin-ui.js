/* Beranda adaptif: judul, keterangan, ikon, dan tanggal mengikuti kondisi antrean admin.
   Tanpa sapaan/nama pengguna. Hanya membaca kartu yang sudah ada; tidak menyentuh data atau tombol. */
(function(){
var hd=document.querySelector("#v_dash .adm-hd h2");
if(!hd)return;
var p=hd.parentNode,sub=p.querySelector(".meta"),date=document.createElement("span");
date.className="adm-date";p.insertBefore(date,hd);
var DEF_SUB=sub?sub.textContent:"";
var OK='<svg class="adm-tick" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#4FC9A4"/><path d="M7 12.5l3.2 3.2L17 8.8" fill="none" stroke="#0E5A46" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
var WARN='<svg class="adm-tick" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#F5B416"/><path d="M12 6.8v6.4" stroke="#3A2D07" stroke-width="2.6" stroke-linecap="round"/><circle cx="12" cy="17.2" r="1.5" fill="#3A2D07"/></svg>';
/* [id kartu, id angka, kata benda, prioritas] — urutan = prioritas moderasi */
var Q=[["pendCta","nPend2","pengajuan event"],["artCta","nArt","usulan artis"],["fCta","nFrep","laporan forum"],["fillCta","nFill","event perlu dilengkapi"],["wCta","nWordV","deteksi kata terlarang"]];
function el(i){return document.getElementById(i)}
function part(h){return h<4?"dini hari":h<11?"pagi":h<15?"siang":h<19?"sore":"malam"}
function drawDate(){
  var n=new Date(),t="";
  try{t=n.toLocaleDateString("id-ID",{weekday:"long",day:"numeric",month:"long",year:"numeric"})}catch(e){}
  date.textContent=t?t+" · "+part(n.getHours()):""
}
var last="";
function set(ico,title,s){
  var k=ico+"|"+title+"|"+s;if(k===last)return;last=k;
  hd.innerHTML=(ico==="ok"?OK:ico==="warn"?WARN:"")+"<span>"+title+"</span>";
  if(sub)sub.textContent=s
}
function draw(){
  drawDate();
  var items=[];
  Q.forEach(function(q){var c=el(q[0]),b=el(q[1]);if(c&&!c.hidden){var n=parseInt(b&&b.textContent,10)||0;items.push({n:n,t:q[2]})}});
  var clear=el("allClear");
  if(items.length){
    var txt=items.map(function(i){return i.n+" "+i.t});
    var title=items.length===1?txt[0]+(/menunggu|perlu/.test(txt[0])?"":" tercatat"):"Ada "+items.length+" hal perlu perhatian";
    if(items.length===1&&items[0].t==="pengajuan event")title=items[0].n+" pengajuan event menunggu";
    if(items.length===1&&items[0].t==="usulan artis")title=items[0].n+" usulan artis menunggu";
    if(items.length===1&&items[0].t==="laporan forum")title=items[0].n+" laporan forum menunggu";
    set("warn",title,items.length===1?"Mulai dari kartu di bawah ini.":"Prioritas hari ini: "+txt.join(", ")+".")
  }else if(clear&&!clear.hidden){
    set("ok","Semua beres","Tidak ada antrean moderasi. Pantau performa situs di bawah.")
  }else{
    set("ok","Pusat Kendali Admin",DEF_SUB)
  }
}
draw();
if(window.MutationObserver){
  var mo=new MutationObserver(draw);
  Q.map(function(q){return q[0]}).concat("allClear").forEach(function(i){var e=el(i);if(e)mo.observe(e,{attributes:true,attributeFilter:["hidden"],childList:true,characterData:true,subtree:true})})
}
setInterval(drawDate,60000);
})();
