#!/usr/bin/env bash
# Pemanggil jadwal di server (pengganti GitHub Actions). Pakai: cron.sh <pekerjaan>
set -u
cd "$(dirname "$0")/.."
SECRET=$(grep -E '^CRON_SECRET=' .env | head -1 | cut -d= -f2- | tr -d '"\r')
BASE=http://127.0.0.1:3000
call() {
  code=$(curl -sS -o /tmp/aqta-cron.$$ -w "%{http_code}" --max-time 100 -H "Authorization: Bearer ${SECRET}" "$BASE$1") || code=000
  echo "$(date -u +%FT%TZ) $1 HTTP ${code} $(head -c 200 /tmp/aqta-cron.$$ 2>/dev/null | tr '\n\r' '  ')"
  body=$(cat /tmp/aqta-cron.$$ 2>/dev/null); rm -f /tmp/aqta-cron.$$
  [ "$code" -ge 200 ] && [ "$code" -lt 300 ]
}
case "${1:-}" in
  onchain) for c in ethereum bsc tron base arbitrum polygon optimism; do call "/api/cron/onchain-flow?chain=$c"; done ;;
  narrative) for i in 1 2 3 4 5 6 7 8; do call /api/cron/narrative || break; echo "$body" | grep -qE '"remaining":[1-9]' || break; sleep 3; done ;;
  flow) for i in 1 2 3 4 5 6; do call /api/cron/flow || break; echo "$body" | grep -q '"building":true' || break; sleep 3; done ;;
  push|markets|health|stocks-close|stocks-news|ai-warm) call "/api/cron/$1" ;;
  *) echo "pekerjaan tidak dikenal: ${1:-}"; exit 2 ;;
esac
