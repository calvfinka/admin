/* Panel Admin > Penjualan Template > tab "Kelola XML".
   Edit XML di panel, unggah XML baru, unduh, riwayat versi, kembalikan versi lama.
   Aturan: setiap Simpan/Upload = VERSI BARU (nomor naik otomatis, 10.3 -> 10.4). Berkas versi lama tidak pernah ditimpa;
   "Kembalikan" menyalin isi versi lama menjadi versi baru. Nomor versi dan penerbitan dijaga fungsi database
   tpl_next_version / tpl_admin_publish_version (supabase/patch_xml_manage.sql). Khusus Pemilik. */
(function(){
  var API=window.TJ_API,sb=window.sb;
  if(!API||!sb)return;
  var $=function(i){return document.getElementById(i)},esc=window.esc;
  var box=$("v_tpljual");if(!box)return;
  var versions={},loaded=false,loading=false,loadErr="",openHist={},openC={};

  /* ---------- util ---------- */
  function key(v){return String(v).split(".").map(function(x){return parseInt(x,10)||0})}
  function cmp(a,b){var x=key(a),y=key(b),n=Math.max(x.length,y.length);for(var i=0;i<n;i++){var d=(y[i]||0)-(x[i]||0);if(d)return d}return 0} /* terbaru dulu */
  function kb(n){if(!n)return "-";return n>=1048576?(n/1048576).toFixed(2)+" MB":(n/1024).toFixed(1)+" KB"}
  function prod(slug){return API.products().filter(function(p){return p.slug===slug})[0]}
  function latest(slug){var vs=versions[slug]||[];return vs.filter(function(v){return v.is_latest})[0]||vs[0]}
  function limitOf(p){return p.bucket==="templates-paid"?20971520:5242880}
  function srcTxt(v){return v.source==="editor"?"diedit di panel":v.source==="restore"?"dikembalikan dari v"+(v.restored_from||"?"):"diunggah"}
  function src(v){return v.source==="editor"?"diedit di panel":v.source==="restore"?"dikembalikan dari v"+esc(v.restored_from||"?"):"diunggah"}
  function tryBuckets(p,fn){var b1=p.bucket,b2=b1==="templates"?"templates-paid":"templates";return fn(b1).catch(function(e1){return fn(b2).catch(function(){throw e1})})}
  function readBlob(p,path){return tryBuckets(p,function(b){return sb.storage.from(b).download(path).then(API.need)})}
  function signed(p,path,name){return tryBuckets(p,function(b){return sb.storage.from(b).createSignedUrl(path,120,{download:name}).then(API.need)}).then(function(d){return d.signedUrl})}

  /* ---------- data ---------- */
  function load(){
    if(loading)return Promise.resolve();loading=true;loadErr="";
    return sb.from("tpl_versions").select("*").then(function(r){
      if(r.error)throw r.error;
      versions={};(r.data||[]).forEach(function(v){(versions[v.slug]=versions[v.slug]||[]).push(v)});
      Object.keys(versions).forEach(function(k){versions[k].sort(function(a,b){return cmp(a.version,b.version)})});
      loaded=true;
    }).catch(function(e){loadErr=API.why(e)}).then(function(){loading=false;paint()});
  }
  function refresh(){loaded=false;return load()}
  function active(){var b=document.querySelector("#tjTabs button.on");return !!b&&b.dataset.tab==="xml"}
  function paint(){if(active()){var b=$("tjBody");if(b)b.innerHTML=html()}}

  /* ---------- tampilan daftar ---------- */
  function html(){
    if(loadErr)return '<p class="meta">'+esc(loadErr)+'</p>';
    if(!loaded)return '<p class="meta">Memuat riwayat versi…</p>';
    var ps=API.products();
    return '<p class="meta">Setiap <b>Simpan</b> atau <b>Upload</b> membuat versi baru (nomor naik otomatis). Versi lama tetap tersimpan di Riwayat dan tidak pernah ditimpa. Pembeli selalu mengunduh versi terbaru.</p>'
      +(ps.length?ps.map(function(p){return card(p,ps.length===1)}).join(""):'<p class="meta">Belum ada template. Tambahkan dulu di tab Produk &amp; harga.</p>')}
  function card(p,single){
    var vs=versions[p.slug]||[],top=latest(p.slug),paid=p.price_idr>0,k="x:"+p.slug,op=openC[k]===undefined?single:openC[k];
    var h='<div class="tj-p xm-card" data-xslug="'+esc(p.slug)+'"><details class="tj-card" data-k="'+esc(k)+'"'+(op?' open':'')+'><summary class="tj-sum tj-sum2"><span class="tj-nm"><b>'+esc(p.name)+'</b><small>'+esc(p.slug)+(top?' \u00b7 update '+API.wib(top.created_at):' \u00b7 belum ada XML')+'</small></span>'
      +'<span class="tj-pr"><b>'+(top?'v'+esc(top.version):'-')+'</b></span><span class="tj-bd"><span class="badge '+(p.is_active?'pub':'')+'">'+(p.is_active?'Aktif':'Nonaktif')+'</span><span class="badge '+(paid?'warn':'pub')+'">'+(paid?'Berbayar':'Gratis')+'</span></span><i class="tj-chev" aria-hidden="true"></i></summary><div class="tj-body">';
    if(top)h+='<div class="tj-kv"><span>Versi terbaru</span><b>v'+esc(top.version)+'</b><span>Update terakhir</span><b>'+API.wib(top.created_at)+'</b><span>Ukuran</span><b>'+kb(top.size_bytes)+'</b>'
      +'<span>Catatan update</span><b class="xm-note">'+esc(String(top.changelog||"-").split("\n").slice(0,3).join("\n"))+'</b></div>';
    else h+='<p class="tj-warn">Belum ada XML. Pakai Upload XML Baru untuk menerbitkan versi pertama.</p>';
    h+='<div class="tj-foot"><div class="row"><button class="btn pri sm" type="button" data-x="edit"'+(top?'':' disabled')+'>Edit XML</button>'
      +'<button class="btn ghost sm" type="button" data-x="up">Upload XML Baru</button>'
      +'<button class="btn ghost sm" type="button" data-x="dl" data-ver="'+esc(top?top.version:"")+'"'+(top?'':' disabled')+'>Download XML</button>'
      +'<button class="btn ghost sm" type="button" data-x="hist">Riwayat ('+vs.length+')</button>'
      +'<button class="btn ghost sm" type="button" data-x="act">'+(p.is_active?'Nonaktifkan':'Aktifkan')+'</button></div></div>';
    if(openHist[p.slug])h+='<div class="xm-hist">'+(vs.length?vs.map(function(v){
      var isTop=top&&v.version===top.version;
      return '<div class="xm-ver"><div class="tj-top"><b>v'+esc(v.version)+'</b>'+(isTop?'<span class="badge pub">Terbaru</span>':'')
        +'<span class="meta">'+API.wib(v.created_at)+' \u00b7 '+kb(v.size_bytes)+' \u00b7 '+src(v)+'</span></div>'
        +'<div class="meta xm-log">'+esc(v.changelog||"-")+'</div>'
        +'<div class="row"><button class="btn ghost sm" type="button" data-x="dl" data-ver="'+esc(v.version)+'">Unduh</button>'
        +(isTop?'':'<button class="btn ghost sm" type="button" data-x="rest" data-ver="'+esc(v.version)+'">Kembalikan ke versi ini</button>')+'</div></div>'}).join(""):'<p class="meta">Belum ada versi.</p>')+'</div>';
    return h+'</div></details></div>'}

  /* ---------- pemeriksaan XML (sebelum diterbitkan) ---------- */
  function check(text,limit){
    var out={err:"",warn:[],info:""};
    if(!text||!String(text).trim()){out.err="XML kosong.";return out}
    var size=new Blob([text]).size;
    if(size>limit){out.err="Ukuran "+kb(size)+" melebihi batas "+(limit/1048576)+" MB.";return out}
    var doc;try{doc=new DOMParser().parseFromString(text,"application/xml")}catch(e){out.err="XML tidak bisa dibaca.";return out}
    var pe=doc.getElementsByTagName("parsererror")[0];
    if(pe){out.err="XML rusak: "+String(pe.textContent||"").replace(/\s+/g," ").trim().slice(0,220);return out}
    if(!doc.documentElement||doc.documentElement.nodeName!=="html"){out.err="Akar XML bukan <html>. Ini bukan template Blogger.";return out}
    if(text.indexOf("<b:skin")<0)out.warn.push("Tidak ada <b:skin>. Pastikan ini template lengkap.");
    out.info="XML valid · "+kb(size)+" · "+text.split("\n").length+" baris";
    return out}
  function showCheck(el,c){
    el.className="meta "+(c.err?"xm-bad":"xm-ok");
    el.textContent=c.err?c.err:c.info+(c.warn.length?" · Peringatan: "+c.warn.join(" "):"")}

  /* ---------- terbitkan versi baru ---------- */
  function publish(p,blob,note,source,from){
    return sb.rpc("tpl_next_version",{p_slug:p.slug}).then(API.need).then(function(ver){
      var path=p.slug+"/v"+ver+".xml";
      /* ver selalu lebih tinggi dari semua versi terbit, jadi menimpa berkas sisa (unggahan gagal sebelumnya) aman */
      return sb.storage.from(p.bucket).upload(path,blob,{upsert:true,contentType:"application/xml"}).then(API.need)
        .then(function(){return sb.rpc("tpl_admin_publish_version",{p_slug:p.slug,p_version:ver,p_note:note,p_source:source,p_restored_from:from||null})}).then(API.need)
        .then(function(){return ver})})}
  function afterPublish(p,ver,title){return Promise.all([refresh(),API.reload()]).then(function(){
    var vs=versions[p.slug]||[],row=vs.filter(function(v){return v.version===ver})[0],top=latest(p.slug),np=prod(p.slug),good=!!row&&!!top&&top.version===ver;
    var L=[["Produk",p.name],["Versi baru","v"+ver],["Ukuran",kb(row&&row.size_bytes)],["Catatan",row?String(row.changelog||"-").split("\n")[0].slice(0,140):"-"]];
    if(row)L.push(["Cara",srcTxt(row)]);
    L.push(["Versi terbaru di server",top?"v"+top.version:"-"],["Status produk",np?(np.is_active?"Aktif":"Nonaktif"):"tidak terbaca"]);
    API.report(good?"ok":"warn",good?(title||"v"+ver+" untuk "+p.name+" diterbitkan"):"v"+ver+" belum terbaca sebagai versi terbaru",L,
      {verified:good,next:good?"Pembeli yang mengunduh sekarang mendapat v"+ver+". Versi lama tetap ada di Riwayat."+(np&&!np.is_active?" Produk masih Nonaktif, aktifkan agar bisa dibeli.":""):"Buka Riwayat dan cek, atau tekan Muat ulang."})})}

  /* ---------- dialog ---------- */
  var dlg=null;
  function dialog(wide){if(!dlg){dlg=document.createElement("dialog");document.body.appendChild(dlg)}dlg.className="adm-dlg tj-dlg xm-dlg"+(wide?" xm-wide":"");return dlg}
  function nextInto(el,fmt){sb.rpc("tpl_next_version",{p_slug:fmt.slug}).then(function(r){if(!r.error&&r.data&&el)el.textContent=fmt.pre+r.data})}

  function edit(slug){
    var p=prod(slug),top=latest(slug);if(!p)return;
    if(!top)return API.bad("Belum ada XML. Pakai Upload XML Baru dulu.","Belum bisa diedit");
    return API.run(function(){
      API.say("Membuka XML v"+top.version+"…");
      return readBlob(p,top.file_path).then(function(b){return b.text()}).then(function(text){
        API.say("");var d=dialog(true);
        d.innerHTML='<form id="xmForm"><h3>Edit XML — '+esc(p.name)+'</h3><p class="meta">Dasar: v'+esc(top.version)+'. Hasil simpan terbit sebagai versi baru; v'+esc(top.version)+' tetap tersimpan.</p>'
          +'<textarea id="xmText" class="xm-ta" spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off"></textarea>'
          +'<p class="meta" id="xmCount"></p>'
          +'<label class="f"><span>Catatan update (wajib)</span><textarea id="xmNote" rows="3" maxlength="4000" required placeholder="Perbaiki poster pecah, hilangkan bar lisensi"></textarea></label>'
          +'<p class="meta" id="xmMsg" role="status"></p>'
          +'<div class="row"><button class="btn ghost sm" type="button" id="xmChk">Periksa XML</button><button class="btn pri sm" type="submit" id="xmSave">Simpan sebagai versi baru</button><button class="btn ghost sm" type="button" id="xmX">Batal</button></div></form>';
        var ta=$("xmText");ta.value=text;
        var count=function(){$("xmCount").textContent=ta.value.split("\n").length+" baris · "+kb(new Blob([ta.value]).size)+(ta.value===text?" · belum diubah":" · ada perubahan")};
        count();ta.addEventListener("input",count);
        nextInto($("xmSave"),{slug:slug,pre:"Simpan sebagai v"});
        $("xmChk").onclick=function(){showCheck($("xmMsg"),check(ta.value,limitOf(p)))};
        $("xmX").onclick=function(){if(ta.value===text)return d.close();
          window.admAsk({title:"Buang perubahan?",text:"Perubahan XML yang belum disimpan akan hilang.",ok:"Buang"}).then(function(ok){if(ok!==null)d.close()})};
        $("xmForm").onsubmit=function(e){e.preventDefault();
          var m=$("xmMsg"),note=$("xmNote").value.trim();
          if(ta.value===text){m.className="meta xm-bad";m.textContent="Belum ada perubahan untuk disimpan.";return}
          if(note.length<3){m.className="meta xm-bad";m.textContent="Isi catatan update (minimal 3 huruf).";return}
          var c=check(ta.value,limitOf(p));if(c.err){showCheck(m,c);return}
          var sv=$("xmSave");sv.disabled=true;m.className="meta";m.textContent="Menerbitkan…";
          publish(p,new Blob([ta.value],{type:"application/xml"}),note,"editor",null).then(function(ver){d.close();return afterPublish(p,ver)})
            .catch(function(er){sv.disabled=false;m.className="meta xm-bad";m.textContent=API.why(er)})};
        d.showModal()})})}

  function upload(slug){
    var p=prod(slug);if(!p)return;
    var d=dialog(false);
    d.innerHTML='<form id="xmUpForm"><h3>Upload XML baru — '+esc(p.name)+'</h3><p class="meta" id="xmNext">Akan terbit sebagai versi baru (nomor otomatis).</p>'
      +'<label class="f"><span>Berkas .xml (maks '+(limitOf(p)/1048576)+' MB)</span><input id="xmFile" type="file" accept=".xml,application/xml,text/xml" required></label>'
      +'<p class="meta" id="xmCheck"></p>'
      +'<label class="f"><span>Catatan update (wajib)</span><textarea id="xmNote" rows="3" maxlength="4000" required placeholder="Perbaiki poster pecah, hilangkan bar lisensi"></textarea></label>'
      +'<p class="meta" id="xmMsg" role="status"></p>'
      +'<div class="row"><button class="btn pri sm" type="submit" id="xmGo">Terbitkan</button><button class="btn ghost sm" type="button" id="xmX">Batal</button></div></form>';
    nextInto($("xmNext"),{slug:slug,pre:"Akan terbit sebagai v"});
    var okText=null;
    $("xmFile").onchange=function(){var f=this.files[0];okText=null;$("xmCheck").textContent="";if(!f)return;
      if(!/\.xml$/i.test(f.name)){$("xmCheck").className="meta xm-bad";$("xmCheck").textContent="Berkas harus berekstensi .xml.";return}
      f.text().then(function(t){var c=check(t,limitOf(p));showCheck($("xmCheck"),c);if(!c.err)okText=t})};
    $("xmX").onclick=function(){d.close()};
    $("xmUpForm").onsubmit=function(e){e.preventDefault();
      var m=$("xmMsg"),note=$("xmNote").value.trim(),f=$("xmFile").files[0];
      if(!f||okText===null){m.className="meta xm-bad";m.textContent="Pilih berkas XML yang valid dulu.";return}
      if(note.length<3){m.className="meta xm-bad";m.textContent="Isi catatan update (minimal 3 huruf).";return}
      var g=$("xmGo");g.disabled=true;m.className="meta";m.textContent="Menerbitkan…";
      publish(p,new Blob([okText],{type:"application/xml"}),note,"upload",null).then(function(ver){d.close();return afterPublish(p,ver)})
        .catch(function(er){g.disabled=false;m.className="meta xm-bad";m.textContent=API.why(er)})};
    d.showModal()}

  function download(slug,ver){
    var p=prod(slug),v=(versions[slug]||[]).filter(function(x){return x.version===ver})[0];if(!p||!v)return;
    var name=slug+"-v"+ver+".xml";
    return API.run(function(){return signed(p,v.file_path,name).then(function(u){
      /* ?v=<versi> membuat tautan unik per versi, jadi tidak ada salinan lama yang ke-cache */
      var a=document.createElement("a");a.href=u+(u.indexOf("?")>-1?"&":"?")+"v="+encodeURIComponent(ver);a.download=name;document.body.appendChild(a);a.click();a.remove();
      API.say("Mengunduh "+name+"…")})})}

  function restore(slug,ver){
    var p=prod(slug),v=(versions[slug]||[]).filter(function(x){return x.version===ver})[0];if(!p||!v)return;
    window.admAsk({title:"Kembalikan ke v"+ver+"?",text:"Isi v"+ver+" disalin menjadi versi BARU dan jadi versi terbaru yang diunduh pembeli. Tidak ada versi yang dihapus.",input:true,ph:"Alasan (opsional)…",ok:"Kembalikan"}).then(function(why){
      if(why===null)return;
      var note="Dikembalikan ke v"+ver+(typeof why==="string"&&why.trim()?": "+why.trim():"");
      API.run(function(){
        API.say("Menyalin v"+ver+"…");
        return readBlob(p,v.file_path).then(function(b){return publish(p,new Blob([b],{type:"application/xml"}),note,"restore",ver)}).then(function(nv){return afterPublish(p,nv,"Dikembalikan: isi v"+ver+" kini terbit sebagai v"+nv)})})})}

  function toggle(slug){
    var p=prod(slug);if(!p)return;
    if(!p.is_active&&!(versions[slug]||[]).length)return API.bad("Unggah XML dulu sebelum mengaktifkan template.","Belum bisa diaktifkan");
    return API.run(function(){return sb.from("tpl_products").update({is_active:!p.is_active}).eq("slug",slug).select().then(API.need)
      .then(function(r){if(!r.length)throw new Error("forbidden");return API.reload()}).then(function(){
      var np=prod(slug),want=!p.is_active,good=!!np&&np.is_active===want,nv=(versions[slug]||[]).length;
      API.report(good?"ok":"warn",good?p.name+(want?" diaktifkan":" dinonaktifkan"):"Status "+p.name+" belum berubah di server",[["Produk",p.name],["Status sekarang",np?(np.is_active?"Aktif":"Nonaktif"):"tidak terbaca"],["Versi terbaru",latest(slug)?"v"+latest(slug).version:"belum ada"]],
        {verified:good,next:good?(want?"Template tampil dan bisa dibeli"+(nv?".":", tetapi belum ada versi XML untuk diunduh."):"Template disembunyikan dari pembeli. Pembeli lama tetap bisa mengunduh dengan lisensinya."):"Muat ulang lalu coba lagi."})})})}

  box.addEventListener("toggle",function(ev){var d=ev.target;if(d&&d.dataset&&/^x:/.test(d.dataset.k||""))openC[d.dataset.k]=d.open},true);
  box.addEventListener("click",function(ev){
    var t=ev.target.closest("[data-x]");if(!t||t.disabled)return;
    var c=t.closest("[data-xslug]");if(!c)return;var slug=c.dataset.xslug,x=t.dataset.x;
    if(x==="hist"){openHist[slug]=!openHist[slug];paint();return}
    if(x==="edit")return edit(slug);
    if(x==="up")return upload(slug);
    if(x==="dl")return download(slug,t.dataset.ver);
    if(x==="rest")return restore(slug,t.dataset.ver);
    if(x==="act")return toggle(slug)});

  window.TJ_XML={draw:function(){if(!loaded&&!loading)load();return html()},refresh:refresh,check:check};
})();
