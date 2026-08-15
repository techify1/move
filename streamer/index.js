const express = require('express');
const { pipeline } = require('stream');
const fetch = global.fetch || require('node-fetch');
const app = express();
app.use(express.json());

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const OPENAI_API_BASE = process.env.OPENAI_API_BASE || 'https://api.openai.com/v1';
const STREAMER_SECRET = process.env.STREAMER_SECRET;

// Simple health
app.get('/health', (req, res) => res.json({ status: 'ok' }));

// SSE helper
function sendSSE(res, data) {
  res.write(`data: ${data}\n\n`);
}

app.post('/generate', async (req, res) => {
  // optional auth from proxy
  if (STREAMER_SECRET && req.get('x-streamer-secret') !== STREAMER_SECRET) {
    return res.status(401).json({ error: 'Invalid streamer secret' });
  }

  // Turn on SSE
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const payload = req.body || {};

  try {
    const openaiResp = await fetch(`${OPENAI_API_BASE}/chat/completions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${OPENAI_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: payload.model || 'gpt-4o-mini',
        messages: payload.messages || [{ role: 'user', content: (payload.prompt || 'Hello') }],
        stream: true,
        max_tokens: payload.max_tokens || 512
      })
    });

    if (!openaiResp.ok) {
      const txt = await openaiResp.text();
      res.write(`event: error\ndata: ${JSON.stringify({ status: openaiResp.status, body: txt })}\n\n`);
      return res.end();
    }

    const reader = openaiResp.body.getReader();
    const decoder = new TextDecoder();

    // read loop
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value, { stream: true });
      // Emit as SSE data lines (client should parse SSE or plain chunks)
      sendSSE(res, chunk.replace(/\n/g, '\\n'));
    }

    // signal end
    res.write('event: done\ndata: {}\n\n');
    res.end();
  } catch (err) {
    res.write(`event: error\ndata: ${JSON.stringify({ message: err.message })}\n\n`);
    res.end();
  }
});

const port = process.env.STREAMER_PORT || 3000;
app.listen(port, () => console.log(`Streamer listening on ${port}`));
