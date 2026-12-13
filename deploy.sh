#!/usr/bin/env bash
# Pemakaian: bash deploy.sh [nama-zip] ["pesan commit"]
# Tanpa argumen: memakai zip terbaru di folder ini. Zip ikut di-commit.
set -e

ZIP="${1:-$(ls -t *.zip 2>/dev/null | head -n1)}"
[ -z "$ZIP" ] && { echo "Tidak ada file zip di folder ini."; exit 1; }
PESAN="${2:-Update dari $ZIP}"

echo "Memakai: $ZIP"
unzip -o "$ZIP"
git add -A
git commit -m "$PESAN" || echo "Tidak ada perubahan untuk di-commit."
git pull --rebase
git push
echo "Selesai."
