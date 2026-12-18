#!/usr/bin/env bash
# Shared helpers: narrated steps, logs in logs/, the right Node and Java.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LOG_DIR="$ROOT_DIR/logs"
mkdir -p "$LOG_DIR"
cd "$ROOT_DIR"

step() { echo "→ $*"; }
ok() { echo "✔ $*"; }
fail() {
  echo "✘ $*" >&2
  exit 1
}

# run <description> <log name> <command...>
run() {
  local description="$1" log="$LOG_DIR/$2.log"
  shift 2
  step "$description (log: $log)"
  "$@" >"$log" 2>&1 || fail "$description failed; see $log"
  ok "$description"
}

answers() { curl --silent --output /dev/null --max-time 2 "$1"; }

# Angular 20 supports Node 20, 22 and 24; take 22 from nvm when the current one is another.
ensure_node() {
  local dir
  if [[ "$(node -v 2>/dev/null)" != v2[024].* ]]; then
    for dir in "$(cygpath "${NVM_HOME:-}" 2>/dev/null || true)"/v22.* "${NVM_DIR:-$HOME/.nvm}"/versions/node/v22.*/bin; do
      [[ -d "$dir" ]] && export PATH="$dir:$PATH"
    done
  fi
  [[ "$(node -v 2>/dev/null)" == v2[024].* ]] || fail "Node 22 is needed: nvm install 22"
  [[ -d node_modules ]] || run "npm install" npm-install npm install --no-fund --no-audit
}

# Gradle needs Java 21; Android Studio brings it.
ensure_android() {
  local java
  for java in "/c/Program Files/Android/Android Studio/jbr" "/Applications/Android Studio.app/Contents/jbr/Contents/Home"; do
    [[ -d "$java" ]] && export JAVA_HOME="$java"
  done
  export ANDROID_HOME="${ANDROID_HOME:-$HOME/AppData/Local/Android/Sdk}"
  [[ -d "$ANDROID_HOME" ]] || fail "Android SDK not found (set ANDROID_HOME)"
}
