import { NextRequest, NextResponse } from "next/server";
import { getGatewayManager } from "@/lib/multi-gateway";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const gatewayId = searchParams.get("gatewayId");

    const manager = getGatewayManager();
    await manager.connectAll();

    if (gatewayId) {
      const approvals = await manager.call(gatewayId, "exec.approvals.get", {});
      return NextResponse.json({ approvals, gatewayId });
    } else {
      // Get approvals from all gateways
      const gateways = manager.getAllGateways();
      const results = await Promise.all(
        gateways.map(async (gw) => {
          if (!gw.connected) return null;
          try {
            const approvals = await manager.call(gw.id, "exec.approvals.get", {});
            return {
              gatewayId: gw.id,
              gatewayName: gw.name,
              approvals,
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
      { error: String(error), approvals: null },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, decision, gatewayId } = body;

    if (!id || !decision) {
      return NextResponse.json(
        { error: "Missing id or decision" },
        { status: 400 }
      );
    }

    if (!gatewayId) {
      return NextResponse.json(
        { error: "gatewayId is required" },
        { status: 400 }
      );
    }

    const manager = getGatewayManager();
    await manager.connectAll();

    const result = await manager.call(gatewayId, "exec.approval.resolve", { id, decision });
    return NextResponse.json({ ok: true, result });
  } catch (error) {
    return NextResponse.json(
      { error: String(error) },
      { status: 500 }
    );
  }
}
