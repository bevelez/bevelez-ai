#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SRC="${SCRIPT_DIR}/gi_baker_v2.cpp"
OUT="${SCRIPT_DIR}/gi_baker_v2"

echo "[build_v2.sh] Compiling ${SRC} -> ${OUT} (C++20, -O3, -march=native, -pthread, -lz)..."
clang++ -O3 -march=native -std=c++20 -pthread -Wall -Wextra "${SRC}" -lz -o "${OUT}"
echo "[build_v2.sh] Build succeeded: ${OUT}"
