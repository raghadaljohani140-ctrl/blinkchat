#!/usr/bin/env bash
# BLINKCHAT on the server. After the first install every command is:  blinkchat <command>
#
#   status            is it running, does it answer, how much room it uses
#   update            get the newest version from GitHub (goes back by itself if it does not start)
#   code              a new setup code for /setup (only until the owner account exists)
#   owner             a way back in for the owner who forgot the password or lost the phone
#   push-test [NAME]  a notification to the owner's phones (or NAME's), with Apple's own answer
#   reviewer          an account for Apple's reviewer, with a new password each time
#   logs              the last lines of its log
#   backup            one file with everything: accounts, messages, photos -> /opt/blinkchat/backups
#   restore FILE      put a backup back
#   calls on|off      a relay for calls between phones whose networks refuse a direct connection (opens ports 3478 and 49160-49259)
#   web on|off        add or remove the site's entry in the web server (Caddy)
#   uninstall         remove the app; the data stays unless you add --purge
#
# What it may touch, and nothing else: the Docker project "blinkchat" (containers blinkchat-web and blinkchat-turn, volume
# blinkchat_data, image blinkchat-app), the folder /opt/blinkchat, the command /usr/local/bin/blinkchat, ONE block marked "blinkchat" at
# the end of the web server's Caddyfile and, only with `calls on`, two firewall rules marked "blinkchat calls". The Caddyfile is copied
# first, checked by Caddy before the reload, and put back as it was if anything fails. The other projects on the server are never
# stopped, restarted, rebuilt or edited.
set -Eeuo pipefail
umask 077
trap 'printf "\nSTOPPED unexpectedly at line %s of server.sh:  %s\nSend me these two lines.\n" "$LINENO" "$BASH_COMMAND" >&2' ERR

ROOT="${BLINK_ROOT:-/opt/blinkchat}"
BIN="${BLINK_BIN:-/usr/local/bin/blinkchat}"
APP="$ROOT/app"
ENV_FILE="$ROOT/.env"
BACKUPS="$ROOT/backups"
P=blinkchat
WEB=blinkchat-web
TURN=blinkchat-turn
VOLUME=blinkchat_data
IMAGE=blinkchat-app
PORT=8097
DEFAULT_DOMAIN=blinkchat.duckdns.org
CALL_PORTS=49160:49259
B1="# >>> blinkchat (added by $ROOT; remove with: blinkchat web off) >>>"
B2="# <<< blinkchat <<<"

say() { printf '%s\n' "$*"; }
ok() { printf '  [ok] %s\n' "$*"; }
die() { printf '\nSTOPPED: %s\n' "$*" >&2; exit 1; }
typed() { local r=""; read -r -p "$2" r || r=""; [ "$r" = "$1" ]; }

# Every deletion of a file goes through here: only things inside our own folder, never the folder itself.
wipe() {
  local t rel
  for t in "$@"; do
    case "$t" in *..*) die "refusing to delete $t" ;; "$ROOT"/?*) ;; *) die "refusing to delete $t" ;; esac
    rel="${t#"$ROOT"/}"; rm -rf -- "${ROOT:?}/${rel:?}"
  done
}

kv_get() { if [ -f "$ENV_FILE" ]; then grep -m1 "^$1=" "$ENV_FILE" | cut -d= -f2- || true; fi; }
kv_set() { local t; t="$(mktemp "$ROOT/.kv.XXXXXX")"; grep -v "^$1=" "$ENV_FILE" > "$t" || true; printf '%s=%s\n' "$1" "$2" >> "$t"; mv -f -- "$t" "$ENV_FILE"; }
kv_del() { local t; t="$(mktemp "$ROOT/.kv.XXXXXX")"; grep -v "^$1=" "$ENV_FILE" > "$t" || true; mv -f -- "$t" "$ENV_FILE"; }

# what is written in .env counts, not a variable of the same name left in this shell by another project
dc() { env -u SITE_URL -u TURN_URL -u TURN_SECRET -u PROXY_NETWORK docker compose -p "$P" --project-directory "$1" --env-file "$ENV_FILE" -f "$1/docker-compose.yml" "${@:2}"; }
running() { [ "$(docker inspect -f '{{.State.Running}}' "$1" 2>/dev/null || true)" = true ]; }
installed() { { [ -f "$ENV_FILE" ] && [ -f "$APP/docker-compose.yml" ]; } || die "BLINKCHAT is not installed here yet."; }
must_run() { installed; running "$WEB" || die "BLINKCHAT is not running. Look at:  blinkchat logs"; }
run_app() { docker exec "$WEB" node --disable-warning=ExperimentalWarning server/index.js "$@"; }
one_at_a_time() { mkdir -p "$ROOT"; if command -v flock >/dev/null 2>&1; then exec 9> "$ROOT/.lock"; flock -n 9 || die "another blinkchat command is still working. Wait for it to finish."; fi; }

# ------------------------------------------------------------------------------------------ looking around (changes nothing)
need_docker() {
  command -v docker >/dev/null 2>&1 || die "docker is not installed on this server."
  docker compose version >/dev/null 2>&1 || die "the 'docker compose' plugin is missing."
  docker info >/dev/null 2>&1 || die "docker is not running."
}
names_free() { # a name that belongs to another project stops the work before anything is touched
  local i kind name owner
  for i in "container $WEB" "container $TURN" "volume $VOLUME"; do
    kind="${i% *}"; name="${i#* }"
    if ! docker "$kind" inspect "$name" >/dev/null 2>&1; then continue; fi
    if [ "$kind" = container ]; then owner="$(docker inspect -f '{{ index .Config.Labels "com.docker.compose.project" }}' "$name" 2>/dev/null || true)"
    else owner="$(docker volume inspect -f '{{ index .Labels "com.docker.compose.project" }}' "$name" 2>/dev/null || true)"; fi
    [ "$owner" = "$P" ] || die "the $kind '$name' already exists and belongs to '${owner:-something else}'. Nothing was changed."
  done
}
free_mb() { local d="$1"; while [ ! -d "$d" ]; do d="$(dirname "$d")"; done; df -Pm "$d" 2>/dev/null | awk 'NR==2 {print $4}' || true; }
room() {
  local d m need; d="$(free_mb "$ROOT")"; m="$(awk '/^MemAvailable:/ {print int($2/1024)}' "${BLINK_MEMINFO:-/proc/meminfo}" 2>/dev/null || true)"
  # the app itself stops taking photos while less than 1.5 GB (or 5% of the disk) is free, so a new install needs a gigabyte more than that
  need=700; if [ ! -f "$ENV_FILE" ]; then need="$(df -Pm "$(dirname "$ROOT")" 2>/dev/null | awk 'NR==2 {f = $2 / 20; if (f < 1500) f = 1500; print int(f) + 1000}' || true)"; fi; need="${need:-2500}"
  if [[ "$d" =~ ^[0-9]+$ ]] && [ "$d" -lt "$need" ]; then die "only $d MB of disk is free, and $need MB is needed here so that BLINKCHAT never takes the room your other projects need. Nothing was changed."; fi
  if ! running "$WEB" && [[ "$m" =~ ^[0-9]+$ ]] && [ "$m" -lt 300 ]; then die "only $m MB of memory is free. BLINKCHAT needs about 200 MB, and starting it could slow your other projects. Nothing was changed."; fi
  ok "room: ${d:-?} MB of disk and ${m:-?} MB of memory free"
}
my_ips() { hostname -I 2>/dev/null || true; curl -fs -m 2 http://169.254.169.254/metadata/v1/reserved_ip/ipv4/ip_address 2>/dev/null || true; }
points_here() { # prints the address when the domain leads to this very server
  local ip mine; mine=" $(my_ips | tr '\n' ' ') "
  for ip in $(getent ahostsv4 "$1" 2>/dev/null | awk '{print $1}' | sort -u); do if [[ "$mine" == *" $ip "* ]]; then printf '%s' "$ip"; return 0; fi; done
  return 1
}
nets_of() { docker inspect -f '{{range $k, $v := .NetworkSettings.Networks}}{{$k}} {{end}}' "$1" 2>/dev/null || true; }
find_caddy() { # the container that runs Caddy; with several, the one that holds port 443
  local list n pub=""
  list="$(docker ps --format '{{.Names}}|{{.Image}}' 2>/dev/null | awk -F'|' 'tolower($2) ~ /caddy/ {print $1}' || true)"
  if [ "$(printf '%s\n' "$list" | grep -c . || true)" = 1 ]; then printf '%s' "$list"; return 0; fi
  for n in $list; do if docker port "$n" 2>/dev/null | grep -qE '^443/tcp'; then pub="$pub$n "; fi; done
  # shellcheck disable=SC2086
  set -- $pub; if [ $# = 1 ]; then printf '%s' "$1"; fi
}
caddy_cfg() { # the path of its config inside the container
  local p; p="$(docker inspect -f '{{join .Config.Cmd " "}} {{join .Args " "}}' "$1" 2>/dev/null | sed -n 's/.*--config[ =]\([^ ]*\).*/\1/p' | head -n 1 || true)"; printf '%s' "${p:-/etc/caddy/Caddyfile}"
}
caddy_file() { # the file on this server that the container reads as $2
  local t s d
  while IFS='|' read -r t s d; do
    if [ "$t" != bind ] || [ -z "$d" ]; then continue; fi
    if [ "$d" = "$2" ] && [ -f "$s" ]; then printf '%s' "$s"; return 0; fi
    case "$2" in "$d"/*) if [ -f "$s${2#"$d"}" ]; then printf '%s' "$s${2#"$d"}"; return 0; fi ;; esac
  done < <(docker inspect -f '{{range .Mounts}}{{.Type}}|{{.Source}}|{{.Destination}}{{"\n"}}{{end}}' "$1" 2>/dev/null || true)
}
healthy() { docker exec "$WEB" node -e "fetch('http://127.0.0.1:$PORT/healthz').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))" >/dev/null 2>&1; }
public_ok() { local o; o="$(curl -fsS -m 12 "https://$1/healthz" 2>/dev/null || true)"; [[ "$o" == *'"ok":true'* ]]; }
wait_for() { local i; for i in $(seq 1 "$1"); do if "${@:3}"; then return 0; fi; sleep "$2"; done; return 1; }

# ------------------------------------------------------------------------------------------ the entry in the web server
has_block() { grep -q '^# >>> blinkchat ' "$1" && grep -qxF "$B2" "$1"; }
edit() { # add|remove, stdin -> stdout. Only our own block is ever added or taken away.
  awk -v how="$1" -v b1="$B1" -v b2="$B2" -v d="$2" -v to="$WEB:$PORT" '
    index($0, "# >>> blinkchat ") == 1 {skip = 1}
    !skip {line[++n] = $0}
    $0 == b2 {skip = 0}
    END {
      while (n > 0 && line[n] ~ /^[ \t\r]*$/) n--
      for (i = 1; i <= n; i++) print line[i]
      if (how == "add") printf "\n%s\n%s {\n    reverse_proxy %s {\n        flush_interval -1\n    }\n}\n%s\n", b1, d, to, b2
    }'
}
change_caddy() { # add|remove
  local how="$1" d c cfg f live log new keep stale=0
  d="$(kv_get DOMAIN)"; c="$(find_caddy)"; [ -n "$c" ] || die "I cannot tell which container is the web server (Caddy)."
  cfg="$(caddy_cfg "$c")"; f="$(caddy_file "$c" "$cfg")"
  [ -n "$f" ] || die "the web server '$c' keeps its file inside its image, so I cannot edit it. Add this to it by hand:  $d { reverse_proxy $WEB:$PORT }"
  live="$(mktemp "$ROOT/.live.XXXXXX")"; log="$(mktemp "$ROOT/.log.XXXXXX")"; new="$(mktemp "$ROOT/.new.XXXXXX")"
  docker exec "$c" cat "$cfg" > "$live" || { wipe "$live" "$log" "$new"; die "I cannot read the web server's file. Nothing was changed."; }
  # the container can still hold an older copy when some update replaced the file instead of writing into it
  cmp -s -- "$live" "$f" || stale=1
  if [ "$how" = add ]; then
    if has_block "$live" && has_block "$f"; then wipe "$live" "$log" "$new"; ok "the site is already in the web server's file"; return 0; fi
    if edit remove "" < "$live" | grep -Eiq "(^|[[:space:],/])${d//./\\.}([[:space:],{:]|\$)"; then wipe "$live" "$log" "$new"; die "the web server's file already has another entry for $d. Look at it:  $f"; fi
  elif ! has_block "$live" && ! has_block "$f"; then wipe "$live" "$log" "$new"; ok "there is no BLINKCHAT entry in the web server's file"; return 0; fi
  if ! docker exec "$c" caddy validate --config "$cfg" --adapter caddyfile > "$log" 2>&1; then
    tail -n 5 "$log" >&2; wipe "$live" "$log" "$new"; die "the web server's file has a problem that was there before (see above), so I left it alone. Your other sites keep working."
  fi
  mkdir -p "$BACKUPS/caddy"; keep="$BACKUPS/caddy/Caddyfile.$(date +%Y%m%d-%H%M%S)"
  cp -p -- "$f" "$keep"; cmp -s -- "$f" "$keep" || { wipe "$live" "$log" "$new"; die "I could not make a copy of the web server's file. Nothing was changed."; }

  if [ "$stale" = 1 ]; then # what runs now plus our block goes live directly; the file on the server gets the same block for the next start
    edit "$how" "$d" < "$live" > "$new"
    if ! docker exec -i "$c" caddy validate --config - --adapter caddyfile < "$new" > "$log" 2>&1 || ! docker exec -i "$c" caddy reload --config - --adapter caddyfile < "$new" > "$log" 2>&1; then
      tail -n 5 "$log" >&2; wipe "$live" "$log" "$new"; die "the web server did not accept the entry. Nothing was changed."
    fi
    edit "$how" "$d" < "$f" > "$new"; cat -- "$new" > "$f"; wipe "$live" "$log" "$new"
    ok "web server updated (note: it still reads an older copy of $f; it will read the new one at its next start)"; return 0
  fi
  edit "$how" "$d" < "$f" > "$new"; cat -- "$new" > "$f" # written into the same file, so the container sees it
  if docker exec "$c" caddy validate --config "$cfg" --adapter caddyfile > "$log" 2>&1 && docker exec "$c" caddy reload --config "$cfg" --adapter caddyfile > "$log" 2>&1; then
    wipe "$live" "$log" "$new"; ok "web server updated (the file as it was: $keep)"; return 0
  fi
  tail -n 5 "$log" >&2; cat -- "$keep" > "$f"; docker exec "$c" caddy reload --config "$cfg" --adapter caddyfile >/dev/null 2>&1 || true
  wipe "$live" "$log" "$new"; die "the web server did not accept the entry, so its file was put back exactly as it was. Your other sites keep working."
}

# ------------------------------------------------------------------------------------------ install and update
setup_code() { run_app setup-code 2>/dev/null | grep -oE '[0-9]{6}' | head -n 1 || true; }
finish() {
  local c; c="$(setup_code)"; say ""; say "=================================================="
  if [ -n "$c" ]; then say "  1. Open      https://$1/setup"; say "  2. Code      $c"; say "     (good for 24 hours; a new one:  blinkchat code)"
  else say "  BLINKCHAT    https://$1"; say "  Admin        https://$1/admin"; fi
  say "=================================================="
}
go_back() { # the version before, when a new one does not start
  docker tag "$IMAGE:previous" "$IMAGE:local"; wipe "$ROOT/app.bad"; mv -- "$APP" "$ROOT/app.bad"; mv -- "$ROOT/app.old" "$APP"
  dc "$APP" up -d --no-build "$WEB" >/dev/null 2>&1 || true; wait_for "${BLINK_TRIES:-40}" "${BLINK_SLEEP:-2}" healthy
}
cmd_install() { # SRC: the folder get.sh unpacked
  local src="${1:-}" first=0 had=0 d v ip c net nets n log
  [ -n "$src" ] && [ -f "$src/docker-compose.yml" ] || die "nothing to install from. Use get.sh."
  [ -f "$ENV_FILE" ] || first=1; v="$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' "$src/package.json" | head -n 1)"; d="$(kv_get DOMAIN)"; d="${d:-${BLINK_DOMAIN:-$DEFAULT_DOMAIN}}"
  say ""; if [ "$first" = 1 ]; then say "Installing BLINKCHAT $v on '$(hostname)'. Checking first..."; else say "Updating BLINKCHAT to $v. Checking first..."; fi
  need_docker; names_free; room
  ip="$(points_here "$d")" || die "$d does not point at this server ($(hostname -I 2>/dev/null | awk '{print $1}')). You are probably in the console of another server: open the one that holds the Aqar project. Nothing was changed."
  ok "$d points at this server ($ip)"
  c="$(find_caddy)"; [ -n "$c" ] || die "I cannot find the web server (Caddy) that BLINKCHAT should sit behind. Nothing was changed."
  nets="$(nets_of "$c")"; net="$(kv_get PROXY_NETWORK)"
  if [ -z "$net" ] || [[ " $nets " != *" $net "* ]]; then net=""; for n in $nets; do case "$n" in bridge|host|none) ;; *) net="${net:-$n}" ;; esac; done; fi
  [ -n "$net" ] || die "the web server '$c' is not on a Docker network I can join. Nothing was changed."
  ok "web server: $c, on the network $net"

  one_at_a_time; mkdir -p "$BACKUPS"; chmod 700 "$ROOT" "$BACKUPS"; touch "$ENV_FILE"; chmod 600 "$ENV_FILE"
  kv_set DOMAIN "$d"; kv_set SITE_URL "https://$d"; kv_set PROXY_NETWORK "$net"; kv_set PUBLIC_IP "$ip"
  wipe "$ROOT/app.new"; cp -R -- "$src" "$ROOT/app.new"; chmod -R u+rwX,go+rX "$ROOT/app.new"
  if docker image inspect "$IMAGE:local" >/dev/null 2>&1; then docker tag "$IMAGE:local" "$IMAGE:previous"; had=1; fi
  if [ "$first" = 0 ] && running "$WEB"; then if run_app backup >/dev/null 2>&1; then ok "database copied before the update"; else say "  (the database could not be copied before the update; going on)"; fi; fi
  say "Building (1 to 3 minutes the first time)..."; log="$(mktemp "$ROOT/.log.XXXXXX")"
  if ! dc "$ROOT/app.new" build "$WEB" > "$log" 2>&1; then
    tail -n 15 "$log" >&2; wipe "$log" "$ROOT/app.new"; if [ "$first" = 1 ]; then wipe "$ENV_FILE"; fi
    die "the build failed (see above). Nothing that was running has changed."
  fi
  wipe "$log" "$ROOT/app.old"; if [ -d "$APP" ]; then mv -- "$APP" "$ROOT/app.old"; fi; mv -- "$ROOT/app.new" "$APP"; chmod 755 "$APP/server.sh"
  say "Starting..."
  if ! dc "$APP" up -d --no-build "$WEB" || ! wait_for "${BLINK_TRIES:-40}" "${BLINK_SLEEP:-2}" healthy; then
    say "It did not start. Its last words:"; docker logs --tail 25 "$WEB" 2>&1 || true
    if [ "$had" = 1 ] && [ -d "$ROOT/app.old" ]; then say "Going back to the version before..."; if go_back; then die "the new version did not start, so the version before is running again. Your data is safe."; fi; fi
    die "BLINKCHAT is not running. Send me the lines above. Your other projects were not touched."
  fi
  ok "running"; ln -sfn -- "$APP/server.sh" "$BIN"
  if [ -n "$(kv_get TURN_SECRET)" ]; then dc "$APP" --profile calls up -d "$TURN" >/dev/null 2>&1 || say "  (the call relay did not start; try:  blinkchat calls on)"; fi
  docker image prune -f --filter "label=com.docker.compose.project=$P" >/dev/null 2>&1 || true
  change_caddy add
  say "Waiting for https://$d (the first time a certificate is issued: up to a minute)..."
  if wait_for "${BLINK_TRIES:-30}" "${BLINK_SLEEP:-3}" public_ok "$d"; then ok "https://$d answers"
  else say "  [!!] it does not answer from outside yet. What the web server says about it:"; docker logs --since 5m "$c" 2>&1 | grep -F "$d" | tail -n 4 | cut -c1-400 || true; say "  Wait a minute, then run:  blinkchat status"; fi
  finish "$d"
}

# ------------------------------------------------------------------------------------------ everyday commands
cmd_update() { installed; bash <(curl -fsSL "https://raw.githubusercontent.com/${BLINK_REPO:-raghadaljohani140-ctrl/blinkchat}/${BLINK_BRANCH:-main}/get.sh"); }
cmd_code() {
  must_run; if [ -n "$(setup_code)" ]; then finish "$(kv_get DOMAIN)"; else say "The owner account already exists, so no setup code is needed. If you cannot sign in:  blinkchat owner"; fi
}
cmd_owner() {
  local o; must_run; o="$(run_app owner-code 2>/dev/null || true)"; [[ "$o" == *"code "* ]] || die "there is no owner account yet. Use:  blinkchat code"
  say ""; say "=================================================="; say "  1. Open      https://$(kv_get DOMAIN)/forgot"; say "  2. Username  $(printf '%s\n' "$o" | awk '$1 == "owner" {print $2}')"
  say "  3. Code      $(printf '%s\n' "$o" | awk '$1 == "code" {print $2}')   (one hour, one use), then choose a new password"; say "=================================================="
  say "  Two-step sign-in was turned off for the owner: turn it on again afterwards."
}
cmd_reviewer() {
  local o; must_run; o="$(run_app reviewer 2>/dev/null || true)"; [[ "$o" == *"password "* ]] || die "there is no owner account yet. Use:  blinkchat code"
  say ""; say "=================================================="; say "  Apple's reviewer signs in with this account:"; say ""; say "  User name    $(printf '%s\n' "$o" | awk '$1 == "user" {print $2}')"; say "  Password     $(printf '%s\n' "$o" | awk '$1 == "password" {print $2}')"; say ""
  say "  Write both in App Store Connect: BLINKCHAT, TestFlight,"; say "  Test Information, Sign-In Information"; say "=================================================="
  say "  Asking for it again makes a new password; the old one stops working."
}
cmd_status() {
  local d; installed; d="$(kv_get DOMAIN)"; docker ps -a --filter "label=com.docker.compose.project=$P" --format '  {{.Names}}: {{.Status}}'
  if healthy; then ok "the app answers inside the server"; else say "  [!!] the app does not answer. Look at:  blinkchat logs"; fi
  if public_ok "$d"; then ok "https://$d answers from outside"; else say "  [!!] https://$d does not answer. If an update of another project replaced the web server's file, this repairs it:  blinkchat web on"; fi
  docker stats --no-stream --format '  memory {{.MemUsage}}, processor {{.CPUPerc}}' "$WEB" 2>/dev/null || true
  say "  data $(docker exec "$WEB" du -sh /data 2>/dev/null | cut -f1 || echo '?'), free on the server $(free_mb "$ROOT") MB"
  say "  calls relay: $(if running "$TURN"; then echo on; else echo off; fi)"
  # shellcheck disable=SC2012
  say "  newest full backup: $(ls -1t "$BACKUPS" 2>/dev/null | grep -m1 '^blinkchat-' || echo 'none (make one:  blinkchat backup)')"
}
cmd_backup() {
  local n s part f need free old i=0; must_run; one_at_a_time; mkdir -p "$BACKUPS"
  need="$(docker exec "$WEB" du -sm /data 2>/dev/null | cut -f1 || true)"; free="$(free_mb "$BACKUPS")"
  if [[ "$need" =~ ^[0-9]+$ && "$free" =~ ^[0-9]+$ ]] && [ "$free" -lt $((need + 1000)) ]; then die "a full copy needs up to $need MB and only $free MB is free. Nothing was saved."; fi
  n=; for _ in 1 2 3; do n="$(run_app backup 2>/dev/null | grep -oE '^backups/blinkchat-[0-9]{8}-[0-9]{6}\.db\.gz$' | head -n 1 || true)"; [ -z "$n" ] || break; sleep 2; done; [ -n "$n" ] || die "the database could not be copied. Nothing was saved."
  s="$(date +%Y%m%d-%H%M%S)"; f="$BACKUPS/blinkchat-$s.tar.gz"; part="$BACKUPS/.new-$s"; say "Copying the database, photos and videos..."
  # tar answers 1 when a photo expired while it was reading: that is fine
  if ! docker exec "$WEB" sh -c "cd /data; v=; [ -d voice ] && v=voice; tar -cf - '$n' secret.key vapid.json media \$v 2>/dev/null; [ \$? -le 1 ]" | gzip -1 > "$part"; then wipe "$part"; die "the copy failed. Nothing was saved."; fi
  if ! tar -tzf "$part" 2>/dev/null | grep -xF "$n" >/dev/null; then wipe "$part"; die "the copy cannot be read back. Nothing was saved."; fi
  mv -- "$part" "$f"; ok "saved $f ($(du -h "$f" | cut -f1))"
  for old in $(find "$BACKUPS" -maxdepth 1 -type f -name 'blinkchat-*.tar.gz' | sort -r); do i=$((i + 1)); if [ "$i" -gt 5 ]; then wipe "$old"; fi; done
  say "  It holds private messages and photos, so keep it somewhere safe. The newest 5 stay here."
}
cmd_restore() {
  local f="${1:-}"; installed; [ -n "$f" ] || die "which file?  blinkchat restore $BACKUPS/blinkchat-....tar.gz"; [ -f "$f" ] || f="$BACKUPS/$f"; [ -f "$f" ] || die "there is no such file."
  tar -tzf "$f" 2>/dev/null | grep -E '^backups/blinkchat-[0-9-]+\.db\.gz$' >/dev/null || die "this is not a BLINKCHAT backup."
  say "Everything in the app now is replaced by what is in $(basename "$f"). A copy of what is there now is saved first."; typed RESTORE "Type RESTORE to go on: " || die "cancelled. Nothing was changed."
  if running "$WEB"; then cmd_backup; else one_at_a_time; fi
  docker stop "$WEB" >/dev/null 2>&1 || true
  if ! docker run --rm -i --network none --user node -v "$VOLUME:/data" "$IMAGE:local" sh -ec '
    cd /data; trap "rm -rf /data/.restore" EXIT; rm -rf /data/.restore; mkdir .restore; tar -xzf - -C .restore
    gunzip -c .restore/backups/blinkchat-*.db.gz > .restore/new.db; node --disable-warning=ExperimentalWarning /app/server/check.js .restore/new.db; test -d .restore/media
    rm -f blinkchat.db blinkchat.db-wal blinkchat.db-shm; mv .restore/new.db blinkchat.db; rm -rf /data/media; mv .restore/media media; if [ -d .restore/voice ]; then rm -rf voice; mv .restore/voice voice; fi; mv -f .restore/secret.key .restore/vapid.json .' < "$f"; then
    docker start "$WEB" >/dev/null 2>&1 || true; die "the backup could not be put back. What was there before is running again."
  fi
  docker start "$WEB" >/dev/null; if wait_for "${BLINK_TRIES:-40}" "${BLINK_SLEEP:-2}" healthy; then ok "put back, and running"; else die "it did not start. Look at:  blinkchat logs"; fi
}

firewall_on() { command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | head -n 1 | grep -qi 'status: active'; }
relay_conf() {
  cat <<CONF
listening-port=3478
listening-ip=$1
relay-ip=$1
min-port=${CALL_PORTS%:*}
max-port=${CALL_PORTS#*:}
realm=$2
use-auth-secret
static-auth-secret=$3
fingerprint
no-tls
no-multicast-peers
no-tcp-relay
user-quota=10
total-quota=100
max-bps=500000
denied-peer-ip=0.0.0.0-0.255.255.255
denied-peer-ip=10.0.0.0-10.255.255.255
denied-peer-ip=100.64.0.0-100.127.255.255
denied-peer-ip=127.0.0.0-127.255.255.255
denied-peer-ip=169.254.0.0-169.254.255.255
denied-peer-ip=172.16.0.0-172.31.255.255
denied-peer-ip=192.168.0.0-192.168.255.255
allowed-peer-ip=$1
log-file=stdout
simple-log
CONF
}
relay_up() { running "$TURN" && [ "$(docker inspect -f '{{.RestartCount}}' "$TURN" 2>/dev/null || echo 9)" = 0 ] && ss -lnuH 2>/dev/null | awk '{print $4}' | grep -qE ':3478$'; }
cmd_calls() {
  local d ip s; installed; d="$(kv_get DOMAIN)"; ip="$(kv_get PUBLIC_IP)"
  case "${1:-}" in
    on)
      if ! docker container inspect "$TURN" >/dev/null 2>&1 && ss -lntuH 2>/dev/null | awk '{print $5}' | grep -qE ':3478$'; then die "port 3478 is already used by something else on this server. Nothing was changed."; fi
      [[ " $(hostname -I 2>/dev/null) " == *" $ip "* ]] || die "the address $ip is not directly on this server, so the relay cannot use it. Nothing was changed."
      one_at_a_time; s="$(kv_get TURN_SECRET)"; s="${s:-$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')}"; relay_conf "$ip" "$d" "$s" > "$ROOT/turnserver.conf"; chmod 644 "$ROOT/turnserver.conf"
      dc "$APP" --profile calls up -d --force-recreate "$TURN" || die "the relay could not be started. Calls go on connecting directly."
      sleep "${BLINK_SLEEP:-3}"; if ! wait_for 8 "${BLINK_SLEEP:-2}" relay_up; then docker logs --tail 15 "$TURN" 2>&1 || true; docker rm -f "$TURN" >/dev/null 2>&1 || true; die "the relay did not stay up (see above), so it was removed. Calls go on connecting directly."; fi
      if firewall_on; then ufw allow 3478 comment 'blinkchat calls' >/dev/null; ufw allow "$CALL_PORTS/udp" comment 'blinkchat calls' >/dev/null; ok "firewall: opened 3478 and ${CALL_PORTS/:/-}/udp"; fi
      kv_set TURN_SECRET "$s"; kv_set TURN_URL "turn:$d:3478?transport=udp,turn:$d:3478?transport=tcp"; dc "$APP" up -d --no-build "$WEB"
      wait_for "${BLINK_TRIES:-40}" "${BLINK_SLEEP:-2}" healthy || die "the app did not come back. Look at:  blinkchat logs"
      ok "the call relay is on"; say "  If DigitalOcean's own firewall is on for this server (Networking > Firewalls), open there: 3478 TCP and UDP, ${CALL_PORTS/:/-} UDP." ;;
    off)
      one_at_a_time; docker rm -f "$TURN" >/dev/null 2>&1 || true; close_calls; kv_del TURN_SECRET; kv_del TURN_URL; dc "$APP" up -d --no-build "$WEB"
      wait_for "${BLINK_TRIES:-40}" "${BLINK_SLEEP:-2}" healthy || die "the app did not come back. Look at:  blinkchat logs"
      ok "the call relay is off; calls connect directly" ;;
    *) die "use:  blinkchat calls on   or   blinkchat calls off" ;;
  esac
}
close_calls() { if [ -n "$(kv_get TURN_SECRET)" ] && firewall_on; then ufw delete allow 3478 >/dev/null 2>&1 || true; ufw delete allow "$CALL_PORTS/udp" >/dev/null 2>&1 || true; ok "firewall: closed the two call rules"; fi; }
cmd_uninstall() {
  installed
  if [ "${1:-}" = --purge ]; then say "This ERASES every account, message and photo in BLINKCHAT, for good."; typed DELETE "Type DELETE to go on: " || die "cancelled. Nothing was deleted."
  else say "BLINKCHAT is removed from this server; its data stays."; typed REMOVE "Type REMOVE to go on: " || die "cancelled. Nothing was changed."; fi
  one_at_a_time; change_caddy remove; close_calls
  if [ "${1:-}" = --purge ]; then dc "$APP" --profile calls down --volumes; else dc "$APP" --profile calls down; fi
  docker rmi "$IMAGE:local" "$IMAGE:previous" >/dev/null 2>&1 || true
  if [ -L "$BIN" ]; then rm -f -- "${BIN:?}"; fi
  ok "removed. $ROOT (settings and backups) stays, and your other projects were not touched."
}

case "${1:-status}" in
  install) cmd_install "${2:-}" ;;
  status) cmd_status ;;
  update) cmd_update ;;
  code) cmd_code ;;
  owner) cmd_owner ;;
  push-test) must_run; run_app push-test "${2:-}" ;;
  reviewer) cmd_reviewer ;;
  logs) docker logs --tail "${2:-60}" "$WEB" ;;
  backup) cmd_backup ;;
  restore) cmd_restore "${2:-}" ;;
  calls) cmd_calls "${2:-}" ;;
  web) installed; case "${2:-}" in on) change_caddy add ;; off) change_caddy remove ;; *) die "use:  blinkchat web on   or   blinkchat web off" ;; esac ;;
  uninstall) cmd_uninstall "${2:-}" ;;
  *) sed -n '2,16p' "$0" | sed 's/^# \{0,1\}//' ;;
esac
