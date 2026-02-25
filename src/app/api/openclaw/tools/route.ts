import { NextRequest, NextResponse } from "next/server";
import { getGatewayManager } from "@/lib/multi-gateway";

// Tools Playground API: invokes gateway WebSocket methods directly
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { tool, args, gatewayId } = body;

    if (!tool) {
      return NextResponse.json(
        { ok: false, error: "Missing tool name" },
        { status: 400 }
      );
    }

    const manager = getGatewayManager();
    await manager.connectAll();

    // Use specified gateway or first available
    const targetGatewayId = gatewayId || manager.getAllGateways()[0]?.id;
    if (!targetGatewayId) {
      return NextResponse.json(
        { ok: false, error: "No gateways available" },
        { status: 503 }
      );
    }

    // The tool name from the playground uses dot notation matching gateway WS methods
    // e.g. "health", "agents.list", "sessions.list", "cron.list"
    const result = await manager.call(targetGatewayId, tool, args || {});

    return NextResponse.json({ ok: true, result, gatewayId: targetGatewayId });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: String(error) },
      { status: 500 }
    );
  }
}
