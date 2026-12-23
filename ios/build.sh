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
  xcodebuild -version; xcodegen generate
}

if [ "${1:-}" = check ]; then # on a simulator: does it start and stay open?
  project
  xcodebuild -project BLINKCHAT.xcodeproj -scheme BLINKCHAT -configuration Debug -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' -derivedDataPath "$T/dd" CODE_SIGNING_ALLOWED=NO -quiet build
  dev="$(xcrun simctl list devices available -j | python3 -c 'import json,sys; d=json.load(sys.stdin)["devices"]; print([x["udid"] for k in sorted(d) if "iOS" in k for x in d[k] if x["name"].startswith("iPhone")][-1])')"
  xcrun simctl boot "$dev"; xcrun simctl bootstatus "$dev" >/dev/null; xcrun simctl install "$dev" "$T/dd/Build/Products/Debug-iphonesimulator/BLINKCHAT.app"
  xcrun simctl launch "$dev" "$ID"; sleep 25; xcrun simctl spawn "$dev" launchctl list | grep "$ID" || { echo "::error::the app closed by itself"; exit 1; }
  xcrun simctl io "$dev" screenshot "$T/screen.png" >/dev/null 2>&1; echo "it opened and stayed open"; exit 0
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
