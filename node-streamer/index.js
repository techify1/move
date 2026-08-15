const express = require('express');
const WebTorrent = require('webtorrent');
const cors = require('cors');

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());

// Initialize WebTorrent Client
const client = new WebTorrent();

client.on('error', (err) => {
  console.error('[WebTorrent Error]:', err.message);
});

app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    activeTorrents: client.torrents.length 
  });
});

/**
 * Stream endpoint supporting HTTP Range requests
 * Endpoint: /stream?magnet=<ENCODED_MAGNET_URI>
 */
app.get('/stream', (req, res) => {
  const magnet = req.query.magnet;

  if (!magnet) {
    return res.status(400).send('Query parameter "magnet" is required.');
  }

  // Check if torrent is already loaded
  let torrent = client.get(magnet);

  const handleStream = (activeTorrent) => {
    // Locate the largest video file
    const file = activeTorrent.files.find(f => 
      f.name.endsWith('.mp4') || 
      f.name.endsWith('.mkv') || 
      f.name.endsWith('.avi')
    );

    if (!file) {
      return res.status(404).send('No compatible video file found in torrent.');
    }

    const range = req.headers.range;

    if (!range) {
      // Direct full file stream (Fall-back)
      res.writeHead(200, {
        'Content-Length': file.length,
        'Content-Type': 'video/mp4',
      });
      return file.createReadStream().pipe(res);
    }

    // Parse HTTP Range header
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : file.length - 1;
    const chunkSize = (end - start) + 1;

    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${file.length}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunkSize,
      'Content-Type': 'video/mp4',
    });

    // Pipe range request stream directly to HTTP response
    const stream = file.createReadStream({ start, end });
    stream.pipe(res);
  };

  if (torrent) {
    if (torrent.ready) {
      handleStream(torrent);
    } else {
      torrent.once('ready', () => handleStream(torrent));
    }
  } else {
    // Add new torrent dynamically
    torrent = client.add(magnet, (addedTorrent) => {
      handleStream(addedTorrent);
    });

    torrent.on('error', (err) => {
      console.error('[Torrent Error]:', err.message);
      if (!res.headersSent) {
        res.status(500).send('Error processing torrent.');
      }
    });
  }
});

// Start Express Server
app.listen(port, () => {
  console.log(`Node streamer running on port ${port}`);
});

