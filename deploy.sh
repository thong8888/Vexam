#!/usr/bin/env bash
set -euo pipefail

echo ">> Pulling latest code..."
git pull origin main

echo ">> Building and starting containers..."
docker compose up -d --build

echo ">> Restarting Caddy to refresh internal Docker DNS..."
docker compose restart caddy

echo ">> Done! Current status:"
docker compose ps
