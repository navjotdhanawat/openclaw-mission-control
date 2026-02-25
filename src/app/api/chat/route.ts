import { NextRequest, NextResponse } from "next/server";
import { getGatewayManager } from "@/lib/multi-gateway";

const DEFAULT_SESSION_KEY = "mission-control:general-chat";

/**
 * GET /api/chat — fetch chat history for a session
 */
export async function GET(req: NextRequest) {
  const sessionKey =
    req.nextUrl.searchParams.get("sessionKey") || DEFAULT_SESSION_KEY;
  const limit = parseInt(req.nextUrl.searchParams.get("limit") || "50", 10);
  const gatewayId = req.nextUrl.searchParams.get("gatewayId");

  try {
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

    const result = (await manager.call(targetGatewayId, "chat.history", {
      sessionKey,
      limit,
    })) as { messages?: unknown[] };

    const messages = result?.messages ?? [];
    return NextResponse.json({ messages, sessionKey, gatewayId: targetGatewayId });
  } catch (err: unknown) {
    console.error("[chat] Error fetching history:", err);
    return NextResponse.json(
      { error: "Failed to fetch chat history", detail: String(err) },
      { status: 500 }
    );
  }
}

/**
 * POST /api/chat — send a message and poll for the assistant reply
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { message, sessionKey: customSessionKey, gatewayId } = body;

    if (!message?.trim()) {
      return NextResponse.json(
        { error: "Message is required" },
        { status: 400 }
      );
    }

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

    const sessionKey = customSessionKey || DEFAULT_SESSION_KEY;

    // Send the message
    await manager.sendMessage(targetGatewayId, sessionKey, message.trim());

    // Poll for assistant reply (up to 60s)
    const maxAttempts = 30;
    const pollInterval = 2000;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      await new Promise((r) => setTimeout(r, pollInterval));

      const result = (await manager.call(targetGatewayId, "chat.history", {
        sessionKey,
        limit: 5,
      })) as { messages?: Array<{ role: string; content: string }> };

      const history = result?.messages ?? [];

      // Check if we have a new assistant message
      const lastMsg = history[history.length - 1];
      if (lastMsg && lastMsg.role === "assistant") {
        return NextResponse.json({
          reply: lastMsg,
          sessionKey,
          history: history.slice(-10),
          gatewayId: targetGatewayId,
        });
      }
    }

    // Timeout — return what we have
    const finalResult = (await manager.call(targetGatewayId, "chat.history", {
      sessionKey,
      limit: 10,
    })) as { messages?: unknown[] };

    const finalHistory = finalResult?.messages ?? [];
    return NextResponse.json({
      reply: null,
      timeout: true,
      sessionKey,
      history: finalHistory.slice(-10),
      gatewayId: targetGatewayId,
    });
  } catch (err: unknown) {
    console.error("[chat] Error sending message:", err);
    return NextResponse.json(
      { error: "Failed to send message", detail: String(err) },
      { status: 500 }
    );
  }
}
