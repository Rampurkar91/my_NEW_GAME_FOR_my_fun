#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
mkdir -p "$SCRIPT_DIR/bin"

CXX_BIN="${CXX:-g++}"

"$CXX_BIN" -std=c++17 -O3 -Wall -Wextra \
  "$SCRIPT_DIR/src/CityGraph.cpp" \
  "$SCRIPT_DIR/src/VehicleFleet.cpp" \
  "$SCRIPT_DIR/src/LevelCampaign.cpp" \
  "$SCRIPT_DIR/src/main.cpp" \
  -o "$SCRIPT_DIR/bin/drc_engine"

"$CXX_BIN" -std=c++17 -O2 -Wall -Wextra \
  "$SCRIPT_DIR/src/CityGraph.cpp" \
  "$SCRIPT_DIR/src/VehicleFleet.cpp" \
  "$SCRIPT_DIR/src/LevelCampaign.cpp" \
  "$SCRIPT_DIR/tests/engine_tests.cpp" \
  -o "$SCRIPT_DIR/bin/drc_tests"

echo "[C++17 Engine] Built cpp-engine/bin/drc_engine and cpp-engine/bin/drc_tests"
