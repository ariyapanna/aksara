import { useCallback, useEffect, useRef, useState } from 'react';

import { endChatSession, sendChatMessage } from '../services/chatService';
import { errorMessageOf } from '../services/apiClient';
import { ChatMessage } from '../types/chat';

let nextId = 0;
const newId = () => `m${++nextId}`;

export function useChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const sessionIdRef = useRef<string | undefined>(undefined);
  // Naik setiap percakapan direset; jawaban yang datang untuk percakapan lama dibuang.
  const generationRef = useRef(0);
  const loadingRef = useRef(false);
  const lastUserTextRef = useRef<string | undefined>(undefined);

  const ask = useCallback(async (text: string) => {
    const generation = generationRef.current;
    loadingRef.current = true;
    setIsLoading(true);

    try {
      const reply = await sendChatMessage(text, sessionIdRef.current);
      if (generation !== generationRef.current) return;

      // Backend bisa mengganti sessionId (mis. sesi lama kedaluwarsa); selalu pakai yang terbaru.
      sessionIdRef.current = reply.sessionId;
      setMessages(prev => [
        ...prev,
        { id: newId(), role: 'assistant', text: reply.answer, books: reply.books },
      ]);
    } catch (error) {
      if (generation !== generationRef.current) return;
      setMessages(prev => [...prev, { id: newId(), role: 'error', text: errorMessageOf(error) }]);
    } finally {
      if (generation === generationRef.current) {
        loadingRef.current = false;
        setIsLoading(false);
      }
    }
  }, []);

  const send = useCallback(
    (raw: string) => {
      const text = raw.trim();
      if (!text || loadingRef.current) return;

      lastUserTextRef.current = text;
      setMessages(prev => [...prev, { id: newId(), role: 'user', text }]);
      ask(text);
    },
    [ask],
  );

  // Kirim ulang pesan terakhir setelah gagal, tanpa menggandakan gelembung pesan pengguna.
  const retry = useCallback(() => {
    const text = lastUserTextRef.current;
    if (!text || loadingRef.current) return;

    setMessages(prev => (prev[prev.length - 1]?.role === 'error' ? prev.slice(0, -1) : prev));
    ask(text);
  }, [ask]);

  const reset = useCallback(() => {
    generationRef.current++;
    loadingRef.current = false;
    setIsLoading(false);
    setMessages([]);
    lastUserTextRef.current = undefined;

    if (sessionIdRef.current) endChatSession(sessionIdRef.current);
    sessionIdRef.current = undefined;
  }, []);

  // Keluar dari layar = pengguna selesai; hapus percakapannya di server.
  useEffect(
    () => () => {
      generationRef.current++;
      if (sessionIdRef.current) endChatSession(sessionIdRef.current);
    },
    [],
  );

  return { messages, isLoading, send, retry, reset };
}
