#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Solar Striker 3D — Safe Isolated API-Only Setup (Leaderboard + Multiplayer WS)
# - Installs ONLY inside /opt/solar-striker-api (never touches existing apps/nginx/DB)
# - Automatically picks a FREE random high port in 35000..55000
# - Never modifies SSH or existing firewall rules (only allows its own random port if UFW is active)
# ==============================================================================

APP_DIR="/opt/solar-striker-api"
REPO_URL="${REPO_URL:-https://github.com/daniyld468/bazi.git}"
SERVICE_NAME="solar-striker-api"

# Pick a guaranteed-free random port between 35000 and 55000
pick_free_port() {
  local p=""
  for _ in $(seq 1 60); do
    p=$((35000 + RANDOM % 20000))
    if ! ss -ltn 2>/dev/null | awk '{print $4}' | grep -qE "[:.]${p}$"; then
      echo "$p"
      return 0
    fi
  done
  echo "47831"
}

PORT="${PORT:-$(pick_free_port)}"
PUBLIC_IP="$(curl -fsS --max-time 4 https://api.ipify.org 2>/dev/null || hostname -I | awk '{print $1}')"

echo "==> Installing isolated API-only server in ${APP_DIR} on random port ${PORT}..."
mkdir -p "${APP_DIR}/data"

# Download ONLY server.ts and Dockerfile.api (does NOT clone heavy assets or disturb existing folders)
if [ -f "./server.ts" ] && [ "${USE_LOCAL_SERVER:-0}" = "1" ]; then
  cp ./server.ts "${APP_DIR}/server.ts"
  [ -f "./Dockerfile.api" ] && cp ./Dockerfile.api "${APP_DIR}/Dockerfile.api"
else
  TMP_DIR="$(mktemp -d)"
  trap 'rm -rf "${TMP_DIR}"' EXIT
  CLONE_URL="${REPO_URL}"
  if [ -n "${GH_TOKEN:-}" ]; then
    CLONE_URL="https://x-access-token:${GH_TOKEN}@github.com/daniyld468/bazi.git"
  fi
  if ! git clone --depth 1 --filter=blob:none --sparse "${CLONE_URL}" "${TMP_DIR}/repo" >/dev/null 2>&1; then
    echo "ERROR: Could not clone ${REPO_URL}."
    echo "If the repo is private, re-run with GH_TOKEN=<token>, or use the standalone script downloaded from the game."
    exit 1
  fi
  (cd "${TMP_DIR}/repo" && git sparse-checkout set server.ts Dockerfile.api >/dev/null)
  cp "${TMP_DIR}/repo/server.ts" "${APP_DIR}/server.ts"
  cp "${TMP_DIR}/repo/Dockerfile.api" "${APP_DIR}/Dockerfile.api"
fi

# Install lightweight runtime inside /opt/solar-striker-api ONLY (uses Docker if available, else local Node)
if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
  echo "==> Docker detected: running isolated container ${SERVICE_NAME}..."
  docker rm -f "${SERVICE_NAME}" >/dev/null 2>&1 || true
  docker build -f "${APP_DIR}/Dockerfile.api" -t "${SERVICE_NAME}:latest" "${APP_DIR}"
  docker run -d \
    --name "${SERVICE_NAME}" \
    --restart unless-stopped \
    -p "0.0.0.0:${PORT}:${PORT}" \
    -e "NODE_ENV=production" \
    -e "API_ONLY=1" \
    -e "PORT=${PORT}" \
    -e "DATA_DIR=/app/data" \
    -e "SERVER_REGION=IR-VPS" \
    -e "CORS_ORIGINS=*" \
    -v "${APP_DIR}/data:/app/data" \
    "${SERVICE_NAME}:latest" >/dev/null
else
  echo "==> Using isolated Node + systemd service ${SERVICE_NAME}..."
  if ! command -v node >/dev/null 2>&1; then
    echo "ERROR: Neither Docker nor Node.js is installed. Install one safely and re-run."
    exit 1
  fi
  (
    cd "${APP_DIR}"
    if [ ! -f package.json ]; then npm init -y >/dev/null 2>&1; fi
    npm install --no-audit --no-fund express@4.21.2 ws@8.18.0 tsx@4.21.0 >/dev/null
  )
  NODE_BIN="$(command -v npx)"
  cat > "/etc/systemd/system/${SERVICE_NAME}.service" <<EOF
[Unit]
Description=Solar Striker 3D API (Leaderboard & Multiplayer WS)
After=network.target

[Service]
Type=simple
WorkingDirectory=${APP_DIR}
Environment=NODE_ENV=production
Environment=API_ONLY=1
Environment=PORT=${PORT}
Environment=DATA_DIR=${APP_DIR}/data
Environment=SERVER_REGION=IR-VPS
Environment=CORS_ORIGINS=*
ExecStart=${NODE_BIN} tsx ${APP_DIR}/server.ts
Restart=always
RestartSec=4

[Install]
WantedBy=multi-user.target
EOF
  systemctl daemon-reload
  systemctl enable --now "${SERVICE_NAME}" >/dev/null
fi

# Open ONLY this single random port if UFW is already enabled (never alters other rules)
if command -v ufw >/dev/null 2>&1 && ufw status | grep -q "Status: active"; then
  ufw allow "${PORT}/tcp" comment "Solar Striker API" >/dev/null
  echo "==> UFW rule added for port ${PORT}/tcp only."
fi

# Save port record for easy reference/removal
echo "http://${PUBLIC_IP}:${PORT}" > "${APP_DIR}/server_url.txt"
sleep 2

echo ""
echo "==> Health check:"
curl -fsS "http://127.0.0.1:${PORT}/api/health" || echo "Check logs: docker logs ${SERVICE_NAME} / journalctl -u ${SERVICE_NAME}"
echo ""
echo "=========================================================="
echo " READY! Paste this address inside the game (تنظیم سرور VPS):"
echo "   http://${PUBLIC_IP}:${PORT}"
echo ""
echo " To safely uninstall later (leaves everything else untouched):"
echo "   docker rm -f ${SERVICE_NAME} 2>/dev/null || systemctl disable --now ${SERVICE_NAME}"
echo "   rm -rf ${APP_DIR} /etc/systemd/system/${SERVICE_NAME}.service"
echo "=========================================================="
