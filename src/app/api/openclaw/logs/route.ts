import { NextRequest, NextResponse } from "next/server";
import { getGatewayManager } from "@/lib/multi-gateway";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const gatewayId = searchParams.get("gatewayId");

    const manager = getGatewayManager();
    await manager.connectAll();

    if (gatewayId) {
      // Get logs from specific gateway
      const logs = await manager.call(gatewayId, "logs.tail", {});
      return NextResponse.json({ logs, gatewayId });
    } else {
      // Get logs from all gateways
      const gateways = manager.getAllGateways();
      const results = await Promise.all(
        gateways.map(async (gw) => {
          if (!gw.connected) return null;
          try {
            const logs = await manager.call(gw.id, "logs.tail", {});
            return {
              gatewayId: gw.id,
              gatewayName: gw.name,
              logs,
            };
          } catch {
            return null;
          }
        })
      );
      return NextResponse.json({ gateways: results.filter((r) => r !== null) });
    }
  } catch (error) {
    return NextResponse.json(
      { error: String(error), logs: null },
      { status: 500 }
    );
  }
}
