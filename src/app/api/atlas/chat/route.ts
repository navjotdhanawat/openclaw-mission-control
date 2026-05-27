import { NextRequest, NextResponse } from "next/server";
import { generateAtlasResponse, streamAtlasResponse, getAtlasProviderInfo } from "@/lib/ai-provider";

// POST /api/atlas/chat
// Receives a command from the Atlas command interface and returns an AI response.
// API keys are read from server-side environment variables — they never reach the browser.
// Falls back to simulated responses when no provider is configured.
// No tool execution. No external actions. Text response only.
//
// body.stream === true  → ReadableStream (text/plain), X-Atlas-* headers carry provider metadata
// body.stream !== true  → JSON response (backward-compatible)

export async function POST(req: NextRequest) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let body: any;
  let command: string;

  try {
    body    = await req.json();
    command = typeof body?.command === "string" ? body.command : "";
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body", text: "Invalid request.", provider: "error", model: "none", simulated: true },
      { status: 400 },
    );
  }

  if (!command.trim()) {
    return NextResponse.json(
      { error: "Command required", text: "No command received.", provider: "error", model: "none", simulated: true },
      { status: 400 },
    );
  }

  // ── Streaming path ────────────────────────────────────────────────
  if (body?.stream === true) {
    const modelSelection = typeof body?.modelSelection === "string" ? body.modelSelection : undefined;
    const info    = getAtlasProviderInfo(modelSelection);
    const encoder = new TextEncoder();

    const stream = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of streamAtlasResponse(command, body?.history, modelSelection)) {
            controller.enqueue(encoder.encode(chunk));
          }
        } catch (err) {
          console.error("[route] Stream error:", err);
          controller.enqueue(encoder.encode("\n[Stream interrupted]"));
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type":      "text/plain; charset=utf-8",
        "X-Atlas-Provider":  info.provider,
        "X-Atlas-Model":     info.model,
        "X-Atlas-Simulated": String(info.simulated),
        "Cache-Control":     "no-cache, no-transform",
        "X-Accel-Buffering": "no",
      },
    });
  }

  // ── Non-streaming path (backward-compatible) ──────────────────────
  const modelSelection = typeof body?.modelSelection === "string" ? body.modelSelection : undefined;
  const result = await generateAtlasResponse(command, body?.history, modelSelection);

  return NextResponse.json({
    text:      result.text,
    provider:  result.provider,
    model:     result.model,
    simulated: result.simulated,
  });
}
