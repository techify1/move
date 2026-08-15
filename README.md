# my-movie-app

This repository contains a minimal proof-of-concept (POC) for streaming torrent-hosted videos via WebTorrent and a small FastAPI proxy for searching indexers (Prowlarr). It's designed to be cheap and easy to deploy on Railway for small-scale testing.

Structure

my-movie-app/
├── python-proxy/
│   ├── app.py
│   ├── requirements.txt
│   └── Procfile
├── node-streamer/
│   ├── index.js
│   ├── package.json
│   └── Procfile
└── README.md

Important: This is a POC. Review legal and abuse risks before exposing to public users. Do NOT commit secrets to the repository — use Railway environment variables.
