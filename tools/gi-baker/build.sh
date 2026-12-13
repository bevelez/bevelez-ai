#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SRC="${SCRIPT_DIR}/gi_baker.cpp"
OUT="${SCRIPT_DIR}/gi_baker"

echo "[build.sh] Compiling ${SRC} -> ${OUT} (C++20, -O3, -pthread, -lz)..."
clang++ -O3 -std=c++20 -pthread -Wall -Wextra -Wpedantic "${SRC}" -lz -o "${OUT}"
echo "[build.sh] Build succeeded: ${OUT}"
