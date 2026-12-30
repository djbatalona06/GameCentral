#!/bin/sh
# Builds the web version into dist/. Needs Rust and: rustup target add wasm32-unknown-unknown
set -e
cd "$(dirname "$0")"
cargo build --release --target wasm32-unknown-unknown
rm -rf dist && mkdir dist && cp -r web/. dist/
cp target/wasm32-unknown-unknown/release/scrapball-pocket.wasm dist/
# The page needs a little JavaScript from the engine. It comes from the same versions Rust just built.
from() { cargo metadata --format-version 1 --offline --filter-platform wasm32-unknown-unknown | node -e 'const m=JSON.parse(require("fs").readFileSync(0));console.log(require("path").dirname(m.packages.find(p=>p.name===process.argv[1]).manifest_path))' "$1"; }
cat "$(from miniquad)/js/gl.js" "$(from quad-snd)/js/audio.js" > dist/engine.js
if command -v wasm-opt > /dev/null; then wasm-opt -Oz --all-features dist/scrapball-pocket.wasm -o dist/scrapball-pocket.wasm; fi
du -sh dist
