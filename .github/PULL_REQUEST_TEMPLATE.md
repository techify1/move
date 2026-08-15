---
name: 'POC: Railway WebTorrent streamer + FastAPI proxy'
about: 'Adds a minimal POC for streaming torrent-hosted MP4/WebM files via a Node WebTorrent streamer and a FastAPI proxy to search Prowlarr (with Redis caching).'
labels: ['poc','infra']
assignees: []
---

This pull request adds a proof-of-concept implementation for a lightweight torrent streaming prototype targeted at Railway deployments. It contains:

- Node streamer (/node-streamer): WebTorrent-based streamer with Range header support, MP4/WebM preference, chunk clamping, and idle cleanup.
- Python proxy (/python-proxy): FastAPI proxy that searches Prowlarr, caches results in Redis, and optionally requires an X-API-KEY header.
- Deployment notes and environment variable recommendations in .README_DEPLOY_NOTES.md.

Checklist for reviewers:
- [ ] No secrets are committed.
- [ ] CORS and PROXY_API_KEY settings match deployment expectations.
- [ ] Confirm default branch target is 'main' (PR set to merge into 'main').
- [ ] Verify Railway Redis plugin and environment variables before deploying.

Notes:
- This is a POC. Confirm you have rights for any content streamed.
- Monitor egress and resource usage on Railway.
