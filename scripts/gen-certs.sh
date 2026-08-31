#!/usr/bin/env bash
# Generates a self-signed TLS certificate for nginx (prod stack).
# The subject requires HTTPS everywhere (and wss instead of ws); nginx terminates
# TLS at the single entry point. Certs live in nginx/certs/ and are gitignored.
# Idempotent: skips generation if a cert already exists.
set -euo pipefail

CERT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/nginx/certs"
CERT="$CERT_DIR/cert.pem"
KEY="$CERT_DIR/key.pem"

if [ -f "$CERT" ] && [ -f "$KEY" ]; then
  echo "[gen-certs] cert already present in $CERT_DIR — skipping"
  exit 0
fi

ENV_FILE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/.env"
PUBLIC_HOST=""
if [ -f "$ENV_FILE" ]; then
  PUBLIC_HOST="$(grep -E '^PUBLIC_HOST=' "$ENV_FILE" | cut -d= -f2- | tr -d "\"'" || true)"
fi
PUBLIC_HOST="${PUBLIC_HOST:-localhost}"

SAN="DNS:localhost,IP:127.0.0.1"
if [ "$PUBLIC_HOST" != "localhost" ]; then
  if printf '%s' "$PUBLIC_HOST" | grep -qE '^[0-9]+(\.[0-9]+){3}$'; then
    SAN="$SAN,IP:$PUBLIC_HOST"
  else
    SAN="$SAN,DNS:$PUBLIC_HOST"
    EMBEDDED_IP="$(printf '%s' "$PUBLIC_HOST" | grep -oE '^[0-9]+(\.[0-9]+){3}' || true)"
    if [ -n "$EMBEDDED_IP" ]; then
      SAN="$SAN,IP:$EMBEDDED_IP"
    fi
  fi
fi

mkdir -p "$CERT_DIR"
echo "[gen-certs] generating self-signed cert in $CERT_DIR (SAN: $SAN)"
openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
  -keyout "$KEY" -out "$CERT" \
  -subj "/C=FR/O=ft_transcendence/CN=$PUBLIC_HOST" \
  -addext "subjectAltName=$SAN"

echo "[gen-certs] done"
