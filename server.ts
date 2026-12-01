import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const app = express();

app.use(express.json({ limit: '2mb' }));

// Health endpoint
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    lineConfigured: Boolean(process.env.LINE_CHANNEL_ACCESS_TOKEN),
  });
});

// LINE Messaging API Webhook receiver
app.post('/api/line/webhook', (req: Request, res: Response) => {
  const body = req.body;
  if (!body || typeof body !== 'object') {
    res.status(400).json({ error: 'Invalid webhook payload' });
    return;
  }

  const events = Array.isArray(body.events) ? body.events : [];
  res.status(200).json({
    received: true,
    eventCount: events.length,
    processedAt: new Date().toISOString(),
  });
});

// LINE Messaging API Push proxy (uses server-side token if configured, else Sandbox mode)
app.post('/api/line/push', async (req: Request, res: Response) => {
  const { to, message, ticketNo, statusLabel } = req.body ?? {};

  if (typeof to !== 'string' || !to.trim() || typeof message !== 'string' || !message.trim()) {
    res.status(400).json({ error: 'Missing required fields: to, message' });
    return;
  }

  const channelAccessToken = process.env.LINE_CHANNEL_ACCESS_TOKEN?.trim();
  const payload = {
    to: to.trim(),
    messages: [
      {
        type: 'text',
        text: message.trim(),
      },
    ],
  };

  if (!channelAccessToken) {
    res.json({
      delivered: true,
      mode: 'sandbox',
      ticketNo: typeof ticketNo === 'string' ? ticketNo : null,
      statusLabel: typeof statusLabel === 'string' ? statusLabel : null,
      dispatchedAt: new Date().toISOString(),
      payload,
    });
    return;
  }

  try {
    const lineRes = await fetch('https://api.line.me/v2/bot/message/push', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${channelAccessToken}`,
      },
      body: JSON.stringify(payload),
    });

    if (!lineRes.ok) {
      const errorText = await lineRes.text();
      res.status(502).json({
        delivered: false,
        mode: 'live',
        error: `LINE API returned ${lineRes.status}: ${errorText}`,
      });
      return;
    }

    res.json({
      delivered: true,
      mode: 'live',
      ticketNo: typeof ticketNo === 'string' ? ticketNo : null,
      statusLabel: typeof statusLabel === 'string' ? statusLabel : null,
      dispatchedAt: new Date().toISOString(),
      payload,
    });
  } catch (err) {
    res.status(500).json({
      delivered: false,
      mode: 'live',
      error: err instanceof Error ? err.message : 'Failed to connect to LINE API',
    });
  }
});

async function startServer() {
  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
