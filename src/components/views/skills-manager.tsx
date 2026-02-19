"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Wrench,
  RefreshCw,
  Loader2,
  CheckCircle2,
  XCircle,
  Settings,
  Power,
  PowerOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface SkillEntry {
  key: string;
  name?: string;
  description?: string;
  enabled: boolean;
  installed: boolean;
  hasApiKey?: boolean;
  version?: string;
  bin?: string;
  configurable?: boolean;
}

interface SkillsReport {
  entries?: SkillEntry[];
  skills?: SkillEntry[];
  [key: string]: unknown;
}

function parseSkills(data: unknown): SkillEntry[] {
  if (!data || typeof data !== "object") return [];
  const report = data as SkillsReport;
  
  // Handle array format
  if (Array.isArray(report.entries)) return report.entries;
  if (Array.isArray(report.skills)) return report.skills;
  if (Array.isArray(report)) return report;
  
  // Handle object map format
  if (report.entries && typeof report.entries === "object" && !Array.isArray(report.entries)) {
    return Object.entries(report.entries as Record<string, unknown>).map(([key, val]) => {
      const v = val as Record<string, unknown>;
      return {
        key,
        name: (v.name as string) || key,
        description: v.description as string,
        enabled: v.enabled !== false,
        installed: v.installed !== false,
        hasApiKey: !!v.apiKey,
        version: v.version as string,
        bin: v.bin as string,
      };
    });
  }
  
  return [];
}

export function SkillsManager() {
  const [skills, setSkills] = useState<SkillEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [toggleLoading, setToggleLoading] = useState<string | null>(null);
  const [configDialog, setConfigDialog] = useState<SkillEntry | null>(null);
  const [configApiKey, setConfigApiKey] = useState("");
  const [configSaving, setConfigSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ key: string; message: string; type: "success" | "error" } | null>(null);

  const fetchSkills = useCallback(async () => {
    try {
      const res = await fetch("/api/openclaw/skills");
      const data = await res.json();
      setSkills(parseSkills(data.skills));
    } catch {
      setSkills([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSkills();
  }, [fetchSkills]);

  const showFeedback = (key: string, message: string, type: "success" | "error") => {
    setFeedback({ key, message, type });
    setTimeout(() => setFeedback(null), 3000);
  };

  const toggleSkill = async (skill: SkillEntry) => {
    setToggleLoading(skill.key);
    try {
      const res = await fetch("/api/openclaw/skills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ skillKey: skill.key, enabled: !skill.enabled }),
      });
      if (!res.ok) throw new Error("Failed to update skill");
      showFeedback(skill.key, skill.enabled ? "Disabled" : "Enabled", "success");
      await fetchSkills();
    } catch {
      showFeedback(skill.key, "Failed to update", "error");
    } finally {
      setToggleLoading(null);
    }
  };

  const saveConfig = async () => {
    if (!configDialog) return;
    setConfigSaving(true);
    try {
      const res = await fetch("/api/openclaw/skills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          skillKey: configDialog.key,
          apiKey: configApiKey || undefined,
        }),
      });
      if (!res.ok) throw new Error("Failed to save config");
      showFeedback(configDialog.key, "Configuration saved", "success");
      setConfigDialog(null);
      await fetchSkills();
    } catch {
      showFeedback(configDialog.key, "Failed to save", "error");
    } finally {
      setConfigSaving(false);
    }
  };

  const enabledCount = skills.filter((s) => s.enabled).length;

  return (
    <div className="flex-1 overflow-hidden flex flex-col">
      {/* Header */}
      <div className="p-6 border-b border-border bg-card/30">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded bg-primary/10 flex items-center justify-center">
              <Wrench className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h2 className="text-xl font-bold">Skills Manager</h2>
              <p className="text-sm text-muted-foreground">
                Enable, disable, and configure agent skills
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Badge variant="secondary" className="font-mono">
              {enabledCount}/{skills.length} enabled
            </Badge>
            <Button variant="outline" size="sm" onClick={fetchSkills} className="gap-1.5">
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>
        </div>
      </div>

      <ScrollArea className="flex-1 p-6">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
          </div>
        ) : skills.length === 0 ? (
          <div className="text-center py-16">
            <Wrench className="w-14 h-14 mx-auto mb-3 text-muted-foreground opacity-30" />
            <p className="text-lg font-medium mb-1">No Skills Found</p>
            <p className="text-sm text-muted-foreground">
              Install skills to extend your agent&apos;s capabilities
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {skills.map((skill) => {
              const isToggling = toggleLoading === skill.key;
              const fb = feedback?.key === skill.key ? feedback : null;
              return (
                <div
                  key={skill.key}
                  className={`glass-panel rounded-lg p-4 transition-all ${
                    skill.enabled
                      ? "border-l-4 border-l-green-500/50"
                      : "border-l-4 border-l-muted/50 opacity-70"
                  }`}
                >
                  <div className="flex items-center gap-4">
                    {/* Status */}
                    <div
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                        skill.enabled ? "bg-green-500" : "bg-muted-foreground"
                      }`}
                    />

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-sm">
                          {skill.name || skill.key}
                        </span>
                        {skill.installed ? (
                          <Badge variant="outline" className="text-[10px] text-green-400 bg-green-400/10 border-green-400/20">
                            Installed
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[10px] text-muted-foreground">
                            Not installed
                          </Badge>
                        )}
                        {skill.version && (
                          <span className="text-xs text-muted-foreground font-mono">
                            v{skill.version}
                          </span>
                        )}
                      </div>
                      {skill.description && (
                        <p className="text-xs text-muted-foreground mt-1 truncate">
                          {skill.description}
                        </p>
                      )}
                      {fb && (
                        <div className={`flex items-center gap-1 mt-1 text-xs ${
                          fb.type === "success" ? "text-green-400" : "text-red-400"
                        }`}>
                          {fb.type === "success" ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <XCircle className="w-3 h-3" />
                          )}
                          {fb.message}
                        </div>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => toggleSkill(skill)}
                        disabled={isToggling}
                        className={`gap-1 text-xs h-8 ${
                          skill.enabled
                            ? "text-yellow-500 hover:text-yellow-400"
                            : "text-green-500 hover:text-green-400"
                        }`}
                        title={skill.enabled ? "Disable" : "Enable"}
                      >
                        {isToggling ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : skill.enabled ? (
                          <PowerOff className="w-3.5 h-3.5" />
                        ) : (
                          <Power className="w-3.5 h-3.5" />
                        )}
                        {skill.enabled ? "Disable" : "Enable"}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setConfigApiKey("");
                          setConfigDialog(skill);
                        }}
                        className="gap-1 text-xs h-8"
                        title="Configure"
                      >
                        <Settings className="w-3.5 h-3.5" />
                        Configure
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </ScrollArea>

      {/* Config dialog */}
      <Dialog open={!!configDialog} onOpenChange={() => setConfigDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Configure {configDialog?.name || configDialog?.key}</DialogTitle>
            <DialogDescription>
              Update settings for this skill. Leave API key empty to keep the current value.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="block text-sm font-medium mb-1.5">API Key</label>
              <input
                type="password"
                value={configApiKey}
                onChange={(e) => setConfigApiKey(e.target.value)}
                placeholder="Enter API key (leave empty to keep current)"
                className="w-full px-3 py-2 bg-background border border-border rounded text-sm font-mono focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfigDialog(null)}>
              Cancel
            </Button>
            <Button onClick={saveConfig} disabled={configSaving} className="gap-1.5">
              {configSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
