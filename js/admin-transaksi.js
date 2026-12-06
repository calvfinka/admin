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
    var rows=[],keys={},filt="menunggu",q="",so="new",openT={},busy=false,on=false;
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
    function card(t){
      var cls={sudah_bayar:"pub",selesai:"pub",menunggu_pembayaran:"warn"}[t.status]||"",a="",l=keys[t.id];
      if(t.proof_path)a+='<button class="btn ghost sm" type="button" data-x="proof" data-id="'+t.id+'">Lihat bukti</button>';
      if(t.status==="menunggu_pembayaran")a+='<button class="btn pri sm" type="button" data-x="bayar" data-id="'+t.id+'">Sudah Bayar</button><button class="btn ghost sm" type="button" data-x="tolak" data-id="'+t.id+'">Tolak</button>';
      if(t.status==="sudah_bayar")a+='<button class="btn pri sm" type="button" data-x="selesai" data-id="'+t.id+'">Selesai</button><button class="btn ghost sm" type="button" data-x="tolak" data-id="'+t.id+'">Tolak &amp; cabut lisensi</button>';
      if((t.status==="sudah_bayar"||t.status==="selesai")&&l&&l.status!=="revoked")a+='<button class="btn ghost sm" type="button" data-x="resi" data-id="'+t.id+'">Kirim ulang tanda terima</button>';
      if(t.buyer_email)a+='<a class="btn ghost sm" href="mailto:'+esc(t.buyer_email)+'">Hubungi email</a>';
      return '<details class="ac-card tj-trx" data-id="'+t.id+'"'+(openT[t.id]?' open':'')+'><summary>'
       +'<div class="bk-r1"><b class="bk-ti" title="'+esc(t.buyer_name)+'">'+esc(t.buyer_name)+'</b><b class="tj-amt">'+rp(t.total_idr)+'</b></div>'
       +'<div class="bk-bd"><span class="badge '+cls+'">'+esc(ST[t.status]||t.status)+'</span>'+(t.status==="menunggu_pembayaran"&&t.proof_path?'<span class="badge warn">Bukti masuk</span>':'')+'</div>'
       +'<div class="bk-r2">'+esc(t.product_name)+' · '+wib(t.created_at)+'</div></summary>'
       +'<div class="ac-body"><div class="tj-kv"><span>No. transaksi</span><b>'+esc(t.trx_no)+'</b><span>Email</span><b>'+esc(t.buyer_email)+'</b><span>Domain</span><b>'+esc(t.domain)+'</b><span>Metode</span><b>'+(t.method==="qris"?"QRIS":"Transfer bank")+'</b>'
       +'<span>Rincian</span><b>'+rp(t.price_idr)+' + kode unik '+t.unique_code+'</b>'
       +(l?'<span>Lisensi</span><b>'+esc(l.license_key)+(l.status==="revoked"?" (dicabut)":"")+'</b>':'')
       +(t.admin_note?'<span>Catatan</span><b>'+esc(t.admin_note)+'</b>':'')+(t.paid_at?'<span>Dibayar</span><b>'+wib(t.paid_at)+'</b>':'')+'</div>'
       +(a?'<div class="bk-act">'+a+'</div>':'')+'</div></details>'}
    function draw(){
      var list=rows.filter(match).sort(function(x,y){return so==="old"?new Date(x.created_at)-new Date(y.created_at):so==="amt"?(y.total_idr-x.total_idr):new Date(y.created_at)-new Date(x.created_at)});
      $("tjBody").innerHTML=stats()+'<div class="tj-tools"><div class="seg" id="trxFilt">'+F.map(function(f){return'<button type="button" data-xf="'+f[0]+'"'+(filt===f[0]?' class="on"':'')+'>'+f[1]+'</button>'}).join("")+'</div>'
        +'<label class="f"><span>Cari (no., nama, email, domain, produk)</span><input id="trxQ" type="search" maxlength="80" autocomplete="off" value="'+esc(q)+'"></label>'
        +'<div class="bk-bar2"><select id="trxSo" aria-label="Urutan" class="ac-sel"><option value="new"'+(so==="new"?" selected":"")+'>Terbaru</option><option value="old"'+(so==="old"?" selected":"")+'>Terlama</option><option value="amt"'+(so==="amt"?" selected":"")+'>Nominal tertinggi</option></select><span class="bk-ea"><button class="btn ghost sm" type="button" data-xa="open">Buka semua</button><button class="btn ghost sm" type="button" data-xa="close">Tutup semua</button></span></div></div>'
        +(list.length?list.map(card).join(""):'<p class="meta">'+(rows.length?"Tidak ada transaksi di filter ini.":"Belum ada transaksi.")+'</p>')}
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
        var m1=st==="sudah_bayar"?"Sudah Bayar. Lisensi "+(d.license_key||"")+" dibuat dan domain "+(d.domain||"")+" didaftarkan"+(d.latest_version?". Versi terbaru: v"+d.latest_version+".":". Catatan: belum ada versi template yang diterbitkan."):"Status diubah: "+ST[st]+".";
        if(st!=="sudah_bayar"||!t0)return load().then(function(){say(m1)});
        say(m1+" Mengirim tanda terima…");
        return kirimResi(t0,d.license_key,d.domain,Date.now()).then(
          function(){return load().then(function(){say(m1+" Tanda terima terkirim ke "+t0.buyer_email+".")})},
          function(e){return load().then(function(){say(m1+" TAPI email tanda terima GAGAL ("+(e&&e.message||e)+"). Tekan Kirim ulang tanda terima.",true)})})
      }).catch(function(er){say(why(er),true)}).then(function(){busy=false})}
    $("tjBody").addEventListener("click",function(ev){
      if(!on)return;
      var f=ev.target.closest("[data-xf]");if(f){filt=f.dataset.xf;draw();return}
      var xa=ev.target.closest("[data-xa]");if(xa){[].forEach.call($("tjBody").querySelectorAll(".tj-trx"),function(d){d.open=xa.dataset.xa==="open";openT[d.dataset.id]=d.open});return}
      var b=ev.target.closest("[data-x]");if(!b)return;
      var id=b.dataset.id,t=rows.filter(function(x){return x.id===id})[0];if(!t)return;
      if(b.dataset.x==="proof"){
        var w=window.open("","_blank");
        sb.storage.from("tpl-proofs").createSignedUrl(t.proof_path,300).then(function(r){if(r.error||!r.data){if(w)w.close();say("Bukti tidak bisa dibuka.",true);return}if(w)w.location=r.data.signedUrl;else say("Pop-up diblokir. Izinkan pop-up lalu coba lagi.",true)});return}
      if(b.dataset.x==="bayar"){if(confirm("Tandai SUDAH BAYAR?\n\nLisensi dibuat dan domain "+t.domain+" langsung masuk whitelist."))setStatus(id,"sudah_bayar");return}
      if(b.dataset.x==="resi"){var lk=keys[t.id];if(!lk||!confirm("Kirim ulang tanda terima ke "+t.buyer_email+"?"))return;
        say("Mengirim tanda terima…");kirimResi(t,lk.license_key,t.domain,t.paid_at).then(function(){say("Tanda terima terkirim ke "+t.buyer_email+".")},function(e){say("Email gagal: "+(e&&e.message||e),true)});return}
      if(b.dataset.x==="selesai"){if(confirm("Tandai SELESAI?"))setStatus(id,"selesai");return}
      if(b.dataset.x==="tolak"){var n=prompt("Alasan penolakan (tampil ke pembeli, boleh kosong):","");if(n===null)return;setStatus(id,"ditolak",n)}});
    $("tjBody").addEventListener("toggle",function(ev){var d=ev.target;if(on&&d&&d.classList&&d.classList.contains("tj-trx"))openT[d.dataset.id]=d.open},true);
    $("tjBody").addEventListener("change",function(ev){if(on&&ev.target.id==="trxSo"){so=ev.target.value;draw()}});
    $("tjBody").addEventListener("input",function(ev){if(!on||ev.target.id!=="trxQ")return;q=ev.target.value.trim().toLowerCase();var p=ev.target.selectionStart;draw();var i=$("trxQ");if(i){i.focus();try{i.setSelectionRange(p,p)}catch(x){}}});
    load();   // isi angka badge tab saat panel dibuka
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();
