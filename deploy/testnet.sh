#!/usr/bin/env bash
# Isi kunci Binance Futures TESTNET (uang mainan) di .env server tanpa menampilkannya. Jalankan: sudo bash deploy/testnet.sh
# Kunci dibuat di demo.binance.com. JANGAN isi kunci akun asli: bot hanya menghubungi alamat testnet.
set -eu
cd "$(dirname "$0")/.."
[ -f .env ] || { echo ".env tidak ada di $(pwd)"; exit 1; }
set_env(){ sed -i "/^$1=/d" .env; [ -z "$(tail -c1 .env)" ] || echo >> .env; printf '%s=%s\n' "$1" "$2" >> .env; }
read -rsp "API Key testnet (tidak ditampilkan): " KEY; echo
read -rsp "Secret Key testnet (tidak ditampilkan): " SECRET; echo
KEY=${KEY//[$'\r\n\t "\'']/}; SECRET=${SECRET//[$'\r\n\t "\'']/}
[ -n "$KEY" ] && [ -n "$SECRET" ] || { echo "Kunci kosong"; exit 1; }
set_env BINANCE_TESTNET_KEY "$KEY"; set_env BINANCE_TESTNET_SECRET "$SECRET"; chmod 600 .env
docker compose --profile bot up -d bot bot-monitor
echo "Tunggu sekitar 1 menit, lalu buka halaman bot, tab Futures: status testnet harus 'tersambung'."
