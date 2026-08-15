import os
import json
from typing import Optional
from fastapi import FastAPI, Query, HTTPException, Header, Depends, Request
from fastapi.middleware.cors import CORSMiddleware
import httpx
import redis.asyncio as redis
from dotenv import load_dotenv

load_dotenv()

app = FastAPI(title="Movie Proxy API")

# Enable CORS for frontend interactions (restrict in production)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"] if os.getenv("NODE_ENV") != "production" else [os.getenv("FRONTEND_ORIGIN", "https://your-frontend.example")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Environment Configurations
PROWLARR_URL = os.getenv("PROWLARR_URL", "http://127.0.0.1:9696").rstrip("/")
PROWLARR_API_KEY = os.getenv("PROWLARR_API_KEY", "")
REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379")
PROXY_API_KEY = os.getenv("PROXY_API_KEY", "")

# Redis Async Client Initialization
redis_client = redis.from_url(REDIS_URL, encoding="utf-8", decode_responses=True)

# Simple API key dependency (if PROXY_API_KEY is set, require it in X-API-KEY header)
async def require_api_key(x_api_key: Optional[str] = Header(None)):
    if PROXY_API_KEY:
        if not x_api_key or x_api_key != PROXY_API_KEY:
            raise HTTPException(status_code=401, detail="Unauthorized")
    return True

@app.get("/health")
async def health_check():
    return {"status": "ok"}

@app.get("/api/search", dependencies=[Depends(require_api_key)])
async def search_movies(query: str = Query(..., min_length=1), request: Request = None):
    """
    Search Prowlarr indexers for torrents with Redis caching.
    Requires PROWLARR_API_KEY to be set in environment.
    If PROXY_API_KEY is set, clients must include X-API-KEY header.
    """
    cache_key = f"prowlarr:search:{query.lower().strip()}"

    # 1. Check Redis Cache
    try:
        cached_data = await redis_client.get(cache_key)
        if cached_data:
            return {"source": "cache", "results": json.loads(cached_data)}
    except Exception as e:
        print(f"[Redis Warning] Read error: {e}")

    # 2. Query Prowlarr API if cache miss
    if not PROWLARR_API_KEY:
        raise HTTPException(status_code=500, detail="Prowlarr API key missing.")

    endpoint = f"{PROWLARR_URL}/api/v1/search"
    headers = {"X-Api-Key": PROWLARR_API_KEY}
    params = {
        "query": query,
        "type": "search",
        "categories": [2000, 5000]  # Movies & TV Categories
    }

    async with httpx.AsyncClient(timeout=10.0) as client:
        try:
            response = await client.get(endpoint, headers=headers, params=params)
            response.raise_for_status()
            data = response.json()
        except httpx.HTTPError as exc:
            raise HTTPException(status_code=502, detail=f"Prowlarr API unreachable: {str(exc)}")

    # 3. Parse and extract magnet links
    parsed_results = []
    for item in data:
        magnet_url = item.get("downloadUrl") or item.get("magnetUrl")
        if magnet_url and isinstance(magnet_url, str) and magnet_url.startswith("magnet:"):
            parsed_results.append({
                "title": item.get("title"),
                "size": item.get("size"),
                "seeders": item.get("seeders", 0),
                "leechers": item.get("leechers", 0),
                "magnet": magnet_url,
                "indexer": item.get("indexer")
            })

    # Sort results by seeders
    parsed_results = sorted(parsed_results, key=lambda x: x["seeders"], reverse=True)

    # 4. Save to Redis Cache (TTL = 10 minutes)
    try:
        await redis_client.set(cache_key, json.dumps(parsed_results), ex=600)
    except Exception as e:
        print(f"[Redis Warning] Write error: {e}")

    return {"source": "prowlarr", "results": parsed_results}
