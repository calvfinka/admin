/* Kota otomatis: kota yang disebut poster/Instagram/Dea tetapi belum ada di tabel cities dibuat sendiri
   (lewat RPC admin_ensure_city), lalu event langsung memakai id kota itu. Provinsi ditebak dari daftar kota umum;
   bila tidak dikenal dan database mewajibkan provinsi, pemanggil menerima error.perluProvinsi (tampilkan pilihan provinsi). */
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory(null);else root.KOTA_AUTO=factory(root);
})(typeof self!=="undefined"?self:this,function(root){
  var PROV={
    "Aceh":["banda aceh","lhokseumawe","langsa","sabang"],
    "Sumatera Utara":["medan","binjai","pematangsiantar","tebing tinggi","padang sidempuan","sibolga","tanjungbalai","toba","samosir"],
    "Sumatera Barat":["padang","bukittinggi","payakumbuh","solok","pariaman","padang panjang"],
    "Riau":["pekanbaru","dumai"],"Kepulauan Riau":["batam","tanjung pinang","bintan"],
    "Jambi":["jambi"],"Sumatera Selatan":["palembang","lubuklinggau","prabumulih","pagar alam"],
    "Bengkulu":["bengkulu"],"Lampung":["bandar lampung","lampung","metro","pesawaran"],"Kepulauan Bangka Belitung":["pangkal pinang","pangkalpinang","belitung","bangka"],
    "DKI Jakarta":["jakarta","jakarta pusat","jakarta selatan","jakarta barat","jakarta timur","jakarta utara"],
    "Banten":["tangerang","tangerang selatan","tangsel","serang","cilegon","lebak","pandeglang"],
    "Jawa Barat":["bandung","bekasi","bogor","depok","cimahi","cirebon","sukabumi","tasikmalaya","banjar","garut","karawang","purwakarta","subang","sumedang","cianjur","kuningan","majalengka","indramayu","lembang","pangandaran","ciamis"],
    "Jawa Tengah":["semarang","magelang","solo","surakarta","salatiga","pekalongan","tegal","kudus","jepara","purwokerto","banyumas","cilacap","klaten","boyolali","sukoharjo","karanganyar","wonosobo","temanggung","kebumen","purworejo","demak","pati","rembang","batang","kendal","ungaran","purbalingga","banjarnegara","wonogiri","sragen","grobogan","blora","brebes","pemalang","slawi","dieng"],
    "DI Yogyakarta":["yogyakarta","jogja","sleman","bantul","gunungkidul","kulon progo"],
    "Jawa Timur":["surabaya","malang","batu","sidoarjo","gresik","kediri","blitar","madiun","mojokerto","pasuruan","probolinggo","jember","banyuwangi","lamongan","tuban","bojonegoro","ponorogo","tulungagung","trenggalek","nganjuk","jombang","lumajang","bondowoso","situbondo","pamekasan","sumenep","bangkalan","sampang","ngawi","magetan","pacitan","tretes","bromo"],
    "Bali":["denpasar","badung","gianyar","ubud","kuta","canggu","seminyak","singaraja","buleleng","tabanan","klungkung","bangli","karangasem","jembrana","nusa dua","sanur"],
    "Nusa Tenggara Barat":["mataram","lombok","bima","sumbawa","dompu"],"Nusa Tenggara Timur":["kupang","labuan bajo","maumere","ende","ruteng","waingapu"],
    "Kalimantan Barat":["pontianak","singkawang"],"Kalimantan Tengah":["palangka raya","palangkaraya","sampit"],
    "Kalimantan Selatan":["banjarmasin","banjarbaru","martapura"],"Kalimantan Timur":["samarinda","balikpapan","bontang","kutai"],"Kalimantan Utara":["tarakan","tanjung selor"],
    "Sulawesi Utara":["manado","bitung","tomohon"],"Gorontalo":["gorontalo"],"Sulawesi Tengah":["palu","poso"],
    "Sulawesi Selatan":["makassar","parepare","palopo","toraja","gowa","maros","bulukumba"],"Sulawesi Tenggara":["kendari","baubau"],"Sulawesi Barat":["mamuju","polewali"],
    "Maluku":["ambon","tual"],"Maluku Utara":["ternate","tidore"],"Papua":["jayapura","merauke","sentani"],"Papua Barat":["manokwari","sorong"]
  },IDX={};
  function norm(s){return String(s==null?"":s).normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim()}
  /* "Kota Magelang", "Kab. Magelang", "KABUPATEN  magelang" -> "Magelang" */
  function bersih(n){return String(n==null?"":n).replace(/\s+/g," ").trim().replace(/^(kota|kab\.?|kabupaten)\s+/i,"").trim()}
  Object.keys(PROV).forEach(function(p){PROV[p].forEach(function(k){IDX[k]=p})});
  function tebakProvinsi(nama){return IDX[norm(bersih(nama))]||""}
  function cocok(list,nama){var k=norm(bersih(nama));if(!k)return null;
    for(var i=0;i<(list||[]).length;i++)if(norm(bersih(list[i].name))===k)return list[i];return null}

  function sbc(){return root&&root.sb}
  function ensure(nama,hint){
    var nm=bersih(nama),db=sbc();
    if(!db)return Promise.reject(new Error("Koneksi database belum siap."));
    if(nm.length<2||nm.length>60)return Promise.reject(new Error("Nama kota tidak valid: \""+nama+"\"."));
    return db.from("cities").select("id,name").order("name").then(function(r){
      if(r.error)throw r.error;
      var ada=cocok(r.data,nm);if(ada)return{id:+ada.id,name:ada.name,baru:false};
      var pv=hint||tebakProvinsi(nm);
      return(pv?db.from("provinces").select("name"):Promise.resolve({data:[]})).then(function(pr){
        var all=(pr&&pr.data)||[],f=null,k=norm(pv);for(var i=0;i<all.length;i++)if(norm(all[i].name)===k||norm(all[i].name).replace(/^(provinsi|prov)\s+/,"")===k)f=all[i];
        var pvName=f?f.name:null;
        return db.rpc("admin_ensure_city",{p_name:nm,p_province:pvName}).then(function(x){
          if(x.error&&/admin_ensure_city|PGRST202|42883/i.test((x.error.code||"")+" "+x.error.message)&&pvName)
            return db.rpc("admin_add_city",{p_name:nm,p_province:pvName});   /* patch SQL baru belum dijalankan */
          return x});
      }).then(function(x){
        if(x.error){var e=new Error(/PROVINSI_DIPERLUKAN/.test(x.error.message)?"Provinsi kota \""+nm+"\" belum diketahui.":x.error.message);e.perluProvinsi=/PROVINSI_DIPERLUKAN|admin_add_city/i.test(x.error.message)||!pv;throw e}
        return{id:+x.data,name:nm,baru:true}})})}

  /* Pastikan ev.city_id valid. Kota baru dibuat otomatis; ev.kotaBaru=true bila baru saja dibuat. */
  function pastikan(ev){
    if(!ev||!ev.city)return Promise.resolve(ev);var db=sbc();
    if(!db)return Promise.resolve(ev);
    return db.from("cities").select("id,name").then(function(r){
      var list=r.data||[];
      if(ev.city_id&&list.some(function(c){return String(c.id)===String(ev.city_id)}))return ev;
      return ensure(ev.city).then(function(c){ev.city_id=c.id;ev.kotaBaru=!!c.baru;return ev})})}
  function pastikanSemua(list){
    return(list||[]).reduce(function(p,ev){return p.then(function(){return pastikan(ev).catch(function(e){if(ev)ev.kotaGagal=e.message})})},Promise.resolve())}

  return{norm:norm,bersih:bersih,tebakProvinsi:tebakProvinsi,cocok:cocok,ensure:ensure,pastikan:pastikan,pastikanSemua:pastikanSemua,PROV:PROV}
});
