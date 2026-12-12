/* Panel Admin > Artis: ACC antrean edit teks, foto, dan laporan (supabase/schema_artis.sql).
   Hanya Pemilik. Semua keputusan lewat RPC artist_review_edit / artist_review_photo / artist_resolve_report;
   di database RPC itu menulis artist_history DULU, baru mengubah data artis. */
(function(){
  var box=document.getElementById("v_artis");
  if(!box||!window.sb)return;
  var $=function(i){return document.getElementById(i)},esc=window.esc;
  var SITE="https://artis.gowithdme.com/id/",QB="artist-photos-queue",PB="artist-photos";
  var S={tab:"edit",busy:false,plan:null,edits:[],photos:[],reps:[],hist:[],names:{},urls:{}};
  var FIELD={nama_panggung:"Nama panggung",nama_asli:"Nama asli",genre:"Genre",kota_asal:"Kota asal",tahun_aktif_mulai:"Tahun aktif (mulai)",
    tahun_aktif_selesai:"Tahun aktif (selesai)",bio_singkat:"Bio singkat",label:"Label",links:"Link resmi",members:"Anggota",alias:"Nama lain",songs:"Lagu terpopuler"};
  var LISTS=["links","members","alias","songs"];
  var JENIS={data_salah:"Data salah",foto_salah:"Foto salah",spam:"Spam"};
  var ERR={sudah_berubah:"Bagian ini sudah diubah lagi setelahnya.",tidak_bisa_dikembalikan:"Perubahan ini tidak bisa dikembalikan.",riwayat_tidak_ditemukan:"Riwayat tidak ditemukan.",sudah_diproses:"Sudah diproses. Muat ulang daftar.",edit_not_found:"Pengajuan tidak ditemukan.",foto_tidak_ditemukan:"Foto tidak ditemukan.",
    laporan_tidak_ditemukan:"Laporan tidak ditemukan.",artist_not_found:"Artis tidak ditemukan.",file_not_found:"File foto tidak ditemukan di penyimpanan.",
    path_sudah_dipakai:"Nama file tujuan sudah dipakai.",path_tidak_valid:"Nama file tujuan tidak valid.","Hanya admin.":"Ditolak. Hanya Pemilik yang boleh memproses antrean."};
  function say(t,bad){var e=$("arMsg");e.textContent=t||"";e.style.color=bad?"var(--err)":"";if(t&&e.scrollIntoView&&e.getBoundingClientRect().top<0)e.scrollIntoView({block:"nearest"})}
  function need(r){if(r.error)throw r.error;return r.data}
  function why(e){var m=e&&e.message||String(e);
    if(/artist_edits|artist_photo_queue|artist_reports|artist_review|artist_resolve|artist_restore|schema cache/i.test(m)&&/exist|find|cache/i.test(m))return"Jalankan schema_artis.sql dan patch_artis_riwayat.sql di SQL Editor dulu.";
    if(ERR[m])return ERR[m];if(/permission denied|42501/i.test(m))return"Ditolak. Hanya Pemilik yang boleh memproses antrean.";return m}
  function dt(ts){try{return new Date(ts).toLocaleString("id-ID",{timeZone:"Asia/Jakarta",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}catch(e){return""}}
  function who(id){return id?(S.names[id]||("pengguna "+String(id).slice(0,8))):"tanpa akun"}
  function art(r){var a=r.artists||{};return{slug:a.slug||"",nama:a.nama_panggung||"(artis dihapus)"}}
  function link(slug,nama){return slug?'<a href="'+esc(SITE+slug)+'" target="_blank" rel="noopener noreferrer">'+esc(nama)+"</a>":esc(nama)}
  function fmt(f,v){
    if(v==null||v==="")return"(kosong)";
    if(LISTS.indexOf(f)<0)return esc(v);
    var a;try{a=JSON.parse(v)}catch(e){return esc(v)}
    if(!Array.isArray(a)||!a.length)return"(kosong)";
    return a.map(function(x,i){x=x||{};var s;
      if(f==="links")s=(x.platform||"?")+": "+(x.url||"")+(x.is_primary?" (utama)":"");
      else if(f==="members")s=(x.nama||"?")+(x.peran?" — "+x.peran:"")+" ("+(x.tahun_masuk||"?")+"–"+(x.tahun_keluar||"kini")+", "+(x.status||"aktif")+")";
      else if(f==="alias")s=(x.nama_lain||"?")+(x.keterangan?" ("+x.keterangan+")":"");
      else s=(i+1)+". "+(x.judul||"?");
      return esc(s)}).join("\n");
  }
  function rpc(n,a){return sb.rpc(n,a).then(need)}
  function ask(o){return window.admAsk(o)}
  var PRESET=["Bukti kurang jelas","Tidak sesuai sumber resmi","Spam / tidak relevan","Duplikat dengan yang sudah ada"];

  function names(){
    var ids={};
    S.edits.forEach(function(r){if(r.dibuat_oleh)ids[r.dibuat_oleh]=1});S.photos.forEach(function(r){if(r.uploaded_by)ids[r.uploaded_by]=1});
    S.reps.forEach(function(r){if(r.dilaporkan_oleh)ids[r.dilaporkan_oleh]=1});
    var list=Object.keys(ids);if(!list.length)return Promise.resolve();
    return sb.from("profiles").select("id,nickname").in("id",list).then(function(r){(r.data||[]).forEach(function(p){if(p.nickname)S.names[p.id]=p.nickname})},function(){});
  }
  function sign(){
    S.urls={};var paths=S.photos.map(function(p){return p.storage_path_private});
    if(!paths.length)return Promise.resolve();
    return sb.storage.from(QB).createSignedUrls(paths,900).then(function(r){(r.data||[]).forEach(function(x){if(x&&x.signedUrl)S.urls[x.path]=x.signedUrl})},function(){});
  }
  function load(keep){
    if(!$("artList").children.length)$("artList").innerHTML='<p class="meta">Memuat…</p>';if(!keep)say("");
    var sel="*,artists(slug,nama_panggung)";
    return Promise.all([
      sb.from("artist_edits").select(sel).eq("status","pending").order("created_at",{ascending:true}).limit(100),
      sb.from("artist_photo_queue").select(sel).eq("status","pending").order("created_at",{ascending:true}).limit(50),
      sb.from("artist_reports").select(sel).eq("status","open").order("created_at",{ascending:true}).limit(100),
      sb.from("artist_history").select(sel).order("created_at",{ascending:false}).limit(50)
    ]).then(function(r){S.edits=need(r[0]);S.photos=need(r[1]);S.reps=need(r[2]);S.hist=need(r[3]);return names()}).then(sign).then(draw)
      .catch(function(e){$("artList").innerHTML='<p class="meta">'+esc(why(e))+"</p>"});
  }
  function counts(){
    $("arNE").textContent=S.edits.length;$("arNF").textContent=S.photos.length;$("arNL").textContent=S.reps.length;
    paint(S.edits.length,S.photos.length,S.reps.length);
  }
  /* Penanda antrean di Beranda (kartu "Usulan artis menunggu") dan titik di menu Artis. */
  function paint(e,f,l){
    var n=e+f+l,d=$("sdArtis");if(d){d.textContent=n;d.hidden=!n}
    var c=$("artCta");if(c){c.hidden=!n;$("nArt").textContent=n;
      $("artDet").textContent=[e&&e+" edit teks",f&&f+" foto",l&&l+" laporan"].filter(Boolean).join(", ")}
    window.ADM_ARTIS_N=n;
  }
  /* Hitung ringan (tanpa memuat isi) supaya Beranda langsung menunjukkan antrean tanpa membuka menu Artis. Hanya Pemilik. */
  function peek(){
    if(S.busy||(!box.hidden))return;
    var q=function(t,st){return sb.from(t).select("id",{count:"exact",head:true}).eq("status",st)};
    return Promise.all([q("artist_edits","pending"),q("artist_photo_queue","pending"),q("artist_reports","open")]).then(function(r){
      if(r.some(function(x){return x.error}))return;
      paint(r[0].count||0,r[1].count||0,r[2].count||0);
    },function(){});
  }
  function draw(){
    counts();
    [].forEach.call(document.querySelectorAll("#arTabs button"),function(b){b.classList.toggle("on",b.dataset.tab===S.tab)});
    var h="",tam=S.tab==="tambah";
    if($("arAdd"))$("arAdd").hidden=!tam;$("artList").hidden=tam;if(tam)return;
    if(S.tab==="edit")h=editList();
    else if(S.tab==="foto")h=S.photos.map(photoCard).join("")||'<p class="meta">Tidak ada foto yang menunggu.</p>';
    else if(S.tab==="lap")h=S.reps.map(repCard).join("")||'<p class="meta">Tidak ada laporan terbuka.</p>';
    else h=S.hist.map(histCard).join("")||'<p class="meta">Belum ada riwayat.</p>';
    $("artList").innerHTML=h;
  }
  function meta(parts){return'<div class="meta">'+parts.filter(Boolean).map(esc).join(" · ")+"</div>"}
  function bukti(u){return u&&/^https?:\/\//i.test(u)?'<p class="meta">Bukti: <a href="'+esc(u)+'" target="_blank" rel="noopener noreferrer nofollow">'+esc(u)+"</a></p>":""}
  function goneOf(r){var D=window.GWM_ArtisDiff;return D?D.gone(r.field,r.nilai_lama,r.nilai_baru):[]}
  var B=window.GWM_ArtisBatch;
  function planNow(){S.plan=B?B.plan(S.edits,goneOf2):null;return S.plan}
  function goneOf2(f,o,n){var D=window.GWM_ArtisDiff;return D?D.gone(f,o,n):[]}
  function editList(){
    if(!S.edits.length)return'<p class="meta">Tidak ada edit yang menunggu.</p>';
    var P=planNow();if(!P)return S.edits.map(function(r){return editCard(r)}).join("");
    var top="";
    if(P.safe.length>=2&&P.groups.length>=2)top='<div class="ar-all"><div><b>'+P.safe.length+' perubahan aman dari '+P.groups.filter(function(g){return g.safe.length}).length+' artis</b>'+(P.heldN?'<span class="meta">'+P.heldN+' lainnya perlu dicek satu per satu</span>':"")+'</div><button class="btn pri sm" data-a="eall" type="button">Setujui semua yang aman</button></div>';
    return top+P.groups.map(function(g,i){
      var head='<div class="ar-gh"><h3>'+link(g.slug,g.nama)+' <span class="badge">'+g.items.length+' edit</span></h3>'+
        (g.safe.length>=2?'<button class="btn pri sm" data-a="egrp" data-g="'+i+'" type="button">Setujui semua ('+g.safe.length+')</button>':"")+"</div>"+
        (g.safe.length>=2&&g.held.length?'<p class="meta">'+g.held.length+" edit ditahan, cek manual di bawah.</p>":"");
      return g.items.length>1?'<section class="ar-grp">'+head+g.items.map(function(r){return editCard(r,true)}).join("")+"</section>":editCard(g.items[0]);
    }).join("");
  }
  function delta(r){
    var d=B&&LISTS.indexOf(r.field)>=0?B.delta(r.field,r.nilai_lama,r.nilai_baru):null;if(!d)return null;
    var h=d.add.map(function(x){return'<p class="ar-add">+ '+esc(x)+"</p>"}).concat(d.del.map(function(x){return'<p class="ar-del">− '+esc(x)+"</p>"})).join("")||'<p class="meta">Isi sama, hanya urutan yang berubah.</p>';
    return'<div class="ar-delta">'+h+'<details><summary>Lihat daftar lengkap</summary>'+boxes(r)+"</details></div>"}
  function boxes(r){return'<div class="ar-diff"><div class="ar-box"><small>Sekarang (saat diajukan)</small>'+fmt(r.field,r.nilai_lama)+'</div><div class="ar-box ar-new"><small>Usulan</small>'+fmt(r.field,r.nilai_baru)+"</div></div>"}
  function editCard(r,inGrp){var a=art(r),g=goneOf(r),w=S.plan&&S.plan.hold[r.id];
    return'<div class="ar-item"><h3>'+(inGrp?"":link(a.slug,a.nama)+" ")+'<span class="badge">'+esc(FIELD[r.field]||r.field)+"</span>"+(w&&inGrp?' <span class="badge warn">cek manual: '+esc(w)+"</span>":"")+"</h3>"+meta(["oleh "+who(r.dibuat_oleh),dt(r.created_at)])+
      (delta(r)||boxes(r))+
      (g.length?'<p class="meta" style="color:var(--err)"><b>Awas, usulan ini MENGHAPUS:</b> '+g.map(esc).join("; ")+". Persetujuan menggantikan seluruh daftar; pengaju mungkin hanya ingin menambah.</p>":"")+
      (r.alasan?'<p class="meta"'+(/^\[Otomatis\]/.test(r.alasan)?' style="color:var(--err)"':"")+'>Alasan: '+esc(r.alasan)+"</p>":"")+bukti(r.bukti_link)+
      '<div class="row"><button class="btn pri sm" data-a="eok" data-id="'+esc(r.id)+'" type="button">Setujui</button><button class="btn ghost sm" data-a="eno" data-id="'+esc(r.id)+'" type="button">Tolak</button></div></div>'}
  function photoCard(r){var a=art(r),u=S.urls[r.storage_path_private];
    return'<div class="ar-item"><h3>'+link(a.slug,a.nama)+' <span class="badge">Foto</span></h3>'+meta(["oleh "+who(r.uploaded_by),dt(r.created_at)])+
      (u?'<img class="ar-photo" src="'+esc(u)+'" alt="Foto usulan" loading="lazy">':'<p class="meta">Pratinjau tidak tersedia (file hilang atau tautan gagal dibuat).</p>')+
      (r.caption?'<p>'+esc(r.caption)+"</p>":"")+(r.sumber?'<p class="meta">Sumber/kredit: '+esc(r.sumber)+"</p>":'<p class="meta">Sumber/kredit tidak diisi.</p>')+
      '<div class="row"><button class="btn pri sm" data-a="pok" data-id="'+esc(r.id)+'" type="button">Setujui</button><button class="btn sm" data-a="pmain" data-id="'+esc(r.id)+'" type="button">Setujui + jadikan utama</button><button class="btn ghost sm" data-a="pno" data-id="'+esc(r.id)+'" type="button">Tolak</button></div></div>'}
  function repCard(r){var a=art(r);
    return'<div class="ar-item"><h3>'+link(a.slug,a.nama)+' <span class="badge warn">'+esc(JENIS[r.jenis]||r.jenis)+"</span></h3>"+meta(["oleh "+who(r.dilaporkan_oleh),dt(r.created_at)])+
      "<p>"+esc(r.keterangan)+'</p><p class="meta">Mengubah slug, verified, atau status artis dilakukan admin langsung di database; setiap perubahan tercatat otomatis di riwayat.</p>'+
      '<div class="row"><button class="btn pri sm" data-a="rok" data-id="'+esc(r.id)+'" type="button">Tandai selesai</button><button class="btn ghost sm" data-a="rno" data-id="'+esc(r.id)+'" type="button">Abaikan</button></div></div>'}

  function canRestore(r){return r.field==="foto"?!!r.nilai_baru:!!FIELD[r.field]}
  function histCard(r){var a=art(r),foto=r.field==="foto";
    var body=foto?'<p class="meta">'+(r.nilai_baru?"Foto ditambahkan":"Foto dicabut")+"</p>":'<div class="ar-diff"><div class="ar-box"><small>Sebelum</small>'+fmt(r.field,r.nilai_lama)+'</div><div class="ar-box ar-new"><small>Sesudah</small>'+fmt(r.field,r.nilai_baru)+"</div></div>";
    return'<div class="ar-item"><h3>'+link(a.slug,a.nama)+' <span class="badge">'+esc(foto?"Foto":FIELD[r.field]||r.field)+"</span></h3>"+meta([r.edited_by_nama?"oleh "+r.edited_by_nama:"",dt(r.created_at),r.alasan])+body+
      (canRestore(r)?'<div class="row"><button class="btn ghost sm" data-a="undo" data-id="'+esc(r.id)+'" type="button">'+(foto?"Cabut foto ini":"Kembalikan")+"</button></div>":"")+"</div>"}
  function restore(h,force){
    return sb.rpc("artist_restore",{p_history:h.id,p_force:!!force}).then(need).then(function(d){
      var del=d&&d.hapus?sb.storage.from(PB).remove([d.hapus]).then(function(){},function(){}):Promise.resolve();
      return del.then(function(){return done(h.field==="foto"?"Foto dicabut.":"Dikembalikan.")})});
  }
  function find(list,id){return list.filter(function(x){return x.id===id})[0]}
  function copyToPublic(from,to){
    var src=sb.storage.from(QB);
    return src.copy(from,to,{destinationBucket:PB}).then(function(r){
      if(!r.error||/already exists/i.test(r.error.message))return;
      return src.download(from).then(function(d){if(d.error)throw d.error;
        return sb.storage.from(PB).upload(to,d.data,{upsert:false,contentType:d.data.type||"image/jpeg"}).then(need)});
    });
  }
  function approvePhoto(q,main){
    var a=art(q),ext=(String(q.storage_path_private).split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"")||"jpg";
    if(!a.slug)throw new Error("artist_not_found");
    var dest=a.slug+"/"+q.id+"."+ext;
    return copyToPublic(q.storage_path_private,dest).then(function(){
      return rpc("artist_review_photo",{p_id:q.id,p_approve:true,p_catatan:null,p_public_path:dest,p_main:!!main}).catch(function(e){
        return sb.storage.from(PB).remove([dest]).then(function(){throw e},function(){throw e})});
    }).then(function(){return sb.storage.from(QB).remove([q.storage_path_private]).then(function(){},function(){})});
  }
  function done(msg,bad){return load(true).then(function(){say(msg,bad)})}
  /* Berurutan (bukan paralel) supaya riwayat tercatat rapi; berhenti di kegagalan pertama, sisanya tetap di antrean. */
  function approveMany(list){
    var n=0,stale=0,fail=null;
    return list.reduce(function(p,r,i){return p.then(function(){if(fail)return;say("Menyetujui "+(i+1)+" dari "+list.length+"…");
      return rpc("artist_review_edit",{p_id:r.id,p_approve:true,p_catatan:null}).then(function(d){n++;if(d&&d.stale)stale++},function(e){fail={r:r,e:e}})})},Promise.resolve()).then(function(){
      var m=n+" dari "+list.length+" perubahan disetujui."+(stale?" "+stale+" di antaranya: data artis sudah berubah sejak diajukan, riwayat mencatat nilai sebenarnya.":"");
      if(fail)m+=" Berhenti di "+art(fail.r).nama+" · "+(FIELD[fail.r.field]||fail.r.field)+": "+why(fail.e)+" Sisanya masih di antrean.";
      return done(m,!!fail)})}
  /* ---- Tambah foto langsung (Pemilik): unggah -> antrean -> setujui, semuanya sekali ketuk ---- */
  if($("arAdd"))(function(){
  var T={artis:null,files:[],urls:[],cari:0,timer:0,sibuk:false};
  var TIPE=["image/jpeg","image/png","image/webp"],MAKS=5,BATAS=5242880;
  function tsay(t,bad){var e=$("arAddSt");e.textContent=t||"";e.style.color=bad?"var(--err)":""}
  function uuid(){return window.crypto&&crypto.randomUUID?crypto.randomUUID():"x"+Date.now().toString(36)+Math.random().toString(36).slice(2,10)}
  function extOf(t){return t==="image/png"?"png":t==="image/webp"?"webp":"jpg"}
  /* Foto HP sering >5 MB: kecilkan otomatis (sisi terpanjang 2000 px, JPEG) supaya tidak ditolak. PNG/WebP kecil dibiarkan. */
  function kecilkan(f){
    if(f.size<=1500000&&f.type!=="image/jpeg")return Promise.resolve(f);
    if(f.size<=900000)return Promise.resolve(f);
    var mk=window.createImageBitmap?createImageBitmap(f,{imageOrientation:"from-image"}).catch(function(){return createImageBitmap(f)}):Promise.reject();
    return mk.then(function(bmp){
      var k=Math.min(1,2000/Math.max(bmp.width,bmp.height)),w=Math.round(bmp.width*k),h=Math.round(bmp.height*k),c=document.createElement("canvas");
      c.width=w;c.height=h;c.getContext("2d").drawImage(bmp,0,0,w,h);if(bmp.close)bmp.close();
      return new Promise(function(ok){c.toBlob(function(b){ok(b&&b.size&&b.size<f.size?new File([b],f.name.replace(/\.\w+$/,"")+".jpg",{type:"image/jpeg"}):f)},"image/jpeg",0.88)});
    },function(){return f});
  }
  function lepasT(){T.urls.forEach(function(u){URL.revokeObjectURL(u)});T.urls=[]}
  function gambarT(){
    lepasT();var pv=$("arAddPv");pv.textContent="";
    T.files.forEach(function(f,i){var li=document.createElement("li"),im=document.createElement("img"),x=document.createElement("button"),u=URL.createObjectURL(f);
      T.urls.push(u);im.src=u;im.alt="Pratinjau foto "+(i+1);x.type="button";x.textContent="×";x.className="ar-x";x.dataset.i=i;x.setAttribute("aria-label","Buang foto "+(i+1));
      li.append(im,x);pv.append(li)});
    var n=T.files.length,b=$("arAddGo");
    b.disabled=T.sibuk||!n||!T.artis;
    b.textContent=!T.artis?"Pilih artis dulu":!n?"Pilih foto dulu":T.sibuk?"Mengirim…":"Unggah "+n+" foto & tayangkan";
    $("arAddMain").disabled=!n;
  }
  function pilihArtis(a){T.artis=a;$("arAddHasil").textContent="";$("arAddQ").value="";
    var c=$("arAddCur");c.hidden=!a;c.textContent="";
    if(a){var b=document.createElement("b");b.textContent=a.nama_panggung;var g=document.createElement("button");g.type="button";g.className="btn ghost sm";g.id="arAddGanti";g.textContent="Ganti artis";c.append("Artis: ",b," ",g)}
    $("arAddQ").hidden=!!a;$("arAddQL").hidden=!!a;gambarT()}
  function cariArtis(){
    var q=$("arAddQ").value.replace(/[%_,()\\*]/g," ").trim(),box2=$("arAddHasil"),id=++T.cari;
    if(q.length<2){box2.textContent="";return}
    sb.from("artists").select("id,slug,nama_panggung").ilike("nama_panggung","%"+q+"%").order("nama_panggung").limit(8).then(function(r){
      if(id!==T.cari)return;box2.textContent="";
      if(r.error){box2.textContent=why(r.error);return}
      if(!r.data.length){box2.textContent="Artis tidak ditemukan. Cek ejaan, atau tambahkan artisnya dulu di artis.gowithdme.com.";return}
      r.data.forEach(function(a){var b=document.createElement("button");b.type="button";b.className="ar-hasil";b.textContent=a.nama_panggung;b.addEventListener("click",function(){pilihArtis(a)});box2.append(b)});
    });
  }
  $("arAddQ").addEventListener("input",function(){clearTimeout(T.timer);T.timer=setTimeout(cariArtis,250)});
  $("arAdd").addEventListener("click",function(e){
    if(e.target.id==="arAddGanti")return pilihArtis(null);
    var x=e.target.closest(".ar-x");if(x&&!T.sibuk){T.files.splice(+x.dataset.i,1);gambarT()}
  });
  $("arAddFile").addEventListener("change",function(){
    var pilih=[].slice.call(this.files||[]);this.value="";var msg=[];
    var ok=pilih.filter(function(f){if(TIPE.indexOf(f.type)<0){msg.push(f.name+": harus JPG, PNG, atau WebP.");return false}return true});
    var sisa=MAKS-T.files.length;if(ok.length>sisa){msg.push("Maksimal "+MAKS+" foto sekali kirim.");ok=ok.slice(0,Math.max(0,sisa))}
    tsay(msg.join(" "),!!msg.length);if(!ok.length)return;
    T.sibuk=true;gambarT();tsay((msg.join(" ")+" Menyiapkan foto…").trim());
    Promise.all(ok.map(kecilkan)).then(function(r){
      var besar=r.filter(function(f){return f.size>BATAS});
      if(besar.length)msg.push(besar.length+" foto tetap lebih dari 5 MB dan dilewati.");
      T.files=T.files.concat(r.filter(function(f){return f.size<=BATAS}));T.sibuk=false;gambarT();tsay(msg.join(" "),!!msg.length);
    });
  });
  function kirimT(){
    if(T.sibuk||!T.artis||!T.files.length)return;
    var sumber=$("arAddSumber").value.trim();
    if(!sumber)return tsay("Isi sumber atau kredit fotografer dulu.",true);
    if(!$("arAddMilik").checked)return tsay("Centang pernyataan hak foto dulu.",true);
    var utama=$("arAddMain").checked,ket=$("arAddKet").value.trim().slice(0,200)||null,list=T.files.slice(),ok=0,gagal="";
    T.sibuk=true;gambarT();
    (sb.auth.getSession()).then(function(r){var u=r.data&&r.data.session&&r.data.session.user;if(!u)throw new Error("Belum masuk. Muat ulang halaman lalu masuk lagi.");return u.id}).then(function(uid){
      return list.reduce(function(p,f,i){return p.then(function(){
        if(gagal)return;tsay("Mengirim "+(i+1)+" dari "+list.length+"…");
        var path=uid+"/"+uuid()+"."+extOf(f.type),qid=null;
        return sb.storage.from(QB).upload(path,f,{contentType:f.type,upsert:false}).then(need).then(function(){
          return sb.from("artist_photo_queue").insert({artist_id:T.artis.id,storage_path_private:path,caption:ket,sumber:sumber.slice(0,300)}).select("id").single()
            .then(function(r){if(r.error){return sb.storage.from(QB).remove([path]).then(function(){throw r.error},function(){throw r.error})}return r.data})
        }).then(function(row){
          qid=row.id;
          return approvePhoto({id:row.id,storage_path_private:path,artists:{slug:T.artis.slug,nama_panggung:T.artis.nama_panggung}},utama&&i===0);
        }).then(function(){ok++;T.files=T.files.filter(function(x){return x!==f})},function(e){
          if(qid)T.files=T.files.filter(function(x){return x!==f});gagal=(qid?"Foto terunggah tapi belum tayang, setujui manual di tab Foto. ":"")+why(e)});
      })},Promise.resolve());
    }).catch(function(e){gagal=why(e)}).then(function(){
      T.sibuk=false;gambarT();
      tsay((ok?ok+" foto sudah tayang di halaman "+T.artis.nama_panggung+". ":"Belum ada foto yang tayang. ")+(gagal?"Berhenti: "+gagal:""),!!gagal);
      if(!gagal){$("arAddMilik").checked=false;$("arAddKet").value="";$("arAddMain").checked=false}
      return load(true).then(function(){});
    });
  }
  $("arAddGo").addEventListener("click",kirimT);
  gambarT();
  })();
  function run(p){if(S.busy)return;S.busy=true;return p.catch(function(e){say(why(e),true)}).then(function(){S.busy=false})}

  box.addEventListener("click",function(ev){
    var t=ev.target.closest("#arTabs [data-tab]");
    if(t){S.tab=t.dataset.tab;return draw()}
    var b=ev.target.closest("[data-a]");if(!b||S.busy)return;
    var a=b.dataset.a,id=b.dataset.id;
    if(a==="eall"||a==="egrp"){var P=S.plan;if(!P)return;
      var gs=a==="eall"?P.groups:[P.groups[+b.dataset.g]],list=[].concat.apply([],gs.filter(Boolean).map(function(g){return g.safe}));if(list.length<1)return;
      var held=gs.reduce(function(n,g){return n+(g?g.held.length:0)},0),nm=gs.length===1?gs[0].nama:gs.filter(function(g){return g.safe.length}).length+" artis";
      return ask({title:"Setujui "+list.length+" perubahan?",text:nm+": "+list.map(function(r){return(gs.length>1?art(r).nama+" · ":"")+(FIELD[r.field]||r.field)}).join("; ")+". Langsung tayang dan tercatat di riwayat."+(held?" "+held+" edit lain tidak ikut (menghapus item, ganda, atau otomatis); periksa satu per satu.":""),ok:"Setujui semua"}).then(function(ok){
        if(ok===null)return;run(approveMany(list))});
    }
    if(a==="eok"||a==="eno"){var r=find(S.edits,id);if(!r)return;
      if(a==="eok")return ask({title:"Setujui perubahan?",text:art(r).nama+" · "+(FIELD[r.field]||r.field)+". Langsung tayang dan tercatat di riwayat."+(goneOf(r).length?" PERHATIAN: ini menghapus "+goneOf(r).join("; ")+".":""),ok:"Setujui"}).then(function(ok){
        if(ok===null)return;run(rpc("artist_review_edit",{p_id:id,p_approve:true,p_catatan:null}).then(function(d){
          return done(d&&d.stale?"Disetujui. Catatan: data artis sudah berubah sejak diajukan; riwayat mencatat nilai sebenarnya.":"Disetujui.")}))});
      return ask({title:"Tolak pengajuan?",text:art(r).nama+" · "+(FIELD[r.field]||r.field),input:true,inputLabel:"Alasan (opsional, terlihat oleh pengaju)",presets:PRESET,ok:"Tolak"}).then(function(n){
        if(n===null)return;run(rpc("artist_review_edit",{p_id:id,p_approve:false,p_catatan:n||null}).then(function(){return done("Ditolak.")}))});
    }
    if(a==="pok"||a==="pmain"||a==="pno"){var q=find(S.photos,id);if(!q)return;
      if(a==="pno")return ask({title:"Tolak foto?",text:art(q).nama,input:true,inputLabel:"Alasan (opsional, terlihat oleh pengunggah)",presets:["Kualitas rendah","Bukan artis yang dimaksud","Hak cipta / sumber tidak jelas","Tidak pantas"],ok:"Tolak"}).then(function(n){
        if(n===null)return;run(rpc("artist_review_photo",{p_id:id,p_approve:false,p_catatan:n||null,p_public_path:null,p_main:false}).then(function(){
          return sb.storage.from(QB).remove([q.storage_path_private]).then(function(){},function(){})}).then(function(){return done("Foto ditolak.")}))});
      return ask({title:a==="pmain"?"Setujui dan jadikan foto utama?":"Setujui foto?",text:art(q).nama+". Foto langsung tayang di halaman artis.",ok:"Setujui"}).then(function(ok){
        if(ok===null)return;say("Memproses foto…");run(Promise.resolve().then(function(){return approvePhoto(q,a==="pmain")}).then(function(){return done("Foto disetujui.")}))});
    }
    if(a==="undo"){var hs=find(S.hist,id);if(!hs)return;var f=hs.field==="foto";
      return ask({title:f?"Cabut foto ini?":"Kembalikan perubahan?",text:art(hs).nama+(f?". Foto dihapus permanen dari halaman dan penyimpanan.":" · "+(FIELD[hs.field]||hs.field)+". Nilai kembali ke kolom Sebelum."),ok:f?"Cabut":"Kembalikan"}).then(function(ok){
        if(ok===null)return;run(restore(hs,false).catch(function(e){
          if(!/sudah_berubah/.test(e&&e.message))throw e;
          return ask({title:"Timpa perubahan yang lebih baru?",text:"Bagian ini sudah diubah lagi setelahnya. Perubahan yang lebih baru akan tertimpa.",ok:"Timpa"}).then(function(y){if(y!==null)return restore(hs,true)})}))});
    }
    if(a==="rok"||a==="rno"){var rp=find(S.reps,id);if(!rp)return;var res=a==="rok";
      return ask({title:res?"Tandai selesai?":"Abaikan laporan?",text:art(rp).nama+" · "+(JENIS[rp.jenis]||rp.jenis),input:true,inputLabel:"Catatan (opsional)",ok:res?"Selesai":"Abaikan"}).then(function(n){
        if(n===null)return;run(rpc("artist_resolve_report",{p_id:id,p_resolve:res,p_catatan:n||null}).then(function(){return done(res?"Laporan selesai.":"Laporan diabaikan.")}))});
    }
  });
  $("arRefresh").addEventListener("click",function(){if(!S.busy)load()});
  new MutationObserver(function(){if(!box.hidden&&window.IB_ADMIN&&IB_ADMIN.owner)load();else if(box.hidden)peek()}).observe(box,{attributes:true,attributeFilter:["hidden"]});
  (window.IB_ADMIN_P||Promise.resolve(null)).then(function(x){
    if(!x||!x.a||!x.a.owner)return;
    peek();setInterval(function(){if(document.visibilityState==="visible")peek()},90000);
    document.addEventListener("visibilitychange",function(){if(document.visibilityState==="visible")peek()});
  });
})();
