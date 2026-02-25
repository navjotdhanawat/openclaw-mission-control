import { NextResponse } from "next/server";
import { getGatewayManager } from "@/lib/multi-gateway";

export async function GET() {
  try {
    const manager = getGatewayManager();
    await manager.connectAll();

    // Aggregate usage and cost across all gateways
    const gateways = manager.getAllGateways();
    const results = await Promise.all(
      gateways.map(async (gw) => {
        if (!gw.connected) return null;
        try {
          const [usage, cost] = await Promise.all([
            manager.call(gw.id, "usage.status", {}),
            manager.call(gw.id, "usage.cost", {}),
          ]);
          return {
            gatewayId: gw.id,
            gatewayName: gw.name,
            usage,
            cost,
          };
        } catch {
          return null;
        }
      })
    );

    return NextResponse.json({
      gateways: results.filter((r) => r !== null),
    });
  } catch (error) {
    return NextResponse.json(
      { error: String(error), gateways: [] },
      { status: 500 }
    );
  }
}
