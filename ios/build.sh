#!/bin/bash
# Builds the iPhone app on a Mac at GitHub and sends it to TestFlight (never to the App Store). Without the four secrets it only proves
# that the app builds and opens. Secrets: ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8, APPLE_TEAM_ID.
set -euo pipefail
cd "$(dirname "$0")"; umask 077; T="${RUNNER_TEMP:-/tmp}"; BUILD="${GITHUB_RUN_NUMBER:-1}"; ID=org.duckdns.blinkchat
missing=""; for v in ASC_KEY_ID ASC_ISSUER_ID ASC_KEY_P8 APPLE_TEAM_ID; do [ -n "${!v:-}" ] || missing="$missing $v"; done
project() { # the ready-made tool: Homebrew compiles it on Intel Macs, which takes many minutes
  if ! command -v xcodegen >/dev/null; then
    if curl -fsSL --retry 3 -m 120 https://github.com/yonaskolb/XcodeGen/releases/latest/download/xcodegen.zip -o "$T/xg.zip" && unzip -qo "$T/xg.zip" -d "$T/xg" && "$T/xg/xcodegen/bin/xcodegen" --version; then export PATH="$T/xg/xcodegen/bin:$PATH"; else brew install xcodegen; fi
  fi
  local x; x="$(ls -d /Applications/Xcode_26*.app 2>/dev/null | sort -V | tail -n 1 || true)"; if [ -n "$x" ] && ! [[ "$(xcodebuild -version)" == "Xcode 2"[67]* ]]; then export DEVELOPER_DIR="$x/Contents/Developer"; fi
  xcodebuild -version; xcodegen generate
}

if [ "${1:-}" = compile ]; then # a quick look: does it build for a real iPhone?
  project; xcodebuild -project BLINKCHAT.xcodeproj -scheme BLINKCHAT -configuration Release -destination 'generic/platform=iOS' -derivedDataPath "$T/dd" CODE_SIGNING_ALLOWED=NO -quiet build; echo "it builds"; exit 0
fi

if [ "${1:-}" = check ]; then # on a simulator, beside a server of its own with demo content: ios/trial.js is what it walks through
  project
  /usr/libexec/PlistBuddy -c 'Add :NSAppTransportSecurity dict' -c 'Add :NSAppTransportSecurity:NSAllowsArbitraryLoads bool true' Made/Info.plist   # that server has no https
  dev="$(xcrun simctl list devices available -j | python3 -c 'import json,sys; d=json.load(sys.stdin)["devices"]; a=[x for k in sorted(d) if "iOS" in k for x in d[k] if x["name"].startswith("iPhone")]; print(([x for x in a if x["name"].endswith("Pro")] or a)[-1]["udid"])')"
  xcrun simctl boot "$dev"   # starts while the app is built
  xcodebuild -project BLINKCHAT.xcodeproj -scheme BLINKCHAT -configuration Debug -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' -derivedDataPath "$T/dd" CODE_SIGNING_ALLOWED=NO ONLY_ACTIVE_ARCH=NO ARCHS="$(uname -m)" -quiet build
  xcrun simctl bootstatus "$dev" >/dev/null; O="$T/trial"; mkdir -p "$O"; date "+%T the simulator is up"
  xcrun simctl install "$dev" "$T/dd/Build/Products/Debug-iphonesimulator/BLINKCHAT.app"; for p in photos-add location microphone; do xcrun simctl privacy "$dev" grant "$p" "$ID" || true; done
  cp trial.mp4 "$(xcrun simctl get_app_container "$dev" "$ID" data)/tmp/sample.mov" || true   # what the camera films here: a simulator has none, and recording its screen now and then never ended
  (cd .. && exec node --disable-warning=ExperimentalWarning ios/trial.mjs "$dev" "$O" > "$O/server.log" 2>&1 < /dev/null) & srv=$!; trap 'kill "$srv" 2>/dev/null || true' EXIT   # a log of its own: node would leave this one unable to take the long pictures below
  for _ in $(seq 1 60); do [ -s "$O/ready.json" ] && break; sleep 1; done; cat "$O/server.log"
  walk() { # NAME JS SECONDS [COOKIE [ARGUMENTS OF THE APP...]]: opens the app, runs the steps in its page, waits for their answer
    SIMCTL_CHILD_BLINK_URL="$(node -p "require('$O/ready.json').url")" SIMCTL_CHILD_BLINK_COOKIE="${4-$(node -p "require('$O/ready.json').cookie")}" SIMCTL_CHILD_BLINK_JS="$2" \
      xcrun simctl launch --terminate-running-process --console-pty "$dev" "$ID" ${5+"${@:5}"} > "$O/$1.log" 2>&1 & local l=$!
    for _ in $(seq 1 "$3"); do grep -q '^TRIAL' "$O/$1.log" 2>/dev/null && break; kill -0 "$l" 2>/dev/null || break; sleep 1; done; date "+%T $1"; grep -E '^(TRIAL|BLINK)|rror' "$O/$1.log" | cut -c1-1500 || true; kill "$l" 2>/dev/null || true
  }
  walk steps "$(cat trial.js)" 360
  walk again "const ms = Math.round(performance.now()), was = document.documentElement.className; await new Promise((r) => setTimeout(r, 1500)); await fetch('/__shot/a-second-start'); return JSON.stringify({ was, ms, lens: document.documentElement.className, path: location.pathname, tab: !!document.querySelector('.tabbar.dark') });" 90
  xcrun simctl location "$dev" set 24.4672,39.6111 || true; walk new "$(cat trial-new.js)" 600 none -cam.first NO   # a new account, as on a phone that has never had the app: nothing kept, and no camera at the start
  for f in "$O"/*.jpg; do sips -Z 900 -s formatOptions 45 "$f" >/dev/null 2>&1; echo "::group::picture $(basename "$f")"; base64 -i "$f" | fold -w 4000; echo; echo "::endgroup::"; done   # only demo content: this log is public
  grep -q '"done":true' "$O/steps.log" && grep -q '"done":true' "$O/new.log" || { echo "::error::the app did not get through its steps"; exit 1; }; echo "it went through every step"; exit 0
fi

if [ "${1:-}" = touch ]; then # real taps on the simulator (ios/Touch), beside the same server: what does a finger do to the writing tool?
  project; /usr/libexec/PlistBuddy -c 'Add :NSAppTransportSecurity dict' -c 'Add :NSAppTransportSecurity:NSAllowsArbitraryLoads bool true' Made/Info.plist
  dev="$(xcrun simctl list devices available -j | python3 -c 'import json,sys; d=json.load(sys.stdin)["devices"]; a=[x for k in sorted(d) if "iOS" in k for x in d[k] if x["name"].startswith("iPhone")]; print(([x for x in a if x["name"].endswith("Pro")] or a)[-1]["udid"])')"; xcrun simctl list devices | grep "$dev"; defaults write com.apple.iphonesimulator ConnectHardwareKeyboard -bool false; xcrun simctl boot "$dev"
  xcodebuild build-for-testing -project BLINKCHAT.xcodeproj -scheme TOUCH -configuration Debug -destination "id=$dev" -derivedDataPath "$T/dd" CODE_SIGN_IDENTITY=- CODE_SIGNING_REQUIRED=NO DEVELOPMENT_TEAM= -quiet
  xcrun simctl bootstatus "$dev" >/dev/null; O="$T/trial"; mkdir -p "$O"; chmod 777 "$O"; date "+%T the simulator is up"; xcrun simctl install "$dev" "$T/dd/Build/Products/Debug-iphonesimulator/BLINKCHAT.app"; for p in photos-add location microphone camera; do xcrun simctl privacy "$dev" grant "$p" "$ID" || true; done
  (cd .. && exec node --disable-warning=ExperimentalWarning ios/trial.mjs "$dev" "$O" > "$O/server.log" 2>&1 < /dev/null) & srv=$!; trap 'kill "$srv" 2>/dev/null || true' EXIT
  for _ in $(seq 1 60); do [ -s "$O/ready.json" ] && break; sleep 1; done; cat "$O/server.log"
  TEST_RUNNER_BLINK_URL="$(node -p "require('$O/ready.json').url")" TEST_RUNNER_BLINK_COOKIE="$(node -p "require('$O/ready.json').cookie")" TEST_RUNNER_BLINK_JS_FILE="$PWD/touch.js" TEST_RUNNER_OUT="$O" \
    xcodebuild test-without-building -project BLINKCHAT.xcodeproj -scheme TOUCH -configuration Debug -destination "id=$dev" -derivedDataPath "$T/dd" > "$O/test.log" 2>&1 || true
  grep -E "error|failed|passed|NOTE|crash" "$O/test.log" | cut -c1-300 | tail -80; echo "::group::notes"; cat "$O/notes.txt" || true; echo "::endgroup::"
  for f in "$O"/*.jpg; do sips -Z 900 -s formatOptions 45 "$f" >/dev/null 2>&1; echo "::group::picture $(basename "$f")"; base64 -i "$f" | fold -w 4000; echo; echo "::endgroup::"; done; exit 0
fi

if [ -n "$missing" ]; then echo "::error::Missing secrets:$missing (repository Settings, Secrets and variables, Actions)"; exit 1; fi
APPLE_TEAM_ID="$(tr -d '[:space:]' <<< "$APPLE_TEAM_ID")"; ASC_KEY_ID="$(tr -d '[:space:]' <<< "$ASC_KEY_ID")"; ASC_ISSUER_ID="$(tr -d '[:space:]' <<< "$ASC_ISSUER_ID")"; export ASC_KEY_ID ASC_ISSUER_ID
KEY="$T/AuthKey.p8"; trap 'rm -f "$KEY"' EXIT; printf '%s\n' "$ASC_KEY_P8" > "$KEY"
ASC_KEY_FILE="$KEY" python3 asc.py prepare   # first, so that a wrong key is known in seconds
project
A="$T/App.xcarchive"
xcodebuild -project BLINKCHAT.xcodeproj -scheme BLINKCHAT -configuration Release -destination 'generic/platform=iOS' -archivePath "$A" CODE_SIGNING_ALLOWED=NO CURRENT_PROJECT_VERSION="$BUILD" -quiet archive
# The archive is unsigned, and Apple's signing reads what the app may do from its signature: a local signature carries the notifications
# permission, and the export replaces it with Apple's. Without this, phones never register for notifications.
APP="$A/Products/Applications/BLINKCHAT.app"
[ -f "$APP/ring-classic.wav" ] || { echo "::error::the ringtones are not in the app"; exit 1; }
python3 - "$T/e.plist" "$APPLE_TEAM_ID" "$ID" <<'PY'
import plistlib, sys
f, t, i = sys.argv[1:]
plistlib.dump({'application-identifier': f'{t}.{i}', 'com.apple.developer.team-identifier': t, 'aps-environment': 'production'}, open(f, 'wb'))
PY
cp "$T/e.plist" "$APP/archived-expanded-entitlements.xcent"; codesign --force --sign - --entitlements "$T/e.plist" "$APP"
export_app() {
  python3 - "$T/o.plist" "$1" "$APPLE_TEAM_ID" <<'PY'
import plistlib, sys
f, d, t = sys.argv[1:]
plistlib.dump({'method': 'app-store-connect', 'destination': d, 'signingStyle': 'automatic', 'teamID': t, 'manageAppVersionAndBuildNumber': False}, open(f, 'wb'))
PY
  xcodebuild -exportArchive -archivePath "$A" -exportOptionsPlist "$T/o.plist" -exportPath "$T/$1" -allowProvisioningUpdates -authenticationKeyPath "$KEY" -authenticationKeyID "$ASC_KEY_ID" -authenticationKeyIssuerID "$ASC_ISSUER_ID"
}
export_app export; mkdir "$T/signed"; unzip -q "$T"/export/*.ipa -d "$T/signed"
codesign -d --entitlements - --xml "$T"/signed/Payload/*.app 2>/dev/null | python3 -c 'import plistlib,sys; v=plistlib.loads(sys.stdin.buffer.read()).get("aps-environment"); print("notifications:", v); sys.exit(v != "production")' || { echo "::error::the signed app has no notifications permission; nothing was sent"; exit 1; }
ASC_KEY_FILE="$KEY" python3 asc.py wait 100
export_app upload; echo "::notice::BLINKCHAT build $BUILD was sent to TestFlight. Apple prepares it in about 10 to 30 minutes."
