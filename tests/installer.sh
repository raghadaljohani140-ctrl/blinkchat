#!/usr/bin/env bash
# The real installer on real Docker, beside a small copy of the project it shares the server with: that project's own Caddy, and a site
# whose service is called «web». It needs root, ports 80 and 443 and /etc/hosts, so it is only for a throwaway machine (GitHub's runner).
set -euo pipefail
[ "${BLINK_THROWAWAY:-}" = 1 ] || { echo "Only for a throwaway machine. There, set BLINK_THROWAWAY=1"; exit 2; }
HERE="$(cd "$(dirname "$0")/.." && pwd)"; T="$(mktemp -d /tmp/blinktest.XXXXXX)"; A="$T/aqar"; IP="$(hostname -I | awk '{print $1}')"; BASE=https://blink.test
export BLINK_ROOT="$T/opt/blinkchat" BLINK_BIN="$T/blinkchat" BLINK_DOMAIN=blink.test BLINK_SLEEP=1 CURL_CA_BUNDLE="$T/ca.crt" NODE_EXTRA_CA_CERTS="$T/ca.crt"
export no_proxy="${no_proxy:-},.test" NO_PROXY="${NO_PROXY:-},.test"
F="$A/deploy/Caddyfile"; pass=0; fail=0
good() { pass=$((pass + 1)); printf '  ✓ %s\n' "$1"; }
bad() { fail=$((fail + 1)); printf '  ✗ %s\n' "$1"; if [ -n "${2:-}" ]; then printf '%s\n' "$2" | tail -n 25 | sed 's/^/      /'; fi; }
t() { local n="$1" o; shift; if o="$("$@" 2>&1)"; then good "$n"; else bad "$n" "$o"; fi; }            # must succeed
no() { local n="$1" w="$2" o; shift 2; if o="$("$@" 2>&1)"; then bad "$n (it went through)" "$o"; elif [[ "$o" == *"$w"* ]]; then good "$n"; else bad "$n (another reason)" "$o"; fi; }   # must stop, and say why
is() { if [ "$2" = "$3" ]; then good "$1"; else bad "$1" "wanted: $3"$'\n'"got:    $2"; fi; }
answers() { [ "$(curl -fsS -m 5 "$1")" = "$2" ]; }
api() { node "$HERE/tests/installer.mjs" "$1" "$BASE" "$T/state.json" "${@:2}"; }
install_from() { BLINK_TARBALL="file://$1" bash "$HERE/get.sh" < /dev/null; }
sum() { sha256sum "$1" | cut -d' ' -f1; }

echo "== the other project"
printf '%s aqar.test blink.test third.test\n203.0.113.7 other.test\n' "$IP" >> /etc/hosts
mkdir -p "$A/deploy"
cat > "$F" <<'CADDY'
{
	local_certs
	skip_install_trust
}

# Caddy: terminates HTTPS and passes requests to the application.
{$APP_DOMAIN} {
	encode zstd gzip

	reverse_proxy web:8000 {
		health_uri /healthz
		health_interval 30s
	}

	# the server's name and version are nobody's business
	header -Server
}

# >>> third (another project's block) >>>
third.test {
	respond "THIRD"
}
# <<< third <<<
CADDY
printf 'BIND=%s\n' "$IP" > "$A/.env" # only the machine's own address: GitHub's runner keeps a listener of its own at 127.0.0.2:443
cat > "$A/docker-compose.yml" <<'YML'
name: aqar
services:
  web:
    image: node:22-slim
    init: true
    command: ["node", "-e", "require('http').createServer((q, s) => s.end('AQAR')).listen(8000)"]
  caddy:
    image: caddy:2-alpine
    environment: { APP_DOMAIN: aqar.test }
    ports: ["${BIND}:80:80", "${BIND}:443:443"]
    volumes: ["./deploy/Caddyfile:/etc/caddy/Caddyfile:ro"]
YML
for n in 1 2 3 4 5 6; do   # on GitHub's machine port 443 is sometimes busy for a while
  docker compose -f "$A/docker-compose.yml" up -d --quiet-pull > "$T/log" 2>&1 && break
  [ "$n" != 6 ] || { cat "$T/log"; ss -tanp 'sport = :443 or sport = :80' || true; exit 1; }; docker compose -f "$A/docker-compose.yml" down > /dev/null 2>&1 || true; sleep 10   # a container that failed once starts without its network
done
for _ in $(seq 1 40); do docker exec aqar-caddy-1 cat /data/caddy/pki/authorities/local/root.crt > "$T/ca.crt" 2>/dev/null && [ -s "$T/ca.crt" ] && answers https://aqar.test/ AQAR 2>/dev/null && break; sleep 1; done
t "its site answers" answers https://aqar.test/ AQAR
FIRST="$(sum "$F")"; INODE="$(stat -c %i "$F")"; WEB_ID="$(docker inspect -f '{{.Id}} {{.State.StartedAt}}' aqar-web-1 aqar-caddy-1)"
( while :; do curl -fsS -m 5 https://aqar.test/ 2>&1 | grep -qx AQAR || date +%T >> "$T/down"; curl -fsS -m 5 https://third.test/ 2>&1 | grep -qx THIRD || echo "third $(date +%T)" >> "$T/down"; echo >> "$T/polls"; sleep 0.3; done ) & POLL=$!
trap 'kill "$POLL" 2>/dev/null || true' EXIT
tar -C "$HERE" --exclude=./.git --exclude=./node_modules --exclude=./data --transform 's,^\.,blinkchat-main,' -czf "$T/v1.tgz" .
mkdir "$T/v2"; tar -xzf "$T/v1.tgz" -C "$T/v2"; sed -i 's/"version": "[^"]*"/"version": "9.9.9"/' "$T/v2/blinkchat-main/package.json"; sed -i "s/VERSION = '[^']*'/VERSION = '9.9.9'/" "$T/v2/blinkchat-main/server/config.js"; tar -C "$T/v2" -czf "$T/v2.tgz" blinkchat-main
sed -i '1i throw new Error("a broken version");' "$T/v2/blinkchat-main/server/index.js"; tar -C "$T/v2" -czf "$T/v3.tgz" blinkchat-main

echo "== it stops before touching anything"
no "a domain that leads to another server" "does not point at this server" env BLINK_DOMAIN=other.test BLINK_TARBALL="file://$T/v1.tgz" bash "$HERE/get.sh"
docker run -d --name blinkchat-web node:22-slim sleep 60 > /dev/null; no "a name that belongs to someone else" "belongs to 'something else'" install_from "$T/v1.tgz"; docker rm -f blinkchat-web > /dev/null
no "too little memory" "MB of memory is free" env BLINK_MEMINFO=<(echo 'MemAvailable: 100000 kB') BLINK_TARBALL="file://$T/v1.tgz" bash "$HERE/get.sh"
no "a download that is not there" "could not download" install_from "$T/none.tgz"
is "the web server's file was not touched" "$(sum "$F")" "$FIRST"; t "nothing was left behind" test ! -e "$BLINK_ROOT"

echo "== install"
if SITE_URL=https://wrong.example PROXY_NETWORK=wrong install_from "$T/v1.tgz" > "$T/log" 2>&1; then good "the installer finished"; else bad "the installer finished" "$(cat "$T/log")"; fi
sed 's/^/      | /' "$T/log"; CODE="$(grep -oE 'Code +[0-9]{6}' "$T/log" | grep -oE '[0-9]{6}' || true)"
t "the site answers over https" curl -fsS -m 10 "$BASE/healthz"
is "the other project's part of the file is the same" "$(sed '/^# >>> blinkchat /,$d' "$F")" "$(cat "$BLINK_ROOT"/backups/caddy/Caddyfile.*)"
is "the file is still the same file (its inode)" "$(stat -c %i "$F")" "$INODE"
S0="$(date +%s)"; docker restart blinkchat-web > /dev/null; t "it stops and starts within seconds, without being killed" test "$(($(date +%s) - S0))" -lt 8; is "and it closed properly" "$(docker logs blinkchat-web 2>&1 | grep -c stopping)" 1; for _ in $(seq 1 20); do curl -fsS -m 3 "$BASE/healthz" > /dev/null 2>&1 && break; sleep 0.5; done
is "a variable of another project in the shell changes nothing" "$(SITE_URL=https://wrong.example "$BLINK_BIN" calls nonsense 2>&1 | grep -c 'blinkchat calls on' || true)$(docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' blinkchat-web | grep '^SITE_URL=')" "1SITE_URL=$BASE"
is "no port is published" "$(docker port blinkchat-web)" ""
is "it runs as an ordinary user, read-only, without privileges" "$(docker inspect -f '{{.Config.User}} {{.HostConfig.ReadonlyRootfs}} {{.HostConfig.CapDrop}} {{.HostConfig.Memory}}' blinkchat-web)" "node true [ALL] 536870912"
is "on the shared network it answers to its own name only" "$(docker inspect -f '{{range .NetworkSettings.Networks}}{{range .Aliases}}{{.}} {{end}}{{end}}' blinkchat-web | tr ' ' '\n' | sort -u | grep -c '^web$' || true)" "0"
n=0; for _ in $(seq 1 60); do answers https://aqar.test/ AQAR && n=$((n + 1)); done; is "the other site answers itself 60 times out of 60" "$n" 60

echo "== the app behind it"
t "the owner account is made with the code" api setup "$CODE"
t "live events pass through at once" api live
t "the account, its photo and the admin panel" api check first
no "a wrong setup code is no use afterwards" "409" api setup 000000
t "blinkchat status" "$BLINK_BIN" status
is "blinkchat code: none is needed now" "$("$BLINK_BIN" code | grep -c 'already exists')" 1
O="$("$BLINK_BIN" owner 2>&1 || true)"; t "blinkchat owner lets the owner back in" api back "$(printf '%s' "$O" | grep -oE 'Code +[0-9]{6}' | grep -oE '[0-9]{6}')"

echo "== backup, update, a broken update, restore"
t "a full backup" "$BLINK_BIN" backup; B="$(find "$BLINK_ROOT/backups" -name 'blinkchat-*.tar.gz' | head -n 1)"
is "it holds the database, the keys, the photo, the picture of the greeting and the app's sounds" "$(tar -tzf "$B" | grep -cE '^(backups/blinkchat-.*\.db\.gz|secret\.key|vapid\.json|media/../[A-Za-z0-9_-]+)$')" "$((5 + $(node -p "require('$HERE/server/sounds/list.json').length")))"
t "an update" install_from "$T/v2.tgz"; is "the new version runs" "$(curl -fsS "$BASE/healthz")" '{"ok":true,"version":"9.9.9"}'; t "accounts and photos are still there" api check first
no "a version that does not start" "the version before is running again" env BLINK_TRIES=6 BLINK_TARBALL="file://$T/v3.tgz" bash "$HERE/get.sh"
is "the version before answers" "$(curl -fsS "$BASE/healthz")" '{"ok":true,"version":"9.9.9"}'; t "accounts and photos are still there" api check first
t "something changes after the backup" api change second; t "it changed" api check second
no "restore asks first" "cancelled" bash -c "echo no | '$BLINK_BIN' restore '$B'"
t "restore" bash -c "echo RESTORE | '$BLINK_BIN' restore '$B'"; t "everything is as it was at the backup" api check first
head -c 2000 "$B" > "$T/cut.tar.gz"; no "a cut file is refused" "not a BLINKCHAT backup" bash -c "echo RESTORE | '$BLINK_BIN' restore '$T/cut.tar.gz'"

echo "== the web server's file"
t "web off" "$BLINK_BIN" web off; is "the file is as it was before the install" "$(sum "$F")" "$FIRST"; t "web on again" "$BLINK_BIN" web on; t "the site is back" curl -fsS -m 10 "$BASE/healthz"; t "web on twice does nothing" "$BLINK_BIN" web on; is "one block only" "$(grep -c '>>> blinkchat' "$F")" 1
"$BLINK_BIN" web off > /dev/null; printf 'broken.test {\n' >> "$F"; S="$(sum "$F")"; no "a file that is already broken is left alone" "a problem that was there before" "$BLINK_BIN" web on; is "it was not changed" "$(sum "$F")" "$S"
sed '$d' "$F" > "$T/f"; cat "$T/f" > "$F"   # written into the same file: the container sees it
# some updates replace the file instead: the container then goes on reading the older copy. Here the new one even lost a neighbour's block
awk '/^# >>> third /{s=1} !s{print} /^# <<< third <<<$/{s=0}' "$F" > "$F.new"; mv "$F.new" "$F"
"$BLINK_BIN" web on > "$T/log" 2>&1 || true; cat "$T/log" | sed 's/^/      | /'
t "after the file was replaced: our site answers" curl -fsS -m 10 "$BASE/healthz"; t "the third project, missing from the new file, still answers" answers https://third.test/ THIRD; is "the new file has our block for the next start" "$(grep -c '>>> blinkchat' "$F")" 1
t "web off works then too" "$BLINK_BIN" web off; t "the third project still answers" answers https://third.test/ THIRD; no "our site is gone" "curl" curl -fsS -m 5 "$BASE/healthz"; "$BLINK_BIN" web on > /dev/null 2>&1 || true

if docker image inspect coturn/coturn:4.19-alpine > /dev/null 2>&1 || docker pull -q coturn/coturn:4.19-alpine > /dev/null 2>&1; then
  echo "== the call relay"
  if "$BLINK_BIN" calls on > "$T/log" 2>&1; then good "calls on"; else bad "calls on" "$(cat "$T/log")"; fi
  S="$(grep '^TURN_SECRET=' "$BLINK_ROOT/.env" | cut -d= -f2)"
  O="$(docker run --rm --network host --entrypoint turnutils_uclient coturn/coturn:4.19-alpine -y -n 20 -m 2 -l 200 -u tester -W "$S" "$IP" 2>&1 || true)"; if [[ "$O" == *"Total lost packets 0"* ]]; then good "sound passes from one phone to the other through it"; else bad "sound passes through it" "$O"; fi
  O="$(docker run --rm --network host --entrypoint turnutils_uclient coturn/coturn:4.19-alpine -y -n 2 -m 1 -u tester -W wrong "$IP" 2>&1 || true)"; if [[ "$O" == *"Total lost packets 0"* ]]; then bad "it refuses strangers" "$O"; else good "it refuses strangers"; fi
  t "the app hands it to callers" api relay
  t "calls off" "$BLINK_BIN" calls off; is "the relay is gone" "$(docker ps -aq --filter name=blinkchat-turn)" ""; t "the site answers" curl -fsS -m 10 "$BASE/healthz"
else echo "== the call relay: skipped, its image cannot be downloaded here"; fi

echo "== the end"
t "uninstall" bash -c "echo REMOVE | '$BLINK_BIN' uninstall"; is "no container is left" "$(docker ps -aq --filter name=blinkchat)" ""; is "the entry is gone from the web server's file" "$(grep -c blinkchat "$F" || true)" 0; t "the data is still there" docker volume inspect blinkchat_data; t "the command is gone" test ! -e "$BLINK_BIN"
t "installing again brings everything back" install_from "$T/v1.tgz"; t "accounts and photos are there" api check first
t "uninstall --purge" bash -c "echo DELETE | '$BLINK_BIN' uninstall --purge"; no "the data is gone" "no such volume" docker volume inspect blinkchat_data
kill "$POLL" 2>/dev/null || true
is "the other project's containers were never restarted" "$(docker inspect -f '{{.Id}} {{.State.StartedAt}}' aqar-web-1 aqar-caddy-1)" "$WEB_ID"
is "its sites answered every time ($(wc -l < "$T/polls") times) during all of this" "$(cat "$T/down" 2>/dev/null)" ""
docker compose -f "$A/docker-compose.yml" down > /dev/null 2>&1
printf '\n%s passed, %s failed\n' "$pass" "$fail"; [ "$fail" = 0 ]
