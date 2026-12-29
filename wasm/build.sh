#!/bin/sh
# clang + wasm-ld, nothing else. The module is stored as base64 so that pages, workers and tests load it the same way.
cd "$(dirname "$0")"
clang --target=wasm32 -O3 -ffast-math -msimd128 -mbulk-memory -nostdlib -fno-builtin-memcpy -Wl,--no-entry -Wl,--export-memory -Wl,-z,stack-size=65536 -o light.wasm light.c
{ printf "// built from wasm/light.c by wasm/build.sh\nexport default '"; base64 -w0 light.wasm; printf "';\n"; } > ../js/lightwasm.js
ls -l light.wasm
