import { NextRequest, NextResponse } from "next/server";
import { getGatewayManager } from "@/lib/multi-gateway";

// GET - List all files for an agent
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const gatewayId = searchParams.get("gatewayId");
    const agentId = searchParams.get("agentId");

    if (!gatewayId || !agentId) {
      return NextResponse.json(
        { error: "gatewayId and agentId are required" },
        { status: 400 }
      );
    }

    const manager = getGatewayManager();
    await manager.connectAll();

    const result = await manager.call(gatewayId, "agents.files.list", {
      agentId,
    });

    // Result should be { files: Array<{ name: string, size?: number, modified?: string }> }
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to list agent files", details: String(error) },
      { status: 502 }
    );
  }
}
