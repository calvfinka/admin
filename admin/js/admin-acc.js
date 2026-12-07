/* Produk & harga: tambah pencarian, filter, sortir harga di atas daftar produk.
   Hanya menyembunyikan/menata ulang kartu yang SUDAH ada (form tidak dibuat ulang), jadi simpan/unggah/aktifkan tidak berubah. */
(function(){
var box=document.getElementById("tjBody");if(!box)return;
var st={q:"",f:"",o:"new"},fixing=false;
function cards(){return[].slice.call(box.querySelectorAll("form.tj-prod[data-slug]"))}
function info(f){
  var nm=(f.querySelector(".tj-nm b")||{}).textContent||"",pi=f.querySelector('input[name="price"]'),price=pi?+pi.value:0;
  var bd=f.querySelector(".tj-bd .badge"),act=bd?/^Aktif/.test(bd.textContent):true;
  return{name:nm,slug:f.dataset.slug,price:price||0,active:act}}
function apply(){
  var cs=cards(),q=st.q.trim().toLowerCase(),shown=0;
  cs.forEach(function(f,i){if(f.dataset.i===undefined)f.dataset.i=i});
  cs.forEach(function(f){var x=info(f),ok=true;
    if(q&&(x.name+" "+x.slug).toLowerCase().indexOf(q)<0)ok=false;
    if(st.f==="on"&&!x.active)ok=false;if(st.f==="off"&&x.active)ok=false;
    if(st.f==="paid"&&!(x.price>0))ok=false;if(st.f==="free"&&x.price>0)ok=false;
    f.hidden=!ok;if(ok)shown++});
  var neu=document.getElementById("tjNewP"),ord=cs.slice().sort(function(a,b){
    if(st.o==="lo")return info(a).price-info(b).price;if(st.o==="hi")return info(b).price-info(a).price;
    if(st.o==="az")return info(a).name.localeCompare(info(b).name);return a.dataset.i-b.dataset.i});
  ord.forEach(function(f){if(neu)box.insertBefore(f,neu);else box.appendChild(f)});
  var c=document.getElementById("pdCount");if(c)c.textContent=shown+" dari "+cs.length+" produk"}
function inject(){
  if(fixing)return;var bar=box.querySelector(".tj-bar");if(!bar||!cards().length||document.getElementById("pdTools"))return;
  fixing=true;
  var d=document.createElement("div");d.className="bk-tools";d.id="pdTools";
  d.innerHTML='<input id="pdQ" type="search" aria-label="Cari produk" placeholder="Cari nama atau kode produk…" autocomplete="off" value="'+st.q.replace(/"/g,"&quot;")+'">'
   +'<div class="bk-sel"><select id="pdF" aria-label="Filter"><option value="">Semua produk</option><option value="on">Aktif</option><option value="off">Nonaktif</option><option value="paid">Berbayar</option><option value="free">Gratis</option></select>'
   +'<select id="pdO" aria-label="Urutan"><option value="new">Urutan awal</option><option value="lo">Harga termurah</option><option value="hi">Harga termahal</option><option value="az">Nama A–Z</option></select></div>'
   +'<div class="bk-bar2"><span class="meta" id="pdCount"></span></div>';
  bar.parentNode.insertBefore(d,bar.nextSibling);
  document.getElementById("pdF").value=st.f;document.getElementById("pdO").value=st.o;
  fixing=false;apply()}
box.addEventListener("input",function(e){if(e.target.id==="pdQ"){st.q=e.target.value;apply()}});
box.addEventListener("change",function(e){if(e.target.id==="pdF"){st.f=e.target.value;apply()}if(e.target.id==="pdO"){st.o=e.target.value;apply()}});
new MutationObserver(function(){if(!fixing)inject()}).observe(box,{childList:true});
inject();
})();
