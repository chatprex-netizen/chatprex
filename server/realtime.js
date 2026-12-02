import jwt from 'jsonwebtoken';
import { JWT_SECRET } from './auth-middleware.js';

const sseClients = new Set();

/**
 * Envía un evento SSE a todos los clientes autenticados conectados.
 */
export function broadcastEvent(eventName, payload) {
  const data = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(data);
    } catch {
      sseClients.delete(res);
    }
  }
}

/**
 * Endpoint SSE: GET /api/events/stream?token=<jwt>
 * (EventSource del navegador no soporta headers custom, por eso acepta token por query param o header).
 */
export function sseHandler(req, res) {
  const authHeader = req.headers.authorization;
  const tokenFromHeader = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;
  const token = tokenFromHeader || req.query.token;

  if (!token || token === 'demo-token') {
    return res.status(401).json({ error: 'Token requerido para stream en tiempo real.' });
  }

  try {
    jwt.verify(String(token), JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'Token inválido o expirado.' });
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  res.write(`event: connected\ndata: ${JSON.stringify({ status: 'ok', timestamp: new Date().toISOString() })}\n\n`);
  sseClients.add(res);

  const heartbeat = setInterval(() => {
    try {
      res.write(`: ping\n\n`);
    } catch {
      clearInterval(heartbeat);
      sseClients.delete(res);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    sseClients.delete(res);
  });
}
