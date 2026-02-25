import { NextRequest, NextResponse } from "next/server";
import { getGatewayManager } from "@/lib/multi-gateway";

// GET - Get a specific agent file content
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const gatewayId = searchParams.get("gatewayId");
    const agentId = searchParams.get("agentId");
    const fileName = searchParams.get("fileName");

    if (!gatewayId || !agentId || !fileName) {
      return NextResponse.json(
        { error: "gatewayId, agentId, and fileName are required" },
        { status: 400 }
      );
    }

    const manager = getGatewayManager();
    await manager.connectAll();

    const result = await manager.call(gatewayId, "agents.files.get", {
      agentId,
      name: fileName,
    });

    // Result should be { content: string }
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to get agent file", details: String(error) },
      { status: 502 }
    );
  }
}
