/* Logika murni ringkasan pembaruan (tanpa jaringan, tanpa DOM), diuji di tests/ringkasan.test.js.
   Dipakai tools/ringkasan.mjs (GitHub Actions). Cermin validasinya ada di supabase/functions/push-ringkasan/ringkasan.js
   (server memvalidasi ulang semua yang diterima; keduanya harus berperilaku SAMA, dijaga oleh tes).
   Aturan: pesan commit hanya baris pertama, dipotong, tanpa nama berkas/alamat/email/token; commit bot dan commit teknis tidak dihitung. */
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();else root.GWM_Ringkasan=factory();
})(typeof window!=="undefined"?window:this,function(){
  var OWNER="calvfinka";
  var REPOS=["admin","gowithdme","search","gowithdme-blog","template-gowithdme","dea-statis","docs","gowithdme-artis"];
  var MAX_MSG=60;

  /* ---- pembersih pesan commit ---- */
  var EXT="js|mjs|cjs|ts|tsx|jsx|json|html?|css|scss|sql|ya?ml|py|md|txt|png|jpe?g|webp|svg|gif|ico|xml|csv|env|sh|toml|lock|pdf|zip|patch|map|woff2?|ttf|mp4|webm|mp3";
  var RE_URL=/\b(?:https?|ftp):\/\/\S+|\bwww\.\S+/gi;
  var RE_EMAIL=/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
  var RE_SECRET_KV=/\b(?:api[_-]?key|apikey|token|secret|passw(?:or)?d|pwd|bearer|authorization|service[_-]?role)\b\s*[:=]?\s*\S+/gi;
  var RE_TOKEN=/\b(?:gh[pousr]_[A-Za-z0-9]{10,}|github_pat_[A-Za-z0-9_]{10,}|sb_(?:secret|publishable)_[A-Za-z0-9_-]{8,}|sk-[A-Za-z0-9_-]{10,}|eyJ[A-Za-z0-9_-]{10,}(?:\.[A-Za-z0-9_-]+)*)/g;
  var RE_LONG=/\b[A-Za-z0-9+\/_=-]{24,}\b/g;                       // untaian panjang tanpa spasi (kunci, hash)
  var RE_PATH=/(?:[\w.~-]+\/)+[\w.~-]*/g;                           // a/b/c.js, supabase/functions/x
  var RE_FILE=new RegExp("\\b[\\w-]+(?:\\.[\\w-]+)*\\.(?:"+EXT+")\\b","gi");   // index.html, icon-192.png
  function bersih(s,n){
    n=n||MAX_MSG;
    var t=String(s==null?"":s).split(/\r?\n/)[0];
    t=t.replace(/[\u0000-\u001f\u007f]/g," ")
       .replace(RE_URL,"").replace(RE_EMAIL,"").replace(RE_TOKEN,"").replace(RE_SECRET_KV,"")
       .replace(RE_PATH,"").replace(RE_FILE,"").replace(RE_LONG,"")
       .replace(/\(\s*\)|\[\s*\]/g,"").replace(/\s+/g," ").replace(/^[\s:,;·\-–—]+|[\s:,;·\-–—]+$/g,"").trim();
    if(!t)return"(pembaruan)";
    return t.length>n?t.slice(0,n-1).replace(/\s+$/,"")+"…":t;
  }

  /* ---- penyaring commit ---- */
  var TEKNIS=/^(merge |revert "merge|catat riwayat|add files via upload|update \S+\.\w+$|create \S+\.\w+$|delete \S+\.\w+$|wip\b|sync data$|sinkron\b)/i;
  function bot(c){
    var a=(c&&c.author&&c.author.login)||"",m=(c&&c.committer&&c.committer.login)||"",n=(c&&c.commit&&c.commit.author&&c.commit.author.name)||"";
    return /\[bot\]$/i.test(a)||(/\[bot\]$/i.test(m)&&!a)||/(^|-)bot$|\[bot\]$/i.test(n);
  }
  /* commits: jawaban GitHub API /commits (terbaru dulu). Hasil: {jumlah, terbaru, waktu} atau null bila tidak ada yang layak. */
  function ringkasRepo(nama,commits){
    var pakai=(Array.isArray(commits)?commits:[]).filter(function(c){
      if(!c||!c.commit)return false;
      if(Array.isArray(c.parents)&&c.parents.length>1)return false;   // merge
      if(bot(c))return false;
      var judul=String(c.commit.message||"").split(/\r?\n/)[0].trim();
      return judul&&!TEKNIS.test(judul);
    });
    if(!pakai.length)return null;
    var w=(pakai[0].commit.committer&&pakai[0].commit.committer.date)||(pakai[0].commit.author&&pakai[0].commit.author.date)||"";
    return{nama:nama,jumlah:pakai.length,terbaru:bersih(pakai[0].commit.message),waktu:String(w)};
  }

  /* ---- kegagalan alur kerja ---- */
  var GAGAL=["failure","timed_out","startup_failure"];
  /* runs: jawaban /actions/runs. sejak: ISO. cabang: cabang utama repo. */
  function kegagalan(nama,runs,sejak,cabang){
    var t0=Date.parse(sejak)||0,out=[];
    (Array.isArray(runs)?runs:[]).forEach(function(r){
      if(!r||r.status!=="completed"||GAGAL.indexOf(r.conclusion)<0)return;
      if(cabang&&r.head_branch!==cabang)return;
      var t=Date.parse(r.updated_at||r.run_started_at||r.created_at)||0;
      if(t<t0||!Number.isInteger(r.id))return;
      out.push({repo:nama,run:r.id,alur:bersih(r.name||r.display_title||"alur",60),cabang:bersih(r.head_branch||"",40),
        pesan:bersih(r.head_commit&&r.head_commit.message||r.display_title||"")});
    });
    return out;
  }

  /* ---- tanggal WIB ---- */
  function tanggalWIB(d){var x=new Date((d?d.getTime():Date.now())+7*3600e3);return x.toISOString().slice(0,10)}

  /* ---- badan permintaan ke Edge Function ---- */
  function badanHarian(items,tanggal){
    var repos=(items||[]).filter(Boolean).sort(function(a,b){return b.jumlah-a.jumlah||(a.nama<b.nama?-1:1)});
    return repos.length?{jenis:"harian",tanggal:tanggal,repos:repos}:null;
  }
  function badanGagal(list){
    var g=(list||[]).slice(0,20);
    return g.length?{jenis:"gagal",gagal:g}:null;
  }
  return{OWNER:OWNER,REPOS:REPOS,MAX_MSG:MAX_MSG,bersih:bersih,ringkasRepo:ringkasRepo,kegagalan:kegagalan,tanggalWIB:tanggalWIB,badanHarian:badanHarian,badanGagal:badanGagal,TEKNIS:TEKNIS};
});
