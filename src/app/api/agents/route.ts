import { NextRequest, NextResponse } from "next/server";
import { getGatewayManager } from "@/lib/multi-gateway";

// POST - Create a new agent in OpenClaw
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { agentId, name, identity, gatewayId } = body;

    if (!agentId) {
      return NextResponse.json(
        { error: "agentId is required" },
        { status: 400 }
      );
    }

    // agents.create requires: id (string), name (string)
    const agentName = name || agentId;

    const manager = getGatewayManager();
    await manager.connectAll();

    // Use specified gateway or first available
    const targetGatewayId = gatewayId || manager.getAllGateways()[0]?.id;
    if (!targetGatewayId) {
      return NextResponse.json(
        { error: "No gateways available" },
        { status: 503 }
      );
    }

    const result = await manager.call(targetGatewayId, "agents.create", {
      id: agentId,
      name: agentName,
    });

    // If identity/SOUL.md content was provided, set it
    if (identity) {
      try {
        await manager.call(targetGatewayId, "agents.files.set", {
          agentId,
          name: "SOUL.md",
          content: identity,
        });
      } catch {
        // Best effort - agent may already have the file
      }
    }

    return NextResponse.json({ ok: true, result, gatewayId: targetGatewayId });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to create agent", details: String(error) },
      { status: 502 }
    );
  }
}

// GET - List all agents from all gateways
export async function GET() {
  try {
    const manager = getGatewayManager();
    await manager.connectAll();
    const agents = await manager.listAllAgents();
    return NextResponse.json({ agents });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to connect to OpenClaw Gateways", details: String(error) },
      { status: 502 }
    );
  }
}
