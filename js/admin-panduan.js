/* Halaman Panduan: pencarian dan pintasan bagian. Isi panduan statis di index.html (#v_panduan). */
(function(){
  "use strict";
  var q=document.getElementById("gdQ"),body=document.getElementById("gdBody"),none=document.getElementById("gdNone"),toc=document.getElementById("gdToc");
  if(!q||!body)return;
  function norm(t){return String(t||"").toLowerCase()}
  function filter(){
    var k=norm(q.value).trim(),any=false;
    [].forEach.call(body.querySelectorAll(".gd-grp"),function(g){
      var shown=0;
      [].forEach.call(g.querySelectorAll("details"),function(d){
        var hit=!k||norm(d.textContent).indexOf(k)>-1;
        d.hidden=!hit;if(hit){shown++;if(k)d.open=true}
      });
      g.hidden=!shown;if(shown)any=true});
    if(none)none.hidden=any}
  q.addEventListener("input",filter);
  if(toc)toc.addEventListener("click",function(e){
    var a=e.target.closest("a[data-gd]");if(!a)return;e.preventDefault();
    q.value="";filter();
    var g=document.getElementById("gd_"+a.dataset.gd);
    if(g){g.scrollIntoView({behavior:"smooth",block:"start"});var d=g.querySelector("details");if(d)d.open=true}});
})();

/* v2: buka/tutup semua + tautan "buka menu" di dalam panduan */
(function(){
  "use strict";
  var all=document.getElementById("gdAll"),body=document.getElementById("gdBody");
  if(all&&body)all.addEventListener("click",function(){
    var open=all.dataset.open!=="1";
    [].forEach.call(body.querySelectorAll("details"),function(d){d.open=open});
    all.dataset.open=open?"1":"";all.textContent=open?"Tutup semua":"Buka semua"});
  var sec=document.getElementById("v_panduan");
  if(!sec)return;
  sec.addEventListener("click",function(e){
    var g=e.target.closest("a[data-goto]");
    if(g){e.preventDefault();
      var b=document.querySelector('#admSide button[data-v="'+g.dataset.goto+'"]');
      if(b&&!b.hidden)b.click();return}
    var t=e.target.closest("a[data-gd]");
    if(t&&!t.closest("#gdToc")){e.preventDefault();
      var el=document.getElementById("gd_"+t.dataset.gd);
      if(el){el.scrollIntoView({behavior:"smooth",block:"start"});var d=el.querySelector("details");if(d)d.open=true}}});
})();
