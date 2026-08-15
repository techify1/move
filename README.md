# Movie Streaming App

A bare-bones POC for streaming torrents via WebTorrent with a Python FastAPI proxy and Node.js Express streamer.

## Architecture

- **python-proxy/**: FastAPI service that searches Prowlarr and caches results in Redis
- **node-streamer/**: Express.js service that streams torrent files with HTTP Range support

## Deployment on Railway

1. Deploy as two separate services (one for each directory)
2. Add Redis database from Railway templates
3. Configure environment variables:
   - Python: `PROWLARR_URL`, `PROWLARR_API_KEY`, `REDIS_URL`
   - Node: No special config needed

## Usage

Search endpoint: `GET /api/search?query=<movie_name>`
Stream endpoint: `GET /stream?magnet=<magnet_uri>`

