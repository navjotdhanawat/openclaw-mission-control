import { NextRequest, NextResponse } from "next/server";
import { generateWorkerPreview, streamWorkerPreview, getAtlasProviderInfo } from "@/lib/ai-provider";

// POST /api/atlas/worker-preview
// Generates a dry-run draft preview for a single pipeline mission + selected worker.
// Text-only output — no tool execution, no DB mutations, no external side effects.

const MAX_MISSION_LEN   = 500;
const MAX_DESC_LEN      = 800;
const MAX_WORKER_LEN    = 120;
const MAX_PROMPT_LEN    = 600;
const MAX_EXTRA_CTX_LEN = 7000; // synthesis context — department outputs

const DRY_RUN_PREAMBLE = `
STRICT DRY-RUN CONSTRAINTS — you must follow these without exception:
- This is a planning preview only. Do NOT claim work was executed.
- Do NOT use tools. Do NOT call external APIs. Do NOT browse the web.
- Do NOT send messages, emails, or notifications.
- Do NOT deploy or write files.
- Label your output as "DRAFT PLAN:" or "DRAFT OUTPUT:".
- End with: "Human review required before any action."
- Keep output under 300 words.
`.trim();

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await req.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const missionName    = typeof body.missionName    === "string" ? body.missionName.slice(0, MAX_MISSION_LEN)    : "";
  const missionDesc    = typeof body.missionDesc    === "string" ? body.missionDesc.slice(0, MAX_DESC_LEN)       : "";
  const extraContext   = typeof body.extraContext   === "string" ? body.extraContext.slice(0, MAX_EXTRA_CTX_LEN)  : "";
  const workerName     = typeof body.workerName     === "string" ? body.workerName.slice(0, MAX_WORKER_LEN)      : "";
  const workerRole     = typeof body.workerRole     === "string" ? body.workerRole.slice(0, MAX_WORKER_LEN)      : "";
  const brainPrompt    = typeof body.brainPrompt    === "string" ? body.brainPrompt.slice(0, MAX_PROMPT_LEN)     : "";
  const modelSelection = body.modelSelection;
  const useStream      = body.stream === true;

  if (!missionName.trim() || !workerName.trim()) {
    return NextResponse.json(
      { error: "missionName and workerName are required" },
      { status: 400 },
    );
  }

  const systemPrompt = [
    `You are simulating the draft output of "${workerName}" (${workerRole}) for planning purposes only.`,
    ``,
    `WORKER BRIEF: ${brainPrompt || `You are ${workerName}, a specialist in ${workerRole} work.`}`,
    ``,
    DRY_RUN_PREAMBLE,
  ].join("\n");

  const userMessage = [
    `Mission: "${missionName}"`,
    missionDesc ? `\nContext:\n${missionDesc}` : "",
    extraContext ? `\n\nDEPARTMENT ANALYSIS OUTPUTS:\n${extraContext}` : "",
    `\nProduce your draft plan or output for this mission. Dry-run only — no execution, no tools.`,
  ].join("");

  if (useStream) {
    const info    = getAtlasProviderInfo(modelSelection);
    const encoder = new TextEncoder();

    const sseStream = new ReadableStream({
      async start(controller) {
        const emit = (event: string, data: object) => {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        };
        try {
          emit("meta", {
            provider:               info.provider,
            model:                  info.model,
            simulated:              info.simulated,
            dryRun:                 true,
            executionAllowed:       false,
            toolsAllowed:           false,
            sideEffectsAllowed:     false,
            workerRuntimeConnected: false,
          });
          let accumulated = "";
          for await (const chunk of streamWorkerPreview(systemPrompt, userMessage, modelSelection)) {
            accumulated += chunk;
            emit("chunk", { text: chunk });
          }
          emit("done", {
            finalText: accumulated,
            provider:  info.provider,
            model:     info.model,
            simulated: info.simulated,
            dryRun:    true,
          });
        } catch (err) {
          emit("error", { message: err instanceof Error ? err.message : "Stream error" });
        } finally {
          controller.close();
        }
      },
    });

    return new Response(sseStream, {
      headers: {
        "Content-Type":      "text/event-stream; charset=utf-8",
        "Cache-Control":     "no-cache, no-transform",
        "X-Accel-Buffering": "no",
      },
    });
  }

  const result = await generateWorkerPreview(systemPrompt, userMessage, modelSelection);

  return NextResponse.json({
    text:      result.text,
    provider:  result.provider,
    model:     result.model,
    simulated: result.simulated,
    dryRun:    true,
  });
}
