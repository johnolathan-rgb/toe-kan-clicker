#!/bin/bash
set -eu
cd "$(dirname "$0")"
app="dist/mac-arm64/Toe-Kan Clicker.app"
if [[ ! -d "$app" ]]; then
  printf '%s\n' "Mac alpha not built. See the Night Garden instructions in README.md."
  exit 1
fi
open "$app"
