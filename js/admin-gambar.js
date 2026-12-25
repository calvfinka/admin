/* Sisipkan foto ke isi tulisan (panel admin). Foto diperkecil di browser (maks lebar 1600px, WebP 80); file asli tidak diunggah.
   Pakai: GWM_Gambar.pasang({client: supabaseClient, textarea: elemenIsi, isHtml: function(){return true|false}}) */
(function(){
  var BUCKET="blog-images", MAKS=1600, MUTU=0.8;
  /* sebagian HP memberi jenis kosong untuk .webp, jadi nama file ikut diperiksa */
  function gambar(f){return /^image\//.test(f.type)||/\.(webp|jpe?g|png|gif|avif)$/i.test(f.name||"")}
  function ukuran(w,h){ if(w<=MAKS) return [w,h]; return [MAKS, Math.max(1,Math.round(h*MAKS/w))]; }
  function esc(t){return String(t).replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;").replace(/>/g,"&gt;")}
  function kode(url,alt,cap,w,h,isHtml){
    alt=alt.replace(/\s+/g," ").trim(); cap=(cap||"").replace(/\s+/g," ").trim();
    if(!isHtml) return "![" + alt.replace(/[\[\]]/g,"") + "](" + url + ")" + (cap?" "+cap:"");
    return '<figure><img src="'+url+'" alt="'+esc(alt)+'" width="'+w+'" height="'+h+'" loading="lazy" decoding="async">'+(cap?"<figcaption>"+esc(cap)+"</figcaption>":"")+"</figure>";
  }
  async function kompres(file){
    if(!gambar(file)) throw new Error("Pilih file gambar.");
    var bmp=await createImageBitmap(file,{imageOrientation:"from-image"}), s=ukuran(bmp.width,bmp.height);
    var c=document.createElement("canvas"); c.width=s[0]; c.height=s[1];
    var g=c.getContext("2d"); g.imageSmoothingQuality="high"; g.drawImage(bmp,0,0,s[0],s[1]); bmp.close();
    var blob=await new Promise(function(r){c.toBlob(r,"image/webp",MUTU)});
    if(!blob||blob.type!=="image/webp") throw new Error("Browser ini tidak bisa membuat WebP. Pakai Chrome.");
    return {blob:blob,w:s[0],h:s[1]};
  }
  async function unggah(client,file){
    var k=await kompres(file), d=new Date();
    var path=d.getFullYear()+"/"+("0"+(d.getMonth()+1)).slice(-2)+"/"+d.getTime().toString(36)+Math.random().toString(36).slice(2,6)+"-"+k.w+"x"+k.h+".webp";
    /* nama selalu baru, jadi aman di-cache 1 tahun oleh CDN dan browser */
    var r=await client.storage.from(BUCKET).upload(path,k.blob,{contentType:"image/webp",cacheControl:"31536000",upsert:false});
    if(r.error) throw r.error;
    return {url:client.storage.from(BUCKET).getPublicUrl(path).data.publicUrl,w:k.w,h:k.h,size:k.blob.size};
  }
  /* foto sampul: dipotong tengah jadi 1200x630 JPEG (paling aman untuk preview WhatsApp, X, Facebook) */
  async function unggahSampul(client,file){
    if(!gambar(file)) throw new Error("Pilih file gambar.");
    var bmp=await createImageBitmap(file,{imageOrientation:"from-image"}), W=1200, H=630, s=Math.max(W/bmp.width,H/bmp.height), lebar=bmp.width;
    var c=document.createElement("canvas"); c.width=W; c.height=H;
    var g=c.getContext("2d"); g.fillStyle="#fff"; g.fillRect(0,0,W,H); g.imageSmoothingQuality="high";
    g.drawImage(bmp,(W-bmp.width*s)/2,(H-bmp.height*s)/2,bmp.width*s,bmp.height*s); bmp.close();
    var blob=await new Promise(function(r){c.toBlob(r,"image/jpeg",0.82)});
    if(!blob) throw new Error("Gagal memproses foto.");
    var path="sampul/"+Date.now().toString(36)+Math.random().toString(36).slice(2,6)+"-1200x630.jpg";
    var r=await client.storage.from(BUCKET).upload(path,blob,{contentType:"image/jpeg",cacheControl:"31536000",upsert:false});
    if(r.error) throw r.error;
    return {url:client.storage.from(BUCKET).getPublicUrl(path).data.publicUrl,size:blob.size,kecil:lebar<1200};
  }
  function sisip(ta,teks){
    var a=ta.selectionStart,b=ta.selectionEnd,v=ta.value,depan=v.slice(0,a)+"\n\n"+teks+"\n\n";
    ta.value=depan+v.slice(b);
    ta.setSelectionRange(depan.length,depan.length); /* foto berikutnya masuk di bawahnya */
    ta.dispatchEvent(new Event("input",{bubbles:true}));
  }
  /* satu ketukan: pilih foto (boleh beberapa), langsung diunggah dan masuk. Bisa juga tempel atau seret ke kotak isi. */
  function pasang(o){
    var ta=o.textarea, box=document.createElement("div"), antre=Promise.resolve();
    box.className="bg-foto";
    box.innerHTML='<label class="bg-pilih">+ Tambah foto ke tulisan<input type="file" accept="image/*,.webp" multiple></label><input type="text" placeholder="Keterangan foto (opsional)" maxlength="150" aria-label="Keterangan foto"><span class="meta" role="status">Foto masuk di posisi kursor.</span>';
    var at=ta.closest("label")||ta; at.parentNode.insertBefore(box,at);
    var f=box.querySelector("input[type=file]"), ket=box.querySelector("input[type=text]"), st=box.querySelector("span");
    function proses(files){
      var daftar=[].filter.call(files||[],function(x){return gambar(x)});
      if(!daftar.length) return;
      var cap=ket.value.trim(), awal=o.kunci&&o.kunci(); ket.value="";
      antre=antre.then(async function(){
        var masuk=0, gagal="";
        for(var n=0;n<daftar.length;n++){
          st.textContent="Mengunggah foto "+(n+1)+" dari "+daftar.length+"…";
          try{
            var u=await unggah(o.client,daftar[n]);
            if(o.kunci&&o.kunci()!==awal){st.textContent="Tulisan sudah ganti, foto tidak disisipkan.";return}
            var alt=cap||(o.alt&&o.alt())||"Foto artikel";
            sisip(ta,kode(u.url,alt,cap,u.w,u.h,!!(o.isHtml&&o.isHtml()))); masuk++;
            if(o.sesudah) o.sesudah(daftar[n]);
          }catch(e){gagal=(e&&e.message)||String(e)}
        }
        st.textContent=masuk+" foto masuk."+(gagal?" Ada yang gagal: "+gagal:"");
      });
    }
    f.onchange=function(){proses(f.files);f.value=""};
    function terima(e,dt){ if(dt&&dt.files&&dt.files.length){e.preventDefault();proses(dt.files)} }
    ta.addEventListener("paste",function(e){terima(e,e.clipboardData)});
    ta.addEventListener("dragover",function(e){if(e.dataTransfer&&[].indexOf.call(e.dataTransfer.types,"Files")>-1)e.preventDefault()});
    ta.addEventListener("drop",function(e){terima(e,e.dataTransfer)});
  }
  window.GWM_Gambar={pasang:pasang,unggah:unggah,unggahSampul:unggahSampul,kompres:kompres,kode:kode};
})();
