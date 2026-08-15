Railway POC: Streaming proxy & streamer

This branch adds a small FastAPI proxy and a minimal Node streamer intended to be deployable on Railway (or run locally). The proxy accepts client requests and forwards them to the streamer which calls the OpenAI streaming API and re-emits chunks as Server-Sent Events (SSE).

Files added
- fastapi-proxy/main.py — FastAPI app that proxies /stream to the streamer and exposes /health
- streamer/index.js — Node Express app that calls the OpenAI streaming completions endpoint and serves SSE
- streamer/package.json — Node metadata
- Procfile — web + streamer process commands for Railway
- .env.example — example environment variables
- RAILWAY.md — README with run & deploy instructions and notes

How to run locally
1. Copy .env.example to .env and fill in OPENAI_API_KEY and STREAMER_SECRET (optional).
2. Start the streamer:
   - cd streamer
   - npm install
   - PORT=3000 node index.js
3. Start the proxy:
   - python -m venv .venv && source .venv/bin/activate
   - pip install fastapi uvicorn httpx
   - STREAMER_URL=http://localhost:3000 STREAMER_SECRET=<your secret> uvicorn fastapi-proxy.main:app --reload --port 8000
4. Send a request to the proxy:
   curl -N -X POST "http://localhost:8000/stream" -H "Content-Type: application/json" -d '{"messages": [{"role":"user","content":"Say hi"}], "model":"gpt-4o-mini"}'

Deploying to Railway
- Create a new project and connect this repo.
- Railway will detect the Procfile. It will run two processes: `web` and `streamer`.
- Add required environment variables in Railway's dashboard: OPENAI_API_KEY and STREAMER_SECRET.

Notes and next steps
- This is a minimal POC. For production consider:
  - Proper SSE framing and client reconnection
  - Robust error handling and retries
  - Authentication between client and proxy (e.g., JWT)
  - Rate limiting and resource constraints on Railway
