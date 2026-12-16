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
    tahun_aktif_selesai:"Tahun aktif (selesai)",bio_singkat:"Bio singkat",label:"Label",links:"Link resmi",members:"Anggota",alias:"Nama lain",songs:"Lagu terpopuler",discography:"Diskografi"};
  var LISTS=["links","members","alias","songs","discography"];
  var DJ={single:"Single",ep:"EP",album:"Album",kolaborasi:"Kolaborasi",lainnya:"Lainnya"};
  function dk(x){x=x||{};return(x.judul||"?")+" · "+(DJ[x.jenis||"single"]||x.jenis)+(x.tahun?" · "+x.tahun:"")+(x.catatan?" · "+x.catatan:"")}
  var JENIS={data_salah:"Data salah",foto_salah:"Foto salah",spam:"Spam"};
  var ERR={sudah_berubah:"Bagian ini sudah diubah lagi setelahnya.",tidak_bisa_dikembalikan:"Perubahan ini tidak bisa dikembalikan.",riwayat_tidak_ditemukan:"Riwayat tidak ditemukan.",sudah_diproses:"Sudah diproses. Muat ulang daftar.",edit_not_found:"Pengajuan tidak ditemukan.",foto_tidak_ditemukan:"Foto tidak ditemukan.",
    laporan_tidak_ditemukan:"Laporan tidak ditemukan.",artist_not_found:"Artis tidak ditemukan.",file_not_found:"File foto tidak ditemukan di penyimpanan.",
    path_sudah_dipakai:"Nama file tujuan sudah dipakai.",path_tidak_valid:"Nama file tujuan tidak valid.",item_tidak_valid:"Isi usulan tidak valid (jenis atau tahun salah).",json_invalid:"Isi usulan rusak (bukan daftar).","Hanya admin.":"Ditolak. Hanya Pemilik yang boleh memproses antrean."};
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
      else if(f==="discography")s=(i+1)+". "+dk(x);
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
  /* Data artis SAAT INI untuk tiap usulan (r.lama_kini) dan apakah beda dari yang tersimpan saat diajukan (r.stale).
     Dibaca langsung dari tabel karena RPC hanya melaporkan stale SESUDAH disetujui. Gagal baca = tanpa penanda, tampilan tetap jalan. */
  var KINI={links:["artist_links","platform,url,is_primary"],members:["artist_members","nama,peran,tahun_masuk,tahun_keluar,status"],alias:["artist_alias","nama_lain,keterangan"],songs:["artist_songs","urutan,judul"],discography:["artist_discography","judul,jenis,tahun,catatan"]};
  var TEKS=["nama_panggung","nama_asli","genre","kota_asal","tahun_aktif_mulai","tahun_aktif_selesai","bio_singkat","label"];
  function chunks(a,n){var o=[];for(var i=0;i<a.length;i+=n)o.push(a.slice(i,i+n));return o}
  function uniq(a){var m={};return a.filter(function(x){return x&&!m[x]&&(m[x]=1)})}
  function kini(list){
    var D=window.GWM_ArtisDiff;list=list||S.edits;
    if(!D||!list.length)return Promise.resolve();
    list.forEach(function(r){delete r.lama_kini;delete r.stale});
    var got={},jobs=[];
    Object.keys(KINI).forEach(function(f){
      var ids=uniq(list.filter(function(r){return r.field===f}).map(function(r){return r.artist_id}));
      chunks(ids,f==="discography"?25:50).forEach(function(c){
        jobs.push(Promise.resolve().then(function(){return sb.from(KINI[f][0]).select("artist_id,"+KINI[f][1]).in("artist_id",c)}).then(function(r){
          if(!r||r.error||!Array.isArray(r.data))return;
          var by={};c.forEach(function(id){by[id]=[]});
          r.data.forEach(function(x){if(by[x.artist_id])by[x.artist_id].push(x)});
          c.forEach(function(id){var rows=by[id];
            if(f==="songs")rows=rows.slice().sort(function(a,b){return(a.urutan||0)-(b.urutan||0)}).map(function(x){return{judul:x.judul}});
            else rows=rows.map(function(x){var o={};Object.keys(x).forEach(function(k){if(k!=="artist_id")o[k]=x[k]});return o});
            got[f+"|"+id]=JSON.stringify(rows)});
        })["catch"](function(){}));
      });
    });
    var tid=uniq(list.filter(function(r){return TEKS.indexOf(r.field)>=0}).map(function(r){return r.artist_id}));
    chunks(tid,100).forEach(function(c){
      jobs.push(Promise.resolve().then(function(){return sb.from("artists").select("id,"+TEKS.join(",")).in("id",c)}).then(function(r){
        if(!r||r.error||!Array.isArray(r.data))return;
        r.data.forEach(function(a){TEKS.forEach(function(k){got[k+"|"+a.id]=a[k]==null?"":String(a[k])})});
      })["catch"](function(){}));
    });
    return Promise.all(jobs).then(function(){
      list.forEach(function(r){var k=r.field+"|"+r.artist_id;if(!(k in got))return;
        r.lama_kini=got[k];r.stale=!D.same(r.field,r.nilai_lama,got[k])});
    });
  }
  function load(keep){
    if(!$("artList").children.length)$("artList").innerHTML='<p class="meta">Memuat…</p>';if(!keep)say("");
    var sel="*,artists(slug,nama_panggung)";
    return Promise.all([
      sb.from("artist_edits").select(sel).eq("status","pending").order("created_at",{ascending:true}).limit(100),
      sb.from("artist_photo_queue").select(sel).eq("status","pending").order("created_at",{ascending:true}).limit(50),
      sb.from("artist_reports").select(sel).eq("status","open").order("created_at",{ascending:true}).limit(100),
      sb.from("artist_history").select(sel).order("created_at",{ascending:false}).limit(50)
    ]).then(function(r){S.edits=need(r[0]);S.photos=need(r[1]);S.reps=need(r[2]);S.hist=need(r[3]);return names()}).then(function(){return kini()}).then(sign).then(draw)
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
    var h="";
    if(S.tab==="edit")h=editList();
    else if(S.tab==="foto")h=S.photos.map(photoCard).join("")||'<p class="meta">Tidak ada foto yang menunggu.</p>';
    else if(S.tab==="lap")h=S.reps.map(repCard).join("")||'<p class="meta">Tidak ada laporan terbuka.</p>';
    else h=S.hist.map(histCard).join("")||'<p class="meta">Belum ada riwayat.</p>';
    $("artList").innerHTML=h;
  }
  function meta(parts){return'<div class="meta">'+parts.filter(Boolean).map(esc).join(" · ")+"</div>"}
  function bukti(u){return u&&/^https?:\/\//i.test(u)?'<p class="meta">Bukti: <a href="'+esc(u)+'" target="_blank" rel="noopener noreferrer nofollow">'+esc(u)+"</a></p>":""}
  function eff(r){return r.lama_kini!=null?r.lama_kini:r.nilai_lama}
  function goneOf(r){var D=window.GWM_ArtisDiff;return D?D.gone(r.field,eff(r),r.nilai_baru):[]}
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
  function deltaHtml(field,lama,baru,det){
    var d=B&&LISTS.indexOf(field)>=0?B.delta(field,lama,baru):null;if(!d)return null;
    var chg=d.chg||[];
    var h=d.add.map(function(x){return'<p class="ar-add">+ '+esc(x)+"</p>"}).concat(
      chg.map(function(c){return'<p class="ar-chg">~ <b>'+esc(c.judul||"")+"</b> "+esc(c.rinci&&c.rinci.length?c.rinci.join("; "):c.from+" → "+c.to)+"</p>"}),
      d.del.map(function(x){return'<p class="ar-del">− '+esc(x)+"</p>"})).join("")||'<p class="meta">Isi sama, hanya urutan yang berubah.</p>';
    var sum=d.chg?'<p class="meta">'+d.add.length+" ditambah · "+chg.length+" diubah · "+d.del.length+" dihapus</p>":"";
    return'<div class="ar-delta">'+sum+h+'<details><summary>Lihat daftar lengkap</summary>'+det+"</details></div>"}
  function delta(r){return deltaHtml(r.field,eff(r),r.nilai_baru,boxes(r))}
  function boxes(r){return'<div class="ar-diff"><div class="ar-box"><small>'+(r.stale?"Saat diajukan":"Sekarang (saat diajukan)")+"</small>"+fmt(r.field,r.nilai_lama)+"</div>"+(r.stale?'<div class="ar-box ar-now"><small>Sekarang (data live)</small>'+fmt(r.field,r.lama_kini)+"</div>":"")+'<div class="ar-box ar-new"><small>Usulan</small>'+fmt(r.field,r.nilai_baru)+"</div></div>"}
  function editCard(r,inGrp){var a=art(r),g=goneOf(r),w=S.plan&&S.plan.hold[r.id];
    return'<div class="ar-item"><h3>'+(inGrp?"":link(a.slug,a.nama)+" ")+'<span class="badge">'+esc(FIELD[r.field]||r.field)+"</span>"+(r.stale?' <span class="badge warn">data berubah</span>':"")+(w&&inGrp?' <span class="badge warn">cek manual: '+esc(w)+"</span>":"")+"</h3>"+meta(["oleh "+who(r.dibuat_oleh),dt(r.created_at)])+
      (r.stale?'<p class="ar-stale"><b>Data artis sudah berubah sejak usulan dibuat.</b> Perbandingan di bawah memakai data SAAT INI. Menyetujui menimpa versi sekarang dengan usulan ini.</p>':"")+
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
    var hb='<div class="ar-diff"><div class="ar-box"><small>Sebelum</small>'+fmt(r.field,r.nilai_lama)+'</div><div class="ar-box ar-new"><small>Sesudah</small>'+fmt(r.field,r.nilai_baru)+"</div></div>";
    var body=foto?'<p class="meta">'+(r.nilai_baru?"Foto ditambahkan":"Foto dicabut")+"</p>":(deltaHtml(r.field,r.nilai_lama,r.nilai_baru,hb)||hb);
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
  function run(p){if(S.busy)return;S.busy=true;return p.catch(function(e){say(why(e),true)}).then(function(){S.busy=false})}

  box.addEventListener("click",function(ev){
    var t=ev.target.closest("#arTabs [data-tab]");
    if(t){S.tab=t.dataset.tab;return draw()}
    var b=ev.target.closest("[data-a]");if(!b||S.busy)return;
    var a=b.dataset.a,id=b.dataset.id;
    if(a==="eall"||a==="egrp"){var P=S.plan;if(!P)return;
      var gs=a==="eall"?P.groups:[P.groups[+b.dataset.g]],list=[].concat.apply([],gs.filter(Boolean).map(function(g){return g.safe}));if(list.length<1)return;
      var held=gs.reduce(function(n,g){return n+(g?g.held.length:0)},0),nm=gs.length===1?gs[0].nama:gs.filter(function(g){return g.safe.length}).length+" artis";
      var ids=list.map(function(r){return r.id});
      S.busy=true;say("Memeriksa data artis terbaru…");
      return kini(list).then(function(){S.busy=false;say("");
        var P2=planNow(),now=P2.safe.filter(function(r){return ids.indexOf(r.id)>=0});
        if(now.length!==ids.length){draw();say("Data artis berubah sejak daftar dimuat. "+(ids.length-now.length)+" perubahan sekarang perlu dicek satu per satu; tidak ada yang disetujui.",true);return null}
        list=now;return 1}).then(function(go){if(!go)return;
      return ask({title:"Setujui "+list.length+" perubahan?",text:nm+": "+list.map(function(r){return(gs.length>1?art(r).nama+" · ":"")+(FIELD[r.field]||r.field)}).join("; ")+". Langsung tayang dan tercatat di riwayat."+(held?" "+held+" edit lain tidak ikut (menghapus item, ganda, atau otomatis); periksa satu per satu.":""),ok:"Setujui semua"}).then(function(ok){
        if(ok===null)return;run(approveMany(list))})},function(){S.busy=false});
    }
    if(a==="eok"||a==="eno"){var r=find(S.edits,id);if(!r)return;
      if(a==="eok"){S.busy=true;say("Memeriksa data artis terbaru…");
        return kini([r]).then(function(){S.busy=false;say("");var was=!!b.closest(".ar-item").querySelector(".ar-stale");if(!!r.stale!==was)draw();
          var gn=goneOf(r);
          return ask({title:r.stale?"Data sudah berubah. Tetap setujui?":"Setujui perubahan?",text:art(r).nama+" · "+(FIELD[r.field]||r.field)+". Langsung tayang dan tercatat di riwayat."+(r.stale?" PERHATIAN: data artis sudah berubah sejak usulan dibuat; menyetujui menimpa versi sekarang.":"")+(gn.length?" PERHATIAN: ini menghapus "+gn.join("; ")+".":""),ok:r.stale?"Setujui, timpa":"Setujui"}).then(function(ok){
            if(ok===null)return;run(rpc("artist_review_edit",{p_id:id,p_approve:true,p_catatan:null}).then(function(d){
              return done(d&&d.stale?"Disetujui. Catatan: data artis sudah berubah sejak diajukan; riwayat mencatat nilai sebenarnya.":"Disetujui.")}))})},function(){S.busy=false})}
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
