import { AppDatabase, AppUser } from '../types/inventory';

const TOKEN_STORAGE_KEY = 'controle_suporte_antares_token_v1';

export interface SyncEventInfo {
  message: string;
  actor: string;
  timestamp: string;
}

export interface ApiResponse<T = unknown> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
  db?: AppDatabase;
}

export function loadAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function saveAuthToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export async function apiRequest<T = Record<string, unknown>>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<ApiResponse<T>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    const response = await fetch(path, {
      ...options,
      headers,
    });
    const text = await response.text();
    let parsed: Record<string, unknown> = {};
    if (text) {
      try {
        parsed = JSON.parse(text) as Record<string, unknown>;
      } catch {
        parsed = {};
      }
    }

    return {
      ok: response.ok,
      status: response.status,
      data: parsed as T,
      error: typeof parsed.error === 'string' ? parsed.error : undefined,
      db: parsed.db as AppDatabase | undefined,
    };
  } catch {
    return {
      ok: false,
      status: 0,
      error: 'Falha de conexão com o servidor compartilhado. Verifique sua internet e tente novamente.',
    };
  }
}

export interface AuthPayload {
  ok?: boolean;
  token?: string;
  user?: AppUser;
  db?: AppDatabase;
  needsNewPasswordFor?: AppUser;
  error?: string;
}

export interface SheetsIntegrationStatus {
  connected: boolean;
  webhookUrl: string;
  autoSyncEnabled: boolean;
  feedKey: string;
  lastSyncAt: string | null;
  lastSyncError: string | null;
  lastSyncRows: number;
  appsScriptCode: string;
}

export type NewsCategory = 'brasil' | 'mundo' | 'tecnologia';

export interface NewsArticle {
  id: string;
  category: NewsCategory;
  title: string;
  source: string;
  link: string;
  publishedAt: string;
}

export interface NewsFeedPayload {
  ok?: boolean;
  updatedAt?: string;
  items?: NewsArticle[];
}

export function connectRealtimeSync(
  token: string,
  handlers: {
    onSync: (db: AppDatabase, event?: SyncEventInfo) => void;
    onAuthRejected?: () => void;
    onStatusChange?: (connected: boolean) => void;
  }
): () => void {
  let disposed = false;
  let socket: WebSocket | null = null;
  let reconnectTimer: number | null = null;
  let attempt = 0;

  const connect = () => {
    if (disposed) return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws?token=${encodeURIComponent(token)}`;
    socket = new WebSocket(url);

    socket.onopen = () => {
      attempt = 0;
      handlers.onStatusChange?.(true);
    };

    socket.onmessage = (msg) => {
      try {
        const parsed = JSON.parse(String(msg.data)) as {
          type?: string;
          db?: AppDatabase;
          event?: SyncEventInfo;
        };
        if (parsed.type === 'db:sync' && parsed.db) {
          handlers.onSync(parsed.db, parsed.event);
        }
      } catch {
        // ignore malformed frames
      }
    };

    socket.onclose = (ev) => {
      handlers.onStatusChange?.(false);
      if (disposed) return;
      if (ev.code === 1008 || ev.code === 4001) {
        handlers.onAuthRejected?.();
        return;
      }
      const delay = Math.min(5000, 1200 + attempt * 800);
      attempt += 1;
      reconnectTimer = window.setTimeout(connect, delay);
    };

    socket.onerror = () => {
      socket?.close();
    };
  };

  connect();

  return () => {
    disposed = true;
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
    }
    if (socket && socket.readyState <= WebSocket.OPEN) {
      socket.close();
    }
  };
}
