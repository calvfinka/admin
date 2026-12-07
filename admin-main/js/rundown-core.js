/* Inti "Rundown otomatis" (murni, tanpa DOM, diuji di Node: tests/rundown.test.js).
   Mengubah teks tempelan bebas (mis. salinan poster: DAY 1 / 15.00 / OPEN GATE ...) menjadi format baku
   satu baris per slot:  Hari | Jam | Acara   contoh:  5 Des | 15:00 | Open Gate
   Format baku ini yang dicek admin.js saat simpan, jadi hasil rapikan() selalu lolos pemeriksaan itu. */
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();else root.RUNDOWN=factory();
})(typeof self!=="undefined"?self:this,function(){
  var BULAN=["Jan","Feb","Mar","Apr","Mei","Jun","Jul","Agu","Sep","Okt","Nov","Des"];
  var NAMA_BLN={januari:0,jan:0,februari:1,feb:1,pebruari:1,maret:2,mar:2,april:3,apr:3,mei:4,juni:5,jun:5,juli:6,jul:6,agustus:7,agu:7,agt:7,ags:7,aug:7,
    september:8,sep:8,sept:8,oktober:9,okt:9,oct:9,november:10,nov:10,desember:11,des:11,dec:11,december:11};
  /* kata pendek yang BUKAN singkatan: tetap huruf kecil/kapital awal saat huruf besar semua diubah */
  var KATA_BIASA={for:1,the:1,and:1,of:1,to:1,in:1,on:1,at:1,by:1,or:1,my:1,we:1,you:1,his:1,her:1,out:1,all:1,one:1,two:1,day:1,new:1,old:1,not:1,but:1,are:1,was:1,can:1,get:1,let:1,own:1,yes:1,dan:1,di:1,ke:1,yg:1,itu:1,ini:1,aku:1,kamu:1,dia:1,api:1,air:1,hati:1,mau:1,bisa:1,pergi:1,rasa:1};
  var DAY=86400000;
  /* jam: 15.00, 15:00, 9.5? (tidak), 15.00 WIB */
  var RE_JAM="(\\d{1,2})\\s*[.:]\\s*(\\d{2})";
  var RE_SOLO=new RegExp("^"+RE_JAM+"(?:\\s*(?:wib|wita|wit))?$","i");
  var RE_RENTANG=new RegExp("^"+RE_JAM+"\\s*(?:wib|wita|wit)?\\s*(?:-|–|—|s/?d|sd|sampai|hingga|to)\\s*(?:"+RE_JAM+"|(selesai|finish|done|end|tutup))\\s*(?:wib|wita|wit)?$","i");
  var RE_DEPAN=new RegExp("^"+RE_JAM+"\\s*(?:wib|wita|wit)?\\s*(?:\\||-|–|—|:|>)?\\s*(\\S.*)$","i");
  var RE_DEPAN_RENTANG=new RegExp("^"+RE_JAM+"\\s*(?:wib|wita|wit)?\\s*(?:-|–|—|s/?d|sd|sampai|hingga|to)\\s*(?:"+RE_JAM+"|(selesai|finish|done|end|tutup))\\s*(?:wib|wita|wit)?\\s*(?:\\||-|–|—|:|>)?\\s*(\\S.*)$","i");
  var RE_BELAKANG=new RegExp("^(.*?[^\\s(\\[])(?:\\s+|(?=[(\\[]))[\\(\\[]?\\s*"+RE_JAM+"\\s*(?:wib|wita|wit)?\\s*[\\)\\]]?$","i");
  var RE_HARI_KE=/^(?:day|hari(?:\s*ke)?|d)\s*[-.:#]?\s*(\d{1,2})\b\s*(.*)$/i;
  var NAMA_HARI="senin|selasa|rabu|kamis|jumat|jum'at|sabtu|minggu|ahad|monday|tuesday|wednesday|thursday|friday|saturday|sunday";
  var RE_TGL=new RegExp("^(?:(?:"+NAMA_HARI+")\\s*[,.]?\\s*)?(\\d{1,2})\\s+([A-Za-z]{3,10})\\.?(?:\\s+(\\d{4}))?$","i");
  var RE_TGL_ISO=/^(\d{4})-(\d{2})-(\d{2})$/;

  function p2(n){return n<10?"0"+n:String(n)}
  function jamBaku(h,m){h=+h;m=+m;if(h>23||m>59)return null;return p2(h)+":"+p2(m)}
  function parseIso(s){var m=RE_TGL_ISO.exec(String(s||""));if(!m)return null;var t=Date.UTC(+m[1],+m[2]-1,+m[3]);return isNaN(t)?null:t}
  function labelTanggal(ms){var d=new Date(ms);return d.getUTCDate()+" "+BULAN[d.getUTCMonth()]}

  /* "OPEN GATE" -> "Open Gate", "JKT48" tetap, "DNA" tetap, ".FEAST" -> ".Feast", huruf campur tidak diubah */
  function rapikanNama(s,kamus){
    s=String(s).replace(/\s+/g," ").trim();
    if(kamus){var k=kamus[s.toLowerCase()];if(k)return k}
    var huruf=s.replace(/[^A-Za-z]/g,"");
    if(!huruf||huruf!==huruf.toUpperCase()||huruf===huruf.toLowerCase())return s;
    return s.replace(/[A-Za-z][A-Za-z']*/g,function(w,i,all){
      var ada=/\d/.test(all.slice(i+w.length,i+w.length+2))||/\d/.test(all.slice(Math.max(0,i-1),i));
      if(ada)return w;
      if(w.length<=3&&!KATA_BIASA[w.toLowerCase()])return w;
      return w.charAt(0)+w.slice(1).toLowerCase();
    });
  }
  /* kamus nama dari kolom Line-up ("Band A, Band B"): ejaan di sana didahulukan */
  function kamusDari(lineup){
    var k={};String(lineup||"").split(/[,\n;]/).forEach(function(x){x=x.replace(/\s+/g," ").trim();if(x)k[x.toLowerCase()]=x});return k;
  }

  function sudahBaku(teks){
    var baris=String(teks||"").split(/\n/).map(function(x){return x.trim()}).filter(Boolean);
    if(!baris.length)return false;
    return baris.every(function(x){var p=x.split("|").map(function(y){return y.trim()});
      return p.length>=3&&p[0]&&/^\d{1,2}[.:]\d{2}(\s*[-–]\s*(\d{1,2}[.:]\d{2}|selesai))?$/i.test(p[1])&&p.slice(2).join("|").trim()});
  }

  /* Satu baris -> {tipe:"hari",n,teks} | {tipe:"tgl",ms} | {tipe:"jam",jam,acara?} | {tipe:"acara",teks} */
  function kenali(raw,tahunDef){
    var s=raw.replace(/[ \t ]+/g," ").trim();
    if(!s)return null;
    s=s.replace(/^[\-*•·▪►>\d]+[.)]?\s+(?=\D)/,function(m){return /^\d/.test(m)?m:""}); // butir: "- ", "• "
    var m;
    if((m=RE_HARI_KE.exec(s))&&(!m[2]||!/\d{1,2}[.:]\d{2}/.test(m[2]))){
      var sisa=(m[2]||"").replace(/^[\-–—:,|()]+\s*|\s*[()]+$/g,"").trim(),ms=null;
      if(sisa){var t=RE_TGL.exec(sisa);if(t){var bl=NAMA_BLN[t[2].toLowerCase()];if(bl!=null)ms=Date.UTC(t[3]?+t[3]:tahunDef,bl,+t[1])}}
      return {tipe:"hari",n:+m[1],ms:ms};
    }
    if((m=RE_TGL.exec(s))){var b2=NAMA_BLN[m[2].toLowerCase()];if(b2!=null)return {tipe:"tgl",ms:Date.UTC(m[3]?+m[3]:tahunDef,b2,+m[1])}}
    if((m=RE_TGL_ISO.exec(s))){var t2=parseIso(s);if(t2!=null)return {tipe:"tgl",ms:t2}}
    if((m=RE_SOLO.exec(s))){var j=jamBaku(m[1],m[2]);if(j)return {tipe:"jam",jam:j}}
    if((m=RE_RENTANG.exec(s))){var a=jamBaku(m[1],m[2]),z=m[5]?"selesai":jamBaku(m[3],m[4]);if(a&&z)return {tipe:"jam",jam:a+" - "+z}}
    if((m=RE_DEPAN_RENTANG.exec(s))){var a2=jamBaku(m[1],m[2]),z2=m[5]?"selesai":jamBaku(m[3],m[4]);if(a2&&z2)return {tipe:"jam",jam:a2+" - "+z2,acara:m[6]}}
    if((m=RE_DEPAN.exec(s))){var j2=jamBaku(m[1],m[2]);if(j2)return {tipe:"jam",jam:j2,acara:m[3]}}
    if((m=RE_BELAKANG.exec(s))){var j3=jamBaku(m[2],m[3]);if(j3&&!/^\d+$/.test(m[1]))return {tipe:"jam",jam:j3,acara:m[1]}}
    return {tipe:"acara",teks:s};
  }

  /* rapikan(teks, {mulai:"2026-12-05", selesai:"2026-12-06", lineup:"A, B"})
     -> {teks, slot:[{hari,jam,acara}], peringatan:[...], diubah:boolean}  */
  function rapikan(teks,opt){
    opt=opt||{};
    var asli=String(teks==null?"":teks).replace(/\r\n?/g,"\n");
    var out={teks:"",slot:[],peringatan:[],diubah:false};
    if(!asli.trim())return out;
    if(sudahBaku(asli)){
      out.teks=asli.split("\n").map(function(x){return x.split("|").map(function(y){return y.trim()}).join(" | ")}).filter(function(x){return x.trim()}).join("\n");
      out.slot=out.teks.split("\n").map(function(x){var p=x.split(" | ");return {hari:p[0],jam:p[1],acara:p.slice(2).join(" | ")}});
      out.diubah=out.teks!==asli.trim();
      return out;
    }
    var mulai=parseIso(opt.mulai),tahunDef=mulai!=null?new Date(mulai).getUTCFullYear():new Date().getUTCFullYear();
    var kamus=kamusDari(opt.lineup);
    var hariIni=null,hariIdx=0,tglHari={};  // hariIdx = nomor hari terakhir; tglHari[n] = ms
    var jamTunda=null;                      // jam yang menunggu nama acara
    var baris=asli.split("\n"),nomorBaris=0;
    var perJam={};                          // jam -> jumlah acara (untuk peringatan paralel)
    function labelHari(n){
      if(tglHari[n]!=null)return labelTanggal(tglHari[n]);
      if(mulai!=null)return labelTanggal(mulai+(n-1)*DAY);
      return "Hari "+n;
    }
    function tambah(jam,acara){
      if(hariIdx===0){hariIdx=1}
      var nm=rapikanNama(acara.replace(/^[\-–—:|]+\s*/,""),kamus);if(!nm)return;
      var h=labelHari(hariIdx);out.slot.push({hari:h,jam:jam,acara:nm});
      var kunci=h+"|"+jam;perJam[kunci]=(perJam[kunci]||0)+1;
    }
    var terakhirJam=null; // jam slot terakhir dipakai: baris nama tambahan di bawahnya = acara paralel pada jam yang sama
    baris.forEach(function(raw){
      nomorBaris++;
      var k=kenali(raw,tahunDef);if(!k)return;
      if(k.tipe==="hari"){
        hariIdx=k.n;if(k.ms!=null)tglHari[k.n]=k.ms;
        terakhirJam=null;return;
      }
      if(k.tipe==="tgl"){
        /* tanggal polos = hari baru; bila tanggalnya sudah dikenal, pakai nomor hari itu */
        var ada=null,maks=hariIdx;
        Object.keys(tglHari).forEach(function(n){if(tglHari[n]===k.ms)ada=+n;if(+n>maks)maks=+n});
        if(ada==null)ada=maks+1;
        tglHari[ada]=k.ms;hariIdx=ada;terakhirJam=null;return;
      }
      if(k.tipe==="jam"){
        if(k.acara){tambah(k.jam,k.acara);terakhirJam=k.jam;jamTunda=null;return}
        if(jamTunda){out.peringatan.push("Jam "+jamTunda+" tidak punya nama acara, dilewati.")}
        jamTunda=k.jam;terakhirJam=null;return;
      }
      /* acara */
      if(jamTunda){tambah(jamTunda,k.teks);terakhirJam=jamTunda;jamTunda=null;return}
      if(terakhirJam){tambah(terakhirJam,k.teks);return}
      out.peringatan.push("Baris "+nomorBaris+" (“"+k.teks.slice(0,40)+"”) tidak punya jam, dilewati.");
    });
    if(jamTunda)out.peringatan.push("Jam "+jamTunda+" di akhir teks tidak punya nama acara, dilewati.");
    Object.keys(perJam).forEach(function(key){if(perJam[key]>1){var p=key.split("|");out.peringatan.push(p[0]+" jam "+p[1]+": ada "+perJam[key]+" nama pada jam yang sama (dipisah jadi baris sendiri). Periksa apakah itu benar atau hanya judul/label.")}});
    if(mulai==null&&out.slot.length)out.peringatan.push("Tanggal mulai belum diisi, jadi hari ditulis “Hari 1”, “Hari 2”. Isi tanggal mulai lalu rapikan lagi untuk memakai tanggal.");
    var sel=parseIso(opt.selesai);
    if(mulai!=null&&sel!=null){
      var hariTerpakai={};out.slot.forEach(function(s){hariTerpakai[s.hari]=1});
      var rentang=Math.floor((sel-mulai)/DAY)+1;
      if(Object.keys(hariTerpakai).length>rentang)out.peringatan.push("Rundown memuat "+Object.keys(hariTerpakai).length+" hari, tetapi tanggal mulai–selesai hanya "+rentang+" hari.")}
    out.teks=out.slot.map(function(s){return s.hari+" | "+s.jam+" | "+s.acara}).join("\n");
    out.diubah=out.teks!==asli.trim();
    return out;
  }
  return {rapikan:rapikan,sudahBaku:sudahBaku,rapikanNama:rapikanNama,jamBaku:jamBaku};
});
