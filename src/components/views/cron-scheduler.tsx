"use client";
import { useState, useEffect, useCallback } from "react";
import { Clock, Plus, Play, Pause, RotateCcw, Trash2, Loader2, Calendar, ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface CronJob { id: string; name?: string; schedule: unknown; payload?: unknown; enabled: boolean; agentId?: string; gatewayId?: string; gatewayName?: string; lastRun?: string; nextRun?: string; prompt?: string; }
interface GatewayInfo { id: string; name: string }

const SCHEDULE_PRESETS = [
  { label: "Every hour", cron: "0 * * * *" },
  { label: "Every day at 9:00 AM", cron: "0 9 * * *" },
  { label: "Every 15 minutes", cron: "*/15 * * * *" },
];

const getPayloadText = (p: unknown) => typeof p === "string" ? p : (p && typeof p === "object" ? ((p as { text?: string; message?: string }).text || (p as { text?: string; message?: string }).message || "") : "");
const scheduleText = (s: unknown) => typeof s === "string" ? s : JSON.stringify(s);
const timeAgo = (d?: string) => !d ? "Never" : `${Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 60000))}m ago`;

export function CronScheduler() {
  const [jobs, setJobs] = useState<CronJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [expandedJob, setExpandedJob] = useState<string | null>(null);
  const [newPrompt, setNewPrompt] = useState("");
  const [newSchedule, setNewSchedule] = useState(SCHEDULE_PRESETS[0].cron);
  const [newAgent, setNewAgent] = useState("main");
  const [newGatewayId, setNewGatewayId] = useState("");
  const [gateways, setGateways] = useState<GatewayInfo[]>([]);

  const fetchJobs = useCallback(async () => {
    try {
      const [cronRes, statusRes] = await Promise.all([fetch("/api/openclaw/cron"), fetch("/api/openclaw/status")]);
      const data = await cronRes.json();
      const statusData = await statusRes.json();
      setJobs(data.jobs || []);
      const g = (statusData.gateways || []).map((x: { id: string; name: string }) => ({ id: x.id, name: x.name }));
      setGateways(g);
      if (!newGatewayId && g.length) setNewGatewayId(g[0].id);
    } finally { setLoading(false); }
  }, [newGatewayId]);

  useEffect(() => { fetchJobs(); const i = setInterval(fetchJobs, 10000); return () => clearInterval(i); }, [fetchJobs]);

  const postAction = async (body: Record<string, unknown>) => {
    await fetch("/api/openclaw/cron", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    await fetchJobs();
  };

  return <div className="flex-1 overflow-hidden flex flex-col">
    <div className="p-6 border-b border-border bg-card/30 flex items-center justify-between"><div className="flex items-center gap-2"><Calendar className="w-5 h-5 text-primary"/><h2 className="text-xl font-bold">Scheduled Tasks</h2></div><Button onClick={() => setShowCreate(true)}><Plus className="w-4 h-4 mr-1"/>New Task</Button></div>
    <ScrollArea className="flex-1 p-6">{loading ? <Loader2 className="w-6 h-6 animate-spin text-primary"/> : jobs.map((j) => <div key={j.id} className="border rounded mb-3">
      <div className="p-3 flex items-center justify-between cursor-pointer" onClick={() => setExpandedJob(expandedJob === j.id ? null : j.id)}><div><div className="font-medium">{j.name || getPayloadText(j.payload) || "Unnamed task"}</div><div className="text-xs text-muted-foreground">{scheduleText(j.schedule)} • {j.gatewayName || j.gatewayId}</div></div><div className="flex gap-1"><Button size="icon" variant="ghost" onClick={(e) => {e.stopPropagation(); postAction({ action: "run", gatewayId: j.gatewayId, id: j.id, mode: "force" });}}><Play className="w-4 h-4"/></Button><Button size="icon" variant="ghost" onClick={(e) => {e.stopPropagation(); postAction({ action: "update", gatewayId: j.gatewayId, id: j.id, enabled: !j.enabled });}}>{j.enabled ? <Pause className="w-4 h-4"/> : <RotateCcw className="w-4 h-4"/>}</Button><Button size="icon" variant="ghost" onClick={(e) => {e.stopPropagation(); postAction({ action: "remove", gatewayId: j.gatewayId, id: j.id });}}><Trash2 className="w-4 h-4"/></Button>{expandedJob === j.id ? <ChevronUp className="w-4 h-4"/> : <ChevronDown className="w-4 h-4"/>}</div></div>
      {expandedJob === j.id && <div className="p-3 text-xs border-t"><div>Last Run: {timeAgo(j.lastRun)} • Next: {timeAgo(j.nextRun)} • Agent: {j.agentId || "main"}</div><pre className="mt-2 bg-muted p-2 rounded whitespace-pre-wrap">{getPayloadText(j.payload) || j.prompt || "No payload"}</pre></div>}
    </div>)}</ScrollArea>

    <Dialog open={showCreate} onOpenChange={setShowCreate}><DialogContent><DialogHeader><DialogTitle>Create Scheduled Task</DialogTitle><DialogDescription>Displays name, schedule and payload from API.</DialogDescription></DialogHeader><div className="space-y-3"><Select value={newGatewayId} onValueChange={setNewGatewayId}><SelectTrigger><SelectValue placeholder="Gateway"/></SelectTrigger><SelectContent>{gateways.map((g) => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}</SelectContent></Select><input className="w-full px-3 py-2 border rounded" value={newAgent} onChange={(e) => setNewAgent(e.target.value)} placeholder="Agent ID"/><Select value={newSchedule} onValueChange={setNewSchedule}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent>{SCHEDULE_PRESETS.map((s) => <SelectItem key={s.cron} value={s.cron}>{s.label}</SelectItem>)}</SelectContent></Select><textarea className="w-full px-3 py-2 border rounded min-h-[90px]" value={newPrompt} onChange={(e) => setNewPrompt(e.target.value)} placeholder="Prompt / payload"/></div><DialogFooter><Button variant="outline" onClick={() => setShowCreate(false)}>Cancel</Button><Button onClick={() => postAction({ action: "add", gatewayId: newGatewayId, prompt: newPrompt, schedule: newSchedule, agentId: newAgent, enabled: true })}>Create</Button></DialogFooter></DialogContent></Dialog>
  </div>;
}
