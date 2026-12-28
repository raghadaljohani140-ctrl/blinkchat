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
  { cat <<'S'
import AVFoundation
final class T { var kept: [AVAudioPCMBuffer] = []; let line = DispatchQueue(label: "x")
S
  sed -n '/private func pcm()/,/^    }/p' App/Voice.swift | sed 's/private func/func/'
  cat <<'S'
}
func one(_ rate: Double, _ hz: Double) {
  let t = T(), f = AVAudioFormat(standardFormatWithSampleRate: rate, channels: 1)!, total = Int(rate * 4)
  var at = 0
  while at < total { let n = min(4800, total - at), b = AVAudioPCMBuffer(pcmFormat: f, frameCapacity: AVAudioFrameCount(n))!; b.frameLength = AVAudioFrameCount(n); for i in 0..<n { let s = Double(at + i) / rate, on = s > 1 && s < 2.5; b.floatChannelData![0][i] = Float((on ? 0.3 : 0.0004) * sin(2 * .pi * hz * s)) }; t.kept.append(b); at += n }
  let d = Data(base64Encoded: t.pcm())!, x = d.withUnsafeBytes { Array($0.bindMemory(to: Int16.self)) }
  var cross = 0; for i in 1..<x.count where (x[i - 1] < 0) != (x[i] < 0) { cross += 1 }
  let loud = x.filter { $0 > 3000 || $0 < -3000 }.count
  print("PCM", rate, hz, "bytes", d.count, "secs", Double(x.count) / 16000, "top", x.max()!, "crossings a second", Double(cross) / 1.5 / 2, "loud", Double(loud) / 16000)
}
one(48000, 440); one(44100, 440); one(24000, 440); one(16000, 440); one(48000, 200)
let e = T(); print("PCM empty", e.pcm().count)
S
  } > "$T/pcm.swift"; swift "$T/pcm.swift" || true
  project; xcodebuild -project BLINKCHAT.xcodeproj -scheme BLINKCHAT -configuration Release -destination 'generic/platform=iOS' -derivedDataPath "$T/dd" CODE_SIGNING_ALLOWED=NO -quiet build; for l in en ar; do [ -s "$T/dd/Build/Products/Release-iphoneos/BLINKCHAT.app/$l.lproj/InfoPlist.strings" ] && [ -s "$T/dd/Build/Products/Release-iphoneos/BLINKCHAT.app/$l.lproj/Localizable.strings" ] || { echo "::error::the words in $l are not in the app"; exit 1; }; done; echo "it builds"; exit 0
fi

if [ "${1:-}" = check ]; then # on a simulator, beside a server of its own with demo content: ios/trial.js is what it walks through
  project
  /usr/libexec/PlistBuddy -c 'Add :NSAppTransportSecurity dict' -c 'Add :NSAppTransportSecurity:NSAllowsArbitraryLoads bool true' Made/Info.plist   # that server has no https
  dev="$(xcrun simctl list devices available -j | python3 -c 'import json,sys; d=json.load(sys.stdin)["devices"]; a=[x for k in sorted(d) if "iOS" in k for x in d[k] if x["name"].startswith("iPhone")]; print(([x for x in a if x["name"].endswith("Pro")] or a)[-1]["udid"])')"
  xcrun simctl boot "$dev"   # starts while the app is built
  xcodebuild -project BLINKCHAT.xcodeproj -scheme BLINKCHAT -configuration Debug -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' -derivedDataPath "$T/dd" CODE_SIGNING_ALLOWED=NO ONLY_ACTIVE_ARCH=NO ARCHS="$(uname -m)" -quiet build
  xcrun simctl bootstatus "$dev" >/dev/null; O="$T/trial"; mkdir -p "$O"; date "+%T the simulator is up"
  xcrun simctl install "$dev" "$T/dd/Build/Products/Debug-iphonesimulator/BLINKCHAT.app"; for p in photos-add location microphone; do xcrun simctl privacy "$dev" grant "$p" "$ID" || true; done
  (cd .. && exec node --disable-warning=ExperimentalWarning ios/trial.mjs "$dev" "$O" > "$O/server.log" 2>&1 < /dev/null) & srv=$!; trap 'kill "$srv" 2>/dev/null || true' EXIT   # a log of its own: node would leave this one unable to take the long pictures below
  for _ in $(seq 1 60); do [ -s "$O/ready.json" ] && break; sleep 1; done; cat "$O/server.log"
  speak=ar   # the language of the phone: the steps press buttons by their Arabic words
  walk() { # NAME JS SECONDS [COOKIE [ARGUMENTS OF THE APP...]]: opens the app, runs the steps in its page, waits for their answer
    if [ -s only.txt ] && ! grep -qw "$1" only.txt; then echo 'left out {"done":true}' > "$O/$1.log"; return; fi   # on a side branch: only some of them, to be sooner done
    SIMCTL_CHILD_BLINK_URL="$(node -p "require('$O/ready.json').url")" SIMCTL_CHILD_BLINK_COOKIE="${4-$(node -p "require('$O/ready.json').cookie")}" SIMCTL_CHILD_BLINK_JS="$2" \
      xcrun simctl launch --terminate-running-process --console-pty "$dev" "$ID" ${speak:+-AppleLanguages "($speak)"} ${5+"${@:5}"} > "$O/$1.log" 2>&1 & local l=$!
    for _ in $(seq 1 "$3"); do grep -q '^TRIAL' "$O/$1.log" 2>/dev/null && break; kill -0 "$l" 2>/dev/null || break; sleep 1; done; date "+%T $1"; grep -E '^(TRIAL|BLINK)|rror' "$O/$1.log" | cut -c1-5000 || true; kill "$l" 2>/dev/null || true
  }
  walk steps "$(cat trial.js)" 360
  walk again "const ms = Math.round(performance.now()), was = document.documentElement.className; await new Promise((r) => setTimeout(r, 1500)); await fetch('/__shot/a-second-start'); return JSON.stringify({ was, ms, lens: document.documentElement.className, path: location.pathname, tab: !!document.querySelector('.tabbar.dark') });" 90
  walk turn "$(cat trial-turn.js)" 300 "$(node -p "require('$O/ready.json').cookie")" -cam.slow 4   # the camera turned round
  walk film "$(cat trial-film.js)" 400 "$(node -p "require('$O/ready.json').cookie")" -cam.slow 1 -cam.gap 0.2   # the camera turned round while it films; its tone stops for a moment then
  walk on "$(cat trial-on.js)" 200   # «بلينك» goes on by itself
  walk clips "$(cat trial-clips.js)" 240   # the clips of a person one after the other: how long a touch waits for its picture
  walk album "$(cat trial-album.js)" 260   # a video out of the phone's album, filmed upright
  walk shy "window.__walk = 'shy-'; $(cat trial-album.js)" 260 "$(node -p "require('$O/ready.json').cookie")" -page.shy YES   # the same where no video may begin by itself
  xcrun simctl spawn "$dev" notifyutil -s com.apple.system.lowpowermode 1 -p com.apple.system.lowpowermode || true; walk low "window.__walk = 'low-'; $(cat trial-album.js)" 260; xcrun simctl spawn "$dev" notifyutil -s com.apple.system.lowpowermode 0 -p com.apple.system.lowpowermode || true   # and on a phone that saves its battery, if the simulator can play one
  walk walk "$(cat trial-walk.js)" 200   # the character at the head of a page
  walk voice "$(cat trial-voice.js)" 200   # what the character says and hears
  tcc="$HOME/Library/Developer/CoreSimulator/Devices/$dev/data/Library/TCC/TCC.db"; sqlite3 "$tcc" "create temp table t as select * from access where service='kTCCServiceMicrophone' and client='$ID'; update t set service='kTCCServiceSpeechRecognition'; insert or replace into access select * from t; select service, client, auth_value from access;" || true
  walk hear "$(cat trial-hear.js)" 120   # its ear
  walk lens "$(cat trial-lens.js)" 1000   # the row of filters, looks and games
  xcrun simctl addmedia "$dev" "$O/friends.vcf"; xcrun simctl privacy "$dev" revoke contacts "$ID"; walk refused "$(cat trial-book.js)" 120   # the address book: refused, and then all of it
  xcrun simctl privacy "$dev" grant contacts "$ID"; walk book "$(cat trial-book.js)" 200
  walk peek "$(cat trial-peek.js)" 300   # a picture of the screen, a link from outside, and a clip that lives in a store like R2. Before the new account, whose session stays in the app
  xcrun simctl location "$dev" set 24.4672,39.6111 || true; walk new "$(cat trial-new.js)" 600 none -cam.first NO   # a new account, as on a phone that has never had the app: nothing kept, and no camera at the start
  walk kept "$(cat trial-kept.js)" 200 ""   # the new account, whose session is still in the app, signs out, stays on the phone, and comes back
  if [ -s only.txt ] && ! grep -q lang only.txt; then langs=; echo 'left out {"done":true}' | tee "$O/lang-en.log" > "$O/lang-ar.log"; else langs='en ar'; fi
  for speak in $langs; do   # a phone in English, and one in Arabic: the app's own page when there is no connection, the page, and what iOS asks
    xcrun simctl shutdown "$dev" || true; xcrun simctl boot "$dev"; xcrun simctl bootstatus "$dev" >/dev/null
    xcrun simctl spawn "$dev" defaults write "Apple Global Domain" AppleLanguages -array "$speak"; xcrun simctl spawn "$dev" defaults write "Apple Global Domain" AppleLocale "${speak}_SA"
    xcrun simctl shutdown "$dev"; xcrun simctl boot "$dev"; xcrun simctl bootstatus "$dev" >/dev/null; xcrun simctl privacy "$dev" reset contacts "$ID" || true
    SIMCTL_CHILD_BLINK_URL=http://127.0.0.1:64999/ xcrun simctl launch --terminate-running-process "$dev" "$ID" >/dev/null || true; sleep 14; xcrun simctl io "$dev" screenshot --type=jpeg "$O/z-offline-$speak.jpg" >/dev/null 2>&1 || true
    l=$speak; speak=; walk "lang-$l" "$(cat trial-lang.js)" 150
  done
  for f in "$O"/*.jpg; do [ -e "$f" ] || continue; sips -Z 900 -s formatOptions 45 "$f" >/dev/null 2>&1; echo "::group::picture $(basename "$f")"; base64 -i "$f" | fold -w 4000; echo; echo "::endgroup::"; done   # only demo content: this log is public
  grep -q '"done":true' "$O/steps.log" && grep -q '"done":true' "$O/turn.log" && grep -q '"done":true' "$O/film.log" && grep -q '"done":true' "$O/new.log" && grep -q '"done":true' "$O/peek.log" && grep -q '"done":true' "$O/on.log" && grep -q '"done":true' "$O/lens.log" && grep -q '"done":true' "$O/walk.log" && grep -q '"done":true' "$O/album.log" && grep -q '"done":true' "$O/shy.log" && grep -q '"done":true' "$O/kept.log" && grep -q '"done":true' "$O/refused.log" && grep -q '"done":true' "$O/book.log" && grep -q '"done":true' "$O/lang-en.log" && grep -q '"done":true' "$O/lang-ar.log" || { echo "::error::the app did not get through its steps"; exit 1; }; echo "it went through every step"; exit 0
fi

if [ -n "$missing" ]; then echo "::error::Missing secrets:$missing (repository Settings, Secrets and variables, Actions)"; exit 1; fi
APPLE_TEAM_ID="$(tr -d '[:space:]' <<< "$APPLE_TEAM_ID")"; ASC_KEY_ID="$(tr -d '[:space:]' <<< "$ASC_KEY_ID")"; ASC_ISSUER_ID="$(tr -d '[:space:]' <<< "$ASC_ISSUER_ID")"; export ASC_KEY_ID ASC_ISSUER_ID
KEY="$T/AuthKey.p8"; trap 'rm -f "$KEY"' EXIT; printf '%s\n' "$ASC_KEY_P8" > "$KEY"
ASC_KEY_FILE="$KEY" python3 asc.py prepare   # first, so that a wrong key is known in seconds
project
A="$T/App.xcarchive"
xcodebuild -project BLINKCHAT.xcodeproj -scheme BLINKCHAT -configuration Release -destination 'generic/platform=iOS' -archivePath "$A" CODE_SIGNING_ALLOWED=NO CURRENT_PROJECT_VERSION="$BUILD" BLINK_TEAM="$APPLE_TEAM_ID" -quiet archive
# The archive is unsigned, and Apple's signing reads what the app may do from its signature: a local signature carries the notifications
# permission, and the export replaces it with Apple's. Without this, phones never register for notifications.
APP="$A/Products/Applications/BLINKCHAT.app"
[ -f "$APP/ring-classic.wav" ] || { echo "::error::the ringtones are not in the app"; exit 1; }
python3 - "$T/e.plist" "$APPLE_TEAM_ID" "$ID" <<'PY'
import plistlib, sys
f, t, i = sys.argv[1:]
plistlib.dump({'application-identifier': f'{t}.{i}', 'com.apple.developer.team-identifier': t, 'aps-environment': 'production', 'com.apple.developer.associated-domains': ['applinks:blinkchat.duckdns.org']}, open(f, 'wb'))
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
codesign -d --entitlements - --xml "$T"/signed/Payload/*.app 2>/dev/null | python3 -c 'import plistlib,sys; e=plistlib.loads(sys.stdin.buffer.read()); v=e.get("aps-environment"); print("notifications:", v, "links:", e.get("com.apple.developer.associated-domains")); sys.exit(v != "production")' || { echo "::error::the signed app has no notifications permission; nothing was sent"; exit 1; }
ASC_KEY_FILE="$KEY" python3 asc.py wait 100
export_app upload; echo "::notice::BLINKCHAT build $BUILD was sent to TestFlight. Apple prepares it in about 10 to 30 minutes."
