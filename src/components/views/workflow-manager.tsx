"use client";

import { useState, useEffect, useCallback } from "react";
import {
  GitBranch,
  Loader2,
  RefreshCcw,
  Play,
  Bug,
  Code,
  Shield,
  Bot,
  Activity,
  ChevronDown,
  ChevronUp,
  Send,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface Agent {
  id: string;
  name?: string;
  model?: string;
  status?: string;
  gatewayId: string;
  gatewayName: string;
}

interface Session {
  key: string;
  agentId?: string;
  lastActivity?: string;
  totalTokens?: number;
  gatewayId: string;
  gatewayName: string;
}

interface WorkflowGroup {
  type: "bug-fix" | "feature-dev" | "security-audit";
  label: string;
  icon: React.ElementType;
  color: string;
  agents: Agent[];
  sessions: Session[];
}

export function WorkflowManager() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedWorkflow, setExpandedWorkflow] = useState<string | null>(null);
  const [showStartDialog, setShowStartDialog] = useState<WorkflowGroup | null>(null);
  const [selectedGateway, setSelectedGateway] = useState<string>("");
  const [taskDescription, setTaskDescription] = useState("");
  const [starting, setStarting] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [agentsRes, sessionsRes] = await Promise.all([
        fetch("/api/agents"),
        fetch("/api/openclaw/sessions"),
      ]);
      const agentsData = await agentsRes.json();
      const sessionsData = await sessionsRes.json();
      setAgents(agentsData.agents || []);
      setSessions(sessionsData.sessions || []);
    } catch (err) {
      console.error("Failed to fetch workflow data:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Group agents by workflow type
  const workflows: WorkflowGroup[] = [
    {
      type: "bug-fix",
      label: "Bug Fix Workflow",
      icon: Bug,
      color: "red",
      agents: agents.filter((a) => a.id.includes("bug-fix") || a.name?.includes("bug-fix")),
      sessions: sessions.filter((s) =>
        agents.some(
          (a) =>
            (a.id.includes("bug-fix") || a.name?.includes("bug-fix")) &&
            s.agentId === a.id
        )
      ),
    },
    {
      type: "feature-dev",
      label: "Feature Development Workflow",
      icon: Code,
      color: "blue",
      agents: agents.filter((a) => a.id.includes("feature-dev") || a.name?.includes("feature-dev")),
      sessions: sessions.filter((s) =>
        agents.some(
          (a) =>
            (a.id.includes("feature-dev") || a.name?.includes("feature-dev")) &&
            s.agentId === a.id
        )
      ),
    },
    {
      type: "security-audit",
      label: "Security Audit Workflow",
      icon: Shield,
      color: "purple",
      agents: agents.filter((a) => a.id.includes("security-audit") || a.name?.includes("security")),
      sessions: sessions.filter((s) =>
        agents.some(
          (a) =>
            (a.id.includes("security-audit") || a.name?.includes("security")) &&
            s.agentId === a.id
        )
      ),
    },
  ];

  const availableGateways = Array.from(
    new Set(agents.map((a) => JSON.stringify({ id: a.gatewayId, name: a.gatewayName })))
  ).map((str) => JSON.parse(str) as { id: string; name: string });

  const startWorkflow = async () => {
    if (!showStartDialog || !selectedGateway || !taskDescription.trim()) return;

    setStarting(true);
    try {
      // Find the triager/planner agent for this workflow
      const triarerAgent = showStartDialog.agents.find(
        (a) =>
          a.id.includes("triager") ||
          a.id.includes("planner") ||
          a.name?.includes("triager") ||
          a.name?.includes("planner")
      );

      if (!triarerAgent) {
        alert("No triager/planner agent found for this workflow");
        return;
      }

      // Send task to the triager agent
      await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gatewayId: selectedGateway,
          agentId: triarerAgent.id,
          message: taskDescription,
        }),
      });

      setShowStartDialog(null);
      setTaskDescription("");
      setSelectedGateway("");
      fetchData();
    } catch (err) {
      console.error("Failed to start workflow:", err);
      alert("Failed to start workflow");
    } finally {
      setStarting(false);
    }
  };

  const getColorClasses = (color: string) => {
    switch (color) {
      case "red":
        return "bg-red-500/10 text-red-500 border-red-500/20";
      case "blue":
        return "bg-blue-500/10 text-blue-500 border-blue-500/20";
      case "purple":
        return "bg-purple-500/10 text-purple-500 border-purple-500/20";
      default:
        return "bg-primary/10 text-primary border-primary/20";
    }
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="border-b border-border bg-card/50 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <GitBranch className="w-6 h-6 text-primary" />
            <div>
              <h2 className="text-xl font-bold">Antfarm Workflows</h2>
              <p className="text-sm text-muted-foreground">
                Manage and execute multi-agent workflow automation
              </p>
            </div>
          </div>
          <Button
            onClick={fetchData}
            disabled={loading}
            variant="outline"
            size="sm"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCcw className="w-4 h-4" />
            )}
            <span className="ml-2">Refresh</span>
          </Button>
        </div>
      </div>

      {/* Content */}
      <ScrollArea className="flex-1">
        <div className="p-6">
          {loading && (
            <div className="flex items-center justify-center py-12 text-muted-foreground">
              <Loader2 className="w-8 h-8 animate-spin mr-3" />
              Loading workflows...
            </div>
          )}

          {!loading && workflows.every((w) => w.agents.length === 0) && (
            <div className="text-center py-12 text-muted-foreground">
              <GitBranch className="w-16 h-16 mx-auto mb-4 opacity-30" />
              <p className="text-lg font-medium mb-2">No workflow agents found</p>
              <p className="text-sm">
                Install Antfarm workflows to see them here
              </p>
            </div>
          )}

          {!loading && (
            <div className="space-y-4">
              {workflows.map((workflow) => {
                if (workflow.agents.length === 0) return null;

                const Icon = workflow.icon;
                return (
                  <div
                    key={workflow.type}
                    className="border border-border rounded-lg bg-card/30 overflow-hidden"
                  >
                    {/* Workflow Header */}
                    <button
                      onClick={() =>
                        setExpandedWorkflow(
                          expandedWorkflow === workflow.type ? null : workflow.type
                        )
                      }
                      className="w-full px-6 py-4 flex items-center justify-between hover:bg-muted/50 transition-colors"
                    >
                      <div className="flex items-center gap-4">
                        <Icon className={`w-5 h-5 text-${workflow.color}-500`} />
                        <div className="text-left">
                          <div className="font-bold text-lg">{workflow.label}</div>
                          <div className="text-sm text-muted-foreground">
                            {workflow.agents.length} agent{workflow.agents.length !== 1 ? "s" : ""} •{" "}
                            {workflow.sessions.length} active session{workflow.sessions.length !== 1 ? "s" : ""}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <Button
                          onClick={(e) => {
                            e.stopPropagation();
                            setShowStartDialog(workflow);
                            if (availableGateways.length === 1) {
                              setSelectedGateway(availableGateways[0].id);
                            }
                          }}
                          size="sm"
                          className={getColorClasses(workflow.color)}
                        >
                          <Play className="w-4 h-4 mr-2" />
                          Start Workflow
                        </Button>
                        {expandedWorkflow === workflow.type ? (
                          <ChevronUp className="w-5 h-5" />
                        ) : (
                          <ChevronDown className="w-5 h-5" />
                        )}
                      </div>
                    </button>

                    {/* Workflow Details */}
                    {expandedWorkflow === workflow.type && (
                      <div className="border-t border-border p-6 space-y-6">
                        {/* Agents */}
                        <div>
                          <h3 className="text-sm font-bold mb-3 flex items-center gap-2">
                            <Bot className="w-4 h-4" />
                            Workflow Agents
                          </h3>
                          <div className="grid gap-2">
                            {workflow.agents.map((agent) => (
                              <div
                                key={agent.id}
                                className="flex items-center justify-between p-3 rounded border border-border bg-muted/20"
                              >
                                <div className="flex items-center gap-3">
                                  <Bot className="w-4 h-4 text-primary" />
                                  <div>
                                    <div className="font-medium font-mono text-sm">
                                      {agent.name || agent.id}
                                    </div>
                                    {agent.model && (
                                      <div className="text-xs text-muted-foreground">
                                        {agent.model}
                                      </div>
                                    )}
                                  </div>
                                </div>
                                <Badge
                                  variant="outline"
                                  className={
                                    agent.gatewayName === "C3PO"
                                      ? "bg-green-500/10 text-green-500 border-green-500/20"
                                      : "bg-blue-500/10 text-blue-500 border-blue-500/20"
                                  }
                                >
                                  {agent.gatewayName}
                                </Badge>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Recent Sessions */}
                        {workflow.sessions.length > 0 && (
                          <div>
                            <h3 className="text-sm font-bold mb-3 flex items-center gap-2">
                              <Activity className="w-4 h-4" />
                              Recent Activity
                            </h3>
                            <div className="grid gap-2">
                              {workflow.sessions.slice(0, 5).map((session) => {
                                const agent = agents.find((a) => a.id === session.agentId);
                                return (
                                  <div
                                    key={session.key}
                                    className="flex items-center justify-between p-3 rounded border border-border bg-muted/20"
                                  >
                                    <div className="flex items-center gap-3">
                                      <Activity className="w-4 h-4 text-primary" />
                                      <div>
                                        <div className="font-mono text-xs text-muted-foreground">
                                          {session.key}
                                        </div>
                                        <div className="text-xs text-muted-foreground">
                                          {agent?.name || session.agentId}
                                        </div>
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      {session.totalTokens && (
                                        <Badge variant="outline" className="text-xs">
                                          {(session.totalTokens / 1000).toFixed(1)}K tokens
                                        </Badge>
                                      )}
                                      {session.lastActivity && (
                                        <div className="text-xs text-muted-foreground">
                                          {new Date(session.lastActivity).toLocaleString()}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </ScrollArea>

      {/* Start Workflow Dialog */}
      {showStartDialog && (
        <Dialog open={!!showStartDialog} onOpenChange={() => setShowStartDialog(null)}>
          <DialogContent className="sm:max-w-[600px]">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Play className="w-5 h-5 text-primary" />
                Start {showStartDialog.label}
              </DialogTitle>
              <DialogDescription>
                Describe the task you want the workflow to handle. The triager agent will
                coordinate the work across the workflow agents.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              {availableGateways.length > 1 && (
                <div>
                  <label className="text-sm font-medium mb-2 block">Select Gateway</label>
                  <Select value={selectedGateway} onValueChange={setSelectedGateway}>
                    <SelectTrigger>
                      <SelectValue placeholder="Choose a gateway..." />
                    </SelectTrigger>
                    <SelectContent>
                      {availableGateways.map((gw) => (
                        <SelectItem key={gw.id} value={gw.id}>
                          {gw.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div>
                <label className="text-sm font-medium mb-2 block">Task Description</label>
                <Textarea
                  value={taskDescription}
                  onChange={(e) => setTaskDescription(e.target.value)}
                  placeholder="Describe what you want the workflow to do..."
                  rows={6}
                  className="font-mono text-sm"
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setShowStartDialog(null)}
                disabled={starting}
              >
                Cancel
              </Button>
              <Button
                onClick={startWorkflow}
                disabled={!selectedGateway || !taskDescription.trim() || starting}
              >
                {starting ? (
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                ) : (
                  <Send className="w-4 h-4 mr-2" />
                )}
                Start Workflow
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
