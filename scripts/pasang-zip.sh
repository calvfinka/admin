#!/usr/bin/env bash
# Pasang pembaruan dari zip ke repo ini dengan aman, satu perintah.
#   bash scripts/pasang-zip.sh boombastis-main.zip "pesan commit"
# Urutannya: tarik dulu perubahan terbaru dari GitHub, baru timpa dengan isi zip,
# build + tes (jika ada), commit, push. Ini mencegah push ditolak (rejected) dan konflik.
set -euo pipefail

ZIP_IN="${1:-}"; MSG="${2:-Pembaruan dari zip}"
if [ -z "$ZIP_IN" ] || [ ! -f "$ZIP_IN" ]; then
  echo "Pakai: bash scripts/pasang-zip.sh berkas.zip \"pesan commit\""; exit 1
fi
ZIP="$(cd "$(dirname "$ZIP_IN")" && pwd)/$(basename "$ZIP_IN")"
cd "$(git rev-parse --show-toplevel)"

if [ -d .git/rebase-merge ] || [ -d .git/rebase-apply ] || [ -f .git/MERGE_HEAD ]; then
  echo "Ada rebase/merge yang belum selesai. Jalankan dulu: git rebase --abort   (atau git merge --abort)"; exit 1
fi
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "Ada perubahan yang belum di-commit. Commit atau batalkan dulu, lalu ulangi."; git status --short | head; exit 1
fi

echo "1/5 Tarik perubahan terbaru dari GitHub..."
git pull --no-rebase --no-edit

echo "2/5 Buka zip dan timpa berkas..."
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
unzip -oq "$ZIP" -d "$TMP"
ROOT="$TMP"
if [ "$(find "$TMP" -mindepth 1 -maxdepth 1 | wc -l)" -eq 1 ] && [ -d "$(find "$TMP" -mindepth 1 -maxdepth 1)" ]; then
  ROOT="$(find "$TMP" -mindepth 1 -maxdepth 1)"
fi
cp -a "$ROOT"/. .

echo "3/5 Build dan tes..."
if [ -f scripts/build.mjs ]; then node scripts/build.mjs | tail -2; fi
if [ -f tests/check.mjs ]; then node tests/check.mjs | tail -3; fi
if [ -f tests/pwa.test.js ]; then node tests/pwa.test.js | tail -1; fi

echo "4/5 Commit..."
rm -f "$ZIP"
git add -A
if git diff --cached --quiet; then
  echo "Tidak ada perubahan untuk di-commit (zip sama dengan isi repo)."; exit 0
fi
git commit -q -m "$MSG"

echo "5/5 Push..."
if ! git push; then
  echo "Push ditolak, menarik lagi lalu coba sekali lagi..."
  git pull --no-rebase --no-edit
  git push
fi
echo "Selesai. Tunggu sekitar 1 menit sampai GitHub Pages menerbitkan (cek tab Actions)."
