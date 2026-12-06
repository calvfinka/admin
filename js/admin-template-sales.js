/* Panel Admin > Penjualan Template: pesanan, produk & harga, kupon, rekening pembayaran.
   Semua tulis data dijaga RLS + fungsi tpl_admin_* (supabase/schema_sales.sql di repo template). Khusus Pemilik. */
(function(){
  var box=document.getElementById("v_tpljual");
  if(!box||!window.sb)return;
  var $=function(i){return document.getElementById(i)},esc=window.esc;
  var tab="order",orders=[],products=[],coupons=[],lics=[],doms={},pay={},filt="check",q="",busy=false;
  var ST={pending:"Menunggu",paid:"Lunas",cancelled:"Dibatalkan",expired:"Kedaluwarsa",refunded:"Dikembalikan"};
  function rp(n){return "Rp "+Number(n||0).toLocaleString("id-ID")}
  function wib(t){return t?new Date(t).toLocaleString("id-ID",{timeZone:"Asia/Jakarta",day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"})+" WIB":"-"}
  function say(t,bad){var e=$("tjMsg");e.textContent=t||"";e.style.color=bad?"var(--err)":"";
    var g=$("tjToast");if(!g){g=document.createElement("div");g.id="tjToast";g.setAttribute("role","status");document.body.appendChild(g)}
    clearTimeout(g._t);if(!t){g.className="";return}g.textContent=t;g.className="on"+(bad?" bad":"");g._t=setTimeout(function(){g.className=""},bad?7000:3500)}
  function need(r){if(r.error)throw r.error;return r.data}
  function why(e){var m=e&&e.message||String(e);
    if(/tpl_orders|tpl_products|schema cache|does not exist/i.test(m))return "Jalankan supabase/schema_sales.sql di SQL Editor dulu.";
    if(/forbidden|permission|row-level/i.test(m))return "Ditolak. Hanya Pemilik yang boleh melakukan ini.";
    if(/version_stale/.test(m))return "Versi baru saja berubah (admin lain menerbitkan). Muat ulang lalu coba lagi.";
    if(/note_required/.test(m))return "Catatan update wajib diisi (minimal 3 huruf).";
    if(/file_not_found/.test(m))return "Berkas belum masuk ke penyimpanan. Coba lagi.";
    if(/product_not_found/.test(m))return "Produk tidak ditemukan. Muat ulang.";
    if(/tpl_next_version|tpl_admin_publish_version/.test(m)&&/does not exist|schema cache/i.test(m))return "Jalankan supabase/patch_xml_manage.sql di SQL Editor dulu.";
    if(/order_refunded/.test(m))return "Pesanan ini sudah dikembalikan dananya.";
    if(/order_not_found/.test(m))return "Status pesanan sudah berubah. Muat ulang.";
    if(/tpl_paid_bucket/.test(m))return "Produk berbayar harus memakai bucket templates-paid.";
    return m}
  function run(fn){if(busy)return;busy=true;return Promise.resolve().then(fn).catch(function(e){say(why(e),true)}).then(function(){busy=false})}

  /* dipakai js/admin-template-xml.js (tab Kelola XML) */
  window.TJ_API={products:function(){return products},reload:function(){return loadAll()},say:say,run:run,need:need,why:why,wib:wib};

  /* ---------- data ---------- */
  function loadAll(){
    say("Memuat…");
    return Promise.all([
      sb.from("tpl_orders").select("*").order("created_at",{ascending:false}).limit(500),
      sb.from("tpl_products").select("*").order("sort").order("created_at"),
      sb.from("tpl_coupons").select("*").order("created_at",{ascending:false}),
      sb.from("tpl_pay_settings").select("*"),
      sb.from("tpl_licenses").select("*").order("created_at",{ascending:false}).limit(500),
      sb.from("tpl_license_domains").select("*")
    ]).then(function(r){
      orders=need(r[0]);products=need(r[1]);coupons=need(r[2]);pay={};need(r[3]).forEach(function(x){pay[x.key]=x.value});
      lics=need(r[4]);doms={};need(r[5]).forEach(function(x){doms[x.license_id]=x});
      say("");badge();draw();
    }).catch(function(e){$("tjBody").innerHTML='<p class="meta">'+esc(why(e))+'</p>';say("")});
  }
  function needCheck(o){return o.status==="pending"&&!!o.proof_path}
  function badge(){var n=orders.filter(needCheck).length,d=$("sTplJ");if(d){d.hidden=!n;d.textContent=n}var c=$("tjNCheck");if(c)c.textContent=n}

  /* ---------- gambar ---------- */
  function draw(){
    [].forEach.call(document.querySelectorAll("#tjTabs button"),function(b){b.classList.toggle("on",b.dataset.tab===tab)});
    $("tjBody").innerHTML=tab==="order"?drawOrders():tab==="prod"?drawProducts():tab==="xml"?(window.TJ_XML?TJ_XML.draw():'<p class="meta">Modul Kelola XML belum dimuat.</p>'):tab==="kupon"?drawCoupons():tab==="lis"?drawLics():drawPay();
  }
  function stats(){
    var paid=orders.filter(function(o){return o.status==="paid"}),sum=paid.reduce(function(a,o){return a+o.total_idr},0);
    var month=new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Jakarta"}).slice(0,7);
    var sm=paid.filter(function(o){return o.paid_at&&new Date(o.paid_at).toLocaleDateString("en-CA",{timeZone:"Asia/Jakarta"}).slice(0,7)===month}).reduce(function(a,o){return a+o.total_idr},0);
    return '<div class="tj-stats"><div><b>'+rp(sum)+'</b><span>Total pendapatan</span></div><div><b>'+rp(sm)+'</b><span>Bulan ini</span></div><div><b>'+paid.length+'</b><span>Pesanan lunas</span></div><div><b>'+orders.filter(needCheck).length+'</b><span>Perlu dicek</span></div></div>'}
  function matchF(o){
    if(filt==="check"&&!needCheck(o))return false;
    if(filt==="wait"&&!(o.status==="pending"&&!o.proof_path))return false;
    if(filt==="paid"&&o.status!=="paid")return false;
    if(filt==="other"&&["cancelled","expired","refunded"].indexOf(o.status)<0)return false;
    if(q){var s=(o.order_no+" "+o.buyer_name+" "+(o.buyer_email||"")+" "+o.product_name+" "+(o.blog_url||"")).toLowerCase();if(s.indexOf(q)<0)return false}
    return true}
  function drawOrders(){
    var F=[["check","Perlu dicek"],["wait","Menunggu bayar"],["paid","Lunas"],["other","Batal/lainnya"],["all","Semua"]];
    var list=orders.filter(matchF);
    return stats()+'<div class="tj-tools"><div class="seg" id="tjFilt">'+F.map(function(f){return'<button type="button" data-f="'+f[0]+'"'+(filt===f[0]?' class="on"':'')+'>'+f[1]+'</button>'}).join("")+'</div>'
      +'<label class="f"><span>Cari (no. pesanan, nama, email, blog)</span><input id="tjQ" type="search" maxlength="80" autocomplete="off" value="'+esc(q)+'"></label></div>'
      +(list.length?list.map(orderCard).join(""):'<p class="meta">'+(orders.length?'Tidak ada pesanan di filter ini.':'Belum ada pesanan.')+'</p>')}
  function orderCard(o){
    var cls={paid:"pub",pending:"warn"}[o.status]||"";
    var acts='';
    if(o.proof_path)acts+='<button class="btn ghost sm" type="button" data-a="proof" data-id="'+o.id+'">Lihat bukti</button>';
    if(o.status==="pending"||o.status==="expired")acts+='<button class="btn pri sm" type="button" data-a="ok" data-id="'+o.id+'">Konfirmasi lunas</button><button class="btn ghost sm" type="button" data-a="no" data-id="'+o.id+'">Tolak</button>';
    if(o.status==="cancelled"&&o.proof_path)acts+='<button class="btn sm" type="button" data-a="ok" data-id="'+o.id+'">Konfirmasi (bayar terlambat)</button>';
    if(o.status==="paid")acts+='<button class="btn ghost sm" type="button" data-a="lic" data-id="'+o.id+'">Lihat lisensi</button><button class="btn ghost sm" type="button" data-a="refund" data-id="'+o.id+'">Kembalikan dana</button>';
    return'<div class="tj-item"><div class="tj-top"><b>'+esc(o.order_no)+'</b><span class="badge '+cls+'">'+esc(ST[o.status]||o.status)+'</span>'+(needCheck(o)?'<span class="badge warn">Bukti masuk</span>':'')+'<span class="tj-amt">'+rp(o.total_idr)+'</span></div>'
      +'<div class="meta">'+esc(o.product_name)+' · '+(o.method==="qris"?"QRIS":"Transfer bank")+' · '+wib(o.created_at)+'</div>'
      +'<div class="tj-kv"><span>Pembeli</span><b>'+esc(o.buyer_name)+'</b><span>Email</span><b>'+esc(o.buyer_email||"-")+'</b>'+(o.blog_url?'<span>Blog</span><b>'+esc(o.blog_url)+'</b>':'')
      +'<span>Rincian</span><b>'+rp(o.price_idr)+(o.discount_idr?' − '+rp(o.discount_idr)+(o.coupon_code?' ('+esc(o.coupon_code)+')':''):'')+' + kode unik '+o.unique_code+'</b>'
      +(o.admin_note?'<span>Catatan</span><b>'+esc(o.admin_note)+'</b>':'')+(o.paid_at?'<span>Lunas</span><b>'+wib(o.paid_at)+'</b>':'')+'</div>'
      +(acts?'<div class="row">'+acts+'</div>':'')+'</div>'}

  /* ---------- pratinjau produk (kolom tpl_products.previews) ---------- */
  function pvItem(x){
    return '<div class="tj-pvi" data-url="'+esc(x.url)+'"><img src="'+esc(x.url)+'" alt="" width="48" height="84" loading="lazy">'
      +'<input name="pvcap" maxlength="80" placeholder="Keterangan (opsional)" aria-label="Keterangan gambar" value="'+esc(x.caption||"")+'">'
      +'<button class="btn ghost sm" type="button" data-a="pvup" aria-label="Pindah ke atas">\u2191</button>'
      +'<button class="btn ghost sm" type="button" data-a="pvdn" aria-label="Pindah ke bawah">\u2193</button>'
      +'<button class="btn ghost sm" type="button" data-a="pvdel">Hapus</button></div>'}
  function pvField(p){
    var l=(Array.isArray(p.previews)?p.previews:[]).filter(function(x){return x&&/^https:\/\//.test(x.url||"")}).sort(function(a,b){return(a.sort||0)-(b.sort||0)});
    return '<div class="f tj-pv"><span>Pratinjau halaman produk <small class="meta">maks 8 gambar JPG/PNG/WebP, 2 MB per gambar. Urutan atas ke bawah = urutan tampil. Kosong = pakai gambar bawaan.</small></span>'
      +'<div class="tj-pvl">'+l.map(pvItem).join("")+'</div>'
      +'<input name="pvfiles" type="file" multiple accept="image/png,image/jpeg,image/webp"></div>'}

  /* ---------- produk: kartu lipat (ringkas di atas, detail di dalam) ---------- */
  var openP={};
  function oa(k,def){return(openP[k]===undefined?def:openP[k])?" open":""}
  function pvTotal(p){return(Array.isArray(p.previews)?p.previews:[]).filter(function(x){return x&&/^https:\/\//.test(x.url||"")}).length}
  function sec(slug,key,title,hint,body,def){var k=slug+":"+key;
    return'<details class="tj-sec" data-k="'+esc(k)+'"'+oa(k,def)+'><summary><span>'+title+'</span>'+(hint?'<small>'+hint+'</small>':'')+'</summary><div class="tj-sb">'+body+'</div></details>'}
  function cnt(v,max){return'<em class="tj-cnt" data-max="'+max+'">'+String(v||"").length+'/'+max+'</em>'}
  function drawProducts(){
    return'<div class="tj-bar"><p class="meta">Harga 0 = gratis. Harga di atas 0 = berbayar: berkas otomatis disimpan di bucket terjaga <code>templates-paid</code> dan hanya bisa diunduh pemilik lisensi.</p><div class="row"><button class="btn ghost sm" type="button" data-a="pexp">Buka semua</button><button class="btn ghost sm" type="button" data-a="pcol">Tutup semua</button></div></div>'
      +products.map(function(p){var paid=p.price_idr>0,k=p.slug,n=pvTotal(p);
        var th=/^https:\/\//.test(p.image_url||"")?'<img src="'+esc(p.image_url)+'" alt="" loading="lazy">':'<span class="tj-ph" aria-hidden="true">&#9638;</span>';
        var sum='<summary class="tj-sum"><span class="tj-th">'+th+'</span><span class="tj-nm"><b>'+esc(p.name)+'</b><small>'+esc(p.slug)+' &middot; '+n+' pratinjau</small></span>'
          +'<span class="tj-pr"><b>'+(paid?rp(p.price_idr):'Gratis')+'</b>'+(p.compare_price_idr>p.price_idr?'<s>'+rp(p.compare_price_idr)+'</s>':'')+'</span>'
          +'<span class="tj-bd"><span class="badge '+(p.is_active?'pub':'')+'">'+(p.is_active?'Aktif':'Nonaktif')+'</span><span class="badge '+(paid?'warn':'')+'">'+(paid?'Berbayar':'Gratis')+'</span><span class="tj-dot" hidden>Belum disimpan</span></span><i class="tj-chev" aria-hidden="true"></i></summary>';
        var info='<div class="tj-two"><label class="f"><span>Nama</span><input name="name" maxlength="80" required value="'+esc(p.name)+'"></label><label class="f"><span>Harga (Rp)</span><input name="price" type="number" inputmode="numeric" min="0" max="100000000" step="1000" required value="'+p.price_idr+'"></label></div>'
          +'<div class="tj-two"><label class="f"><span>Harga coret (opsional)</span><input name="compare" type="number" inputmode="numeric" min="0" step="1000" value="'+(p.compare_price_idr||"")+'"></label><label class="f"><span>Tautan demo (https://…, opsional)</span><input name="demo" type="url" maxlength="300" pattern="https://.*" value="'+esc(p.demo_url||"")+'"></label></div>'
          +'<label class="f"><span>Slogan singkat '+cnt(p.tagline,160)+'</span><input name="tagline" maxlength="160" value="'+esc(p.tagline)+'"></label>';
        var txt='<label class="f"><span>Deskripsi halaman produk '+cnt(p.description,2000)+'</span><textarea name="description" rows="4" maxlength="2000">'+esc(p.description||"")+'</textarea></label>'
          +'<label class="f"><span>Fitur (satu per baris) '+cnt(p.features,3000)+'</span><textarea name="features" rows="7" maxlength="3000">'+esc(p.features||"")+'</textarea></label>';
        var med='<label class="f"><span>Gambar utama (JPG/PNG/WebP, maks 2 MB)'+(p.image_url?' &mdash; sudah ada, pilih lagi untuk mengganti':'')+'</span><input name="image" type="file" accept="image/png,image/jpeg,image/webp"></label>'+pvField(p);
        return'<form class="tj-p tj-prod" data-slug="'+esc(k)+'"><details class="tj-card" data-k="'+esc(k)+'"'+oa(k,false)+'>'+sum+'<div class="tj-body">'
          +(p.is_active?'':'<p class="tj-warn">Belum bisa dibeli. Tekan <b>Unggah versi baru</b> untuk menerbitkan file, lalu aktifkan.</p>')
          +sec(k,"info","Info &amp; harga","nama, harga, demo",info,true)
          +sec(k,"txt","Deskripsi &amp; fitur","teks halaman produk",txt,false)
          +sec(k,"med","Gambar &amp; pratinjau",n+"/8 pratinjau",med,false)
          +'<div class="tj-foot"><label class="tj-sw"><input name="active" type="checkbox"'+(p.is_active?' checked':'')+'><span class="tj-knob"></span><b>Tampil &amp; bisa dibeli</b></label><div class="row"><button class="btn pri sm" type="submit">Simpan</button><button class="btn ghost sm" type="button" data-a="upl" data-slug="'+esc(k)+'">Unggah versi baru</button></div></div>'
          +'</div></details></form>'}).join("")
      +'<form class="tj-p tj-prod" id="tjNewP"><details class="tj-card tj-new" data-k="__new"'+oa("__new",false)+'><summary class="tj-sum"><span class="tj-th"><span class="tj-ph" aria-hidden="true">+</span></span><span class="tj-nm"><b>Produk baru</b><small>Buat produk, lalu unggah berkas &amp; aktifkan</small></span><i class="tj-chev" aria-hidden="true"></i></summary><div class="tj-body">'
      +'<div class="tj-two"><label class="f"><span>Kode (huruf kecil, angka, strip)</span><input name="slug" pattern="[a-z0-9-]+" maxlength="40" required placeholder="gwm-premium"></label><label class="f"><span>Nama</span><input name="name" maxlength="80" required></label></div>'
      +'<div class="tj-two"><label class="f"><span>Harga (Rp)</span><input name="price" type="number" inputmode="numeric" min="0" step="1000" required value="99000"></label><label class="f"><span>Slogan singkat</span><input name="tagline" maxlength="160"></label></div><div class="tj-foot"><div class="row"><button class="btn pri sm" type="submit">Tambah produk</button></div></div></div></details></form>'}

  function drawLics(){
    return '<p class="meta">Satu lisensi terkunci ke satu domain (blog pertama yang memakainya). Reset bila pembeli pindah blog.</p>'
      +(lics.length?lics.map(function(l){var d=doms[l.id],o=orders.filter(function(x){return x.id===l.order_id})[0];
        return'<div class="tj-item"><div class="tj-top"><b>'+esc(l.license_key)+'</b><span class="badge '+(l.status==="active"?"pub":"")+'">'+(l.status==="active"?"Aktif":"Dicabut")+'</span></div>'
        +'<div class="meta">'+esc(l.slug)+' · '+esc(o?o.buyer_name+" ("+o.order_no+")":"tanpa pesanan")+' · '+wib(l.created_at)+'</div>'
        +'<div class="tj-kv"><span>Domain</span><b>'+(d?esc(d.domain):"Belum dipakai")+'</b>'+(d?'<span>Terakhir dicek</span><b>'+wib(d.last_seen)+'</b>':'')+'</div>'
        +(d?'<div class="row"><button class="btn ghost sm" type="button" data-a="dreset" data-id="'+esc(l.id)+'">Reset domain</button></div>':'')+'</div>'}).join(""):'<p class="meta">Belum ada lisensi.</p>')}

  function drawCoupons(){
    return '<form class="card tj-prod" id="tjNewC"><h3>Kupon baru</h3><div class="tj-two"><label class="f"><span>Kode (A-Z, 0-9, _ -)</span><input name="code" pattern="[A-Za-z0-9_-]{3,24}" maxlength="24" required placeholder="HEMAT20"></label>'
      +'<label class="f"><span>Untuk produk</span><select name="slug"><option value="">Semua produk berbayar</option>'+products.filter(function(p){return p.price_idr>0}).map(function(p){return'<option value="'+esc(p.slug)+'">'+esc(p.name)+'</option>'}).join("")+'</select></label></div>'
      +'<div class="tj-two"><label class="f"><span>Potongan persen (1-100)</span><input name="pct" type="number" min="1" max="100"></label><label class="f"><span>atau potongan Rp</span><input name="amt" type="number" min="0" step="1000"></label></div>'
      +'<div class="tj-two"><label class="f"><span>Batas pemakaian (opsional)</span><input name="max" type="number" min="1"></label><label class="f"><span>Berlaku sampai (opsional)</span><input name="exp" type="date"></label></div>'
      +'<div class="row"><button class="btn pri sm" type="submit">Buat kupon</button></div></form>'
      +(coupons.length?coupons.map(function(c){return'<div class="tj-item"><div class="tj-top"><b>'+esc(c.code)+'</b><span class="badge '+(c.is_active?'pub':'')+'">'+(c.is_active?'Aktif':'Nonaktif')+'</span></div><div class="meta">'
        +(c.percent_off?c.percent_off+'%':'')+(c.percent_off&&c.amount_off?' + ':'')+(c.amount_off?rp(c.amount_off):'')+' · dipakai '+c.used+(c.max_uses?'/'+c.max_uses:'')+' · '+(c.slug?esc(c.slug):'semua produk')+(c.expires_at?' · sampai '+wib(c.expires_at).replace(/ \d\d.\d\d WIB/,''):'')+'</div>'
        +'<div class="row"><button class="btn ghost sm" type="button" data-a="ctog" data-code="'+esc(c.code)+'">'+(c.is_active?'Nonaktifkan':'Aktifkan')+'</button><button class="btn ghost sm" type="button" data-a="cdel" data-code="'+esc(c.code)+'">Hapus</button></div></div>'}).join(""):'<p class="meta">Belum ada kupon.</p>')}

  function drawPay(){
    var v=function(k){return esc(pay[k]||"")};
    return '<form class="card tj-prod" id="tjPay"><h3>Rekening &amp; cara bayar</h3><p class="meta">Ditampilkan ke pembeli di halaman pesanan. Kosongkan bila belum dipakai.</p>'
      +'<div class="tj-two"><label class="f"><span>Nama bank / e-wallet</span><input name="bank_name" maxlength="40" value="'+v("bank_name")+'" placeholder="BCA"></label><label class="f"><span>Nomor rekening</span><input name="account_no" maxlength="40" inputmode="numeric" value="'+v("account_no")+'"></label></div>'
      +'<div class="tj-two"><label class="f"><span>Atas nama</span><input name="account_name" maxlength="80" value="'+v("account_name")+'"></label><label class="f"><span>WhatsApp konfirmasi (628…)</span><input name="whatsapp" maxlength="20" inputmode="numeric" value="'+v("whatsapp")+'"></label></div>'
      +'<label class="f"><span>Petunjuk pembayaran</span><textarea name="instructions" rows="3" maxlength="600">'+v("instructions")+'</textarea></label>'
      +'<label class="f"><span>Gambar QRIS (JPG/PNG/WebP, maks 2 MB)'+(pay.qris_path?' — sudah ada, pilih lagi untuk mengganti':'')+'</span><input name="qris" type="file" accept="image/png,image/jpeg,image/webp"></label>'
      +'<div class="row"><button class="btn pri sm" type="submit">Simpan</button>'+(pay.qris_path?'<button class="btn ghost sm" type="button" data-a="qdel">Hapus QRIS</button>':'')+'</div></form>'}

  /* ---------- aksi ---------- */
  function byId(id){return orders.filter(function(o){return o.id===id})[0]}
  box.addEventListener("click",function(ev){
    var t=ev.target.closest("[data-tab],[data-f],[data-a]");if(!t)return;
    if(t.dataset.tab){tab=t.dataset.tab;draw();return}
    if(t.dataset.f){filt=t.dataset.f;draw();return}
    var a=t.dataset.a,o=byId(t.dataset.id);
    if(a==="pexp"||a==="pcol"){[].forEach.call(box.querySelectorAll(".tj-card"),function(d){d.open=a==="pexp"});return}
    if(a==="pvup"||a==="pvdn"||a==="pvdel"){
      var it=t.closest(".tj-pvi");if(!it)return;
      if(a==="pvdel")it.remove();
      else if(a==="pvup"&&it.previousElementSibling)it.parentNode.insertBefore(it,it.previousElementSibling);
      else if(a==="pvdn"&&it.nextElementSibling)it.parentNode.insertBefore(it.nextElementSibling,it);
      var dt=it.closest("form").querySelector(".tj-dot");if(dt)dt.hidden=false;say("Urutan atau daftar pratinjau berubah. Tekan Simpan untuk menerapkan.");return}
    if(a==="proof"&&o)return run(function(){return sb.storage.from("tpl-proofs").createSignedUrl(o.proof_path,300).then(need).then(function(d){window.open(d.signedUrl,"_blank","noopener")})});
    if(a==="ok"&&o)return admAsk({title:"Konfirmasi "+o.order_no+"?",text:rp(o.total_idr)+" dari "+o.buyer_name+". Lisensi dibuat dan pembeli bisa langsung mengunduh.",ok:"Konfirmasi lunas"}).then(function(ok){if(ok===null)return;
      run(function(){return sb.rpc("tpl_admin_confirm",{p_order:o.id}).then(need).then(function(k){return loadAll().then(function(){say("Lunas. Lisensi: "+k)})})})});
    if(a==="no"&&o)return admAsk({title:"Tolak "+o.order_no+"?",text:"Pesanan dibatalkan dan pembeli melihat catatan Anda.",input:true,ph:"Alasan (mis. nominal tidak sesuai)…",presets:["Nominal transfer tidak sesuai","Bukti bayar tidak terbaca","Pembayaran tidak ditemukan"],ok:"Tolak"}).then(function(n){if(n===null)return;
      run(function(){return sb.rpc("tpl_admin_reject",{p_order:o.id,p_note:n===true?"":n}).then(need).then(loadAll)})});
    if(a==="refund"&&o)return admAsk({title:"Kembalikan dana "+o.order_no+"?",text:"Lisensi dicabut dan pembeli tidak bisa mengunduh lagi. Transfer dana dilakukan manual di luar panel.",input:true,ph:"Alasan refund…",ok:"Kembalikan"}).then(function(n){if(n===null)return;
      run(function(){return sb.rpc("tpl_admin_refund",{p_order:o.id,p_note:n===true?"":n}).then(need).then(loadAll)})});
    if(a==="lic"&&o)return run(function(){return sb.from("tpl_licenses").select("license_key,status").eq("order_id",o.id).maybeSingle().then(need).then(function(l){say(l?"Lisensi "+o.order_no+": "+l.license_key+" ("+l.status+")":"Lisensi tidak ditemukan.",!l)})});
    if(a==="ctog"||a==="cdel"){var c=coupons.filter(function(x){return x.code===t.dataset.code})[0];if(!c)return;
      return run(function(){var qy=sb.from("tpl_coupons");return(a==="cdel"?qy.delete():qy.update({is_active:!c.is_active})).eq("code",c.code).then(need).then(loadAll)})}
    if(a==="dreset"){var lid=t.dataset.id;return admAsk({title:"Reset domain lisensi ini?",text:"Blog berikutnya yang memakai kunci ini akan menjadi domain barunya.",ok:"Reset domain"}).then(function(ok){if(ok===null)return;
      run(function(){return sb.rpc("tpl_admin_reset_domain",{p_license:lid}).then(need).then(loadAll).then(function(){say("Domain direset.")})})})}
    if(a==="qdel")return run(function(){return sb.from("tpl_pay_settings").update({value:""}).eq("key","qris_path").then(need).then(function(){return sb.storage.from("templates").remove([pay.qris_path]).then(need)}).then(loadAll)});
    if(a==="upl")return upload(t.dataset.slug);
  });
  box.addEventListener("input",function(ev){if(ev.target.id==="tjQ"){q=ev.target.value.trim().toLowerCase();var s=ev.target.selectionStart;draw();var n=$("tjQ");if(n){n.focus();try{n.setSelectionRange(s,s)}catch(e){}}}});

  /* ingat kartu yang terbuka, tandai perubahan belum disimpan, hitung karakter */
  box.addEventListener("toggle",function(ev){var d=ev.target;if(d&&d.dataset&&d.dataset.k)openP[d.dataset.k]=d.open},true);
  function dirty(ev){var f=ev.target.closest&&ev.target.closest("form.tj-prod");if(!f||f.id==="tjNewP")return;var d=f.querySelector(".tj-dot");if(d)d.hidden=false;
    var c=ev.target.parentNode&&ev.target.parentNode.querySelector&&ev.target.parentNode.querySelector(".tj-cnt");if(c&&ev.target.maxLength>0)c.textContent=ev.target.value.length+"/"+c.dataset.max}
  box.addEventListener("input",dirty);box.addEventListener("change",dirty);
  box.addEventListener("submit",function(ev){
    var f=ev.target;ev.preventDefault();
    if(f.id==="tjNewP"||f.classList.contains("tj-prod")&&f.dataset.slug){
      var isNew=f.id==="tjNewP",d=new FormData(f),price=parseInt(d.get("price"),10)||0;
      var row={name:String(d.get("name")).trim(),tagline:String(d.get("tagline")||"").trim(),price_idr:price,bucket:price>0?"templates-paid":"templates"};
      if(isNew){row.slug=String(d.get("slug")).trim()}
      else{row.is_active=!!f.querySelector("[name=active]").checked;var cp=parseInt(d.get("compare"),10);row.compare_price_idr=cp>0?cp:null}
      if(!isNew){var old=products.filter(function(p){return p.slug===f.dataset.slug})[0];
        if(old&&old.price_idr===0&&price>0)say("Harga jadi berbayar: unggah ulang berkas versi lewat tombol Unggah versi baru agar masuk bucket terjaga.");}
      var img=isNew?null:d.get("image"),pvList=[],pvFiles=[];
      if(!isNew){
        [].forEach.call(f.querySelectorAll(".tj-pvi"),function(it){pvList.push({url:it.dataset.url,caption:it.querySelector("[name=pvcap]").value.trim().slice(0,80)})});
        pvFiles=d.getAll("pvfiles").filter(function(x){return x&&x.size});
        if(pvList.length+pvFiles.length>8)return say("Pratinjau maksimal 8 gambar.",true);
        for(var k=0;k<pvFiles.length;k++)if(pvFiles[k].size>2097152||!/^image\/(png|jpeg|webp)$/.test(pvFiles[k].type))return say("Gambar pratinjau harus JPG/PNG/WebP, maks 2 MB.",true)}
      if(!isNew){row.description=String(d.get("description")||"").trim();row.features=String(d.get("features")||"").trim();row.demo_url=String(d.get("demo")||"").trim();
        if(row.demo_url&&!/^https:\/\//.test(row.demo_url))return say("Tautan demo harus diawali https://",true);
        if(img&&img.size&&(img.size>2097152||!/^image\/(png|jpeg|webp)$/.test(img.type)))return say("Gambar harus JPG/PNG/WebP, maks 2 MB.",true)}
      if(isNew)row.is_active=false;
      return run(function(){
        var up=img&&img.size?sb.storage.from("tpl-images").upload(f.dataset.slug+"/"+Date.now()+"."+img.type.split("/")[1],img,{contentType:img.type}).then(need).then(function(x){row.image_url=sb.storage.from("tpl-images").getPublicUrl(x.path).data.publicUrl}):Promise.resolve();
        var upv=Promise.resolve();
        pvFiles.forEach(function(file,n){upv=upv.then(function(){
          return sb.storage.from("tpl-images").upload(f.dataset.slug+"/pv-"+Date.now()+"-"+n+"."+file.type.split("/")[1],file,{contentType:file.type}).then(need).then(function(x){
            pvList.push({url:sb.storage.from("tpl-images").getPublicUrl(x.path).data.publicUrl,caption:""})})})});
        return up.then(function(){return upv}).then(function(){if(!isNew)row.previews=pvList.map(function(x,i){return{url:x.url,caption:x.caption,sort:i+1}});var qy=sb.from("tpl_products");return(isNew?qy.insert(row):qy.update(row).eq("slug",f.dataset.slug)).select()}).then(need).then(function(r){if(!r.length)throw new Error("forbidden");return loadAll()}).then(function(){say(isNew?"Produk ditambahkan (nonaktif). Lengkapi, unggah berkas, lalu centang Tampil.":"Disimpan.")})});
    }
    if(f.id==="tjNewC"){var c=new FormData(f),pct=parseInt(c.get("pct"),10)||null,amt=parseInt(c.get("amt"),10)||null;
      if(!pct&&!amt)return say("Isi persen atau nominal potongan.",true);
      var cr={code:String(c.get("code")).trim().toUpperCase(),percent_off:pct,amount_off:amt,slug:c.get("slug")||null,max_uses:parseInt(c.get("max"),10)||null,expires_at:c.get("exp")?c.get("exp")+"T23:59:59+07:00":null};
      return run(function(){return sb.from("tpl_coupons").insert(cr).then(need).then(loadAll).then(function(){say("Kupon dibuat.")})})}
    if(f.id==="tjPay"){var p=new FormData(f),file=p.get("qris");
      if(file&&file.size){if(file.size>2097152)return say("QRIS lebih dari 2 MB.",true);if(!/^image\/(png|jpeg|webp)$/.test(file.type))return say("QRIS harus JPG/PNG/WebP.",true)}
      return run(function(){
        var rows=["bank_name","account_no","account_name","whatsapp","instructions"].map(function(k){return{key:k,value:String(p.get(k)||"").trim()}});
        var up=(file&&file.size)?sb.storage.from("templates").upload("qris/qris-"+Date.now()+".png",file,{contentType:file.type}).then(need).then(function(d){rows.push({key:"qris_path",value:d.path})}):Promise.resolve();
        return up.then(function(){return sb.from("tpl_pay_settings").upsert(rows).then(need)}).then(loadAll).then(function(){say("Pengaturan pembayaran disimpan.")})});}
  });

  /* unggah versi baru produk (bucket mengikuti harga produk) */
  var dlg=null;
  function upload(slug){
    var p=products.filter(function(x){return x.slug===slug})[0];if(!p)return;
    if(!dlg){dlg=document.createElement("dialog");dlg.className="adm-dlg tj-dlg";document.body.appendChild(dlg)}
    dlg.innerHTML='<form id="tjUp"><h3>Unggah versi — '+esc(p.name)+'</h3><p class="meta">Disimpan di bucket <code>'+p.bucket+'</code>'+(p.price_idr>0?' (hanya pemilik lisensi).':' (gratis).')+'</p>'
      +'<label class="f"><span>Nomor versi</span><input name="ver" placeholder="1.0" maxlength="20" required></label><label class="f"><span>Changelog (satu per baris)</span><textarea name="log" rows="4" maxlength="4000" required></textarea></label>'
      +'<label class="f"><span>Berkas (.xml, maks '+(p.bucket==="templates-paid"?"20":"5")+' MB)</span><input name="file" type="file" accept=".xml,application/xml,text/xml" required></label>'
      +'<label class="tp-check"><input name="latest" type="checkbox" checked> Jadikan versi terbaru</label>'+(p.is_active?'':'<label class="tp-check"><input name="show" type="checkbox" checked> Langsung tampilkan &amp; bisa dibeli</label>')+'<p class="meta" id="tjUpMsg"></p><div class="row"><button class="btn ghost" type="button" id="tjUpX">Batal</button><button class="btn pri" type="submit">Terbitkan</button></div></form>';
    dlg.showModal();
    $("tjUpX").onclick=function(){dlg.close()};
    $("tjUp").onsubmit=function(e){e.preventDefault();var d=new FormData(e.target),ver=String(d.get("ver")).trim().toLowerCase().replace(/^v/,""),f=d.get("file"),m=$("tjUpMsg");
      if(!/^\d+(\.\d+){0,3}(-[a-z0-9.]+)?$/.test(ver)){m.textContent="Format versi: 1.0 atau 10.3";return}
      if(!/\.xml$/i.test(f.name)||!f.size||f.size>(p.bucket==="templates-paid"?20971520:5242880)){m.textContent="Berkas harus .xml dan tidak melebihi batas.";return}
      var path=slug+"/v"+ver+".xml",today=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jakarta"}).format(new Date());
      m.textContent="Mengunggah…";
      sb.storage.from(p.bucket).upload(path,f,{upsert:true,contentType:"application/xml"}).then(need).then(function(){
        return sb.from("tpl_versions").upsert({slug:slug,version:ver,release_date:today,changelog:String(d.get("log")).trim(),file_path:path,is_latest:!!d.get("latest")},{onConflict:"slug,version"}).then(need)})
      .then(function(){if(p.is_active||!d.get("show")||!d.get("latest"))return;return sb.from("tpl_products").update({is_active:true}).eq("slug",slug).select().then(need).then(function(r){if(!r.length)throw new Error("forbidden")})})
      .then(function(){dlg.close();return loadAll()}).then(function(){say("v"+ver+" untuk "+p.name+" diterbitkan.")}).catch(function(er){m.textContent=why(er)})}
  }

  /* ---------- kerangka ---------- */
  $("tjTabs").innerHTML='<button type="button" data-tab="order" class="on">Pesanan <small id="tjNCheck">0</small></button><button type="button" data-tab="prod">Produk &amp; harga</button><button type="button" data-tab="xml">Kelola XML</button><button type="button" data-tab="lis">Lisensi</button><button type="button" data-tab="kupon">Kupon</button><button type="button" data-tab="bayar">Pembayaran</button>';
  $("tjTabs").addEventListener("click",function(ev){var b=ev.target.closest("[data-tab]");if(b){tab=b.dataset.tab;draw()}});
  $("tjRefresh").addEventListener("click",function(){run(function(){return sb.rpc("tpl_admin_sweep").then(function(){return loadAll()})})});
  new MutationObserver(function(){if(!box.hidden&&window.IB_ADMIN&&IB_ADMIN.owner)loadAll()}).observe(box,{attributes:true,attributeFilter:["hidden"]});
  /* titik merah di menu: berapa bukti bayar yang menunggu */
  if(window.IB_ADMIN_P)IB_ADMIN_P.then(function(x){if(x&&x.a&&x.a.owner){
    sb.from("tpl_orders").select("id",{count:"exact",head:true}).eq("status","pending").not("proof_path","is",null).then(function(r){var d=$("sTplJ");if(d&&!r.error&&r.count){d.hidden=false;d.textContent=r.count}})}});
})();
