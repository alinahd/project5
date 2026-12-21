#!/bin/bash
# Double-click to start the final product. Keep this window open. It never stops other programs.
cd "$(dirname "$0")" || exit 1
( sleep 2; curl -s -o /dev/null http://localhost:5400/api/status && open "http://localhost:5400" ) &
PORT=5400 node server/index.js
