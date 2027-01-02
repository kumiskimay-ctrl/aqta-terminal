#!/usr/bin/env bash
# Cek pemindai dengan data bursa asli, di dalam container bot. Hanya membaca.
set -e
cd "$(dirname "$0")/.."
docker compose --profile bot exec -T bot node --import ./tests/_register.mjs bot/cek-data.mjs
