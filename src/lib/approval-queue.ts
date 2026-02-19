import { getOpenClawClient } from "./openclaw-client";

export interface PendingApproval {
  id: string;
  command: string;
  cwd: string | null;
  host: string | null;
  agentId: string | null;
  sessionKey: string | null;
  security: string | null;
  createdAtMs: number;
  expiresAtMs: number;
}

interface ApprovalRequestedEvent {
  id: string;
  request: {
    command?: string;
    cwd?: string | null;
    host?: string | null;
    agentId?: string | null;
    sessionKey?: string | null;
    security?: string | null;
  };
  createdAtMs: number;
  expiresAtMs: number;
}

interface ApprovalResolvedEvent {
  id: string;
  decision: string;
}

let queue: PendingApproval[] = [];
let subscribed = false;

function cleanExpired() {
  const now = Date.now();
  queue = queue.filter((a) => a.expiresAtMs > now);
}

function handleRequested(data: unknown) {
  const evt = data as ApprovalRequestedEvent;
  if (!evt?.id || !evt?.request) return;
  
  cleanExpired();
  
  // Remove duplicates
  queue = queue.filter((a) => a.id !== evt.id);
  
  queue.push({
    id: evt.id,
    command: evt.request.command || "Unknown command",
    cwd: evt.request.cwd || null,
    host: evt.request.host || null,
    agentId: evt.request.agentId || null,
    sessionKey: evt.request.sessionKey || null,
    security: evt.request.security || null,
    createdAtMs: evt.createdAtMs || Date.now(),
    expiresAtMs: evt.expiresAtMs || Date.now() + 120000,
  });
}

function handleResolved(data: unknown) {
  const evt = data as ApprovalResolvedEvent;
  if (!evt?.id) return;
  queue = queue.filter((a) => a.id !== evt.id);
}

export async function ensureSubscribed() {
  if (subscribed) return;
  subscribed = true;
  
  try {
    const client = getOpenClawClient();
    await client.connect();
    
    client.subscribeToEvents("exec.approval.requested", handleRequested);
    client.subscribeToEvents("exec.approval.resolved", handleResolved);
  } catch {
    subscribed = false;
  }
}

export function getPendingApprovals(): PendingApproval[] {
  cleanExpired();
  return [...queue];
}
