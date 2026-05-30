"use client";

import { useState, useEffect, useCallback } from "react";
import { Cpu, RefreshCw, AlertCircle, Activity, Wifi, WifiOff, FolderOpen } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";

interface LocalTask {
  task_id: string;
  title: string | null;
  status: string | null;
  phase: string | null;
  last_updated: string | null;
  reason: string | null;
  next_action: string | null;
  status_file_path: string;
  raw_preview: string;
}

interface LocalTasksResponse {
  tasks: LocalTask[];
  total: number;
  skipped: string[];
  error?: string;
}

interface GovernorData {
  ok: boolean;
  lastChecked: string | null;
  status: string | null;
  reason: string | null;
  maxContextPercent: string | null;
  directWhatsAppSessionPresent: string | null;
  error?: string;
}

interface ExecutionJob {
  id: string;
  task_id: string | null;
  worker_id: string | null;
  status: string;
  worker_tier: string;
  command: string | null;
  result: string | null;
  error: string | null;
  approval_required: number;
  approval_status: string;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
  updated_at: string;
}

interface JobsResponse {
  jobs: ExecutionJob[];
  summary: Record<string, number>;
  total: number;
}

const STATUS_STYLES: Record<string, string> = {
  queued:    "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
  running:   "bg-blue-500/10 text-blue-400 border-blue-500/20",
  done:      "bg-green-500/10 text-green-400 border-green-500/20",
  failed:    "bg-red-500/10 text-red-400 border-red-500/20",
  cancelled: "bg-slate-500/10 text-slate-400 border-slate-500/20",
  blocked:   "bg-orange-500/10 text-orange-400 border-orange-500/20",
};

const TIER_STYLES: Record<string, string> = {
  local_script: "bg-primary/10 text-primary border-primary/20",
  local_model:  "bg-purple-500/10 text-purple-400 border-purple-500/20",
  premium:      "bg-amber-500/10 text-amber-400 border-amber-500/20",
};

function formatTs(ts: string | null): string {
  if (!ts) return "—";
  try {
    return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  } catch {
    return ts;
  }
}

function shortId(id: string): string {
  return id.length > 12 ? `${id.slice(0, 8)}…` : id;
}

export function ExecutionPanel() {
  const [data, setData] = useState<JobsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastPoll, setLastPoll] = useState<Date | null>(null);
  const [governor, setGovernor] = useState<GovernorData | null>(null);
  const [localTasks, setLocalTasks] = useState<LocalTasksResponse | null>(null);

  const poll = useCallback(async () => {
    try {
      const res = await fetch("/api/execution-jobs");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json: JobsResponse = await res.json();
      setData(json);
      setError(null);
      setLastPoll(new Date());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Fetch failed");
    }
  }, []);

  const pollGovernor = useCallback(async () => {
    try {
      const res = await fetch("/api/session-governor");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json: GovernorData = await res.json();
      setGovernor(json);
    } catch (e) {
      setGovernor({ ok: false, lastChecked: null, status: null, reason: null, maxContextPercent: null, directWhatsAppSessionPresent: null, error: String(e) });
    }
  }, []);

  const pollLocalTasks = useCallback(async () => {
    try {
      const res = await fetch("/api/local-tasks");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json: LocalTasksResponse = await res.json();
      setLocalTasks(json);
    } catch (e) {
      setLocalTasks({ tasks: [], total: 0, skipped: [], error: String(e) });
    }
  }, []);

  useEffect(() => {
    poll();
    pollGovernor();
    pollLocalTasks();
    const interval = setInterval(poll, 5000);
    const govInterval = setInterval(pollGovernor, 15000);
    const tasksInterval = setInterval(pollLocalTasks, 30000);
    return () => { clearInterval(interval); clearInterval(govInterval); clearInterval(tasksInterval); };
  }, [poll, pollGovernor, pollLocalTasks]);

  const jobs = data?.jobs ?? [];
  const summary = data?.summary ?? {};

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden p-6 gap-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Cpu className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-bold tracking-wide">EXECUTION KERNEL</h2>
          <Badge variant="outline" className="text-[10px] font-mono">READ-ONLY</Badge>
        </div>
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          {lastPoll && (
            <span className="font-mono">
              last poll {lastPoll.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
            </span>
          )}
          <RefreshCw className="w-3.5 h-3.5 animate-spin opacity-30" />
        </div>
      </div>

      {/* Session Governor card */}
      <div className="rounded-md border border-border bg-card/60 p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-primary" />
            <span className="text-xs font-bold tracking-widest uppercase text-muted-foreground">Session Governor</span>
          </div>
          {governor?.lastChecked && (
            <span className="text-[10px] font-mono text-muted-foreground/60">{governor.lastChecked}</span>
          )}
        </div>

        {governor === null && (
          <div className="text-xs text-muted-foreground animate-pulse">Loading...</div>
        )}

        {governor !== null && !governor.ok && (
          <div className="flex items-center gap-2 text-red-400 text-xs">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{governor.error ?? "Failed to read status"}</span>
          </div>
        )}

        {governor?.ok && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="space-y-1">
              <div className="text-[9px] font-mono font-bold tracking-widest text-muted-foreground/60 uppercase">Status</div>
              <div className={`flex items-center gap-1.5 text-xs font-semibold ${governor.status === "healthy" ? "text-green-400" : "text-red-400"}`}>
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${governor.status === "healthy" ? "bg-green-400" : "bg-red-400"}`} />
                {governor.status ?? "—"}
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-[9px] font-mono font-bold tracking-widest text-muted-foreground/60 uppercase">Max Context</div>
              <div className="text-xs font-mono font-semibold text-foreground">{governor.maxContextPercent ?? "—"}</div>
            </div>
            <div className="space-y-1">
              <div className="text-[9px] font-mono font-bold tracking-widest text-muted-foreground/60 uppercase">Direct WA Session</div>
              <div className="flex items-center gap-1.5 text-xs font-mono">
                {governor.directWhatsAppSessionPresent === "yes"
                  ? <><Wifi className="w-3 h-3 text-green-400" /><span className="text-green-400">yes</span></>
                  : <><WifiOff className="w-3 h-3 text-muted-foreground" /><span className="text-muted-foreground">{governor.directWhatsAppSessionPresent ?? "—"}</span></>
                }
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-[9px] font-mono font-bold tracking-widest text-muted-foreground/60 uppercase">Reason</div>
              <div className="text-xs text-muted-foreground truncate" title={governor.reason ?? ""}>{governor.reason ?? "—"}</div>
            </div>
          </div>
        )}
      </div>

      {/* Local Tasks card */}
      <div className="rounded-md border border-border bg-card/60 p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-primary" />
            <span className="text-xs font-bold tracking-widest uppercase text-muted-foreground">Local Tasks</span>
            {localTasks !== null && localTasks.total > 0 && (
              <span className="px-1.5 py-0.5 rounded border text-[10px] font-mono bg-primary/10 text-primary border-primary/20">
                {localTasks.total}
              </span>
            )}
          </div>
          <span className="text-[10px] font-mono text-muted-foreground/40">30s poll · read-only</span>
        </div>

        {localTasks === null && (
          <div className="text-xs text-muted-foreground animate-pulse">Loading...</div>
        )}

        {localTasks?.error && (
          <div className="flex items-center gap-2 text-red-400 text-xs">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{localTasks.error}</span>
          </div>
        )}

        {localTasks !== null && !localTasks.error && localTasks.tasks.length === 0 && (
          <div className="flex flex-col items-center justify-center gap-2 py-4 text-muted-foreground/50">
            <FolderOpen className="w-6 h-6 opacity-30" />
            <span className="text-xs">No task status files found.</span>
          </div>
        )}

        {localTasks !== null && localTasks.tasks.length > 0 && (
          <div className="flex flex-col gap-2">
            {localTasks.tasks.map((task) => (
              <div
                key={task.task_id}
                className="rounded border border-border/60 bg-muted/20 px-3 py-2.5 flex flex-col gap-1.5"
              >
                {/* Row 1: task_id + status badge + last_updated */}
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-[11px] font-semibold text-foreground">{task.task_id}</span>
                  {task.status && (
                    <span className={`px-1.5 py-0.5 rounded border text-[10px] font-mono ${
                      task.status === "healthy" || task.status === "done" || task.status === "complete"
                        ? "bg-green-500/10 text-green-400 border-green-500/20"
                        : task.status === "proposal_ready" || task.status === "ready"
                        ? "bg-blue-500/10 text-blue-400 border-blue-500/20"
                        : task.status === "in_progress" || task.status === "running"
                        ? "bg-primary/10 text-primary border-primary/20"
                        : task.status === "blocked" || task.status === "failed"
                        ? "bg-red-500/10 text-red-400 border-red-500/20"
                        : task.status === "pending" || task.status === "waiting"
                        ? "bg-yellow-500/10 text-yellow-400 border-yellow-500/20"
                        : "bg-muted text-muted-foreground border-border"
                    }`}>
                      {task.status}
                    </span>
                  )}
                  {task.last_updated && (
                    <span className="text-[10px] font-mono text-muted-foreground/60 ml-auto">{task.last_updated}</span>
                  )}
                </div>

                {/* Row 2: title (if different from task_id) */}
                {task.title && task.title.toLowerCase() !== task.task_id.toLowerCase() && (
                  <div className="text-[11px] text-muted-foreground leading-snug">{task.title}</div>
                )}

                {/* Row 3: phase */}
                {task.phase && (
                  <div className="text-[10px] font-mono text-muted-foreground/70">
                    <span className="text-muted-foreground/40 uppercase tracking-wider mr-1">Phase:</span>
                    {task.phase}
                  </div>
                )}

                {/* Row 4: next action */}
                {task.next_action && (
                  <div className="text-[10px] text-muted-foreground/80 leading-snug">
                    <span className="text-muted-foreground/40 uppercase tracking-wider font-mono mr-1">Next:</span>
                    {task.next_action.length > 120 ? task.next_action.slice(0, 120) + "…" : task.next_action}
                  </div>
                )}

                {/* Row 5: reason/blocker */}
                {task.reason && task.reason !== task.next_action && (
                  <div className="text-[10px] text-muted-foreground/70 leading-snug">
                    <span className="text-muted-foreground/40 uppercase tracking-wider font-mono mr-1">Reason:</span>
                    {task.reason.length > 120 ? task.reason.slice(0, 120) + "…" : task.reason}
                  </div>
                )}
              </div>
            ))}

            {localTasks.skipped.length > 0 && (
              <div className="text-[10px] font-mono text-muted-foreground/30 pt-1">
                Skipped (no status.md): {localTasks.skipped.join(", ")}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Summary chips */}
      {Object.keys(summary).length > 0 && (
        <div className="flex flex-wrap gap-2">
          {Object.entries(summary).map(([status, count]) => (
            <span
              key={status}
              className={`px-2 py-0.5 rounded-full text-xs font-mono border ${STATUS_STYLES[status] ?? "bg-muted text-muted-foreground border-border"}`}
            >
              {status}: {count}
            </span>
          ))}
        </div>
      )}

      {/* Error state */}
      {error && (
        <div className="flex items-center gap-2 text-red-400 text-sm bg-red-500/10 border border-red-500/20 rounded-md px-3 py-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Empty state */}
      {!error && jobs.length === 0 && (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-muted-foreground">
          <Cpu className="w-10 h-10 opacity-20" />
          <p className="text-sm">No execution jobs yet.</p>
          <p className="text-xs opacity-60">Jobs will appear here once the Worker Runner is active.</p>
        </div>
      )}

      {/* Jobs table */}
      {jobs.length > 0 && (
        <ScrollArea className="flex-1 rounded-md border border-border">
          <table className="w-full text-xs font-mono">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-muted-foreground">
                <th className="text-left px-3 py-2 font-semibold">ID</th>
                <th className="text-left px-3 py-2 font-semibold">TIER</th>
                <th className="text-left px-3 py-2 font-semibold">STATUS</th>
                <th className="text-left px-3 py-2 font-semibold">WORKER</th>
                <th className="text-left px-3 py-2 font-semibold">CREATED</th>
                <th className="text-left px-3 py-2 font-semibold">STARTED</th>
                <th className="text-left px-3 py-2 font-semibold">FINISHED</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((job, i) => (
                <tr
                  key={job.id}
                  className={`border-b border-border/50 hover:bg-muted/20 transition-colors ${i % 2 === 0 ? "" : "bg-muted/10"}`}
                >
                  <td className="px-3 py-2 text-muted-foreground" title={job.id}>{shortId(job.id)}</td>
                  <td className="px-3 py-2">
                    <span className={`px-1.5 py-0.5 rounded border text-[10px] ${TIER_STYLES[job.worker_tier] ?? "bg-muted text-muted-foreground border-border"}`}>
                      {job.worker_tier}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <span className={`px-1.5 py-0.5 rounded border text-[10px] ${STATUS_STYLES[job.status] ?? "bg-muted text-muted-foreground border-border"}`}>
                      {job.status}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">{job.worker_id ?? "—"}</td>
                  <td className="px-3 py-2 text-muted-foreground">{formatTs(job.created_at)}</td>
                  <td className="px-3 py-2 text-muted-foreground">{formatTs(job.started_at)}</td>
                  <td className="px-3 py-2 text-muted-foreground">{formatTs(job.finished_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      )}
    </div>
  );
}
