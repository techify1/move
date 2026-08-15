const express = require('express');
const WebTorrent = require('webtorrent');
const cors = require('cors');
const mime = require('mime');

const app = express();
const port = process.env.PORT || 3000;

app.use(cors({
  origin: (process.env.NODE_ENV === 'production') ? (process.env.FRONTEND_ORIGIN || 'https://your-frontend.example') : '*'
}));

// Tunables via env
const MAX_CONCURRENT_TORRENTS = parseInt(process.env.MAX_TORRENTS || '3', 10);
const MAX_STREAM_CHUNK_BYTES = parseInt(process.env.MAX_STREAM_CHUNK_BYTES || String(10 * 1024 * 1024), 10); // 10 MB
const TORRENT_IDLE_TIMEOUT_MS = parseInt(process.env.TORRENT_IDLE_TIMEOUT_MS || '60000', 10); // 60s

// Initialize WebTorrent Client
const client = new WebTorrent();
let activeTorrentCount = 0;

client.on('error', (err) => {
  console.error('[WebTorrent Error]:', err && err.message ? err.message : err);
});

app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    activeTorrents: client.torrents.length 
  });
});

function scheduleTorrentCleanup(torrent) {
  if (!torrent) return;
  if (torrent._cleanupTimer) clearTimeout(torrent._cleanupTimer);
  torrent._cleanupTimer = setTimeout(() => {
    try {
      client.remove(torrent.infoHash);
      activeTorrentCount = Math.max(0, activeTorrentCount - 1);
      console.log(`[Cleanup] Removed torrent ${torrent.infoHash}`);
    } catch (e) {
      console.warn('[Cleanup] Failed to remove torrent', e);
    }
  }, TORRENT_IDLE_TIMEOUT_MS);
}

app.head('/stream', (req, res) => {
  // Minimal probe support for video players
  return res.status(200).end();
});

app.get('/stream', (req, res) => {
  const magnet = req.query.magnet;
  if (!magnet) return res.status(400).send('Query parameter "magnet" is required.');

  if (activeTorrentCount >= MAX_CONCURRENT_TORRENTS) {
    return res.status(429).send('Server busy: too many active streams. Try again later.');
  }

  // Basic magnet/infoHash validation
  const isMagnet = /^magnet:\?xt=urn:btih:[a-fA-F0-9]{32,40}/.test(magnet);
  const isInfoHash = /^[A-Fa-f0-9]{40}$/.test(magnet);
  if (!isMagnet && !isInfoHash) {
    return res.status(400).send('Invalid magnet/infoHash.');
  }

  let torrent = client.get(magnet);

  const onTorrentReady = (activeTorrent) => {
    // prefer mp4/webm/m4v
    const file = activeTorrent.files
      .filter(f => /\.(mp4|webm|m4v)$/i.test(f.name))
      .sort((a,b) => b.length - a.length)[0];

    if (!file) {
      return res.status(404).send('No compatible MP4/WebM file found in torrent.');
    }

    const total = file.length;
    const range = req.headers.range;
    if (!range) {
      res.writeHead(200, {
        'Content-Length': total,
        'Content-Type': mime.getType(file.name) || 'application/octet-stream',
        'Accept-Ranges': 'bytes'
      });
      const stream = file.createReadStream();
      stream.pipe(res);
      stream.on('close', () => scheduleTorrentCleanup(activeTorrent));
      return;
    }

    const parts = range.replace(/bytes=/, '').split('-');
    const start = Math.max(0, parseInt(parts[0], 10) || 0);
    let end = parts[1] ? parseInt(parts[1], 10) : Math.min(total - 1, start + MAX_STREAM_CHUNK_BYTES - 1);

    if (isNaN(start) || start >= total) return res.status(416).send('Requested Range Not Satisfiable');
    if (isNaN(end) || end >= total) end = Math.min(total - 1, start + MAX_STREAM_CHUNK_BYTES - 1);
    if (end - start + 1 > MAX_STREAM_CHUNK_BYTES) end = start + MAX_STREAM_CHUNK_BYTES - 1;

    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': (end - start) + 1,
      'Content-Type': mime.getType(file.name) || 'video/mp4',
    });

    const stream = file.createReadStream({ start, end });
    req.on('close', () => {
      try { stream.destroy(); } catch (e) {}
      scheduleTorrentCleanup(activeTorrent);
    });

    stream.pipe(res);
    stream.on('close', () => scheduleTorrentCleanup(activeTorrent));
  };

  if (torrent) {
    if (torrent.ready) {
      onTorrentReady(torrent);
    } else {
      torrent.once('ready', () => onTorrentReady(torrent));
    }
  } else {
    torrent = client.add(magnet, { announce: undefined }, (added) => {
      activeTorrentCount++;
      onTorrentReady(added);
      scheduleTorrentCleanup(added);
    });

    torrent.on('error', (err) => {
      console.error('[Torrent Error]:', err && err.message ? err.message : err);
      if (!res.headersSent) res.status(500).send('Error processing torrent.');
    });
  }
});

// Start Express Server
app.listen(port, () => {
  console.log(`Node streamer running on port ${port}`);
});
