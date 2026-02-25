import { NextRequest, NextResponse } from "next/server";
import { getGatewayManager } from "@/lib/multi-gateway";

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const action = searchParams.get("action");
    const key = searchParams.get("key");
    const gatewayId = searchParams.get("gatewayId");

    const manager = getGatewayManager();
    await manager.connectAll();

    // Fetch session messages
    if (action === "messages" && key && gatewayId) {
      try {
        const result = await manager.call(gatewayId, "sessions.messages", { key }) as { messages?: Array<{ role: string; content: string; timestamp?: string }> };
        return NextResponse.json({ messages: result?.messages ?? [] });
      } catch {
        return NextResponse.json({ messages: [] });
      }
    }

    const sessions = await manager.listAllSessions();
    return NextResponse.json({ sessions });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to list sessions", details: String(error) },
      { status: 502 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action, gatewayId, key } = body;
    if (!action || !gatewayId || !key) {
      return NextResponse.json({ error: "action, gatewayId, key are required" }, { status: 400 });
    }

    const manager = getGatewayManager();
    await manager.connectAll();

    if (action === "reset") {
      await manager.call(gatewayId, "sessions.reset", { key });
      return NextResponse.json({ ok: true });
    }
    if (action === "delete") {
      await manager.call(gatewayId, "sessions.delete", { key });
      return NextResponse.json({ ok: true });
    }
    if (action === "switch-model") {
      const { model } = body;
      if (!model) return NextResponse.json({ error: "model is required" }, { status: 400 });
      await manager.call(gatewayId, "sessions.update", { key, model });
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: String(error) }, { status: 500 });
  }
}
