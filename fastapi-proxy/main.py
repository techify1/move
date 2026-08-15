from fastapi import FastAPI, Request, Header, HTTPException
from fastapi.responses import StreamingResponse
import os
import httpx

app = FastAPI()

STREAMER_URL = os.getenv("STREAMER_URL", "http://localhost:3000")
STREAMER_SECRET = os.getenv("STREAMER_SECRET")

async def stream_from_streamer(path: str, headers: dict, data: bytes | None = None):
    url = f"{STREAMER_URL}{path}"
    async with httpx.AsyncClient(timeout=None) as client:
        async with client.stream("POST" if data is not None else "GET", url, headers=headers, content=data) as resp:
            resp.raise_for_status()
            async for chunk in resp.aiter_bytes():
                if not chunk:
                    continue
                yield chunk

@app.post("/stream")
async def proxy_stream(request: Request, x_streamer_secret: str | None = Header(None)):
    # optional shared-secret authentication
    if STREAMER_SECRET:
        if x_streamer_secret != STREAMER_SECRET:
            raise HTTPException(status_code=401, detail="Invalid streamer secret")

    body = await request.body()
    # forward incoming headers we care about
    headers = {"content-type": request.headers.get("content-type", "application/json")}
    if STREAMER_SECRET:
        headers["x-streamer-secret"] = STREAMER_SECRET

    async def event_generator():
        try:
            async for chunk in stream_from_streamer("/generate", headers=headers, data=body if body else None):
                # stream raw bytes as-is to the client
                yield chunk
        except httpx.HTTPStatusError as e:
            yield f"error: streamer returned {e.response.status_code}\n".encode()

    return StreamingResponse(event_generator(), media_type="text/event-stream")

@app.get("/health")
async def health():
    return {"status": "ok"}
