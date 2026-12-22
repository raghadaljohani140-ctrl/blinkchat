#!/usr/bin/env bash
# BLINKCHAT: install on this server, or update to the newest version on GitHub. The same line does both:
#
#   bash <(curl -fsSL https://raw.githubusercontent.com/raghadaljohani140-ctrl/blinkchat/main/get.sh)
#
# It downloads the code into a temporary folder and hands over to server.sh, which does the checks and the work.
set -euo pipefail
main() {
  local repo="${BLINK_REPO:-raghadaljohani140-ctrl/blinkchat}" branch="${BLINK_BRANCH:-main}" t f
  stop() { printf '\nSTOPPED: %s\nNothing was changed.\n' "$*" >&2; exit 1; }
  [ "$(id -u)" = 0 ] || stop "please run this as root (the DigitalOcean console already is root)."
  for t in docker curl tar gzip awk; do command -v "$t" >/dev/null 2>&1 || stop "'$t' is not installed on this server."; done
  TMP_DIR="$(mktemp -d /tmp/blinkchat.XXXXXX)"; trap 'rm -rf -- "${TMP_DIR:?}"' EXIT
  printf 'Downloading BLINKCHAT from GitHub...\n'
  curl -fsSL --retry 3 -m 180 "${BLINK_TARBALL:-https://codeload.github.com/$repo/tar.gz/refs/heads/$branch}" -o "$TMP_DIR/code.tgz" || stop "could not download from github.com/$repo."
  mkdir "$TMP_DIR/code"; tar -xzf "$TMP_DIR/code.tgz" -C "$TMP_DIR/code" --strip-components=1 || stop "the download is not complete. Try again."
  for f in server.sh docker-compose.yml Dockerfile package.json server/index.js public/index.html; do [ -f "$TMP_DIR/code/$f" ] || stop "the download is missing $f. Try again."; done
  bash "$TMP_DIR/code/server.sh" install "$TMP_DIR/code"
}
main "$@"
