import { OpenClawClient, OpenClawAgent, OpenClawSession, OpenClawCronJob } from "./openclaw-client";

// --- Types ---

export interface GatewayConfig {
  id: string;
  name: string;
  url: string;
  token: string;
}

export interface GatewayInstance {
  id: string;
  name: string;
  url: string;
  token: string;
  client: OpenClawClient;
  connected: boolean;
}

export interface GatewayStatus {
  id: string;
  name: string;
  url: string;
  connected: boolean;
  error?: string;
}

export interface AgentWithGateway extends OpenClawAgent {
  gatewayId: string;
  gatewayName: string;
}

export interface SessionWithGateway extends OpenClawSession {
  gatewayId: string;
  gatewayName: string;
}

export interface CronJobWithGateway extends OpenClawCronJob {
  gatewayId: string;
  gatewayName: string;
}

// --- MultiGatewayManager ---

export class MultiGatewayManager {
  private gateways: Map<string, GatewayInstance> = new Map();

  constructor(configs: GatewayConfig[]) {
    for (const config of configs) {
      const client = new OpenClawClient(config.url, { authToken: config.token });
      this.gateways.set(config.id, {
        id: config.id,
        name: config.name,
        url: config.url,
        token: config.token,
        client,
        connected: false,
      });
    }
  }

  // --- Connection Management ---

  async connectAll(): Promise<void> {
    const promises = Array.from(this.gateways.values()).map(async (gw) => {
      try {
        await gw.client.connect();
        gw.connected = true;
      } catch (err) {
        gw.connected = false;
        console.error(`Failed to connect to gateway ${gw.name} (${gw.id}):`, err);
      }
    });
    await Promise.all(promises);
  }

  getStatus(): GatewayStatus[] {
    return Array.from(this.gateways.values()).map((gw) => ({
      id: gw.id,
      name: gw.name,
      url: gw.url,
      connected: gw.connected,
    }));
  }

  getGateway(gatewayId: string): GatewayInstance | undefined {
    return this.gateways.get(gatewayId);
  }

  getAllGateways(): GatewayInstance[] {
    return Array.from(this.gateways.values());
  }

  // --- Aggregate Methods ---

  async listAllAgents(): Promise<AgentWithGateway[]> {
    const results: AgentWithGateway[] = [];
    for (const gw of this.gateways.values()) {
      if (!gw.connected) continue;
      try {
        const agents = await gw.client.listAgents();
        for (const agent of agents) {
          results.push({
            ...agent,
            gatewayId: gw.id,
            gatewayName: gw.name,
          });
        }
      } catch (err) {
        console.error(`Failed to list agents from ${gw.name}:`, err);
      }
    }
    return results;
  }

  async listAllSessions(): Promise<SessionWithGateway[]> {
    const results: SessionWithGateway[] = [];
    for (const gw of this.gateways.values()) {
      if (!gw.connected) continue;
      try {
        const sessions = await gw.client.listSessions();
        for (const session of sessions) {
          results.push({
            ...session,
            gatewayId: gw.id,
            gatewayName: gw.name,
          });
        }
      } catch (err) {
        console.error(`Failed to list sessions from ${gw.name}:`, err);
      }
    }
    return results;
  }

  async listAllCronJobs(): Promise<CronJobWithGateway[]> {
    const results: CronJobWithGateway[] = [];
    for (const gw of this.gateways.values()) {
      if (!gw.connected) continue;
      try {
        const jobs = await gw.client.listCronJobs();
        for (const job of jobs) {
          results.push({
            ...job,
            gatewayId: gw.id,
            gatewayName: gw.name,
          });
        }
      } catch (err) {
        console.error(`Failed to list cron jobs from ${gw.name}:`, err);
      }
    }
    return results;
  }

  // --- Targeted Methods ---

  async call(gatewayId: string, method: string, params?: unknown): Promise<unknown> {
    const gw = this.gateways.get(gatewayId);
    if (!gw) throw new Error(`Gateway not found: ${gatewayId}`);
    if (!gw.connected) {
      await gw.client.connect();
      gw.connected = true;
    }
    return gw.client.call(method, params);
  }

  async sendMessage(
    gatewayId: string,
    sessionKey: string,
    message: string,
    opts?: { idempotencyKey?: string }
  ): Promise<unknown> {
    const gw = this.gateways.get(gatewayId);
    if (!gw) throw new Error(`Gateway not found: ${gatewayId}`);
    if (!gw.connected) {
      await gw.client.connect();
      gw.connected = true;
    }
    return gw.client.sendMessage(sessionKey, message, opts);
  }

  // Convenience: get client for a gateway
  getClient(gatewayId: string): OpenClawClient | undefined {
    return this.gateways.get(gatewayId)?.client;
  }
}

// --- Singleton ---

let managerInstance: MultiGatewayManager | null = null;

export function getGatewayManager(): MultiGatewayManager {
  if (!managerInstance) {
    const configs = loadGatewayConfigs();
    managerInstance = new MultiGatewayManager(configs);
    // Auto-connect in background (don't block)
    managerInstance.connectAll().catch((err) => {
      console.error("Failed to connect to gateways:", err);
    });
  }
  return managerInstance;
}

function loadGatewayConfigs(): GatewayConfig[] {
  // Try OPENCLAW_GATEWAYS first (JSON array)
  const gatewaysEnv = process.env.OPENCLAW_GATEWAYS;
  if (gatewaysEnv) {
    try {
      const parsed = JSON.parse(gatewaysEnv) as GatewayConfig[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    } catch (err) {
      console.error("Failed to parse OPENCLAW_GATEWAYS:", err);
    }
  }

  // Fall back to single-gateway compat
  const url = process.env.OPENCLAW_GATEWAY_URL || "ws://127.0.0.1:18789";
  const token = process.env.OPENCLAW_AUTH_TOKEN || "";
  return [
    {
      id: "default",
      name: "Default Gateway",
      url,
      token,
    },
  ];
}
