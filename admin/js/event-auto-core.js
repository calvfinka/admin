/* Inti "Buat Event Otomatis" (murni, tanpa DOM, diuji di Node: tests/event-auto.test.js).
   Deteksi duplikat HARUS sama dengan worker/event-auto.js di repo Dea (tes memeriksa kecocokan keduanya). */
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();else root.EVT_AUTO=factory();
})(typeof self!=="undefined"?self:this,function(){
  var DAY=86400000,STOP={the:1,and:1,dan:1,di:1,at:1,of:1,ke:1,yang:1,untuk:1,indonesia:1,tahun:1,vol:1,volume:1,edition:1,edisi:1};
  function norm(s){return String(s==null?"":s).normalize("NFKD").replace(/[̀-ͯ]/g,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim()}
  function tk(t){return norm(t).split(" ").filter(function(x){return x&&!STOP[x]&&!/^(19|20)\d\d$/.test(x)})}
  function nk10(t){return String(t||"").toLowerCase().replace(/[^a-z0-9]/g,"").slice(0,10)}
  function keyOf(t){return tk(t).join("")}
  function simTitle(a,b){var A=tk(a),B=tk(b);if(!A.length||!B.length)return 0;var sa={},i=0,u=0;A.forEach(function(x){sa[x]=1});var sb={};B.forEach(function(x){sb[x]=1});
    Object.keys(sa).forEach(function(x){if(sb[x])i++});u=Object.keys(sa).length+Object.keys(sb).length-i;return i/u}
  function dayNum(s){return Math.floor(Date.parse(s+"T00:00:00Z")/DAY)}
  function sameEvent(a,b){
    var sa=a.event_date,sb=b.event_date;if(!sa||!sb)return false;
    var ea=a.end_date||sa,eb=b.end_date||sb,overlap=dayNum(sa)<=dayNum(eb)+1&&dayNum(sb)<=dayNum(ea)+1;
    var ka=keyOf(a.title),kb=keyOf(b.title),sim=simTitle(a.title,b.title);
    var mirip=(ka&&ka===kb)||(Math.min(ka.length,kb.length)>=8&&(ka.indexOf(kb)>-1||kb.indexOf(ka)>-1))||sim>=0.6||(nk10(a.title)&&nk10(a.title)===nk10(b.title));
    if(String(a.city_id)===String(b.city_id)&&overlap&&mirip)return true;
    if(sa===sb&&((ka===kb&&ka.length>=12)||sim>=0.85))return true;
    return false}
  function cariDuplikat(list,ev){for(var i=0;i<(list||[]).length;i++)if(sameEvent(list[i],ev))return list[i];return null}
  /* slug sama dengan form event di admin.js */
  function slug(t,d){return String(t).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")+"-"+d}
  /* Contoh gaya: postingan terbit terbaru (bukan pendakian) yang deskripsinya terisi; bila kurang, lengkapi dari status lain. */
  function pilihGaya(rows,n){
    n=n||6;var ok=function(e){return e&&e.category!=="naikgunung"&&e.title&&String(e.description||"").trim().length>=40&&!e.is_community};
    var by=function(a,b){return String(b.created_at||b.event_date||"").localeCompare(String(a.created_at||a.event_date||""))};
    var pub=(rows||[]).filter(function(e){return ok(e)&&e.status==="published"}).sort(by),rest=(rows||[]).filter(function(e){return ok(e)&&e.status!=="published"}).sort(by);
    return pub.concat(rest).slice(0,n).map(function(e){return{title:e.title,category:e.category,price_label:e.price_label,venue:e.venue,organizer:e.organizer,lineup:e.lineup,description:e.description}})}
  /* Baris siap insert: kolom sama dengan form event (js/admin.js KEYS + category/status/slug/extra_posters). Pameran tanpa genre/line-up, sama seperti form. */
  function buatBaris(ev,posterUrl,opts){
    opts=opts||{};var pub=ev.status==="published"&&!opts.semuaDraft&&!!ev.organizer&&!!posterUrl;
    var d={title:ev.title,city_id:+ev.city_id,event_date:ev.event_date,end_date:ev.end_date||null,price_label:ev.price_label||null,venue:ev.venue||null,
      genre:ev.category==="pameran"||ev.category==="naikgunung"?null:(ev.genre||null),lineup:ev.category==="pameran"||ev.category==="naikgunung"?null:(ev.lineup||null),organizer:ev.organizer||null,description:ev.description||null,
      poster_url:posterUrl||null,ticket_url:ev.ticket_url||null,source_ig:ev.source_ig?String(ev.source_ig).replace(/^@/,""):null,extra_posters:[],category:ev.category,status:pub?"published":"draft"};
    /* Pendakian: kolom khusus yang sama dengan form (nama gunung, mdpl, kesulitan, durasi, kuota, WhatsApp) */
    if(ev.category==="naikgunung"){d.mountain=ev.mountain||null;d.altitude_mdpl=+ev.altitude_mdpl>0?+ev.altitude_mdpl:null;d.difficulty=ev.difficulty||null;d.duration=ev.duration||null;d.quota=+ev.quota>0?+ev.quota:null;d.contact_wa=ev.contact_wa||null}
    d.slug=slug(d.title+" "+(ev.city||""),d.event_date);return d}
  /* Mirip tetapi BUKAN duplikat pasti: kota sama, judul mirip, tanggal tidak beririsan (maks. 120 hari). Biasanya acara yang diundur/dimajukan.
     Hanya peringatan; tidak memblokir simpan. Judul yang sama muncul >=3 kali = acara rutin, tidak diperingatkan. */
  function miripJudul(a,b){var ka=keyOf(a),kb=keyOf(b);return !!((ka&&ka===kb)||(Math.min(ka.length,kb.length)>=8&&(ka.indexOf(kb)>-1||kb.indexOf(ka)>-1))||simTitle(a,b)>=0.6)}
  function mungkinSama(list,ev){
    if(!ev||!ev.event_date)return[];var d0=dayNum(ev.event_date);
    var c=(list||[]).filter(function(x){return x&&x.event_date&&String(x.city_id)===String(ev.city_id)&&miripJudul(x.title,ev.title)&&!sameEvent(x,ev)&&Math.abs(dayNum(x.event_date)-d0)<=120});
    if(c.length>=3)return[];
    return c.sort(function(a,b){return Math.abs(dayNum(a.event_date)-d0)-Math.abs(dayNum(b.event_date)-d0)}).slice(0,2)}
  return{norm:norm,sameEvent:sameEvent,cariDuplikat:cariDuplikat,slug:slug,pilihGaya:pilihGaya,buatBaris:buatBaris,simTitle:simTitle,mungkinSama:mungkinSama}
});
