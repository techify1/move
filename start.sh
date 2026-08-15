#!/usr/bin/env bash
set -euo pipefail

# Start the Node streamer in the background
node streamer/index.js &

# Start FastAPI with uvicorn in the foreground (so the container stays alive)
exec uvicorn fastapi-proxy.main:app --host 0.0.0.0 --port ${PORT:-8000}
