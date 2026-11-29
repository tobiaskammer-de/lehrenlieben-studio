#!/bin/sh
# Holt eine VDO.Ninja-Version nach upstream/ und baut neu.
# Aufruf: tools/update.sh v30.2
set -e
cd "$(dirname "$0")/.."
VERSION="${1:?Version angeben, z. B. v30.2}"
rm -rf upstream.neu
git clone -q --depth 1 --branch "$VERSION" https://github.com/steveseguin/vdo.ninja upstream.neu
rm -rf upstream.neu/.git
rm -rf upstream && mv upstream.neu upstream
echo "$VERSION" > UPSTREAM_VERSION
python3 tools/bauen.py
echo "Fertig. Jetzt lokal prüfen (npm run dev), dann erst deployen."
