"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Activity,
  Trash2,
  RefreshCw,
  RotateCcw,
  Loader2,
  Cpu,
  MessageSquare,
  Calendar,
  ChevronRight,
  X,
  ArrowLeftRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface Session {
  key: string;
  agentId?: string;
  model?: string;
  provider?: string;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  lastActivity?: string;
  gatewayId?: string;
  gatewayName?: string;
  channelName?: string;
}

interface SessionMessage {
  role: string;
  content: string;
  timestamp?: string;
}

function formatTokens(n: number | undefined | null): string {
  if (!n) return "0";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function parseDate(value: string | undefined): Date | null {
  if (!value) return null;
  const asNum = Number(value);
  if (!Number.isNaN(asNum) && asNum > 0) {
    return new Date(asNum > 1e12 ? asNum : asNum * 1000);
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function timeAgo(dateStr: string | undefined): string {
  const date = parseDate(dateStr);
  if (!date) return "unknown";
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function formatSessionKey(session: Session): string {
  // If channelName is provided by API, use it
  if (session.channelName) return session.channelName;
  
  const key = session.key;
  // Detect Slack channel IDs (C/G/D followed by alphanumeric)
  const slackMatch = key.match(/^([CGD][A-Z0-9]{8,})$/);
  if (slackMatch) {
    return `Slack Channel (${key.substring(0, 4)}…${key.substring(key.length - 4)})`;
  }
  
  // Check for compound keys with channel IDs
  const parts = key.split(/[.:_-]/);
  const resolvedParts = parts.map(p => {
    if (/^[CGD][A-Z0-9]{8,}$/.test(p)) {
      return `#${p.substring(0, 4)}…`;
    }
    return p;
  });
  return resolvedParts.join(" / ");
}

function extractSlackThreadId(value: string): string | null {
  const m = value.match(/\b\d{10}\.\d{6}\b/);
  return m ? m[0] : null;
}

const AVAILABLE_MODELS = [
  "anthropic/claude-sonnet-4-20250514",
  "anthropic/claude-opus-4-0-20250514",
  "anthropic/claude-haiku-3-20250414",
  "openai/gpt-4o",
  "openai/gpt-4o-mini",
  "google/gemini-2.0-flash",
];

export function SessionsView() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedSession, setSelectedSession] = useState<Session | null>(null);
  const [sessionMessages, setSessionMessages] = useState<SessionMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [modelSwitching, setModelSwitching] = useState<string | null>(null);
  const [showModelPicker, setShowModelPicker] = useState<string | null>(null);

  const fetchSessions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/openclaw/sessions");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setSessions(data.sessions || []);
    } catch (err) {
      setError(String(err));
      setSessions([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSessions();
    const interval = setInterval(fetchSessions, 10000);
    return () => clearInterval(interval);
  }, [fetchSessions]);

  const handleReset = async (session: Session) => {
    if (!confirm(`Reset session "${formatSessionKey(session)}"?\n\nThis clears the conversation context and starts a fresh session. The session itself is preserved.`)) return;
    await fetch("/api/openclaw/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reset", key: session.key, gatewayId: session.gatewayId }),
    });
    await fetchSessions();
  };

  const handleDelete = async (session: Session) => {
    if (!confirm(`Delete session "${formatSessionKey(session)}"?\n\nThis permanently removes the session and all its history. The session cannot be recovered.`)) return;
    await fetch("/api/openclaw/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete", key: session.key, gatewayId: session.gatewayId }),
    });
    await fetchSessions();
  };

  const handleSwitchModel = async (session: Session, newModel: string) => {
    setModelSwitching(session.key);
    try {
      await fetch("/api/openclaw/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "switch-model", key: session.key, gatewayId: session.gatewayId, model: newModel }),
      });
      await fetchSessions();
    } catch (err) {
      console.error("Failed to switch model:", err);
    } finally {
      setModelSwitching(null);
      setShowModelPicker(null);
    }
  };

  const openSessionDetail = async (session: Session) => {
    setSelectedSession(session);
    setMessagesLoading(true);
    try {
      const res = await fetch(`/api/openclaw/sessions?action=messages&key=${encodeURIComponent(session.key)}&gatewayId=${encodeURIComponent(session.gatewayId || "")}`);
      if (res.ok) {
        const data = await res.json();
        setSessionMessages(data.messages || []);
      } else {
        setSessionMessages([]);
      }
    } catch {
      setSessionMessages([]);
    } finally {
      setMessagesLoading(false);
    }
  };

  if (loading && sessions.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error && sessions.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center space-y-3">
          <Activity className="w-12 h-12 mx-auto text-muted-foreground/30" />
          <p className="text-muted-foreground">Failed to load sessions</p>
          <p className="text-xs text-destructive">{error}</p>
          <Button onClick={fetchSessions} variant="outline" size="sm">
            <RefreshCw className="w-4 h-4 mr-2" /> Retry
          </Button>
        </div>
      </div>
    );
  }

  // Session detail panel
  if (selectedSession) {
    return (
      <div className="flex-1 overflow-auto p-6">
        <div className="flex items-center gap-3 mb-6">
          <Button variant="ghost" size="sm" onClick={() => setSelectedSession(null)}>
            ← Back
          </Button>
          <div>
            <h2 className="text-xl font-bold">{formatSessionKey(selectedSession)}</h2>
            <p className="text-sm text-muted-foreground font-mono">{selectedSession.key}</p>
          </div>
        </div>

        {/* Session info */}
        <div className="grid grid-cols-4 gap-4 mb-6">
          <div className="glass-panel rounded-lg p-4">
            <div className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Model</div>
            <div className="text-sm font-mono">{selectedSession.model || "default"}</div>
          </div>
          <div className="glass-panel rounded-lg p-4">
            <div className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Agent</div>
            <div className="text-sm font-mono">{selectedSession.agentId || "none"}</div>
          </div>
          <div className="glass-panel rounded-lg p-4">
            <div className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Tokens</div>
            <div className="text-sm font-mono">{formatTokens(selectedSession.totalTokens)}</div>
          </div>
          <div className="glass-panel rounded-lg p-4">
            <div className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Last Active</div>
            <div className="text-sm font-mono">{timeAgo(selectedSession.lastActivity)}</div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex gap-2 mb-6">
          <Button variant="outline" size="sm" onClick={() => handleReset(selectedSession)}>
            <RotateCcw className="w-4 h-4 mr-2" /> Reset Context
          </Button>
          <Button variant="outline" size="sm" className="text-destructive" onClick={() => { handleDelete(selectedSession); setSelectedSession(null); }}>
            <Trash2 className="w-4 h-4 mr-2" /> Delete Session
          </Button>
        </div>

        {/* Messages */}
        <div className="glass-panel rounded-lg p-4">
          <h3 className="text-sm font-semibold mb-3">Conversation History</h3>
          {messagesLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : sessionMessages.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">
              No messages available. The session may be empty or message history is not accessible via the API.
            </p>
          ) : (
            <div className="space-y-3 max-h-[600px] overflow-y-auto">
              {sessionMessages.map((msg, i) => (
                <div key={i} className={`p-3 rounded-lg text-sm ${msg.role === "user" ? "bg-primary/10 ml-8" : "bg-muted mr-8"}`}>
                  <div className="text-xs text-muted-foreground mb-1 font-semibold">{msg.role}</div>
                  <div className="whitespace-pre-wrap">{typeof msg.content === "string" ? msg.content : JSON.stringify(msg.content)}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-auto p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold">Sessions</h2>
          <p className="text-sm text-muted-foreground">
            Active chat sessions across all gateways. Click a session to view details.
          </p>
        </div>
        <Button onClick={fetchSessions} variant="outline" size="sm" disabled={loading}>
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <RefreshCw className="w-4 h-4" />
          )}
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-4 gap-4 mb-6">
        <div className="glass-panel rounded-lg p-4">
          <div className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Total Sessions</div>
          <div className="text-2xl font-bold text-primary">{sessions.length}</div>
        </div>
        <div className="glass-panel rounded-lg p-4">
          <div className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Total Tokens</div>
          <div className="text-2xl font-bold">{formatTokens(sessions.reduce((sum, s) => sum + (s.totalTokens || 0), 0))}</div>
        </div>
        <div className="glass-panel rounded-lg p-4">
          <div className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Input Tokens</div>
          <div className="text-2xl font-bold">{formatTokens(sessions.reduce((sum, s) => sum + (s.inputTokens || 0), 0))}</div>
        </div>
        <div className="glass-panel rounded-lg p-4">
          <div className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Output Tokens</div>
          <div className="text-2xl font-bold">{formatTokens(sessions.reduce((sum, s) => sum + (s.outputTokens || 0), 0))}</div>
        </div>
      </div>

      {/* Sessions List */}
      {sessions.length === 0 ? (
        <div className="text-center py-12 space-y-3">
          <Activity className="w-10 h-10 mx-auto text-muted-foreground/30" />
          <p className="text-muted-foreground text-sm">No active sessions</p>
        </div>
      ) : (
        <div className="space-y-3">
          {sessions.map((session) => (
            <div
              key={session.key}
              className="glass-panel rounded-lg p-5 hover:border-primary/50 transition-all cursor-pointer"
              onClick={() => openSessionDetail(session)}
            >
              <div className="flex items-start justify-between mb-3">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <MessageSquare className="w-4 h-4 text-primary" />
                    <span className="font-mono text-sm font-semibold">
                      {formatSessionKey(session)}
                    </span>
                    {session.gatewayName && (
                      <Badge variant="outline" className="text-xs">{session.gatewayName}</Badge>
                    )}
                  </div>
                  {/* Show raw key if formatted differently */}
                  {formatSessionKey(session) !== session.key && (
                    <div className="text-xs text-muted-foreground font-mono ml-6">{session.key}</div>
                  )}
                  {session.agentId && (
                    <div className="text-xs text-muted-foreground flex items-center gap-1.5 ml-6">
                      <Cpu className="w-3 h-3" />
                      Agent: {session.agentId}
                    </div>
                  )}
                  {extractSlackThreadId(session.key) && (
                    <a
                      className="text-xs text-blue-400 underline ml-6"
                      href={`https://slack.com/app_redirect?channel=general&message_ts=${extractSlackThreadId(session.key)}`}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                    >
                      Thread {extractSlackThreadId(session.key)}
                    </a>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {/* Model switcher */}
                  <div className="relative">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={(e) => { e.stopPropagation(); setShowModelPicker(showModelPicker === session.key ? null : session.key); }}
                      className="h-7 px-2"
                      title="Switch model"
                      disabled={modelSwitching === session.key}
                    >
                      {modelSwitching === session.key ? <Loader2 className="w-3 h-3 animate-spin" /> : <ArrowLeftRight className="w-3 h-3" />}
                    </Button>
                    {showModelPicker === session.key && (
                      <div className="absolute right-0 top-8 z-50 bg-popover border border-border rounded-lg shadow-lg p-2 min-w-[250px]" onClick={(e) => e.stopPropagation()}>
                        <div className="text-xs font-semibold mb-2 px-2">Switch Model</div>
                        {AVAILABLE_MODELS.map(m => (
                          <button
                            key={m}
                            className={`w-full text-left text-xs px-2 py-1.5 rounded hover:bg-accent ${session.model === m ? "bg-accent font-semibold" : ""}`}
                            onClick={() => handleSwitchModel(session, m)}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={(e) => { e.stopPropagation(); handleReset(session); }}
                    className="h-7 px-2"
                    title="Reset context — clears conversation history but keeps the session"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={(e) => { e.stopPropagation(); handleDelete(session); }}
                    className="h-7 px-2 text-destructive hover:text-destructive"
                    title="Delete session — permanently removes the session and all history"
                  >
                    <Trash2 className="w-3 h-3" />
                  </Button>
                  <ChevronRight className="w-4 h-4 text-muted-foreground" />
                </div>
              </div>

              <div className="grid grid-cols-4 gap-3 text-xs">
                <div>
                  <div className="text-muted-foreground mb-0.5">Model</div>
                  <div className="font-mono">{session.model || "default"}</div>
                </div>
                <div>
                  <div className="text-muted-foreground mb-0.5">Provider</div>
                  <div className="font-mono">{session.provider || "default"}</div>
                </div>
                <div>
                  <div className="text-muted-foreground mb-0.5">Tokens</div>
                  <div className="font-mono">{formatTokens(session.totalTokens)} total</div>
                </div>
                <div>
                  <div className="text-muted-foreground mb-0.5">Last Active</div>
                  <div className="font-mono flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    {timeAgo(session.lastActivity)}
                  </div>
                </div>
              </div>

              {session.inputTokens !== undefined && session.outputTokens !== undefined && (
                <div className="mt-3 pt-3 border-t border-border/50 text-xs text-muted-foreground">
                  <span className="font-mono">
                    {session.inputTokens.toLocaleString()} in / {session.outputTokens.toLocaleString()} out
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
