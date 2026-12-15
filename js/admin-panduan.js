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
