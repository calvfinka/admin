/* Satu jalur kirim email untuk panel (menu Email, tanda terima, undangan). Lewat Worker gwm-mail, pengirim info@gowithdme.com.
   window.IBMail.send({kind,to,subject,text,ref}) -> Promise {ok:true, id, logged}; gagal -> Error (pesan siap tampil).
   Setiap kiriman dicatat ke email_log (supabase/email_log.sql). Bila Worker sudah mencatat sendiri (balasan logged:true),
   browser tidak mencatat lagi. Pencatatan yang gagal TIDAK pernah menggagalkan kiriman. Isi pesan hanya disimpan untuk kind "manual". */
(function(){
var API="https://gwm-mail.calvfinka.workers.dev";
var EMAIL=/^[^@\s,;<>"]+@[^@\s,;<>"]+\.[^@\s,;<>"]+$/;
var KINDS={manual:1,resi:1,undangan:1,tes:1};
function check(o){
  var to=String(o.to||"").trim(),s=String(o.subject||"").trim(),t=String(o.text||"").trim();
  if(!EMAIL.test(to))return"Isi satu alamat penerima yang valid.";
  if(!s||s.length>150)return"Subjek wajib, maksimal 150 karakter.";
  if(!t||t.length>5000)return"Pesan wajib, maksimal 5000 karakter.";
  if(o.html&&String(o.html).length>20000)return"Versi HTML terlalu panjang.";
  return"";
}
function log(o,status,err,pid){
  if(!window.sb||!window.sb.rpc)return Promise.resolve(null);
  return Promise.resolve(window.sb.rpc("email_log_add",{p_kind:o.kind,p_to:o.to,p_subject:o.subject,p_status:status,p_error:err||null,
    p_provider_id:pid||null,p_ref:o.ref?String(o.ref):null,p_body:o.kind==="manual"?o.text:null,p_meta:{}}))
    .then(function(r){return r&&!r.error},function(){return false});
}
function send(o){
  o=o||{};o={kind:KINDS[o.kind]?o.kind:"manual",to:String(o.to||"").trim(),subject:String(o.subject||"").trim(),text:String(o.text||"").trim(),ref:o.ref||null,html:o.html?String(o.html):""};
  var bad=check(o);if(bad)return Promise.reject(new Error(bad));
  if(!window.sb||!window.sb.auth)return Promise.reject(new Error("Panel belum siap."));
  return window.sb.auth.getSession().then(function(r){
    var s=r&&r.data&&r.data.session;if(!s)throw new Error("Sesi habis, masuk ulang.");
    return fetch(API,{method:"POST",headers:{authorization:"Bearer "+s.access_token,"content-type":"application/json"},
      body:JSON.stringify({aksi:"kirim",kind:o.kind,ref:o.ref,to:o.to,subject:o.subject,text:o.text,html:o.html||undefined})})
      .catch(function(){var e=new Error("Tidak bisa menghubungi server email. Periksa koneksi.");e.net=true;throw e});
  }).then(function(r){
    return r.json().catch(function(){return{}}).then(function(j){
      if(!r.ok){var e=new Error(j.error||("HTTP "+r.status));e.logged=!!j.logged;throw e}
      return j.logged?{ok:true,id:j.messageId||null,logged:true}:
        log(o,"diserahkan",null,j.messageId).then(function(k){return{ok:true,id:j.messageId||null,logged:!!k}});
    });
  }).catch(function(e){
    if(e.logged||/^Sesi habis/.test(e.message))throw e;
    return log(o,"gagal",e.message).then(function(){throw e});
  });
}
window.IBMail={send:send,check:check,log:log,API:API};
})();
