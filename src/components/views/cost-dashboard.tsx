"use client";

import { useState, useEffect, useCallback } from "react";
import {
  DollarSign,
  RefreshCw,
  Loader2,
  AlertTriangle,
  Server,
  Activity,
  CheckCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";

interface UsageWindow {
  label: string;
  usedPercent: number;
  resetAt: number;
}

interface Provider {
  provider: string;
  displayName: string;
  windows?: UsageWindow[];
  error?: string;
}

interface GatewayUsage {
  gatewayId: string;
  gatewayName: string;
  usage: {
    providers?: Provider[];
  };
}

interface SessionData {
  key: string;
  agentId?: string;
  model?: string;
  provider?: string;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  lastActivity?: string;
}

interface UsageResponse {
  gateways: GatewayUsage[];
  error?: string;
}

interface TokenStats {
  provider: string;
  totalTokens: number;
  inputTokens: number;
  outputTokens: number;
  sessionCount: number;
  models: Map<string, number>;
}

function getUsageColor(usedPercent: number): string {
  if (usedPercent >= 80) return "bg-red-500";
  if (usedPercent >= 50) return "bg-yellow-500";
  return "bg-green-500";
}

function getUsageTextColor(usedPercent: number): string {
  if (usedPercent >= 80) return "text-red-400";
  if (usedPercent >= 50) return "text-yellow-400";
  return "text-green-400";
}

function formatTimeUntilReset(resetAt: number): string {
  const now = Date.now();
  const diffMs = resetAt - now;
  
  if (diffMs <= 0) return "Resetting...";
  
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
  
  if (hours > 24) {
    const days = Math.floor(hours / 24);
    return `${days}d ${hours % 24}h`;
  }
  
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  
  return `${minutes}m`;
}

function GatewayBadge({ name, id }: { name: string; id: string }) {
  const color = id === "c3po" ? "bg-green-600" : "bg-blue-600";
  return (
    <Badge className={`${color} text-white text-xs px-2 py-1 flex items-center gap-1.5`}>
      <Server className="w-3 h-3" />
      {name}
    </Badge>
  );
}

function ProviderCard({ provider }: { provider: Provider }) {
  const hasWindows = provider.windows && provider.windows.length > 0;
  const hasError = !!provider.error;

  return (
    <div className="glass-panel rounded-lg p-5 border border-border hover:border-primary/30 transition-all">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h4 className="font-semibold text-base">{provider.displayName}</h4>
          <p className="text-xs text-muted-foreground font-mono">{provider.provider}</p>
        </div>
        {!hasError && hasWindows && (
          <Activity className="w-5 h-5 text-primary" />
        )}
        {hasError && (
          <AlertTriangle className="w-5 h-5 text-amber-500" />
        )}
      </div>

      {hasError ? (
        provider.error?.includes("403") ? (
          <div className="text-xs text-muted-foreground">Auth unavailable (403). Hidden to reduce noise.</div>
        ) : (
          <div className="p-3 rounded-md bg-amber-500/10 border border-amber-500/30 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-500 mt-0.5 flex-shrink-0" />
            <div className="flex-1">
              <div className="text-xs font-semibold text-amber-500 mb-1">Authentication Error</div>
              <div className="text-xs text-muted-foreground leading-relaxed">{provider.error}</div>
            </div>
          </div>
        )
      ) : hasWindows ? (
        <div className="space-y-4">
          {provider.windows!.map((window, idx) => (
            <div key={idx} className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium font-mono">{window.label}</span>
                <div className="flex items-center gap-2">
                  <span className={`font-bold ${getUsageTextColor(window.usedPercent)}`}>
                    {window.usedPercent}% used
                  </span>
                  <span className="text-muted-foreground">
                    Resets in {formatTimeUntilReset(window.resetAt)}
                  </span>
                </div>
              </div>
              <div className="h-3 bg-muted rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-700 ${getUsageColor(window.usedPercent)}`}
                  style={{ width: `${Math.min(window.usedPercent, 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-xs text-muted-foreground text-center py-4">
          No usage windows available
        </div>
      )}
    </div>
  );
}

function SummaryCard({
  label,
  value,
  icon: Icon,
  color,
}: {
  label: string;
  value: string | number;
  icon: React.ComponentType<{ className?: string }>;
  color?: string;
}) {
  return (
    <div className="glass-panel rounded-lg p-4 flex items-center gap-3">
      <div className={`w-10 h-10 rounded flex items-center justify-center ${color || "bg-primary/10"}`}>
        <Icon className={`w-5 h-5 ${color ? "text-white" : "text-primary"}`} />
      </div>
      <div>
        <div className="text-xs text-muted-foreground uppercase tracking-wide">{label}</div>
        <div className="text-2xl font-bold font-mono">{value}</div>
      </div>
    </div>
  );
}

export function CostDashboard() {
  const [data, setData] = useState<UsageResponse | null>(null);
  const [sessions, setSessions] = useState<SessionData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchUsage = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [usageRes, sessionsRes] = await Promise.all([
        fetch("/api/openclaw/usage"),
        fetch("/api/openclaw/sessions"),
      ]);
      const json = await usageRes.json();
      const sessionsJson = await sessionsRes.json();

      if (json.error) {
        setError(json.error);
      }
      setData(json);
      setSessions(sessionsJson.sessions || []);
    } catch (err) {
      setError(String(err));
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsage();
    // Refresh every 30 seconds
    const interval = setInterval(fetchUsage, 30000);
    return () => clearInterval(interval);
  }, [fetchUsage]);

  // Calculate summary statistics
  const allProviders: Provider[] = [];
  const gateways = data?.gateways || [];
  
  gateways.forEach((gw) => {
    if (gw.usage?.providers) {
      allProviders.push(...gw.usage.providers);
    }
  });

  const totalProviders = allProviders.length;
  const providersWithErrors = allProviders.filter((p) => p.error && !p.error.includes("403")).length;
  const localInput = sessions.reduce((sum, s) => sum + (s.inputTokens || 0), 0);
  const localOutput = sessions.reduce((sum, s) => sum + (s.outputTokens || 0), 0);
  const localTotal = sessions.reduce((sum, s) => sum + (s.totalTokens || 0), 0);

  const providersApproachingLimit = allProviders.filter((p) => {
    if (p.error || !p.windows) return false;
    return p.windows.some((w) => w.usedPercent >= 80);
  }).length;

  return (
    <div className="flex-1 overflow-auto flex flex-col">
      <div className="p-6 pb-4 border-b border-border">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-xl font-bold flex items-center gap-2">
              <DollarSign className="w-6 h-6 text-primary" />
              Usage & Rate Limits
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              Monitor provider usage limits and rate limit windows
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={fetchUsage}
            disabled={loading}
            className="gap-1.5"
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            Refresh
          </Button>
        </div>

        {/* Top-level error banner */}
        {error && !data && (
          <div className="mb-4 p-4 rounded-lg bg-red-500/10 border border-red-500/30 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-500 mt-0.5 flex-shrink-0" />
            <div className="flex-1">
              <div className="text-sm font-semibold text-red-500 mb-1">
                Failed to Load Usage Data
              </div>
              <div className="text-xs text-muted-foreground">{error}</div>
            </div>
          </div>
        )}

        {/* Summary cards */}
        {!loading && data && (
          <div className="grid grid-cols-4 gap-4">
            <SummaryCard
              label="Total Providers"
              value={totalProviders}
              icon={Activity}
            />
            <SummaryCard
              label="Local Token Tracking"
              value={localTotal.toLocaleString()}
              icon={CheckCircle2}
              color="bg-blue-600"
            />
            <SummaryCard
              label="Approaching Limit"
              value={providersApproachingLimit}
              icon={AlertTriangle}
              color={providersApproachingLimit > 0 ? "bg-red-600" : "bg-green-600"}
            />
            <SummaryCard
              label="Provider Errors"
              value={providersWithErrors}
              icon={AlertTriangle}
              color={providersWithErrors > 0 ? "bg-amber-600" : "bg-green-600"}
            />
          </div>
        )}
      </div>

      {/* Main content area */}
      <ScrollArea className="flex-1">
        <div className="p-6">
          {loading && !data ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          ) : gateways.length === 0 ? (
            <div className="text-center py-12 space-y-3">
              <Server className="w-12 h-12 mx-auto text-muted-foreground/30" />
              <p className="text-muted-foreground">No gateway data available</p>
            </div>
          ) : (
            <div className="space-y-8">
              <div className="glass-panel rounded-lg p-4 border border-border">
                <div className="text-sm font-semibold mb-2">Local Token Tracking (sessions API)</div>
                <div className="text-xs text-muted-foreground mb-3">Input: {localInput.toLocaleString()} • Output: {localOutput.toLocaleString()} • Total: {localTotal.toLocaleString()} • Sessions: {sessions.length}</div>
              </div>
              {gateways.map((gateway) => {
                const providers = gateway.usage?.providers || [];
                
                return (
                  <div key={gateway.gatewayId} className="space-y-4">
                    {/* Gateway header */}
                    <div className="flex items-center gap-3">
                      <GatewayBadge name={gateway.gatewayName} id={gateway.gatewayId} />
                      <div className="h-px flex-1 bg-border" />
                      <span className="text-xs text-muted-foreground font-mono">
                        {providers.length} provider{providers.length !== 1 ? "s" : ""}
                      </span>
                    </div>

                    {/* Provider cards */}
                    {providers.length === 0 ? (
                      <div className="text-center py-8 text-muted-foreground text-sm">
                        No providers configured for this gateway
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {providers.map((provider, idx) => (
                          <ProviderCard key={`${gateway.gatewayId}-${provider.provider}-${idx}`} provider={provider} />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Raw data (collapsed) */}
          {data && (
            <details className="mt-8">
              <summary className="text-xs text-muted-foreground cursor-pointer hover:text-foreground">
                Show raw API response
              </summary>
              <pre className="mt-2 bg-muted/50 rounded border border-border p-3 text-xs font-mono overflow-auto max-h-64">
                {JSON.stringify(data, null, 2)}
              </pre>
            </details>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
