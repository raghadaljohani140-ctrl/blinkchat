#!/bin/bash
# does Safari record what a canvas shows? on a simulator
set -uo pipefail; cd "$(dirname "$0")"; T="${RUNNER_TEMP:-/tmp}"; O="$T/lab.json"; rm -f "$O"
dev="$(xcrun simctl list devices available -j | python3 -c 'import json,sys,os; d=json.load(sys.stdin)["devices"]; w=os.environ.get("IOS","iOS"); a=[x for k in sorted(d) if w in k for x in d[k] if x["name"].startswith("iPhone")]; print((([x for x in a if x["name"].endswith("Pro")] or a)[-1])["udid"])')"
xcrun simctl boot "$dev" || true; node lab.mjs "$O" & srv=$!; trap 'kill "$srv" 2>/dev/null || true' EXIT; xcrun simctl bootstatus "$dev" > /dev/null; date "+%T it is up"
xcrun simctl openurl "$dev" http://127.0.0.1:8124/ || { sleep 20; xcrun simctl openurl "$dev" http://127.0.0.1:8124/; }
for i in $(seq 1 420); do [ -s "$O" ] && break; [ $((i % 120)) = 0 ] && xcrun simctl openurl "$dev" http://127.0.0.1:8124/; sleep 1; done; date "+%T over"; [ -s "$O" ]
