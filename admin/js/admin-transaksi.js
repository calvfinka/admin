/* Panel Admin > Penjualan Template > tab "Transaksi" (Fitur 2). Modul terpisah: tidak mengubah admin-template-sales.js.
   Ubah status lewat fungsi tpl_trx_admin_set_status (khusus Pemilik). Sudah Bayar = buat lisensi + daftarkan domain otomatis. */
(function(){
  var tries=0;
  function init(){
    var box=document.getElementById("v_tpljual"),tabs=document.getElementById("tjTabs");
    if(!box||!window.sb)return;
    if(!tabs||!tabs.children.length){if(++tries<40)setTimeout(init,250);return}
    if(tabs.querySelector('[data-tab="trx"]'))return;
    var $=function(i){return document.getElementById(i)},esc=window.esc||function(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})};
    var rows=[],keys={},filt="menunggu",q="",busy=false,on=false,openT={};
    var rep=function(k,t,l,o){if(window.TJ_API&&TJ_API.report)TJ_API.report(k,t,l,o);else say(t+(l?": "+l.map(function(x){return x[1]}).join(", "):""),k==="bad")};
    var ask=function(o){if(window.admAsk)return window.admAsk(o);return Promise.resolve(o.input?prompt(o.text,""):(confirm(o.title+"\n\n"+o.text)?true:null))};
    var ST={menunggu_pembayaran:"Menunggu Pembayaran",sudah_bayar:"Sudah Bayar",selesai:"Selesai",ditolak:"Ditolak"};
    var F=[["menunggu","Menunggu"],["bayar","Sudah Bayar"],["selesai","Selesai"],["tolak","Ditolak"],["all","Semua"]];
    function rp(n){return "Rp "+Number(n||0).toLocaleString("id-ID")}
    function wib(t){return t?new Date(t).toLocaleString("id-ID",{timeZone:"Asia/Jakarta",day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"})+" WIB":"-"}
    function say(t,bad){var m=$("tjMsg");if(!m)return;m.textContent=t||"";m.style.color=bad?"var(--err)":""}
    function why(er){var m=er&&er.message||String(er);
      if(/tpl_transactions|schema cache|does not exist/i.test(m))return "Jalankan supabase/schema_transaksi.sql di SQL Editor dulu.";
      if(/forbidden|permission|row-level/i.test(m))return "Ditolak. Hanya Pemilik yang boleh mengubah status.";
      if(/status_same/.test(m))return "Status sudah sama. Muat ulang.";
      if(/status_invalid/.test(m))return "Perpindahan status itu tidak diizinkan. Muat ulang.";
      if(/order_not_found/.test(m))return "Transaksi tidak ditemukan. Muat ulang.";
      return m}
    // Pesan hasil aksi (Tersimpan / galat) dari SEMUA tab Penjualan ditampilkan sebagai toast melayang,
    // karena baris #tjMsg ada di atas halaman dan tidak terlihat saat form di bawah ditekan Simpan.
    var tm=$("tjMsg");
    if(tm&&window.toast){var last="";
      new MutationObserver(function(){
        var t=(tm.textContent||"").trim();
        if(!t){last="";return}
        if(t===last||/^(Memuat|Menyimpan)/.test(t))return;
        last=t;window.toast(t,t.length>80?7000:null,!/err/.test(tm.style.color||""))
      }).observe(tm,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:["style"]})}
    // tombol tab (dipasang tanpa mengubah modul penjualan)
    var btn=document.createElement("button");btn.type="button";btn.dataset.tab="trx";btn.innerHTML='Transaksi <small id="trxN">0</small>';tabs.appendChild(btn);
    tabs.addEventListener("click",function(ev){
      var b=ev.target.closest("[data-tab]");if(!b)return;
      if(b.dataset.tab==="trx"){ev.stopPropagation();on=true;[].forEach.call(tabs.querySelectorAll("button"),function(x){x.classList.toggle("on",x===btn)});show();return}
      on=false},true);
    function show(){$("tjBody").innerHTML='<p class="meta">Memuat…</p>';load()}
    function load(){
      say("Memuat…");
      return Promise.all([
        sb.from("tpl_transactions").select("*").order("created_at",{ascending:false}).limit(500),
        sb.from("tpl_licenses").select("trx_id,license_key,status").not("trx_id","is",null)
      ]).then(function(r){
        if(r[0].error)throw r[0].error;
        rows=r[0].data||[];keys={};(r[1].data||[]).forEach(function(l){keys[l.trx_id]=l});
        var n=rows.filter(function(x){return x.status==="menunggu_pembayaran"}).length,c=$("trxN");if(c)c.textContent=n;
        say("");if(on)draw()
      }).catch(function(er){say("");if(on)$("tjBody").innerHTML='<p class="meta">'+esc(why(er))+'</p>'})}
    function match(t){
      if(filt==="menunggu"&&t.status!=="menunggu_pembayaran")return false;
      if(filt==="bayar"&&t.status!=="sudah_bayar")return false;
      if(filt==="selesai"&&t.status!=="selesai")return false;
      if(filt==="tolak"&&t.status!=="ditolak")return false;
      if(q&&(t.trx_no+" "+t.buyer_name+" "+t.buyer_email+" "+t.domain+" "+t.product_name).toLowerCase().indexOf(q)<0)return false;
      return true}
    function stats(){
      var ok=rows.filter(function(t){return t.status==="sudah_bayar"||t.status==="selesai"}),sum=ok.reduce(function(a,t){return a+t.total_idr},0);
      var wait=rows.filter(function(t){return t.status==="menunggu_pembayaran"}),proof=wait.filter(function(t){return t.proof_path}).length;
      return '<div class="tj-stats"><div><b>'+rp(sum)+'</b><span>Total masuk</span></div><div><b>'+wait.length+'</b><span>Menunggu</span></div><div><b>'+proof+'</b><span>Bukti masuk</span></div><div><b>'+ok.length+'</b><span>Dibayar</span></div></div>'}
    function card(t,def){
      var cls={sudah_bayar:"pub",selesai:"pub",menunggu_pembayaran:"warn"}[t.status]||"",a="",l=keys[t.id],k="t:"+t.id,op=openT[k]===undefined?def:openT[k];
      if(t.proof_path)a+='<button class="btn ghost sm" type="button" data-x="proof" data-id="'+t.id+'">Lihat bukti</button>';
      if(t.status==="menunggu_pembayaran")a+='<button class="btn pri sm" type="button" data-x="bayar" data-id="'+t.id+'">Sudah Bayar</button><button class="btn ghost sm" type="button" data-x="tolak" data-id="'+t.id+'">Tolak</button>';
      if(t.status==="sudah_bayar")a+='<button class="btn pri sm" type="button" data-x="selesai" data-id="'+t.id+'">Selesai</button><button class="btn ghost sm" type="button" data-x="tolak" data-id="'+t.id+'">Tolak &amp; cabut lisensi</button>';
      if((t.status==="sudah_bayar"||t.status==="selesai")&&l&&l.status!=="revoked")a+='<button class="btn ghost sm" type="button" data-x="resi" data-id="'+t.id+'">Kirim ulang tanda terima</button>';
      return '<div class="tj-p"><details class="tj-card" data-k="'+esc(k)+'"'+(op?' open':'')+'><summary class="tj-sum tj-sum2"><span class="tj-nm"><b>'+esc(t.buyer_name)+' \u00b7 '+esc(t.trx_no)+'</b><small>'+esc(t.product_name)+' \u00b7 '+wib(t.created_at)+'</small></span><span class="tj-pr"><b>'+rp(t.total_idr)+'</b></span>'
       +'<span class="tj-bd"><span class="badge '+cls+'">'+esc(ST[t.status]||t.status)+'</span>'+(t.status==="menunggu_pembayaran"&&t.proof_path?'<span class="badge warn">Bukti masuk</span>':'')+'</span><i class="tj-chev" aria-hidden="true"></i></summary><div class="tj-body">'
       +'<div class="tj-kv"><span>Pembeli</span><b>'+esc(t.buyer_name)+'</b><span>Email</span><b>'+esc(t.buyer_email)+'</b><span>Domain</span><b>'+esc(t.domain)+'</b><span>Metode</span><b>'+(t.method==="qris"?"QRIS":"Transfer bank")+'</b>'
       +'<span>Rincian</span><b>'+rp(t.price_idr)+' + kode unik '+t.unique_code+'</b>'
       +(l?'<span>Lisensi</span><b>'+esc(l.license_key)+(l.status==="revoked"?" (dicabut)":"")+'</b>':'')
       +(t.admin_note?'<span>Catatan</span><b>'+esc(t.admin_note)+'</b>':'')+(t.paid_at?'<span>Dibayar</span><b>'+wib(t.paid_at)+'</b>':'')+'</div>'
       +(a?'<div class="tj-foot"><div class="row">'+a+'</div></div>':'')+'</div></details></div>'}
    function draw(){
      var list=rows.filter(match);
      $("tjBody").innerHTML=stats()+'<div class="tj-tools"><div class="seg" id="trxFilt">'+F.map(function(f){return'<button type="button" data-xf="'+f[0]+'"'+(filt===f[0]?' class="on"':'')+'>'+f[1]+'</button>'}).join("")+'</div>'
        +'<label class="f"><span>Cari (no., nama, email, domain)</span><input id="trxQ" type="search" maxlength="80" autocomplete="off" value="'+esc(q)+'"></label></div>'
        +'<p class="meta tj-count">'+list.length+' dari '+rows.length+' transaksi</p>'
        +(list.length?list.map(function(t){return card(t,list.length===1)}).join(""):'<p class="meta">'+(rows.length?"Tidak ada transaksi di filter ini.":"Belum ada transaksi.")+'</p>')}
    /* ---- Email tanda terima ke pembeli (lewat Worker gwm-mail, pengirim info@gowithdme.com) ---- */
    var MAIL_API="https://gwm-mail.calvfinka.workers.dev",GUIDE="https://template.gowithdme.com/cara-pasang.html";
    function resiTeks(t,key,dom,when){
      var tgl=new Date(when||Date.now()).toLocaleString("id-ID",{timeZone:"Asia/Jakarta",day:"numeric",month:"long",year:"numeric",hour:"2-digit",minute:"2-digit"})+" WIB";
      return "Halo "+t.buyer_name+",\n\nTerima kasih sudah membeli "+t.product_name+"! Pembayaranmu sudah kami konfirmasi.\n\n"
       +"TANDA TERIMA\n------------------------------\n"
       +"No. transaksi : "+t.trx_no+"\nProduk        : "+t.product_name+"\nTotal dibayar : "+rp(t.total_idr)+" ("+(t.method==="qris"?"QRIS":"Transfer bank")+")\n"
       +"Tanggal       : "+tgl+"\nDomain blog   : "+dom+"\nKunci lisensi : "+key+"\n------------------------------\n\n"
       +"CARA PASANG (singkat)\n1. Login di template.gowithdme.com, buka menu Pembelian saya, lalu unduh file template (.xml).\n"
       +"2. Blogger > Tema > panah di samping tombol Sesuaikan > Cadangkan/Pulihkan > Pulihkan > pilih file tadi.\n"
       +"3. Blogger > Tata Letak > Kunci Lisensi GWM > Edit > tempel kunci di atas > Simpan.\n\n"
       +"Panduan lengkap: "+GUIDE+"\n\n"
       +"PENTING\n- Kunci ini hanya berlaku untuk blog "+dom+". Jangan dibagikan ke orang lain.\n"
       +"- Mau pindah blog atau ada kendala? Balas email ini atau tulis ke info@gowithdme.com, sebutkan kunci dan alamat blog barumu.\n\n"
       +"Salam,\nGoWithDME\nhttps://template.gowithdme.com"}
    function kirimResi(t,key,dom,when){
      if(!t||!t.buyer_email)return Promise.reject(new Error("Email pembeli kosong."));
      if(!key)return Promise.reject(new Error("Kunci lisensi belum ada."));
      return sb.auth.getSession().then(function(r){
        var se=r.data&&r.data.session;if(!se)throw new Error("Sesi habis, masuk ulang.");
        return fetch(MAIL_API,{method:"POST",headers:{authorization:"Bearer "+se.access_token,"content-type":"application/json"},
          body:JSON.stringify({aksi:"kirim",to:t.buyer_email,subject:"Tanda terima pembelian "+t.product_name+" ("+t.trx_no+")",text:resiTeks(t,key,dom||t.domain,when)})})
      }).then(function(r){return r.json().catch(function(){return{}}).then(function(j){if(!r.ok)throw new Error(j.error||("HTTP "+r.status))})})}
    function setStatus(id,st,note){
      if(busy)return;busy=true;say("Menyimpan…");
      var t0=rows.filter(function(x){return x.id===id})[0];
      sb.rpc("tpl_trx_admin_set_status",{p_trx:id,p_status:st,p_note:note||""}).then(function(r){
        if(r.error)throw r.error;var d=r.data||{};
        function fin(mail){return load().then(function(){
          var n=rows.filter(function(x){return x.id===id})[0],lk=keys[id],good=!!n&&n.status===st,no=t0?t0.trx_no:"";
          var L=[["Pembeli",t0?t0.buyer_name:"-"],["Produk",t0?t0.product_name:"-"],["Total",t0?rp(t0.total_idr):"-"],["Status sekarang",n?(ST[n.status]||n.status):"tidak ditemukan"]];
          if(st==="sudah_bayar")L.push(["Lisensi",lk?lk.license_key:(d.license_key||"belum terbaca")],["Domain",d.domain||(t0?t0.domain:"-")],["Versi template",d.latest_version?"v"+d.latest_version:"belum ada versi diterbitkan"]);
          if(st==="ditolak")L.push(["Lisensi",lk?(lk.status==="revoked"?"Dicabut":"MASIH AKTIF, cek tab Lisensi"):"tidak ada"],["Catatan",n&&n.admin_note||"(kosong)"]);
          if(mail)L.push(["Email tanda terima",mail.ok?"Diserahkan ke server email untuk "+t0.buyer_email:"GAGAL: "+mail.msg]);
          var warn=!good||(mail&&!mail.ok)||(st==="sudah_bayar"&&!d.latest_version)||(st==="ditolak"&&lk&&lk.status!=="revoked");
          var title=!good?"Status "+no+" belum berubah di server":st==="sudah_bayar"?"Pembayaran "+no+" dikonfirmasi":st==="selesai"?"Transaksi "+no+" selesai":"Transaksi "+no+" ditolak";
          var next=!good?"Muat ulang lalu coba lagi.":st==="sudah_bayar"?(mail&&!mail.ok?"Email gagal terkirim. Tekan Kirim ulang tanda terima, atau kirim kunci lisensi secara manual.":!d.latest_version?"Belum ada versi XML yang diterbitkan, jadi pembeli belum bisa mengunduh. Terbitkan di tab Kelola XML.":"Pembeli sudah bisa mengunduh. Tanda terima biasanya sampai dalam beberapa menit; bila belum, minta cek folder Spam."):st==="selesai"?"Transaksi ditutup. Lisensi tetap aktif.":"Pembeli melihat catatan Anda di halaman pesanan.";
          rep(warn?"warn":"ok",title,L,{verified:good,copy:st==="sudah_bayar"&&lk?{label:"Salin lisensi",text:lk.license_key}:null,next:next})})}
        if(st!=="sudah_bayar"||!t0)return fin(null);
        say("Mengirim tanda terima…");
        return kirimResi(t0,d.license_key,d.domain,Date.now()).then(function(){return fin({ok:true})},function(e){return fin({ok:false,msg:e&&e.message||String(e)})})
      }).catch(function(er){say("");rep("bad","Status tidak berubah",[["Penyebab",why(er)]],{next:"Muat ulang untuk melihat kondisi terakhir di server."})}).then(function(){busy=false})}
    $("tjBody").addEventListener("toggle",function(ev){var d=ev.target;if(d&&d.dataset&&/^t:/.test(d.dataset.k||""))openT[d.dataset.k]=d.open},true);
    $("tjBody").addEventListener("click",function(ev){
      if(!on)return;
      var f=ev.target.closest("[data-xf]");if(f){filt=f.dataset.xf;draw();return}
      var b=ev.target.closest("[data-x]");if(!b)return;
      var id=b.dataset.id,t=rows.filter(function(x){return x.id===id})[0];if(!t)return;
      if(b.dataset.x==="proof"){
        var w=window.open("","_blank");
        sb.storage.from("tpl-proofs").createSignedUrl(t.proof_path,300).then(function(r){if(r.error||!r.data){if(w)w.close();rep("bad","Bukti tidak bisa dibuka",[["Penyebab",r.error?why(r.error):"berkas tidak ada"]]);return}if(w)w.location=r.data.signedUrl;else rep("warn","Pop-up diblokir",[],{next:"Izinkan pop-up untuk situs ini lalu tekan Lihat bukti lagi."})});return}
      if(b.dataset.x==="bayar"){ask({title:"Tandai Sudah Bayar?",text:"Lisensi dibuat, domain "+t.domain+" masuk whitelist, dan tanda terima dikirim ke "+t.buyer_email+".",ok:"Sudah bayar"}).then(function(ok){if(ok!==null)setStatus(id,"sudah_bayar")});return}
      if(b.dataset.x==="resi"){var lk=keys[t.id];if(!lk)return;
        ask({title:"Kirim ulang tanda terima?",text:"Dikirim ke "+t.buyer_email+".",ok:"Kirim"}).then(function(ok){if(ok===null)return;
          say("Mengirim tanda terima…");kirimResi(t,lk.license_key,t.domain,t.paid_at).then(function(){say("");rep("ok","Tanda terima diserahkan ke server email",[["Transaksi",t.trx_no],["Ke",t.buyer_email],["Lisensi",lk.license_key]],{next:"Biasanya sampai dalam beberapa menit. Bila belum, minta pembeli cek folder Spam."})},function(e){say("");rep("bad","Email tanda terima gagal",[["Ke",t.buyer_email],["Penyebab",e&&e.message||String(e)]],{next:"Coba kirim ulang, atau kirim kunci lisensi secara manual."})})});return}
      if(b.dataset.x==="selesai"){ask({title:"Tandai Selesai?",text:"Transaksi "+t.trx_no+" ditutup. Lisensi tetap aktif.",ok:"Selesai"}).then(function(ok){if(ok!==null)setStatus(id,"selesai")});return}
      if(b.dataset.x==="tolak"){ask({title:"Tolak "+t.trx_no+"?",text:"Lisensi (bila ada) dicabut. Alasan tampil ke pembeli, boleh kosong.",input:true,ph:"Alasan penolakan\u2026",presets:["Nominal transfer tidak sesuai","Bukti bayar tidak terbaca","Pembayaran tidak ditemukan"],ok:"Tolak"}).then(function(n){if(n===null)return;setStatus(id,"ditolak",n===true?"":n)})}});
    $("tjBody").addEventListener("input",function(ev){if(!on||ev.target.id!=="trxQ")return;q=ev.target.value.trim().toLowerCase();var p=ev.target.selectionStart;draw();var i=$("trxQ");if(i){i.focus();try{i.setSelectionRange(p,p)}catch(x){}}});
    load();   // isi angka badge tab saat panel dibuka
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();
