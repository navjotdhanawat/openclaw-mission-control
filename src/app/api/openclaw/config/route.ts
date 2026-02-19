import { NextRequest, NextResponse } from "next/server";
import { getGatewayManager } from "@/lib/multi-gateway";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const gatewayId = searchParams.get("gatewayId");

    const manager = getGatewayManager();
    await manager.connectAll();

    const targetGatewayId = gatewayId || manager.getAllGateways()[0]?.id;
    if (!targetGatewayId) {
      return NextResponse.json(
        { error: "No gateways available" },
        { status: 503 }
      );
    }

    const [config, schema] = await Promise.allSettled([
      manager.call(targetGatewayId, "config.get", {}),
      manager.call(targetGatewayId, "config.schema", {}),
    ]);

    return NextResponse.json({
      config: config.status === "fulfilled" ? config.value : null,
      schema: schema.status === "fulfilled" ? schema.value : null,
      gatewayId: targetGatewayId,
    });
  } catch (error) {
    return NextResponse.json(
      { error: String(error), config: null, schema: null },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { gatewayId, patch } = body;
    if (!gatewayId || !patch) {
      return NextResponse.json({ error: "gatewayId and patch are required" }, { status: 400 });
    }

    const manager = getGatewayManager();
    await manager.connectAll();
    const result = await manager.call(gatewayId, "config.patch", { raw: JSON.stringify(patch) });
    return NextResponse.json({ ok: true, result });
  } catch (error) {
    return NextResponse.json({ error: String(error) }, { status: 500 });
  }
}
