// Cross-Tab Real-Time Workspace Sync Engine (BroadcastChannel + storage event fallback)
// Instantly propagates new orders, roastery status updates, catalog edits, and care schedules
// across open browser tabs (e.g., ?order=1, Roaster Mobile Mode, and Admin Dashboard) without F5.

export type SyncEventTopic =
  | "orders_updated"
  | "catalog_updated"
  | "bom_updated"
  | "care_updated"
  | "workspace_updated";

export interface WorkspaceSyncMessage {
  topic: SyncEventTopic;
  summary: string;
  ts: number;
  senderId: string;
}

const CHANNEL_NAME = "socialflow_realtime_sync_v1";
const STORAGE_PING_KEY = "socialflow_sync_ping_v1";
const SENDER_ID = `tab_${Math.random().toString(36).slice(2, 9)}`;

let sharedChannel: BroadcastChannel | null = null;

function getChannel(): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return null;
  if (!sharedChannel) {
    try {
      sharedChannel = new BroadcastChannel(CHANNEL_NAME);
    } catch {
      return null;
    }
  }
  return sharedChannel;
}

export function broadcastWorkspaceSync(topic: SyncEventTopic, summary: string): void {
  if (typeof window === "undefined") return;
  const payload: WorkspaceSyncMessage = {
    topic,
    summary,
    ts: Date.now(),
    senderId: SENDER_ID,
  };
  const ch = getChannel();
  if (ch) {
    try {
      ch.postMessage(payload);
    } catch {
      // ignore closed channel
    }
  }
  // Storage fallback for browsers or cross-origin contexts
  try {
    window.localStorage.setItem(STORAGE_PING_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

export function subscribeWorkspaceSync(
  handler: (msg: WorkspaceSyncMessage) => void,
): () => void {
  if (typeof window === "undefined") return () => undefined;

  const ch = getChannel();
  const onChannelMsg = (ev: MessageEvent<WorkspaceSyncMessage>) => {
    const data = ev.data;
    if (!data || data.senderId === SENDER_ID) return;
    handler(data);
  };
  if (ch) {
    ch.addEventListener("message", onChannelMsg);
  }

  const onStorage = (ev: StorageEvent) => {
    if (ev.key !== STORAGE_PING_KEY || !ev.newValue) return;
    try {
      const data = JSON.parse(ev.newValue) as WorkspaceSyncMessage;
      if (data && data.senderId !== SENDER_ID) {
        handler(data);
      }
    } catch {
      // ignore malformed ping
    }
  };
  window.addEventListener("storage", onStorage);

  return () => {
    if (ch) ch.removeEventListener("message", onChannelMsg);
    window.removeEventListener("storage", onStorage);
  };
}
