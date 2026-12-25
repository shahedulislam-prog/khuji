#!/usr/bin/env bash
# -e: exit on any error | -u: error on unset vars | pipefail: catch failures inside pipes
set -euo pipefail

# KHUJI local setup (Stage 1 Beta): checks tooling, initializes .env.local,
# installs dependencies, optionally migrates/seeds, and runs verification.

# Resolve the repo root from this script's location so it works from any directory.
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${ROOT_DIR}"

# Default flags (toggled by CLI options below).
WITH_PYTHON=false
RUN_MIGRATE=false
RUN_SEED=false
SKIP_VERIFY=false

ENV_LOCAL="${ROOT_DIR}/.env.local"
VENV_DIR="${ROOT_DIR}/.venv"

# Minimal logging helpers (die writes to stderr and exits non-zero).
log() { printf '[setup] %s\n' "$*"; }
die() { printf '[setup] ERROR: %s\n' "$*" >&2; exit 1; }

# Quoted heredoc ('EOF') prints usage text verbatim without variable expansion.
usage() {
  cat <<'EOF'
Usage: ./scripts/setup.sh [options]

Options:
  --with-python   Create .venv and install psycopg[binary] and requests
  --migrate       Run direct DB migrations (pnpm db:migrate:direct)
  --seed          Run scripts/seed-dhaka-osm.py (KHUJI_VERTICAL, default: dining)
  --skip-verify   Skip config validation, typecheck, and tests
  -h, --help      Show this help message
EOF
}

# Parse CLI flags one by one until no arguments remain.
while [[ $# -gt 0 ]]; do
  case "$1" in
    --with-python) WITH_PYTHON=true ;;
    --migrate)     RUN_MIGRATE=true ;;
    --seed)        RUN_SEED=true ;;
    --skip-verify) SKIP_VERIFY=true ;;
    -h|--help)     usage; exit 0 ;;
    *)             usage >&2; die "Unknown option: $1" ;;
  esac
  shift
done

# Read a single KEY=VALUE from .env.local safely (avoids executing arbitrary lines via `source`).
read_env() {
  local line
  # Take the last matching key in case it appears more than once.
  line="$(grep -E "^${1}=" "$ENV_LOCAL" 2>/dev/null | tail -n 1 || true)"
  # Strip everything up to and including the first '='.
  local val="${line#*=}"
  # Remove matching surrounding single or double quotes, if present.
  if [[ ( "$val" == \"*\" && "$val" == *\" ) || ( "$val" == \'*\' && "$val" == *\' ) ]]; then
    val="${val:1:${#val}-2}"
  fi
  printf '%s' "$val"
}

# Generate a cryptographically random hex string (length = 2 * bytes).
gen_hex() {
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -hex "$1"
  else
    python3 -c "import secrets; print(secrets.token_hex($1))"
  fi
}

# Replace an .env.local secret ONLY if it still holds the example placeholder (idempotent).
fill_secret() {
  local key="$1" placeholder="$2" bytes="$3"
  [[ "$(read_env "$key")" == "$placeholder" ]] || return 0
  local tmp val
  val="$(gen_hex "$bytes")"
  # Write via a temp file so the replacement is atomic and keeps mode 0600.
  tmp="$(mktemp)"
  awk -v k="$key" -v v="$val" 'index($0, k "=") == 1 { print k "=" v; next } { print }' "$ENV_LOCAL" > "$tmp"
  mv "$tmp" "$ENV_LOCAL"
  log "Generated ${key} in .env.local"
}

# 1. Prerequisites: fail fast if required tools are missing.
missing=false
if command -v node >/dev/null 2>&1; then
  node_major="$(node -p 'process.versions.node.split(".")[0]')"
  (( node_major >= 22 )) || log "WARNING: Node $(node --version) found; Node 22+ recommended."
else
  log "ERROR: Node 22+ required (https://nodejs.org or nvm install 22)." >&2
  missing=true
fi

if ! command -v pnpm >/dev/null 2>&1; then
  log "ERROR: pnpm 9+ required (after Node 22: corepack enable && corepack prepare pnpm@9 --activate)." >&2
  missing=true
fi

# python3 is only required when setting up or running the OSM seeder.
[[ "$WITH_PYTHON" == false && "$RUN_SEED" == false ]] || command -v python3 >/dev/null 2>&1 || { log "ERROR: python3 required." >&2; missing=true; }
[[ "$missing" == false ]] || exit 1

# 2. Environment (.env.local): create once with owner-only read/write permissions.
if [[ ! -f "$ENV_LOCAL" ]]; then
  cp "${ROOT_DIR}/.env.example" "$ENV_LOCAL"
  chmod 600 "$ENV_LOCAL"
  log "Created .env.local (mode 600)"
fi

# Populate placeholder secrets with random values without printing them to stdout.
fill_secret "BETTER_AUTH_SECRET" "replace-with-32-byte-hex-secret" 32
fill_secret "SERVER_PEPPER"      "replace-with-64-char-random-pepper" 32
fill_secret "CRON_SECRET"        "replace-with-random-cron-token" 24

# Prefer an exported DATABASE_URL_DIRECT env var over the value in .env.local.
DB_URL_DIRECT="${DATABASE_URL_DIRECT:-$(read_env DATABASE_URL_DIRECT)}"
# Guard helper: ensures the URL is non-empty and no longer uses the sample host.
has_db() { [[ -n "$DB_URL_DIRECT" && "$DB_URL_DIRECT" != *"ep-xxxx"* ]]; }

# 3. Dependencies: install JS packages, and optionally create a Python .venv for the OSM seeder.
log "Installing Node dependencies..."
pnpm install --frozen-lockfile || pnpm install

PYTHON_BIN="python3"
if [[ "$WITH_PYTHON" == true ]]; then
  [[ -d "$VENV_DIR" ]] || python3 -m venv "$VENV_DIR"
  "${VENV_DIR}/bin/pip" install -q "psycopg[binary]" requests
  PYTHON_BIN="${VENV_DIR}/bin/python3"
  log "Python seeder dependencies ready in .venv"
elif [[ -x "${VENV_DIR}/bin/python3" ]]; then
  # Reuse an existing .venv automatically even without --with-python.
  PYTHON_BIN="${VENV_DIR}/bin/python3"
fi

# 4. Optional migrate / seed: both use the unpooled direct connection string.
if [[ "$RUN_MIGRATE" == true ]]; then
  has_db || die "Set a valid DATABASE_URL_DIRECT in .env.local before running --migrate."
  log "Running direct migrations via pnpm db:migrate:direct..."
  # scripts/migrate-direct.ts validates the unpooled URL, runs 0001+0002, and checks extensions.
  DATABASE_URL_DIRECT="$DB_URL_DIRECT" pnpm db:migrate:direct
fi

if [[ "$RUN_SEED" == true ]]; then
  has_db || die "Set a valid DATABASE_URL_DIRECT in .env.local before running --seed."
  log "Seeding Dhaka OSM listings (KHUJI_VERTICAL=${KHUJI_VERTICAL:-dining})..."
  # Pass DB URL & vertical only to this command instead of exporting globally.
  DATABASE_URL_DIRECT="$DB_URL_DIRECT" KHUJI_VERTICAL="${KHUJI_VERTICAL:-dining}" "$PYTHON_BIN" scripts/seed-dhaka-osm.py
fi

# 5. Verify: mirrors .github/workflows/ci.yml checks.
if [[ "$SKIP_VERIFY" == false ]]; then
  if command -v "$PYTHON_BIN" >/dev/null 2>&1; then
    "$PYTHON_BIN" -m json.tool config/banglish-synonyms.json >/dev/null
    "$PYTHON_BIN" -m json.tool config/dhaka-42-thanas.geojson >/dev/null
    "$PYTHON_BIN" -m json.tool config/takedowns.json >/dev/null
    "$PYTHON_BIN" -m py_compile scripts/seed-dhaka-osm.py
  fi
  pnpm typecheck
  pnpm test
fi

log "Done."
if has_db; then
  log "Next: pnpm dev"
else
  log "Next: set DATABASE_URL & DATABASE_URL_DIRECT in .env.local, then run ./scripts/setup.sh --migrate --skip-verify && pnpm dev"
fi
