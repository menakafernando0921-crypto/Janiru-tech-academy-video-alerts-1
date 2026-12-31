export type StreamEventName = 'connected' | 'sync' | 'admin-chat' | 'support-chat';

type Listener = () => void;

const EVENT_NAMES: StreamEventName[] = ['connected', 'sync', 'admin-chat', 'support-chat'];

let sharedSource: EventSource | null = null;
let reconnectTimer: number | null = null;
const listenersByEvent: Record<StreamEventName, Set<Listener>> = {
  connected: new Set(),
  sync: new Set(),
  'admin-chat': new Set(),
  'support-chat': new Set(),
};

function dispatchStreamEvent(eventName: StreamEventName): void {
  for (const fn of Array.from(listenersByEvent[eventName])) {
    try {
      fn();
    } catch {
      // Isolate individual listener failures
    }
  }
}

function getTotalSubscriberCount(): number {
  return (
    listenersByEvent.connected.size +
    listenersByEvent.sync.size +
    listenersByEvent['admin-chat'].size +
    listenersByEvent['support-chat'].size
  );
}

function clearReconnectTimer(): void {
  if (reconnectTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function scheduleReconnect(): void {
  if (typeof window === 'undefined' || getTotalSubscriberCount() === 0 || reconnectTimer !== null) {
    return;
  }
  reconnectTimer = window.setTimeout(() => {
    reconnectTimer = null;
    if (sharedSource) {
      sharedSource.close();
      sharedSource = null;
    }
    ensureStreamConnected();
  }, 2500);
}

function ensureStreamConnected(): void {
  if (sharedSource || typeof window === 'undefined' || typeof EventSource === 'undefined') {
    return;
  }
  const source = new EventSource('/api/stream');
  for (const eventName of EVENT_NAMES) {
    source.addEventListener(eventName, () => {
      dispatchStreamEvent(eventName);
    });
  }
  source.onerror = () => {
    // Behind mobile networks or reverse proxies, EventSource can stall in CONNECTING without closing.
    if (sharedSource === source) {
      source.close();
      sharedSource = null;
    }
    scheduleReconnect();
  };
  sharedSource = source;
}

function cleanupStreamIfUnused(): void {
  if (getTotalSubscriberCount() === 0) {
    clearReconnectTimer();
    if (sharedSource) {
      sharedSource.close();
      sharedSource = null;
    }
  }
}

export function subscribeToStreamEvent(
  eventName: StreamEventName,
  listener: Listener
): () => void {
  listenersByEvent[eventName].add(listener);
  ensureStreamConnected();

  return () => {
    listenersByEvent[eventName].delete(listener);
    cleanupStreamIfUnused();
  };
}
