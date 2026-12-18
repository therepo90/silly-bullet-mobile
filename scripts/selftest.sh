#!/usr/bin/env bash
# Checks everything: lint, unit tests, and an end-to-end test in which two phone-sized browsers talk through the real
# server and upload-api of the sillybullet project next door. Usage: scripts/selftest.sh
# The test server has its own database and a fake mailer: no mail is sent and your messages are not touched.
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

SILLYBULLET_DIR="${SILLYBULLET_DIR:-$ROOT_DIR/../sillybullet}"
[[ -d "$SILLYBULLET_DIR/server" ]] || fail "The sillybullet project is not in $SILLYBULLET_DIR (set SILLYBULLET_DIR)"
APP=http://localhost:8101
TEST_SERVER=http://localhost:4110
TEST_MAILER=http://localhost:4111

PIDS=()
stop_all() {
  local pid
  for pid in "${PIDS[@]}"; do
    if [[ -f "/proc/$pid/winpid" ]]; then taskkill //PID "$(cat "/proc/$pid/winpid")" //T //F >/dev/null 2>&1 || true; else kill "$pid" 2>/dev/null || true; fi
  done
}
trap stop_all EXIT

# start <name> <url> <folder> <command...>
start() {
  local name="$1" url="$2" folder="$3"
  shift 3
  answers "$url" && fail "Something already runs on $url"
  (cd "$folder" && exec "$@") >"$LOG_DIR/$name.log" 2>&1 &
  PIDS+=($!)
  for _ in $(seq 1 60); do answers "$url" && { ok "$name runs on $url"; return 0; }; sleep 0.5; done
  fail "$name did not start; see $LOG_DIR/$name.log"
}

# The server of the sillybullet project runs on Node 26, so it starts before this project's Node is chosen.
"$SILLYBULLET_DIR/scripts/deps.sh"
"$SILLYBULLET_DIR/scripts/upload-api.sh"
docker compose -f "$SILLYBULLET_DIR/server/docker-compose.yml" exec -T postgres \
  createdb -U sillybullet sillybullet_test >/dev/null 2>&1 || true # exists already
start test-mailer "$TEST_MAILER/" "$SILLYBULLET_DIR/server" \
  env MAILER_URL="$TEST_MAILER/api/google/send-email" MAILER_PASSWORD=selftest node --import tsx src/dev/fake-mailer.main.ts
start test-server "$TEST_SERVER/health" "$SILLYBULLET_DIR/server" \
  env PORT=4110 CORS_ORIGINS="$APP" DATABASE_URL=postgres://sillybullet:sillybullet@localhost:5491/sillybullet_test \
  DATABASE_SCHEMA=silly_bullet ALLOWED_EMAILS='*' AUTH_RATE_LIMIT=1000 \
  MAILER_URL="$TEST_MAILER/api/google/send-email" MAILER_PASSWORD=selftest \
  node --env-file-if-exists=.env --import tsx src/server.main.ts

ensure_node
start app "$APP" "$ROOT_DIR" node node_modules/@angular/cli/bin/ng.js serve --configuration e2e --port 8101

step "Lint, unit tests and the end-to-end test, in parallel"
npx ng lint >"$LOG_DIR/lint.log" 2>&1 & lint=$!
npx ng test --watch=false >"$LOG_DIR/test.log" 2>&1 & unit=$!
node --test e2e/app.e2e.mjs >"$LOG_DIR/e2e.log" 2>&1 & e2e=$!
failed=()
wait "$lint" && ok "Lint" || failed+=(lint)
wait "$unit" && ok "Unit tests" || failed+=(test)
wait "$e2e" && ok "End-to-end test" || failed+=(e2e)
[[ ${#failed[@]} -eq 0 ]] || fail "Failed: ${failed[*]}; see logs/<name>.log"
ok "All checks pass"
