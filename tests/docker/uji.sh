#!/usr/bin/env bash
# Uji container sungguhan: jalan, crash, koneksi putus, pekerja ganda, Docker dinyalakan ulang. Untuk CI, bukan server.
set -u
cd "$(dirname "$0")/../.."
touch .env
export COMPOSE_PROJECT_NAME=ujibot
dc(){ docker compose --profile bot -f docker-compose.yml -f tests/docker/compose.test.yml "$@"; }
fail(){ echo "::error::GAGAL: $1"; dc ps -a; dc logs --tail 60 bot bot-monitor; exit 1; }
ok(){ echo "::notice::LULUS: $1"; }
wait_for(){ for _ in $(seq "$2"); do eval "$1" >/dev/null 2>&1 && return 0; sleep 2; done; return 1; }
data(){ dc exec -T bot cat "/data/$1"; }
json(){ data "$1" | python3 -c "import json,sys; d=json.load(sys.stdin); print($2)"; }
fresh='[ $(( $(date +%s) - $(json status.json "int(d[\"at\"]/1000)") )) -lt 12 ]'
healthy='[ "$(docker inspect -f "{{.State.Health.Status}}" $(dc ps -q bot))" = healthy ]'

dc up -d bot bot-monitor || fail "container tidak bisa dijalankan"
wait_for "$healthy" 100 || fail "bot tidak menjadi sehat"
ok "container jalan dan sehat"
wait_for "$fresh" 20 || fail "tidak ada detak"
[ "$(json status.json 'd["scanned"]')" = 3 ] || fail "seluruh koin ramai tidak dipindai"
data decisions.jsonl | grep -q BTC || fail "keputusan tidak tercatat"
ok "pindai pasar, keputusan, dan detak"
dc exec -T bot cat /tmp/telegram.log | grep -q "menyala pertama kali" || fail "pesan menyala tidak terkirim"

# simulasikan posisi terbuka, lalu matikan paksa prosesnya
dc stop bot >/dev/null
dc run --rm --no-deps -T bot node -e '
  const fs=require("fs"), f="/data/state-paper.json", s=JSON.parse(fs.readFileSync(f));
  s.positions={BTC:{qty:0.5,entry:290,stop:1,target:9999,high:300,mark:300,partial:false,openedAt:1},SOL:{qty:0.3,entry:290,stop:1,target:9999,high:300,mark:300,partial:false,openedAt:1}}; s.cash=768;
  fs.writeFileSync(f,JSON.stringify(s))' || fail "tidak bisa menyiapkan posisi"
dc start bot >/dev/null
wait_for "$fresh" 40 || fail "tidak jalan lagi setelah stop/start"
dc logs bot | grep -q "berhenti dengan rapi" || fail "SIGTERM tidak ditangani"
ok "stop/start rapi, posisi tetap ada: $(json state-paper.json 'list(d["positions"])')"

before=$(docker inspect -f '{{.RestartCount}}' "$(dc ps -q bot)")
dc exec -T bot sh -c 'pkill -9 -f "^node .*bot/worker"'
wait_for "[ \$(docker inspect -f '{{.RestartCount}}' \$(dc ps -q bot)) -gt $before ]" 30 || fail "tidak dinyalakan ulang setelah crash"
sleep 5
wait_for "$fresh" 60 || fail "tidak pulih setelah crash"
[ "$(json state-paper.json 'd["positions"]["BTC"]["qty"]')" = 0.5 ] && [ "$(json state-paper.json 'd["positions"]["SOL"]["qty"]')" = 0.3 ] || fail "posisi hilang setelah crash"
ok "crash: dinyalakan ulang otomatis, posisi dan saldo utuh"

out=$(timeout 30 docker compose --profile bot -f docker-compose.yml -f tests/docker/compose.test.yml run --rm --no-deps -T --name kedua bot 2>&1); docker rm -f kedua >/dev/null 2>&1
echo "$out" | grep -q "pekerja lain memegang kunci" || fail "pekerja kedua tidak ditahan"
ok "pekerja kedua hanya menunggu, tidak ada proses trading ganda"

dc exec -T bot touch /data/STOP
wait_for '[ "$(json state-paper.json "len(d[\"positions\"])")" = 0 ]' 20 || fail "darurat tidak menutup posisi"
sleep 8
[ "$(data ledger-paper.jsonl | grep -c 'tombol darurat')" = 2 ] || fail "transaksi ganda atau hilang"
dc exec -T bot grep -q "JUAL BTC" /tmp/telegram.log || fail "notifikasi transaksi tidak terkirim"
dc exec -T bot grep -q "RISIKO" /tmp/telegram.log || fail "peringatan risiko tidak terkirim"
dc exec -T bot rm /data/STOP
ok "order simulasi, PnL, tombol darurat, dan notifikasi (Telegram tiruan): tepat satu transaksi per koin (2 koin)"

dc exec -T bot touch /data/OFFLINE
wait_for '[ -n "$(json status.json "d[\"error\"]")" ]' 30 || fail "koneksi putus tidak tercatat"
sleep 10
[ "$(docker inspect -f '{{.State.Running}}' "$(dc ps -q bot)")" = true ] || fail "bot mati saat koneksi putus"
dc exec -T bot rm /data/OFFLINE
wait_for '[ -z "$(json status.json "d[\"error\"]")" ]' 30 || fail "tidak pulih setelah koneksi kembali"
# pesan galat dikirim setelah 3 putaran gagal berturut-turut; lamanya putaran saat putus tidak tetap
wait_for 'dc exec -T bot grep -q "ERROR" /tmp/telegram.log' 30 || fail "galat tidak dikabarkan"
dc exec -T bot grep -q "Pulih" /tmp/telegram.log || fail "pemulihan tidak dikabarkan"
ok "koneksi terputus: bot tetap hidup, mengabari, lalu pulih"

count(){ dc exec -T bot-monitor sh -c "grep -c $1 /tmp/telegram.log || true"; }
off=$(count OFFLINE); on=$(count ONLINE)
dc stop bot >/dev/null
wait_for "[ \$(count OFFLINE) -gt ${off:-0} ]" 40 || fail "pemantau tidak mengabari bot offline"
dc start bot >/dev/null
wait_for "[ \$(count ONLINE) -gt ${on:-0} ]" 40 || fail "pemantau tidak mengabari bot kembali"
ok "pemantau mengabari OFFLINE dan ONLINE"

trades=$(json state-paper.json 'd["closed"]'); cash=$(json state-paper.json 'd["cash"]')
sudo systemctl restart docker || fail "tidak bisa menyalakan ulang Docker"
wait_for 'docker info' 30
wait_for "$fresh" 90 || fail "bot tidak menyala sendiri setelah Docker dinyalakan ulang"
[ "$(json state-paper.json 'd["closed"]')" = "$trades" ] && [ "$(json state-paper.json 'd["cash"]')" = "$cash" ] || fail "data berubah setelah restart"
ok "Docker dinyalakan ulang (pengganti reboot): menyala sendiri, data utuh"
dc down -v >/dev/null
