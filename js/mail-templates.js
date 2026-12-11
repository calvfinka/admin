/* Templat email ke penyelenggara event (menu Email > Kirim). Murni: tidak memanggil jaringan.
   window.IBMailTpl.build(id, ev) -> {subject, text}. ev = baris events (+ cities{name}). */
(function(root){
var CAT={konser:"konser",naikgunung:"pendakian",pameran:"pameran",festival:"festival",komedi:"pertunjukan komedi",seminar:"seminar",meetup:"meetup",lainnya:"event"};
var BLN=["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];
function p(d){var m=/^(\d{4})-(\d{2})-(\d{2})/.exec(d||"");return m?{y:+m[1],m:+m[2]-1,d:+m[3]}:null}
function tgl(a,b){
  var x=p(a),y=p(b);if(!x)return"";
  if(!y||(x.y===y.y&&x.m===y.m&&x.d===y.d))return x.d+" "+BLN[x.m]+" "+x.y;
  if(x.y===y.y&&x.m===y.m)return x.d+"–"+y.d+" "+BLN[x.m]+" "+x.y;
  if(x.y===y.y)return x.d+" "+BLN[x.m]+" – "+y.d+" "+BLN[y.m]+" "+x.y;
  return x.d+" "+BLN[x.m]+" "+x.y+" – "+y.d+" "+BLN[y.m]+" "+y.y}
function clean(s){return String(s==null?"":s).replace(/\s+/g," ").trim()}
function lokasi(e){var kota=clean(e.cities&&e.cities.name),t=e.category==="naikgunung"&&e.mountain?clean(e.mountain):clean(e.venue);
  if(!t)return kota;if(!kota||t.toLowerCase().indexOf(kota.toLowerCase())>=0)return t;return t+", "+kota}
function ig(e){var s=clean(e.source_ig).replace(/^@/,"").replace(/^https?:\/\/(www\.)?instagram\.com\//i,"").replace(/\/.*$/,"");return s?"@"+s:""}
function sapa(e){var o=clean(e.organizer);return o?"Yth. Tim "+o+",":"Yth. Panitia "+clean(e.title)+","}
function data(e){
  var L=[["Nama event",clean(e.title)],["Jenis",CAT[e.category]||"event"],["Tanggal",tgl(e.event_date,e.end_date)],["Lokasi",lokasi(e)],
    ["Penyelenggara",clean(e.organizer)],["Instagram",ig(e)],["Tiket/info",clean(e.ticket_url)]].filter(function(r){return r[1]});
  var w=Math.max.apply(null,L.map(function(r){return r[0].length}));
  return L.map(function(r){return r[0]+new Array(w-r[0].length+2).join(" ")+": "+r[1]}).join("\n")}
var TTD="\n\nHormat kami,\nTim GoWithDME\ninfo@gowithdme.com · https://gowithdme.com";
var PEMBUKA="Perkenalkan, kami dari GoWithDME (gowithdme.com), platform informasi event, konser, dan pendakian di Indonesia.";
var T={
  izin:{label:"Permohonan izin publikasi event",
    subject:function(e){return"Permohonan Izin Publikasi "+clean(e.title)+" di GoWithDME"},
    text:function(e){var o=clean(e.organizer)||"pihak penyelenggara";return[sapa(e),"",PEMBUKA,"",
      "Kami bermaksud memohon izin untuk mempublikasikan informasi event berikut di situs dan media sosial GoWithDME:","",data(e),"",
      "Informasi yang kami tampilkan meliputi nama event, jadwal, lokasi, poster resmi, dan tautan tiket atau pendaftaran resmi, dengan mencantumkan "+o+" sebagai penyelenggara. Publikasi ini tidak dipungut biaya.","",
      "Bila ada data yang perlu dikoreksi, materi resmi yang ingin dibagikan, atau keberatan atas publikasi ini, silakan balas email ini. Kami akan menyesuaikan atau menurunkan informasinya secepatnya.","",
      "Terima kasih atas perhatian dan kerja samanya."].join("\n")+TTD}},
  liput:{label:"Permohonan izin liputan & dokumentasi",
    subject:function(e){return"Permohonan Izin Liputan "+clean(e.title)+" – GoWithDME"},
    text:function(e){return[sapa(e),"",PEMBUKA,"",
      "Kami bermaksud memohon izin untuk meliput dan mendokumentasikan event berikut:","",data(e),"",
      "Hasil liputan berupa artikel, foto, dan video singkat akan kami terbitkan di gowithdme.com dan media sosial GoWithDME dengan menyebut penyelenggara sebagai sumber. Kami datang dengan tim kecil dan akan mengikuti seluruh aturan serta arahan panitia di lokasi.","",
      "Bila diizinkan, mohon informasi prosedur akses media (media pass atau registrasi), jadwal kedatangan, dan narahubung panitia di lokasi. Kami juga dengan senang hati mengirimkan hasil liputan untuk dipakai ulang oleh penyelenggara.","",
      "Terima kasih atas perhatian dan kesempatannya."].join("\n")+TTD}},
  partner:{label:"Tawaran kerja sama media partner",
    subject:function(e){return"Tawaran Media Partner untuk "+clean(e.title)+" – GoWithDME"},
    text:function(e){return[sapa(e),"",PEMBUKA,"",
      "Kami tertarik untuk mendukung event berikut sebagai media partner:","",data(e),"",
      "Sebagai media partner, GoWithDME dapat menyediakan halaman event di gowithdme.com, publikasi di media sosial menjelang hari acara, notifikasi ke pengguna GoWithDME, serta liputan saat event berlangsung.","",
      "Sebagai gantinya, kami berharap logo GoWithDME dapat dicantumkan pada daftar media partner. Bentuk kerja sama lain bisa kita diskusikan menyesuaikan kebutuhan penyelenggara.","",
      "Bila berkenan, silakan balas email ini untuk membahas lebih lanjut. Terima kasih."].join("\n")+TTD}}
};
function build(id,e){var t=T[id];if(!t||!e)return null;return{subject:t.subject(e).slice(0,150),text:t.text(e).slice(0,5000)}}
var api={list:Object.keys(T).map(function(k){return{id:k,label:T[k].label}}),build:build,tgl:tgl,lokasi:lokasi,ig:ig};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.IBMailTpl=api;
})(this);
