#!/usr/bin/env bash
# Pasang atau perbarui bot latihan di VPS, lalu pastikan benar-benar jalan. Jalankan: sudo bash deploy/bot.sh
set -eu
cd "$(dirname "$0")/.."
[ -f .env ] || { echo "GAGAL: .env tidak ada di $(pwd)"; exit 1; }
if grep -q '^BOT_MODE=live' .env; then echo "GAGAL: BOT_MODE=live ada di .env. Skrip ini hanya untuk latihan."; exit 1; fi
systemctl enable --now docker >/dev/null 2>&1 || echo "PERINGATAN: tidak bisa memastikan Docker menyala saat VPS dihidupkan"
dc(){ docker compose --profile bot "$@"; }
dc up -d --build aqta bot bot-monitor
echo "Menunggu bot sehat (maksimal 6 menit)..."
for _ in $(seq 72); do
  state=$(docker inspect -f '{{.State.Health.Status}}' "$(dc ps -q bot)" 2>/dev/null || echo belum)
  [ "$state" = healthy ] && break
  sleep 5
done
dc ps
dc logs --tail 20 bot bot-monitor
echo "Docker saat boot: $(systemctl is-enabled docker 2>/dev/null || echo tidak diketahui)"
echo "Detak: $(curl -s -m 10 http://127.0.0.1:3000/api/bot/health || echo 'website tidak menjawab')"
grep -q '^TELEGRAM_CHAT_ID=.' .env && echo "Telegram: sudah diisi" || echo "Telegram: BELUM diisi (jalankan sudo bash deploy/telegram.sh)"
[ "${state:-}" = healthy ] && echo "BOT-OK" || { echo "GAGAL: bot belum sehat, kirim tulisan di atas"; exit 1; }
