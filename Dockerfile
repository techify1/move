FROM node:18-slim

# Install Python and build tools
RUN apt-get update && \
    apt-get install -y python3 python3-pip python3-venv build-essential && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy streamer package metadata first to leverage cache
COPY streamer/package.json streamer/package-lock.json* ./streamer/

# Install node deps (production)
RUN cd streamer && npm install --production || true

# Install Python deps
RUN pip3 install --no-cache-dir fastapi uvicorn httpx

# Copy the rest of the repository
COPY . .

# Ensure the start script is executable
RUN chmod +x /app/start.sh

EXPOSE 8000 3000

CMD ["/app/start.sh"]
