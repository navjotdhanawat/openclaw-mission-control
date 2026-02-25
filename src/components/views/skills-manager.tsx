"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Wrench,
  Loader2,
  RefreshCcw,
  CheckCircle2,
  XCircle,
  Package,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";

interface Skill {
  name: string;
  enabled: boolean;
  version?: string;
  path?: string;
  status?: string;
}

interface GatewaySkills {
  gatewayId: string;
  gatewayName: string;
  skills: Skill[];
}

export function SkillsManager() {
  const [skillsData, setSkillsData] = useState<GatewaySkills[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedGateway, setExpandedGateway] = useState<string | null>(null);

  const fetchSkills = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/openclaw/skills");
      const data = await res.json();
      setSkillsData(data.skillsByGateway || []);
      // Auto-expand first gateway
      if (!expandedGateway && data.skillsByGateway?.length > 0) {
        setExpandedGateway(data.skillsByGateway[0].gatewayId);
      }
    } catch (err) {
      console.error("Failed to fetch skills:", err);
    } finally {
      setLoading(false);
    }
  }, [expandedGateway]);

  useEffect(() => {
    fetchSkills();
  }, [fetchSkills]);

  const totalSkills = skillsData.reduce((sum, gw) => sum + gw.skills.length, 0);
  const totalEnabled = skillsData.reduce(
    (sum, gw) => sum + gw.skills.filter((s) => s.enabled).length,
    0
  );

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="border-b border-border bg-card/50 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Wrench className="w-6 h-6 text-primary" />
            <div>
              <h2 className="text-xl font-bold">Skills Management</h2>
              <p className="text-sm text-muted-foreground">
                Manage installed skills across all gateways
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-3 text-sm">
              <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20">
                {totalEnabled} Enabled
              </Badge>
              <Badge variant="outline">
                {totalSkills} Total
              </Badge>
            </div>
            <Button
              onClick={fetchSkills}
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
      </div>

      {/* Content */}
      <ScrollArea className="flex-1">
        <div className="p-6">
          {loading && (
            <div className="flex items-center justify-center py-12 text-muted-foreground">
              <Loader2 className="w-8 h-8 animate-spin mr-3" />
              Loading skills...
            </div>
          )}

          {!loading && skillsData.length === 0 && (
            <div className="text-center py-12 text-muted-foreground">
              <Wrench className="w-16 h-16 mx-auto mb-4 opacity-30" />
              <p className="text-lg font-medium mb-2">No skills found</p>
              <p className="text-sm">No gateways with skills available</p>
            </div>
          )}

          {!loading && skillsData.length > 0 && (
            <div className="space-y-4">
              {skillsData.map((gateway) => (
                <div
                  key={gateway.gatewayId}
                  className="border border-border rounded-lg bg-card/30 overflow-hidden"
                >
                  {/* Gateway Header */}
                  <button
                    onClick={() =>
                      setExpandedGateway(
                        expandedGateway === gateway.gatewayId
                          ? null
                          : gateway.gatewayId
                      )
                    }
                    className="w-full px-6 py-4 flex items-center justify-between hover:bg-muted/50 transition-colors"
                  >
                    <div className="flex items-center gap-4">
                      <Package className="w-5 h-5 text-primary" />
                      <div className="text-left">
                        <div className="font-bold text-lg">{gateway.gatewayName}</div>
                        <div className="text-sm text-muted-foreground">
                          {gateway.skills.length} skill{gateway.skills.length !== 1 ? "s" : ""} •{" "}
                          {gateway.skills.filter((s) => s.enabled).length} enabled
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge
                        variant="outline"
                        className={
                          gateway.gatewayName === "C3PO"
                            ? "bg-green-500/10 text-green-500 border-green-500/20"
                            : "bg-blue-500/10 text-blue-500 border-blue-500/20"
                        }
                      >
                        {gateway.gatewayId}
                      </Badge>
                      {expandedGateway === gateway.gatewayId ? (
                        <ChevronUp className="w-5 h-5" />
                      ) : (
                        <ChevronDown className="w-5 h-5" />
                      )}
                    </div>
                  </button>

                  {/* Skills List */}
                  {expandedGateway === gateway.gatewayId && (
                    <div className="border-t border-border">
                      {gateway.skills.length === 0 ? (
                        <div className="px-6 py-8 text-center text-muted-foreground">
                          <Wrench className="w-12 h-12 mx-auto mb-3 opacity-30" />
                          <p>No skills installed on this gateway</p>
                        </div>
                      ) : (
                        <div className="divide-y divide-border">
                          {gateway.skills.map((skill, idx) => (
                            <div
                              key={`${skill.name}-${idx}`}
                              className="px-6 py-4 hover:bg-muted/30 transition-colors"
                            >
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-4">
                                  {skill.enabled ? (
                                    <CheckCircle2 className="w-5 h-5 text-green-500" />
                                  ) : (
                                    <XCircle className="w-5 h-5 text-muted-foreground/50" />
                                  )}
                                  <div>
                                    <div className="font-medium font-mono text-sm">
                                      {skill.name}
                                    </div>
                                    {skill.path && (
                                      <div className="text-xs text-muted-foreground mt-1 font-mono">
                                        {skill.path}
                                      </div>
                                    )}
                                  </div>
                                </div>
                                <div className="flex items-center gap-3">
                                  {skill.version && (
                                    <Badge
                                      variant="outline"
                                      className="bg-muted/50 text-muted-foreground border-muted"
                                    >
                                      v{skill.version}
                                    </Badge>
                                  )}
                                  <Badge
                                    variant="outline"
                                    className={
                                      skill.enabled
                                        ? "bg-green-500/10 text-green-500 border-green-500/20"
                                        : "bg-muted/50 text-muted-foreground border-muted"
                                    }
                                  >
                                    {skill.enabled ? "Enabled" : "Disabled"}
                                  </Badge>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
