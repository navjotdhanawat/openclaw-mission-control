import { NextResponse } from "next/server";
import { getGatewayManager } from "@/lib/multi-gateway";

export async function GET() {
  try {
    const manager = getGatewayManager();
    await manager.connectAll();

    const [agents, cronJobs] = await Promise.all([
      manager.listAllAgents(),
      manager.listAllCronJobs(),
    ]);

    const gatewayStatuses = manager.getStatus();
    const connectedCount = gatewayStatuses.filter(g => g.connected).length;

    return NextResponse.json({
      connected: connectedCount > 0,
      gateways: gatewayStatuses,
      agentCount: agents.length,
      cronJobCount: cronJobs.length,
    });
  } catch (error) {
    return NextResponse.json({
      connected: false,
      error: String(error),
      gateways: [],
      agentCount: 0,
      cronJobCount: 0,
    });
  }
}
