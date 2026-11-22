import type { Request, Response } from 'express';

export interface SseEvent {
  type: string;
  data: unknown;
}

const HEARTBEAT_MS = 20_000;

// Hub Server-Sent Events: satu proses, banyak client yang mendengarkan.
class EventBus {
  private clients = new Set<Response>();

  publish(type: string, data: unknown): void {
    const message = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;

    for (const client of this.clients) {
      client.write(message);
    }
  }

  // Membuka stream SSE; `initial` dikirim sekali saat client baru terhubung.
  connect(req: Request, res: Response, initial?: SseEvent): void {
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    // Agar nginx (reverse proxy) tidak menahan event dalam buffer.
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    if (initial) {
      res.write(`event: ${initial.type}\ndata: ${JSON.stringify(initial.data)}\n\n`);
    }

    this.clients.add(res);

    // Event `ping` (bukan komentar SSE) agar client bisa mendeteksi koneksi yang mati diam-diam.
    const heartbeat = setInterval(() => res.write('event: ping\ndata: {}\n\n'), HEARTBEAT_MS);

    req.on('close', () => {
      clearInterval(heartbeat);
      this.clients.delete(res);
    });
  }
}

export const eventBus = new EventBus();
