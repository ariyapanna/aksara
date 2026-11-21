import { postJson, request } from './apiClient';
import { ChatReply } from '../types/chat';

// Satu pesan memicu dua panggilan LLM di backend, jadi timeout-nya lebih longgar
// daripada endpoint biasa (8 detik).
const CHAT_TIMEOUT_MS = 30_000;

export function sendChatMessage(message: string, sessionId?: string): Promise<ChatReply> {
  return postJson<ChatReply>('/chatbot/chat', { message, sessionId }, CHAT_TIMEOUT_MS);
}

// Mengakhiri sesi agar percakapan tidak terbawa ke pengguna berikutnya. Kegagalannya
// tidak penting: sesi di server kedaluwarsa sendiri setelah 15 menit.
export async function endChatSession(sessionId: string): Promise<void> {
  try {
    await request<null>(`/chatbot/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
    });
  } catch {
    // diabaikan
  }
}
