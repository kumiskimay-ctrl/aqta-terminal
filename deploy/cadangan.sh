#!/usr/bin/env bash
# Pakai: cadangan.sh            -> simpan cadangan ke /opt/aqta/cadangan
#        cadangan.sh pulihkan cadangan/aqta-YYYY-MM-DD.json.gz
set -eu
cd "$(dirname "$0")/.."
mkdir -p cadangan && chmod 700 cadangan
if [ "${1:-simpan}" = "pulihkan" ]; then set -- pulihkan "/kerja/$2"; else set -- simpan /kerja/cadangan; fi
docker run --rm --env-file .env -v "$PWD":/kerja -w /kerja node:22-alpine node deploy/cadangan.mjs "$@"
