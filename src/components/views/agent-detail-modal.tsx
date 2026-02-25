"use client";

import { useState, useEffect, useCallback } from "react";
import { Bot, X, FileText, Activity, Cpu, Calendar, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface Agent {
  id: string;
  name?: string;
  model?: string;
  gatewayId?: string;
  gatewayName?: string;
  lastActivity?: string;
}

interface AgentFile {
  name: string;
  size?: number;
  modified?: string;
}

interface AgentSession {
  key: string;
  agentId?: string;
  model?: string;
  provider?: string;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  lastActivity?: string;
}

export function AgentDetailModal({
  agent,
  onClose,
}: {
  agent: Agent | null;
  onClose: () => void;
}) {
  const [soulContent, setSoulContent] = useState<string | null>(null);
  const [files, setFiles] = useState<AgentFile[]>([]);
  const [sessions, setSessions] = useState<AgentSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAgentData = useCallback(async () => {
    if (!agent || !agent.gatewayId) {
      setError("Agent gateway information missing");
      setLoading(false);
      return;
    }
    
    setLoading(true);
    setError(null);
    
    try {
      // Fetch SOUL.md content via agents.files.get
      try {
        const soulRes = await fetch(
          `/api/agents/files?gatewayId=${agent.gatewayId}&agentId=${agent.id}&fileName=SOUL.md`
        );
        if (soulRes.ok) {
          const data = await soulRes.json();
          const content = data?.file?.content || data?.content || "";
          setSoulContent(content || "No SOUL.md content");
        } else {
          setSoulContent("SOUL.md not found");
        }
      } catch {
        setSoulContent("Failed to load SOUL.md");
      }

      // Fetch agent files list
      try {
        const filesRes = await fetch(
          `/api/agents/files/list?gatewayId=${agent.gatewayId}&agentId=${agent.id}`
        );
        if (filesRes.ok) {
          const data = await filesRes.json();
          setFiles(data.files || []);
        }
      } catch {
        setFiles([]);
      }

      // Fetch sessions for this agent
      try {
        const sessionsRes = await fetch("/api/openclaw/sessions");
        if (sessionsRes.ok) {
          const data = await sessionsRes.json();
          const agentSessions = (data.sessions || []).filter(
            (s: AgentSession) => s.agentId === agent.id
          );
          setSessions(agentSessions);
        }
      } catch {
        setSessions([]);
      }
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }, [agent]);

  useEffect(() => {
    if (agent) {
      fetchAgentData();
    }
  }, [agent, fetchAgentData]);

  if (!agent) return null;

  return (
    <Dialog open={!!agent} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary/20 flex items-center justify-center">
              <Bot className="w-5 h-5 text-primary" />
            </div>
            <div className="flex-1">
              <div className="font-semibold">{agent.name || agent.id}</div>
              <div className="text-xs text-muted-foreground font-mono">{agent.id}</div>
            </div>
            {agent.gatewayName && (
              <Badge variant="outline" className="text-xs">
                {agent.gatewayName}
              </Badge>
            )}
          </DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : error ? (
          <div className="p-4 rounded-md bg-destructive/10 text-destructive border border-destructive/20">
            <p className="text-sm">⚠️ {error}</p>
          </div>
        ) : (
          <div className="flex-1 min-h-0 space-y-4">
            {/* Agent Info */}
            <div className="grid grid-cols-3 gap-3">
              <div className="glass-panel rounded-lg p-3">
                <div className="flex items-center gap-2 mb-1">
                  <Cpu className="w-4 h-4 text-primary" />
                  <span className="text-xs text-muted-foreground uppercase font-bold">Model</span>
                </div>
                <div className="text-sm font-mono">{agent.model || "default"}</div>
              </div>
              <div className="glass-panel rounded-lg p-3">
                <div className="flex items-center gap-2 mb-1">
                  <Activity className="w-4 h-4 text-primary" />
                  <span className="text-xs text-muted-foreground uppercase font-bold">Sessions</span>
                </div>
                <div className="text-sm font-mono">{sessions.length}</div>
              </div>
              <div className="glass-panel rounded-lg p-3">
                <div className="flex items-center gap-2 mb-1">
                  <FileText className="w-4 h-4 text-primary" />
                  <span className="text-xs text-muted-foreground uppercase font-bold">Files</span>
                </div>
                <div className="text-sm font-mono">{files.length}</div>
              </div>
            </div>

            {/* SOUL.md Content */}
            <div>
              <h4 className="text-sm font-bold text-muted-foreground mb-2 flex items-center gap-2">
                <FileText className="w-4 h-4" />
                SOUL.md
              </h4>
              <ScrollArea className="max-h-[200px] rounded-md border border-border bg-muted/30 p-3">
                <pre className="text-xs leading-relaxed whitespace-pre-wrap font-mono">
                  {soulContent}
                </pre>
              </ScrollArea>
            </div>

            {/* Sessions */}
            {sessions.length > 0 && (
              <div>
                <h4 className="text-sm font-bold text-muted-foreground mb-2 flex items-center gap-2">
                  <Activity className="w-4 h-4" />
                  Active Sessions ({sessions.length})
                </h4>
                <div className="space-y-2">
                  {sessions.slice(0, 3).map((session) => (
                    <div
                      key={session.key}
                      className="p-3 rounded-md bg-card border border-border text-xs"
                    >
                      <div className="flex justify-between items-center mb-1">
                        <span className="font-mono text-primary">{session.key}</span>
                        <Badge variant="outline" className="text-[10px]">
                          {session.provider || "default"}
                        </Badge>
                      </div>
                      {session.totalTokens && session.totalTokens > 0 && (
                        <div className="text-muted-foreground">
                          {session.inputTokens?.toLocaleString() || 0} in / {session.outputTokens?.toLocaleString() || 0} out
                        </div>
                      )}
                      {session.lastActivity && (
                        <div className="text-muted-foreground mt-1">
                          <Calendar className="w-3 h-3 inline mr-1" />
                          {new Date(session.lastActivity).toLocaleString()}
                        </div>
                      )}
                    </div>
                  ))}
                  {sessions.length > 3 && (
                    <div className="text-xs text-muted-foreground text-center">
                      + {sessions.length - 3} more sessions
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Files List */}
            {files.length > 0 && (
              <div>
                <h4 className="text-sm font-bold text-muted-foreground mb-2 flex items-center gap-2">
                  <FileText className="w-4 h-4" />
                  Workspace Files ({files.length})
                </h4>
                <ScrollArea className="max-h-[120px]">
                  <div className="space-y-1">
                    {files.map((file, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between p-2 rounded hover:bg-muted/50 text-xs"
                      >
                        <span className="font-mono">{file.name}</span>
                        {file.size && (
                          <span className="text-muted-foreground">
                            {(file.size / 1024).toFixed(1)} KB
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-4 border-t">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
