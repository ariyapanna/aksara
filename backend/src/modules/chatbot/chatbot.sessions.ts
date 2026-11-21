import { randomUUID } from 'node:crypto';

const SESSION_TTL_MS = 15 * 60_000; // kiosk: percakapan orang sebelumnya tidak boleh terbawa
const MAX_TURNS = 6;
const MAX_SESSIONS = 1000;

export type Turn = { role: 'user' | 'assistant'; text: string };

export class Session {
  turns: Turn[] = [];
  // Buku yang terakhir ditampilkan; dasar untuk "yang kedua rak berapa?".
  lastBookIds: string[] = [];
  lastActive = Date.now();

  constructor(public readonly id: string) {}

  addTurn(user: string, assistant: string): void {
    this.turns.push({ role: 'user', text: user }, { role: 'assistant', text: assistant });
    this.turns = this.turns.slice(-MAX_TURNS * 2);
    this.lastActive = Date.now();
  }

  history(): string {
    return this.turns
      .map(turn => `${turn.role === 'user' ? 'User' : 'Assistant'}: ${turn.text}`)
      .join('\n');
  }
}

// Disimpan di memori proses: hilang saat backend restart, dan tidak dibagi antar instance.
class SessionStore {
  private sessions = new Map<string, Session>();

  constructor() {
    setInterval(() => this.evictExpired(), 60_000).unref();
  }

  getOrCreate(id?: string): Session {
    const existing = id ? this.sessions.get(id) : undefined;

    if (existing && Date.now() - existing.lastActive < SESSION_TTL_MS) {
      existing.lastActive = Date.now();
      return existing;
    }

    if (this.sessions.size >= MAX_SESSIONS) this.evictExpired(true);

    const session = new Session(randomUUID());
    this.sessions.set(session.id, session);
    return session;
  }

  delete(id: string): boolean {
    return this.sessions.delete(id);
  }

  private evictExpired(dropOldest = false): void {
    const now = Date.now();

    for (const [id, session] of this.sessions) {
      if (now - session.lastActive >= SESSION_TTL_MS) this.sessions.delete(id);
    }

    if (dropOldest && this.sessions.size >= MAX_SESSIONS) {
      const oldest = [...this.sessions.values()].sort((a, b) => a.lastActive - b.lastActive)[0];
      if (oldest) this.sessions.delete(oldest.id);
    }
  }
}

export const sessionStore = new SessionStore();
