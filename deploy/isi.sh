#!/usr/bin/env bash
# Isi .env di server lalu jalankan web. Jalankan: sudo bash deploy/isi.sh
cd "$(dirname "$0")/.." || exit 1
if [ -s .env ]; then cp -p .env ".env.lama-$(date +%s)"; fi
ask(){ read -rsp "$1: " v; echo >&2; v=${v//[$'\r\n\t "\'']/}; echo "   (${#v} karakter)" >&2; printf %s "$v"; }
r(){ openssl rand -hex 32; }
read -rp "Email Gmail kamu (admin): " ADM
GS=$(ask "1. Google Client Secret")
UU=$(ask "2. Upstash REST URL")
UT=$(ask "3. Upstash REST Token")
AK=$(ask "4. Kunci Gemini BARU (boleh kosong dulu)")
ES=$(ask "5. Etherscan API key (boleh kosong)")
VK=$(docker run --rm node:22-alpine node -e 'const e=require("crypto").createECDH("prime256v1");e.generateKeys();console.log("VAPID_PUBLIC_KEY="+e.getPublicKey("base64url"));console.log("VAPID_PRIVATE_KEY="+e.getPrivateKey("base64url"))')
umask 077
cat > .env <<E
APP_URL=https://aquantcore.com
ALLOWED_EMAILS=*
ADMIN_EMAILS=$ADM
PAYWALL=0
QRIS=1
QRIS_NOTIFY_SECRET=$(r)
AUTH_SECRET=$(r)
CRON_SECRET=$(r)
INGEST_TOKEN=$(r)
GOOGLE_CLIENT_ID=408017259024-bv0jj6q84l3a040sf6ornsp82g0igj52.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=$GS
UPSTASH_REDIS_REST_URL=$UU
UPSTASH_REDIS_REST_TOKEN=$UT
AI_API_KEY=$AK
ETHERSCAN_API_KEY=$ES
AI_PROVIDER=openai
AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
AI_MODEL=gemini-3.5-flash-lite
AI_MODEL_FALLBACK=gemini-3.1-flash-lite,gemini-3.6-flash
AI_MAX_OUTPUT_TOKENS=4000
VAPID_SUBJECT=https://aquantcore.com
$VK
E
chmod 600 .env
echo "Database: $(curl -s -m 10 -H "Authorization: Bearer $UT" "$UU/ping")"
docker compose up -d aqta && sleep 8 && echo "Web: $(curl -s -m 20 -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/login)"
