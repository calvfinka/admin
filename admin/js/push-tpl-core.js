/* Template teks notifikasi untuk Panel Admin > Notifikasi > Template (murni, tanpa DOM, diuji di tests/push-tpl.test.js).
   Cermin dari digest.js di Edge Function push-digest: fill/tidy/applyTpl harus berperilaku SAMA supaya pratinjau di panel = teks di HP.
   Aturan: kolom judul/isi yang dikosongkan memakai teks bawaan; variabel yang tidak dikenal menjadi kosong; sisa pemisah "·" dirapikan.
   Alamat tujuan dan penanda tidak bisa diubah lewat template. */
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();else root.GWM_PushTpl=factory();
})(typeof window!=="undefined"?window:this,function(){
  var MAX_T=90,MAX_B=230;
  function fill(s,v){return String(s==null?"":s).replace(/\{(\w+)\}/g,function(_,k){return v&&v[k]!=null?String(v[k]):""})}
  function tidy(s){return String(s==null?"":s).replace(/\s+/g," ").replace(/·\s*·/g,"·").replace(/^\s*·\s*/,"").replace(/\s*·\s*$/,"").trim()}
  function cut(s,n){s=String(s==null?"":s).replace(/\s+/g," ").trim();return s.length>n?s.slice(0,n-1).replace(/\s+$/,"")+"…":s}

  var VARS={
    judul:"judul event (pertama bila banyak)",kota:"kota",tanggal:"tanggal event, mis. 12 Des",jumlah:"jumlah event",
    daftar:"daftar judul (maks 3, dipisah ·)",lainnya:"+N lainnya (kosong bila tidak ada sisa)",alasan:"alasan penolakan dari admin",kapan:"hari ini / besok / tanggal"
  };
  /* def = teks bawaan dalam bentuk template (sama hasilnya dengan teks bawaan di digest.js). sample = data contoh untuk pratinjau. */
  var KINDS=[
    {key:"digest_one",label:"Ringkasan harian: 1 event",when:"Harian ±10.00 WIB, bila ada tepat satu event baru yang cocok dengan pilihan pengguna.",vars:["judul","kota","tanggal"],
      def:{id:{title:"{judul}",body:"{kota} · {tanggal}"},en:{title:"{judul}",body:"{kota} · {tanggal}"}},
      sample:{id:{judul:"Konser Contoh Jakarta",kota:"Jakarta",tanggal:"12 Des"},en:{judul:"Sample Concert Jakarta",kota:"Jakarta",tanggal:"12 Dec"}}},
    {key:"digest_many",label:"Ringkasan harian: beberapa event",when:"Harian ±10.00 WIB, bila ada dua event baru atau lebih.",vars:["jumlah","kota","judul","daftar","lainnya"],
      def:{id:{title:"{jumlah} event baru di {kota}",body:"{daftar} {lainnya}"},en:{title:"{jumlah} new events in {kota}",body:"{daftar} {lainnya}"}},
      sample:{id:{jumlah:5,kota:"Jakarta",judul:"Konser A",daftar:"Konser A · Festival B · Konser C",lainnya:"+2 lainnya"},en:{jumlah:5,kota:"Jakarta",judul:"Concert A",daftar:"Concert A · Festival B · Concert C",lainnya:"+2 more"}}},
    {key:"status_ok",label:"Pengajuan event disetujui",when:"Segera setelah event yang diajukan pengguna terbit.",vars:["judul","kota","tanggal"],
      def:{id:{title:"Eventmu sudah terbit",body:"{judul}"},en:{title:"Your event is now live",body:"{judul}"}},
      sample:{id:{judul:"Konser Contoh Jakarta",kota:"Jakarta",tanggal:"12 Des"},en:{judul:"Sample Concert Jakarta",kota:"Jakarta",tanggal:"12 Dec"}}},
    {key:"status_no",label:"Pengajuan event ditolak",when:"Segera setelah pengajuan ditolak. {alasan} diambil dari catatan admin.",vars:["judul","alasan","kota","tanggal"],
      def:{id:{title:"Pengajuan eventmu belum bisa terbit",body:"{judul} · {alasan}"},en:{title:"Your event wasn't approved",body:"{judul} · {alasan}"}},
      sample:{id:{judul:"Konser Contoh Jakarta",alasan:"Poster belum jelas",kota:"Jakarta",tanggal:"12 Des"},en:{judul:"Sample Concert Jakarta",alasan:"Poster is unclear",kota:"Jakarta",tanggal:"12 Dec"}}},
    {key:"saved_start",label:"Pengingat event tersimpan: mulai",when:"Harian ±09.30 WIB, untuk event tersimpan yang mulai hari ini atau besok.",vars:["judul","kapan","kota","tanggal"],
      def:{id:{title:"{kapan}: {judul}",body:"{kota} · {tanggal}"},en:{title:"{kapan}: {judul}",body:"{kota} · {tanggal}"}},
      sample:{id:{judul:"Konser Contoh Jakarta",kapan:"Besok",kota:"Jakarta",tanggal:"7 Des"},en:{judul:"Sample Concert Jakarta",kapan:"Tomorrow",kota:"Jakarta",tanggal:"7 Dec"}}},
    {key:"saved_end",label:"Pengingat event tersimpan: berakhir",when:"Harian ±09.30 WIB, untuk event tersimpan yang berakhir hari ini atau besok.",vars:["judul","kapan","kota","tanggal"],
      def:{id:{title:"Berakhir {kapan}: {judul}",body:"{kota} · {tanggal}"},en:{title:"Ends {kapan}: {judul}",body:"{kota} · {tanggal}"}},
      sample:{id:{judul:"Festival Contoh",kapan:"besok",kota:"Bandung",tanggal:"6 Des"},en:{judul:"Sample Festival",kapan:"tomorrow",kota:"Bandung",tanggal:"6 Dec"}}},
    {key:"saved_many",label:"Pengingat event tersimpan: beberapa",when:"Harian ±09.30 WIB, bila pengguna punya dua event tersimpan atau lebih yang segera tiba.",vars:["jumlah","daftar","lainnya","judul"],
      def:{id:{title:"{jumlah} event tersimpanmu segera tiba",body:"{daftar} {lainnya}"},en:{title:"{jumlah} saved events coming up",body:"{daftar} {lainnya}"}},
      sample:{id:{jumlah:4,daftar:"Konser A · Festival B · Konser C",lainnya:"+1 lainnya",judul:"Konser A"},en:{jumlah:4,daftar:"Concert A · Festival B · Concert C",lainnya:"+1 more",judul:"Concert A"}}}
  ];
  function kind(key){for(var i=0;i<KINDS.length;i++)if(KINDS[i].key===key)return KINDS[i];return null}

  /* Pratinjau persis seperti server: judul/isi kosong = bawaan. Kembalikan juga penanda yang dipakai dan peringatan. */
  function preview(key,lang,title,body){
    var k=kind(key);if(!k)return null;
    var l=lang==="en"?"en":"id",v=k.sample[l],d=k.def[l];
    var t=tidy(fill(title,v)),b=tidy(fill(body,v));
    var ot=String(title||"").trim()&&t?cut(t,MAX_T):tidy(fill(d.title,v)),ob=String(body||"").trim()&&b?cut(b,MAX_B):tidy(fill(d.body,v));
    return{title:ot,body:ob,defTitle:!(String(title||"").trim()&&t),defBody:!(String(body||"").trim()&&b)};
  }
  /* Variabel dalam teks yang tidak berlaku untuk jenis ini (akan jadi kosong di HP). */
  function unknownVars(key,text){
    var k=kind(key);if(!k)return[];var out=[],m,re=/\{(\w+)\}/g;
    while((m=re.exec(String(text||"")))){if(k.vars.indexOf(m[1])<0&&out.indexOf(m[1])<0)out.push(m[1])}
    return out;
  }
  /* rows dari rpc admin_push_templates ([{key,lang,title,body,updated_at}]) -> {"digest_one:id":{title,body,updated_at}} */
  function index(rows){var m={};(Array.isArray(rows)?rows:[]).forEach(function(r){if(r&&r.key&&r.lang)m[r.key+":"+r.lang]={title:r.title||"",body:r.body||"",updated_at:r.updated_at||null}});return m}
  return{KINDS:KINDS,VARS:VARS,kind:kind,fill:fill,tidy:tidy,preview:preview,unknownVars:unknownVars,index:index,MAX_T:MAX_T,MAX_B:MAX_B};
});
