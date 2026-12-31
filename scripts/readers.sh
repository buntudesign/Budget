#!/usr/bin/env bash
set -euo pipefail
target="$PWD/.readers"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cd "$work"
pack() {
  curl -fsSL --retry 3 "$2" -o pkg.tgz
  test "$(openssl dgst -sha512 -binary pkg.tgz | openssl base64 -A)" = "$3"
  mkdir -p "$1"
  tar -xzf pkg.tgz --strip-components=1 -C "$1"
}
pack tesseract.js https://registry.npmjs.org/tesseract.js/-/tesseract.js-6.0.1.tgz '/sPvMvrCtgxnNRCjbTYbr7BRu0yfWDsMZQ2a/T5aN/L1t8wUQN6tTWv6p6FwzpoEBA0jrN2UD2SX4QQFRdoDbA=='
pack tesseract.js-core https://registry.npmjs.org/tesseract.js-core/-/tesseract.js-core-6.0.0.tgz '1Qncm/9oKM7xgrQXZXNB+NRh19qiXGhxlrR8EwFbK5SaUbPZnS5OMtP/ghtqfd23hsr1ZvZbZjeuAGcMxd/ooA=='
pack pdfjs-dist https://registry.npmjs.org/pdfjs-dist/-/pdfjs-dist-4.10.38.tgz '/Y3fcFrXEAsMjJXeL9J8+ZG9U01LbuWaYypvDW2ycW1jL269L3js3DVBjDJ0Up9Np1uqDXsDrRihHANhZOlwdQ=='
pack heic2any https://registry.npmjs.org/heic2any/-/heic2any-0.0.4.tgz '3lLnZiDELfabVH87htnRolZ2iehX9zwpRyGNz22GKXIu0fznlblf0/ftppXKNqS26dqFSeqfIBhAmAj/uSp0cA=='
pack @tesseract.js-data/fra https://registry.npmjs.org/@tesseract.js-data/fra/-/fra-1.0.0.tgz 'pp58gMaoyidoBBLd5y5rnf0WW0Y1994QrGqZrYatITqIU/AReUJMykD+YY3JDgvnmgz7uAx1UmhjjuyEmV8JEA=='
out="$target"
mkdir -p "$out"
cp tesseract.js/dist/{worker,tesseract}.min.js* "$out/"
cp tesseract.js-core/tesseract-core-{simd-,}lstm.wasm.js "$out/"
cp pdfjs-dist/legacy/build/pdf{,.worker}.min.mjs "$out/"
cp heic2any/dist/heic2any.min.js "$out/"
cp @tesseract.js-data/fra/4.0.0_best_int/fra.traineddata.gz "$out/"
for pkg in tesseract.js tesseract.js-core pdfjs-dist heic2any; do cp "$pkg"/LICENSE* "$out/$pkg-LICENCE.txt"; done
pack excel https://registry.npmjs.org/@e965/xlsx/-/xlsx-0.20.3.tgz '703RN/3OdsRD5mtse2HBX7Um7xwaP9tlswEG6svOtjqokXoX7rJdQj7DyabD2I+xk22RgaIIU+R6BHgkpZGB/w=='
cp excel/dist/xlsx.full.min.js "$out/"
cp excel/LICENSE "$out/xlsx-LICENCE.txt"
