#!/bin/bash
# the walk of the face filters in Safari on a simulator
set -euo pipefail; cd "$(dirname "$0")"; T="${RUNNER_TEMP:-/tmp}"; O="$T/web"; mkdir -p "$O"
x="$(ls -d /Applications/Xcode_26*.app 2>/dev/null | sort -V | tail -n 1 || true)"; if [ -n "$x" ] && [ "${ANY:-}" = "" ]; then export DEVELOPER_DIR="$x/Contents/Developer"; fi
xcrun simctl list devices available | head -40
dev="$(xcrun simctl list devices available -j | python3 -c 'import json,sys; d=json.load(sys.stdin)["devices"]; a=[x for k in sorted(d) if "iOS" in k for x in d[k] if x["name"].startswith("iPhone") and __import__("os").environ.get("IOS","iOS") in k]; print(([x for x in a if x["name"].endswith("Pro")] or a)[-1]["udid"])')"
date "+%T boot"; xcrun simctl boot "$dev" || true; node --disable-warning=ExperimentalWarning web.mjs "$dev" "$O" > "$O/server.log" 2>&1 < /dev/null & srv=$!; trap 'kill "$srv" 2>/dev/null || true' EXIT
xcrun simctl bootstatus "$dev" > /dev/null; date "+%T it is up"; for _ in $(seq 1 60); do [ -s "$O/ready" ] && break; sleep 1; done; xcrun simctl openurl "$dev" http://127.0.0.1:8123/__in || { sleep 20; xcrun simctl openurl "$dev" http://127.0.0.1:8123/__in; }
for i in $(seq 1 1300); do [ -s "$O/done.json" ] && break; [ $i = 60 ] && xcrun simctl io "$dev" screenshot --type=jpeg "$O/after-a-minute.jpg" || true; sleep 1; done; date "+%T over"; cat "$O/server.log"
for f in "$O"/*.jpg; do sips -Z 900 -s formatOptions 45 "$f" >/dev/null 2>&1; echo "::group::picture $(basename "$f")"; base64 -i "$f" | fold -w 4000; echo; echo "::endgroup::"; done
grep -q '"done":true' "$O/done.json"
