import type { BootstrapResponse, PendingSyncAction } from '../types/app';

const CACHE_KEY = 'cris_control_cached_state_v1';
const QUEUE_KEY = 'cris_control_sync_queue_v1';

export function saveCachedBootstrap(uid: string, data: BootstrapResponse) {
  try {
    localStorage.setItem(`${CACHE_KEY}:${uid}`, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function loadCachedBootstrap(uid: string): BootstrapResponse | null {
  try {
    const raw = localStorage.getItem(`${CACHE_KEY}:${uid}`);
    if (!raw) return null;
    return JSON.parse(raw) as BootstrapResponse;
  } catch {
    return null;
  }
}

export function loadPendingQueue(uid: string): PendingSyncAction[] {
  try {
    const raw = localStorage.getItem(`${QUEUE_KEY}:${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PendingSyncAction[]) : [];
  } catch {
    return [];
  }
}

export function savePendingQueue(uid: string, queue: PendingSyncAction[]) {
  try {
    localStorage.setItem(`${QUEUE_KEY}:${uid}`, JSON.stringify(queue));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function enqueuePendingAction(uid: string, action: Omit<PendingSyncAction, 'id' | 'createdAt'>): PendingSyncAction[] {
  const current = loadPendingQueue(uid);
  const next: PendingSyncAction[] = [
    ...current,
    {
      ...action,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      createdAt: new Date().toISOString(),
    },
  ];
  savePendingQueue(uid, next);
  return next;
}
