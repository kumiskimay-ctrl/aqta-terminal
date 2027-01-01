#!/usr/bin/env bash
# Isi Telegram di .env server tanpa menampilkan token. Jalankan: sudo bash deploy/telegram.sh
set -eu
cd "$(dirname "$0")/.."
[ -f .env ] || { echo ".env tidak ada di $(pwd)"; exit 1; }
set_env(){ sed -i "/^$1=/d" .env; [ -z "$(tail -c1 .env)" ] || echo >> .env; printf '%s=%s\n' "$1" "$2" >> .env; }
run(){ docker compose --profile bot run --rm --no-deps -T bot node --import ./tests/_register.mjs bot/worker.mjs "$1"; }
read -rsp "Token dari @BotFather (tidak ditampilkan): " TOKEN; echo
TOKEN=${TOKEN//[$'\r\n\t "\'']/}
[ -n "$TOKEN" ] || { echo "Token kosong"; exit 1; }
set_env TELEGRAM_BOT_TOKEN "$TOKEN"; chmod 600 .env
docker compose --profile bot build -q bot
echo "Kirim satu pesan apa saja ke bot Telegram Anda, lalu tekan Enter."; read -r _
run telegram-chat-id
read -rp "Salin angka chat id di atas: " CHAT
set_env TELEGRAM_CHAT_ID "${CHAT//[^0-9-]/}"
run telegram-test
docker compose --profile bot up -d bot bot-monitor
