#!/bin/bash
# Safari on an iPhone simulator opens «بلينك» with a clip that has won, and the pictures go into the log (only demo content)
set -uo pipefail; O="${RUNNER_TEMP:-/tmp}/layer"; mkdir -p "$O"
dev="$(xcrun simctl list devices available -j | python3 -c 'import json,sys; d=json.load(sys.stdin)["devices"]; w="iOS-"+__import__("os").environ.get("WANT",""); a=[x for k in sorted(d) if w in k for x in d[k] if x["name"].startswith("iPhone")]; print(([x for x in a if x["name"].endswith("Pro")] or a)[-1]["udid"])')"
xcrun simctl list devices available | grep "$dev"; xcrun simctl boot "$dev"; node --disable-warning=ExperimentalWarning tools/layer/serve.mjs "$dev" "$O" > "$O/server.log" 2>&1 < /dev/null & srv=$!
xcrun simctl bootstatus "$dev" > /dev/null; sleep 1; dev="$(xcrun simctl list devices booted | grep -oE '[0-9A-F-]{36}' | head -1)"; date "+%T the simulator is up: $dev"; xcrun simctl list runtimes | grep iOS; for _ in $(seq 1 150); do [ -s "$O/ready" ] && break; sleep 1; done
xcrun simctl openurl "$dev" "http://127.0.0.1:8123/__in?who=m"; for i in $(seq 1 300); do grep -q '^DONE' "$O/say.log" 2>/dev/null && break; [ "$i" = 100 ] && [ ! -s "$O/say.log" ] && xcrun simctl openurl "$dev" "http://127.0.0.1:8123/__in?who=m"; sleep 1; done
date "+%T done"; cat "$O/server.log" "$O/say.log"; xcrun simctl io "$dev" screenshot --type=jpeg "$O/end.jpg" >/dev/null 2>&1; kill "$srv"
for f in "$O"/*.jpg; do sips -Z 1300 -s formatOptions 55 "$f" >/dev/null 2>&1; echo "::group::picture $(basename "$f")"; base64 -i "$f" | fold -w 4000; echo; echo "::endgroup::"; done
