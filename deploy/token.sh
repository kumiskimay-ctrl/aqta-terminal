#!/usr/bin/env bash
# Ganti token Upstash. Token dites (harus bisa menulis) sebelum disimpan.
cd "$(dirname "$0")/.." || exit 1
URL=$(grep '^UPSTASH_REDIS_REST_URL=' .env | cut -d= -f2-)
while true; do
  read -rsp "Tempel token Upstash (yang BUKAN Read-Only), lalu Enter: " IN; echo
  [ -z "$IN" ] && { echo "Dibatalkan."; exit 1; }
  OK=
  for T in $(printf %s "$IN" | grep -oE '[A-Za-z0-9_+/=-]{30,}'); do
    n=${#T}; h=$((n/2))
    for C in "$T" "${T:0:$h}"; do
      R=$(curl -s -m 10 -H "Authorization: Bearer $C" "$URL/set/aqta:cek-token/1/EX/10")
      [ "$R" = '{"result":"OK"}' ] && { OK=$C; break 2; }
    done
  done
  [ -n "$OK" ] && break
  echo "BELUM BENAR: token ini tidak bisa menulis. Hilangkan centang Read-Only, salin lagi."
done
sed -i "s|^UPSTASH_REDIS_REST_TOKEN=.*|UPSTASH_REDIS_REST_TOKEN=$OK|" .env
echo "TOKEN BENAR, tersimpan."
docker compose up -d aqta && sleep 10 && ./deploy/cron.sh markets && ./deploy/cadangan.sh && echo JADWAL-OK
