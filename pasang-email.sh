#!/usr/bin/env bash
# Menu "Email" di panel admin. Jalankan dari folder repo ADMIN:  bash pasang-email.sh
set -euo pipefail
[ -f js/rbac-core.js ] && [ -f js/config.js ] && [ -f index.html ] || { echo "Ini bukan folder repo admin."; exit 1; }
W=/tmp/gwm-mail; mkdir -p $W

read -rsp "1/3 Token Cloudflare 'Edit Cloudflare Workers': " CLOUDFLARE_API_TOKEN; echo
read -rsp "2/3 API key Brevo (diawali xkeysib-): " BREVO; echo
case "$BREVO" in xkeysib-*) ;; *) echo "Itu bukan API key Brevo (SMTP key diawali xsmtpsib-)."; exit 1;; esac
echo "3/3 Token Cloudflare untuk aturan routing (Zone: Zone Read + Email Routing Rules Edit)."
read -rsp "    Tempel, atau Enter saja untuk lewati: " CFR; echo
ZONE=""
if [ -n "$CFR" ]; then
  ZONE=$(curl -s "https://api.cloudflare.com/client/v4/zones?name=gowithdme.com" -H "Authorization: Bearer $CFR" |
    python3 -c 'import sys,json; r=json.load(sys.stdin).get("result") or []; print(r[0]["id"] if r else "")')
  [ -n "$ZONE" ] || { echo "Token routing tidak bisa membaca zona gowithdme.com. Cek izin Zone Read."; exit 1; }
fi

SB_URL=$(sed -n 's/.*SUPABASE_URL: *"\([^"]*\)".*/\1/p' js/config.js)
SB_KEY=$(sed -n 's/.*SUPABASE_ANON_KEY: *"\([^"]*\)".*/\1/p' js/config.js)
[ -n "$SB_URL" ] && [ -n "$SB_KEY" ] || { echo "Konfigurasi Supabase tidak terbaca."; exit 1; }

cat > $W/worker.js <<'WORKER'
const ORIGIN = "https://admin.gowithdme.com";
const EMAIL = /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[^@\s,;<>"]+$/;
const OURS = /^[a-z0-9._+-]+@gowithdme\.com$/;
const reply = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json", "access-control-allow-origin": ORIGIN, "vary": "origin" } });
const fail = (msg, status = 400) => reply({ error: msg }, status);

// Hanya Pemilik: RPC ini menolak akun lain di database.
async function isOwner(req, env) {
  const auth = req.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return false;
  const r = await fetch(env.SUPABASE_URL + "/rest/v1/rpc/email_notif_get", {
    method: "POST", headers: { apikey: env.SUPABASE_ANON_KEY, authorization: auth, "content-type": "application/json" }, body: "{}" });
  return r.ok;
}

async function cf(env, path, method = "GET", body) {
  if (!env.CF_API_TOKEN || !env.ZONE_ID) throw new Error("Token routing belum dipasang.");
  const r = await fetch("https://api.cloudflare.com/client/v4/zones/" + env.ZONE_ID + "/email/routing/rules" + path, {
    method, headers: { authorization: "Bearer " + env.CF_API_TOKEN, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined });
  const d = await r.json();
  if (!d.success) throw new Error((d.errors && d.errors[0] && d.errors[0].message) || "Cloudflare menolak.");
  return d.result;
}

// Hanya aturan "alamat tertentu -> diteruskan". Catch-all dan aturan Worker tidak disentuh.
const simple = r => r.matchers?.length === 1 && r.matchers[0].type === "literal" && r.actions?.length === 1 && r.actions[0].type === "forward";

export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: {
      "access-control-allow-origin": ORIGIN, "access-control-allow-methods": "POST",
      "access-control-allow-headers": "authorization,content-type" } });
    if (req.method !== "POST" || req.headers.get("origin") !== ORIGIN) return fail("tidak diizinkan", 403);
    try {
      if (!(await isOwner(req, env))) return fail("Hanya pemilik. Coba masuk ulang.", 403);
      const b = await req.json();

      if (b.aksi === "kirim") {
        const to = String(b.to || "").trim(), subject = String(b.subject || "").trim(), text = String(b.text || "").trim();
        if (!EMAIL.test(to)) return fail("Isi satu alamat penerima yang valid.");
        if (!subject || subject.length > 150) return fail("Subjek wajib, maksimal 150 karakter.");
        if (!text || text.length > 5000) return fail("Pesan wajib, maksimal 5000 karakter.");
        const from = { name: "GoWithDME", email: "info@gowithdme.com" };
        const r = await fetch("https://api.brevo.com/v3/smtp/email", {
          method: "POST", headers: { "api-key": env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify({ sender: from, replyTo: from, to: [{ email: to }], subject, textContent: text }) });
        if (!r.ok) { const d = await r.json().catch(() => ({})); return fail("Brevo: " + (d.message || r.status), 502); }
        return reply({ ok: true });
      }

      if (b.aksi === "daftar") {
        const all = await cf(env, "?per_page=50");
        return reply({ rules: all.filter(simple).map(r => ({ id: r.id, from: r.matchers[0].value, to: r.actions[0].value[0], enabled: r.enabled })) });
      }
      if (b.aksi === "tambah") {
        const from = String(b.from || "").trim().toLowerCase(), to = String(b.to || "").trim().toLowerCase();
        if (!OURS.test(from)) return fail("Alamat harus berakhiran @gowithdme.com.");
        if (!EMAIL.test(to)) return fail("Alamat tujuan tidak valid.");
        await cf(env, "", "POST", { name: from, enabled: true,
          matchers: [{ type: "literal", field: "to", value: from }], actions: [{ type: "forward", value: [to] }] });
        return reply({ ok: true });
      }
      if (b.aksi === "ubah" || b.aksi === "hapus") {
        if (!/^[a-f0-9-]{16,40}$/i.test(String(b.id))) return fail("Aturan tidak dikenal.");
        const r = await cf(env, "/" + b.id);
        if (!simple(r)) return fail("Aturan ini hanya bisa diubah di Cloudflare.");
        if (b.aksi === "hapus") await cf(env, "/" + b.id, "DELETE");
        else await cf(env, "/" + b.id, "PUT", { name: r.name, priority: r.priority, matchers: r.matchers, actions: r.actions, enabled: !!b.enabled });
        return reply({ ok: true });
      }
      return fail("Aksi tidak dikenal.");
    } catch (e) {
      console.log(e.message);
      return fail(e.message, 500);
    }
  }
};
WORKER
cat > $W/wrangler.jsonc <<CONF
{ "name": "gwm-mail", "main": "worker.js", "compatibility_date": "2026-11-01",
  "vars": { "SUPABASE_URL": "$SB_URL", "SUPABASE_ANON_KEY": "$SB_KEY", "ZONE_ID": "$ZONE" },
  "observability": { "enabled": true } }
CONF

export CLOUDFLARE_API_TOKEN
(cd $W && npx --yes wrangler@latest deploy | tee deploy.log
 printf '%s' "$BREVO" | npx --yes wrangler@latest secret put BREVO_API_KEY
 if [ -n "$CFR" ]; then printf '%s' "$CFR" | npx --yes wrangler@latest secret put CF_API_TOKEN; fi)
URL=$(grep -oE 'https://gwm-mail\.[a-z0-9-]+\.workers\.dev' $W/deploy.log | head -1)
unset CLOUDFLARE_API_TOKEN BREVO CFR
[ -n "$URL" ] || { echo "Alamat Worker tidak ditemukan."; exit 1; }

cat > js/admin-mail.js <<'JS'
/* Menu Email (khusus Pemilik): kirim sebagai info@ dan atur penerusan. Lewat Worker gwm-mail. */
(function(){
var view=document.getElementById("v_email"),body=document.getElementById("mailBody");
if(!view||!body||!window.sb)return;
var API="__URL__";
body.innerHTML='<div class="card"><h3>Kirim email</h3><p class="meta">Pengirim: info@gowithdme.com. Satu penerima per kiriman.</p>'+
 '<p><label>Kepada<br><input type="email" data-f="to" style="width:100%"></label></p>'+
 '<p><label>Subjek<br><input type="text" data-f="subject" maxlength="150" style="width:100%"></label></p>'+
 '<p><label>Pesan<br><textarea data-f="text" rows="8" maxlength="5000" style="width:100%"></textarea></label></p>'+
 '<p><button class="btn pri sm" type="button" data-a="kirim">Kirim</button></p><p class="meta" data-m="send" role="status"></p></div>'+
 '<div class="card"><h3>Penerusan email masuk</h3><p class="meta">Alamat tujuan harus sudah Verified di Cloudflare.</p><div data-list></div>'+
 '<p><label>Alamat<br><input type="email" data-f="from" placeholder="nama@gowithdme.com" style="width:100%"></label></p>'+
 '<p><label>Teruskan ke<br><input type="email" data-f="dest" value="calvfinka@yahoo.com" style="width:100%"></label></p>'+
 '<p><button class="btn ghost sm" type="button" data-a="tambah">Tambah</button></p><p class="meta" data-m="rule" role="status"></p></div>';
function el(f){return body.querySelector('[data-f="'+f+'"]')}
function say(k,t){body.querySelector('[data-m="'+k+'"]').textContent=t}
function call(d){
  return window.sb.auth.getSession().then(function(r){
    var s=r.data&&r.data.session;if(!s)throw new Error("Sesi habis, masuk ulang.");
    return fetch(API,{method:"POST",headers:{authorization:"Bearer "+s.access_token,"content-type":"application/json"},body:JSON.stringify(d)})
  }).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||r.status);return j})})
}
var rules=[];
function load(){
  var box=body.querySelector("[data-list]");box.textContent="Memuat…";
  call({aksi:"daftar"}).then(function(j){
    rules=j.rules;box.textContent=rules.length?"":"Belum ada aturan.";
    rules.forEach(function(x,i){
      var p=document.createElement("p");p.textContent=x.from+" → "+x.to+(x.enabled?" ":" (mati) ");
      [["ubah",x.enabled?"Matikan":"Nyalakan"],["hapus","Hapus"]].forEach(function(a){
        var b=document.createElement("button");b.type="button";b.className="btn ghost sm";b.dataset.a=a[0];b.dataset.i=i;b.textContent=a[1];p.appendChild(b);p.appendChild(document.createTextNode(" "))});
      box.appendChild(p)});
  }).catch(function(e){box.textContent="Gagal memuat: "+e.message});
}
body.addEventListener("click",function(ev){
  var b=ev.target.closest("button[data-a]");if(!b)return;
  var a=b.dataset.a,x=rules[b.dataset.i],k=a==="kirim"?"send":"rule",d={aksi:a};
  if(a==="kirim"){d.to=el("to").value;d.subject=el("subject").value;d.text=el("text").value;if(!confirm("Kirim email ke "+d.to+"?"))return}
  else if(a==="tambah"){d.from=el("from").value;d.to=el("dest").value}
  else{if(a==="hapus"&&!confirm("Hapus aturan "+x.from+"?"))return;d.id=x.id;d.enabled=!x.enabled}
  b.disabled=true;say(k,"Memproses…");
  call(d).then(function(){
    if(a==="kirim"){el("subject").value="";el("text").value="";say(k,"Diterima Brevo untuk dikirim.")}
    else{say(k,"Tersimpan.");if(a==="tambah")el("from").value="";load()}
  }).catch(function(e){say(k,"Gagal: "+e.message)}).then(function(){b.disabled=false});
});
new MutationObserver(function(){if(!view.hidden)load()}).observe(view,{attributes:true,attributeFilter:["hidden"]});
})();
JS
sed -i "s#__URL__#$URL#" js/admin-mail.js

python3 - <<'PY'
import re
def edit(path, pairs):
    s = open(path, encoding="utf-8").read()
    for marker, old, new in pairs:
        if marker in s: continue
        if old not in s: raise SystemExit("Tidak cocok di %s: %s" % (path, old))
        s = s.replace(old, new, 1)
    open(path, "w", encoding="utf-8").write(s)
edit("js/rbac-core.js", [('email:"owner"', 'push:"owner",', 'push:"owner",email:"owner",')])
edit("js/admin.js", [('email:"Email"', 'VIEW_TITLES={', 'VIEW_TITLES={email:"Email",'),
                     ('"push","email"]', '"ai","push"]', '"ai","push","email"]')])
edit("js/admin-access.js", [("admNavEmail", 'var chip=document.getElementById("rbRole")',
    'var ne=document.getElementById("admNavEmail");if(ne)ne.hidden=!R.canView(ADMIN,"email");\n  var chip=document.getElementById("rbRole")')])
edit("index.html", [
    ('id="admNavEmail"', '<button data-v="push" id="admNavPush"',
     '<button data-v="email" id="admNavEmail" type="button" hidden><svg class="i" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg><span>Email</span></button>\n    <button data-v="push" id="admNavPush"'),
    ('id="v_email"', '<section id="v_push" hidden>',
     '<section id="v_email" hidden>\n  <div class="adm-hd"><div><h2>Email</h2><p class="meta">Hanya Pemilik.</p></div></div>\n  <div id="mailBody"></div>\n</section>\n\n<section id="v_push" hidden>'),
    ('js/admin-mail.js', '<script src="js/pwa.js"></script>', '<script src="js/admin-mail.js?v=1"></script>\n<script src="js/pwa.js"></script>')])
# naikkan versi supaya browser tidak memakai berkas lama
s = open("index.html", encoding="utf-8").read()
s = re.sub(r'(js/(?:rbac-core|admin-access|admin)\.js\?v=)[\w-]+', r'\g<1>email1', s)
open("index.html", "w", encoding="utf-8").write(s)
PY

git add js/admin-mail.js js/rbac-core.js js/admin.js js/admin-access.js index.html
git diff --cached --quiet || git commit -m "Menu Email untuk Pemilik" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01TAs8rbWidNMNtDB1gyZqcK"
git pull --rebase && git push
echo; echo "Selesai. Worker: $URL"
