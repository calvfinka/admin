/* Kolom Rundown di form event: teks tempelan bebas (DAY 1 / 15.00 / OPEN GATE ...) dirapikan otomatis
   ke format baku "Hari | Jam | Acara". Logikanya ada di js/rundown-core.js (diuji di Node). */
(function(){
  var ta=document.getElementById("f_rundown");if(!ta||!window.RUNDOWN)return;
  var lbl=ta.closest("label"),info=document.createElement("div"),asli=null,sumber=null,hasil=null; // asli = isi sebelum dirapikan (tombol kembalikan); sumber = teks mentah yang dirapikan; hasil = isi kolom hasil rapikan
  info.id="rundownInfo";info.setAttribute("role","status");info.setAttribute("aria-live","polite");info.hidden=true;
  info.style.cssText="font-size:.85em;margin-top:6px;line-height:1.45";
  (lbl||ta).appendChild(info);
  function val(id){var e=document.getElementById(id);return e?e.value:""}
  function opsi(){return {mulai:val("f_event_date"),selesai:val("f_end_date"),lineup:val("f_lineup")}}
  function tampil(r,dariTempel){
    info.textContent="";info.hidden=false;
    var a=document.createElement("div");
    a.textContent="Dirapikan otomatis: "+r.slot.length+" slot"+(dariTempel?"":" (teks yang diketik)")+". ";
    var b=document.createElement("button");b.type="button";b.className="btn ghost";b.textContent="Kembalikan teks asli";
    b.style.cssText="padding:2px 10px;font-size:.95em;margin-left:4px";
    b.onclick=function(){if(asli!=null){ta.value=asli;asli=null}sumber=hasil=null;info.hidden=true;info.textContent=""};
    a.appendChild(b);info.appendChild(a);
    r.peringatan.forEach(function(w){var d=document.createElement("div");d.textContent="⚠ "+w;d.style.color="#b45309";info.appendChild(d)});
  }
  function terapkan(teks,dariTempel){
    var r=RUNDOWN.rapikan(teks,opsi());
    if(!r.slot.length)return null;
    return r;
  }
  ta.addEventListener("paste",function(ev){
    var cd=ev.clipboardData||window.clipboardData;if(!cd)return;
    var t=cd.getData("text");if(!t||RUNDOWN.sudahBaku(t))return;
    var s=ta.selectionStart,e=ta.selectionEnd,penuh=!ta.value.trim()||(s===0&&e===ta.value.length);
    var r=terapkan(t,true);if(!r)return;
    ev.preventDefault();
    asli=ta.value;
    var sisip=r.teks;
    if(penuh){ta.value=sisip;sumber=t;hasil=ta.value}
    else{sumber=null;hasil=null;var sebelum=ta.value.slice(0,s),sesudah=ta.value.slice(e);
      ta.value=sebelum+(sebelum&&!/\n$/.test(sebelum)?"\n":"")+sisip+(sesudah&&!/^\n/.test(sesudah)?"\n":"")+sesudah}
    ta.dispatchEvent(new Event("input",{bubbles:true}));
    tampil(r,true);
  });
  /* teks yang diketik/diubah manual: dirapikan saat kolom ditinggalkan, hanya bila hasilnya valid */
  function rapikanSaatKeluar(){
    var v=ta.value;if(!v.trim()||RUNDOWN.sudahBaku(v))return;
    var r=terapkan(v,false);if(!r)return;
    asli=v;sumber=v;ta.value=r.teks;hasil=ta.value;tampil(r,false);
  }
  ta.addEventListener("blur",rapikanSaatKeluar);
  /* jaring pengaman: sebelum form dikirim (admin.js memeriksa format baku) */
  var f=document.getElementById("fEv");
  if(f)f.addEventListener("submit",rapikanSaatKeluar,true);
  /* ubah tanggal setelah merapikan: susun ulang dari teks mentah, hanya bila isi kolom belum diubah tangan */
  ["f_event_date","f_end_date"].forEach(function(id){var e=document.getElementById(id);if(e)e.addEventListener("change",function(){
    if(sumber==null||hasil==null||info.hidden||ta.value!==hasil)return;
    var r=RUNDOWN.rapikan(sumber,opsi());if(!r.slot.length)return;ta.value=r.teks;hasil=ta.value;tampil(r,true)})});
  var ph=ta.getAttribute("placeholder")||"";
  ta.setAttribute("placeholder","Tempel rundown apa adanya (mis. DAY 1 / 15.00 / OPEN GATE ...), akan dirapikan otomatis.\n"+ph);
})();
