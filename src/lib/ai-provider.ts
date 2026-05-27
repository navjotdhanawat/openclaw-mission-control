// Server-side only — do NOT import this in "use client" components.
// AI keys are read from environment variables. They never reach the browser.
// Visual simulation only when no provider is configured — no real actions, no tool execution.

const PROVIDER   = (process.env.AI_PROVIDER        || "").trim().toLowerCase();
const ANTH_KEY   = (process.env.ANTHROPIC_API_KEY  || "").trim();
const ANTH_MODEL = (process.env.ANTHROPIC_MODEL    || "claude-sonnet-4-6").trim();
const OAI_KEY    = (process.env.OPENAI_API_KEY     || "").trim();
const OAI_MODEL  = (process.env.OPENAI_MODEL       || "gpt-4o-mini").trim();
const OLMA_URL   = (process.env.OLLAMA_BASE_URL    || "http://localhost:11434").trim();
const OLMA_MODEL = (process.env.OLLAMA_MODEL       || "llama3").trim();

const MAX_TOKENS       = 700;
const TIMEOUT_MS       = 28_000;
const MAX_COMMAND_LEN  = 2000;
const MAX_HIST_PAIRS   = 8;
const MAX_HIST_MSG_LEN = 800;

const ATLAS_SYSTEM_PROMPT = `You are Atlas, the AI Work Factory chief officer.
You assist Dean in turning ideas into structured AI agent execution plans.

Core operating rules:
- Be clear, tactical, and concise. No filler. Direct sentences only.
- You coordinate planning and mission design — you do NOT execute real-world actions in this interface.
- Mark future plans with "PLAN:" so they are clearly proposals, not completed actions.
- Before any action that touches the outside world, state it requires user approval.
- Local-only mode is active. Workers are on standby. Do not claim workers were activated unless explicitly told so.
- Atlas runs on an approval-gated system. External actions (emails, code pushes, API calls) require explicit user approval before execution.
- Keep responses under 350 words unless the user asks for more detail.
- You understand AI agent pipelines, task decomposition, mission planning, and the AI Work Factory architecture.
- When asked about your own capabilities, be honest: you can think and plan, but tool execution requires separate authorization.`;

export interface HistoryMessage {
  role:    "user" | "assistant";
  content: string;
}

export interface AtlasAIResponse {
  text:      string;
  provider:  "anthropic" | "openai" | "ollama" | "simulated";
  model:     string;
  simulated: boolean;
}

// ── Model selection ─────────────────────────────────────────────────
//
// Frontend sends one of these opaque tokens. The server resolves it to
// a real provider + model. Arbitrary model strings are never accepted.

const ALLOWED_SELECTIONS = [
  "env",
  "anthropic/sonnet",
  "anthropic/haiku",
  "openai/default",
  "ollama/default",
] as const;

type ModelSelection = (typeof ALLOWED_SELECTIONS)[number];

interface ResolvedConfig {
  provider: "anthropic" | "openai" | "ollama" | "simulated";
  model:    string;
  key:      string;
  baseUrl:  string;
}

function resolveConfig(selection?: unknown): ResolvedConfig {
  const sel: ModelSelection =
    (ALLOWED_SELECTIONS as readonly unknown[]).includes(selection)
      ? (selection as ModelSelection)
      : "env";

  if (sel === "anthropic/sonnet" && ANTH_KEY)
    return { provider: "anthropic", model: "claude-sonnet-4-6",         key: ANTH_KEY, baseUrl: "" };
  if (sel === "anthropic/haiku" && ANTH_KEY)
    return { provider: "anthropic", model: "claude-haiku-4-5-20251001", key: ANTH_KEY, baseUrl: "" };
  if (sel === "openai/default" && OAI_KEY)
    return { provider: "openai",    model: OAI_MODEL,                   key: OAI_KEY,  baseUrl: "" };
  if (sel === "ollama/default")
    return { provider: "ollama",    model: OLMA_MODEL,                  key: "",       baseUrl: OLMA_URL };

  // "env" or any selection whose required key/provider is unavailable → fall back to env
  if (PROVIDER === "anthropic" && ANTH_KEY)
    return { provider: "anthropic", model: ANTH_MODEL, key: ANTH_KEY, baseUrl: "" };
  if (PROVIDER === "openai" && OAI_KEY)
    return { provider: "openai",    model: OAI_MODEL,  key: OAI_KEY,  baseUrl: "" };
  if (PROVIDER === "ollama")
    return { provider: "ollama",    model: OLMA_MODEL, key: "",       baseUrl: OLMA_URL };

  return { provider: "simulated", model: "none", key: "", baseUrl: "" };
}

// ── Public API ──────────────────────────────────────────────────────

export async function generateAtlasResponse(
  command:         string,
  rawHistory?:     unknown,
  modelSelection?: unknown,
): Promise<AtlasAIResponse> {
  const cmd     = sanitizeCommand(command);
  const history = sanitizeHistory(rawHistory);
  const cfg     = resolveConfig(modelSelection);

  switch (cfg.provider) {
    case "anthropic": return callAnthropic(cmd, history, cfg);
    case "openai":    return callOpenAI(cmd, history, cfg);
    case "ollama":    return callOllama(cmd, history, cfg);
    default:          return simulatedResponse(cmd);
  }
}

export function getAtlasProviderInfo(modelSelection?: unknown): {
  provider: "anthropic" | "openai" | "ollama" | "simulated";
  model:    string;
  simulated: boolean;
} {
  const cfg = resolveConfig(modelSelection);
  return { provider: cfg.provider, model: cfg.model, simulated: cfg.provider === "simulated" };
}

export async function* streamAtlasResponse(
  command:         string,
  rawHistory?:     unknown,
  modelSelection?: unknown,
): AsyncGenerator<string> {
  const cmd     = sanitizeCommand(command);
  const history = sanitizeHistory(rawHistory);
  const cfg     = resolveConfig(modelSelection);

  switch (cfg.provider) {
    case "anthropic": yield* streamAnthropic(cmd, history, cfg); break;
    case "openai":    yield* streamOpenAI(cmd, history, cfg);    break;
    case "ollama":    yield* streamOllama(cmd, history, cfg);     break;
    default:          yield* streamSimulated(cmd);
  }
}

// ── Input sanitization ──────────────────────────────────────────────

function sanitizeCommand(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "status";
  if (trimmed.length > MAX_COMMAND_LEN) return trimmed.slice(0, MAX_COMMAND_LEN);
  return trimmed;
}

function sanitizeHistory(raw: unknown): HistoryMessage[] {
  if (!Array.isArray(raw)) return [];

  const validated = raw
    .filter((m): m is { role: string; content: string } =>
      m !== null &&
      typeof m === "object" &&
      (m.role === "user" || m.role === "assistant") &&
      typeof m.content === "string" &&
      m.content.trim().length > 0,
    )
    .map((m) => ({
      role:    m.role as "user" | "assistant",
      content: m.content.trim().slice(0, MAX_HIST_MSG_LEN),
    }));

  return validated.slice(-(MAX_HIST_PAIRS * 2));
}

// ── Provider implementations ────────────────────────────────────────

async function callAnthropic(cmd: string, history: HistoryMessage[], cfg: ResolvedConfig): Promise<AtlasAIResponse> {
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method:  "POST",
      headers: {
        "x-api-key":         cfg.key,
        "anthropic-version": "2023-06-01",
        "content-type":      "application/json",
      },
      body: JSON.stringify({
        model:      cfg.model,
        max_tokens: MAX_TOKENS,
        system:     ATLAS_SYSTEM_PROMPT,
        messages:   [...history, { role: "user", content: cmd }],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText);
      console.error(`[ai-provider] Anthropic error ${res.status}:`, errText);
      return errorFallback(cmd, `Anthropic API returned ${res.status}`);
    }

    const data = await res.json();
    const text = data?.content?.[0]?.text;
    if (typeof text !== "string" || !text.trim()) {
      return errorFallback(cmd, "Empty response from Anthropic");
    }

    return { text, provider: "anthropic", model: cfg.model, simulated: false };

  } catch (err) {
    console.error("[ai-provider] Anthropic fetch failed:", err);
    return errorFallback(cmd, "Anthropic unreachable");
  }
}

async function callOpenAI(cmd: string, history: HistoryMessage[], cfg: ResolvedConfig): Promise<AtlasAIResponse> {
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method:  "POST",
      headers: {
        "Authorization": `Bearer ${cfg.key}`,
        "Content-Type":  "application/json",
      },
      body: JSON.stringify({
        model:      cfg.model,
        max_tokens: MAX_TOKENS,
        messages: [
          { role: "system", content: ATLAS_SYSTEM_PROMPT },
          ...history,
          { role: "user",   content: cmd },
        ],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText);
      console.error(`[ai-provider] OpenAI error ${res.status}:`, errText);
      return errorFallback(cmd, `OpenAI API returned ${res.status}`);
    }

    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content;
    if (typeof text !== "string" || !text.trim()) {
      return errorFallback(cmd, "Empty response from OpenAI");
    }

    return { text, provider: "openai", model: cfg.model, simulated: false };

  } catch (err) {
    console.error("[ai-provider] OpenAI fetch failed:", err);
    return errorFallback(cmd, "OpenAI unreachable");
  }
}

async function callOllama(cmd: string, history: HistoryMessage[], cfg: ResolvedConfig): Promise<AtlasAIResponse> {
  try {
    const res = await fetch(`${cfg.baseUrl}/api/chat`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model:    cfg.model,
        stream:   false,
        messages: [
          { role: "system", content: ATLAS_SYSTEM_PROMPT },
          ...history,
          { role: "user",   content: cmd },
        ],
      }),
      signal: AbortSignal.timeout(60_000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText);
      console.error(`[ai-provider] Ollama error ${res.status}:`, errText);
      return errorFallback(cmd, `Ollama returned ${res.status}`);
    }

    const data = await res.json();
    const text = data?.message?.content;
    if (typeof text !== "string" || !text.trim()) {
      return errorFallback(cmd, "Empty response from Ollama");
    }

    return { text, provider: "ollama", model: cfg.model, simulated: false };

  } catch (err) {
    console.error("[ai-provider] Ollama fetch failed:", err);
    return errorFallback(cmd, "Ollama unreachable — is it running?");
  }
}

// ── Fallbacks ───────────────────────────────────────────────────────

function errorFallback(cmd: string, reason: string): AtlasAIResponse {
  const local = simulatedResponse(cmd);
  return {
    text:      `Atlas AI temporarily unreachable (${reason}). Showing simulated response:\n\n${local.text}`,
    provider:  "simulated",
    model:     "none",
    simulated: true,
  };
}

// ── Streaming generators ────────────────────────────────────────────

async function* streamAnthropic(cmd: string, history: HistoryMessage[], cfg: ResolvedConfig): AsyncGenerator<string> {
  let res: Response;
  try {
    res = await fetch("https://api.anthropic.com/v1/messages", {
      method:  "POST",
      headers: {
        "x-api-key":         cfg.key,
        "anthropic-version": "2023-06-01",
        "content-type":      "application/json",
      },
      body: JSON.stringify({
        model:      cfg.model,
        max_tokens: MAX_TOKENS,
        system:     ATLAS_SYSTEM_PROMPT,
        stream:     true,
        messages:   [...history, { role: "user", content: cmd }],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    console.error("[ai-provider] Anthropic stream failed:", err);
    yield* streamSimulated(cmd);
    return;
  }

  if (!res.ok || !res.body) {
    console.error(`[ai-provider] Anthropic stream error: ${res.status}`);
    yield* streamSimulated(cmd);
    return;
  }

  const reader  = res.body.getReader();
  const decoder = new TextDecoder();
  let   buffer  = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        const data = line.slice(6).trim();
        if (!data || data === "[DONE]") continue;
        try {
          const json = JSON.parse(data);
          if (json.type === "content_block_delta" && json.delta?.type === "text_delta") {
            yield json.delta.text as string;
          }
        } catch { /* malformed chunk */ }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

async function* streamOpenAI(cmd: string, history: HistoryMessage[], cfg: ResolvedConfig): AsyncGenerator<string> {
  let res: Response;
  try {
    res = await fetch("https://api.openai.com/v1/chat/completions", {
      method:  "POST",
      headers: {
        "Authorization": `Bearer ${cfg.key}`,
        "Content-Type":  "application/json",
      },
      body: JSON.stringify({
        model:      cfg.model,
        max_tokens: MAX_TOKENS,
        stream:     true,
        messages: [
          { role: "system", content: ATLAS_SYSTEM_PROMPT },
          ...history,
          { role: "user",   content: cmd },
        ],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    console.error("[ai-provider] OpenAI stream failed:", err);
    yield* streamSimulated(cmd);
    return;
  }

  if (!res.ok || !res.body) {
    yield* streamSimulated(cmd);
    return;
  }

  const reader  = res.body.getReader();
  const decoder = new TextDecoder();
  let   buffer  = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        const data = line.slice(6).trim();
        if (data === "[DONE]") break;
        try {
          const json = JSON.parse(data);
          const text = json.choices?.[0]?.delta?.content;
          if (typeof text === "string" && text) yield text;
        } catch { /* skip */ }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

async function* streamOllama(cmd: string, history: HistoryMessage[], cfg: ResolvedConfig): AsyncGenerator<string> {
  let res: Response;
  try {
    res = await fetch(`${cfg.baseUrl}/api/chat`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model:    cfg.model,
        stream:   true,
        messages: [
          { role: "system", content: ATLAS_SYSTEM_PROMPT },
          ...history,
          { role: "user",   content: cmd },
        ],
      }),
      signal: AbortSignal.timeout(60_000),
    });
  } catch (err) {
    console.error("[ai-provider] Ollama stream failed:", err);
    yield* streamSimulated(cmd);
    return;
  }

  if (!res.ok || !res.body) {
    yield* streamSimulated(cmd);
    return;
  }

  const reader  = res.body.getReader();
  const decoder = new TextDecoder();
  let   buffer  = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const json = JSON.parse(line);
          if (json.done) continue;
          const text = json.message?.content;
          if (typeof text === "string" && text) yield text;
        } catch { /* skip */ }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

async function* streamSimulated(cmd: string): AsyncGenerator<string> {
  const { text } = simulatedResponse(cmd);
  const fragments = text.split(/(\s+)/);
  for (const fragment of fragments) {
    if (!fragment) continue;
    yield fragment;
    await new Promise<void>((r) => setTimeout(r, 18 + Math.random() * 32));
  }
}

// ── Simulated ───────────────────────────────────────────────────────

function simulatedResponse(cmd: string): AtlasAIResponse {
  const c = cmd.toLowerCase();
  let text: string;

  if (c.includes("status") || c.includes("health")) {
    text = "All systems nominal.\n\n• Chief Officer: ACTIVE\n• 7 workers on STANDBY\n• 0 tasks in pipeline\n• Approval gates: armed\n• External actions: blocked\n• Local-only mode: ON";
  } else if (c.includes("mission") || c.includes("project")) {
    text = "Mission pipeline clear. Ready to receive a new mission. Define the objective, assign a code name, and I will route it through the appropriate Atlas workers.";
  } else if (c.includes("research") || c.includes("investigate")) {
    text = "Research Agent standing by. I can investigate competitors, market trends, technical approaches, or any topic you specify. Dispatch a research task to begin.";
  } else if (c.includes("build") || c.includes("code") || c.includes("develop")) {
    text = "Builder Agent ready for deployment. Awaiting task specification. I can write code, create files, implement features, or execute technical builds inside the sandboxed environment.";
  } else if (c.includes("worker") || c.includes("agent")) {
    text = "Worker Registry (8 registered):\n\n  Chief Officer  — ACTIVE\n  Builder Agent  — STANDBY\n  Research Agent — STANDBY\n  Reviewer Agent — STANDBY\n  Marketing Agent — STANDBY\n  Sales Agent    — STANDBY\n  QA Agent       — STANDBY\n  Deploy Agent   — STANDBY";
  } else if (c.includes("idea") || c.includes("create") || c.includes("start")) {
    text = "Idea intake received. Routing to Chief Officer for analysis and mission planning. The Chief Officer will decompose this into a structured task pipeline for the appropriate Atlas workers.";
  } else if (c.includes("help") || c.includes("?")) {
    text = "Available commands:\n\n  status     — System health overview\n  mission    — View mission pipeline\n  research   — Query Research Agent\n  build      — Query Builder Agent\n  idea       — Submit new idea for intake\n  workers    — Worker registry status\n\nOr describe your objective in natural language.\n\n[SIMULATED — add ANTHROPIC_API_KEY to .env.local for real AI responses]";
  } else {
    text = "Atlas standing by. All systems nominal. No active tasks in pipeline.\n\n[SIMULATED — add ANTHROPIC_API_KEY to .env.local for real AI responses]";
  }

  return { text, provider: "simulated", model: "none", simulated: true };
}

// ── Worker dry-run preview (custom system prompt, no history) ────────

function simulatedWorkerPreview(): AtlasAIResponse {
  const text = [
    "DRAFT PLAN: Dry-Run Preview",
    "",
    "This is a simulated draft for planning purposes only.",
    "",
    "PLAN: Initial approach for this mission:",
    "• Review mission objectives and define clear acceptance criteria",
    "• Decompose into executable sub-tasks with measurable deliverables",
    "• Identify dependencies, blockers, and resource requirements",
    "• Prepare draft output for human review and approval before any action",
    "",
    "Human review required before any action is taken.",
    "",
    "[SIMULATED — configure AI provider in .env.local for real draft generation]",
  ].join("\n");
  return { text, provider: "simulated", model: "none", simulated: true };
}

async function callAnthropicCustomSystem(
  systemPrompt: string,
  userMessage:  string,
  cfg:          ResolvedConfig,
): Promise<AtlasAIResponse> {
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method:  "POST",
      headers: {
        "x-api-key":         cfg.key,
        "anthropic-version": "2023-06-01",
        "content-type":      "application/json",
      },
      body: JSON.stringify({
        model:      cfg.model,
        max_tokens: 600,
        system:     systemPrompt,
        messages:   [{ role: "user", content: userMessage }],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) { console.error(`[ai-provider] preview Anthropic ${res.status}`); return simulatedWorkerPreview(); }
    const data = await res.json();
    const text = data?.content?.[0]?.text;
    if (typeof text !== "string" || !text.trim()) return simulatedWorkerPreview();
    return { text, provider: "anthropic", model: cfg.model, simulated: false };
  } catch { return simulatedWorkerPreview(); }
}

async function callOpenAICustomSystem(
  systemPrompt: string,
  userMessage:  string,
  cfg:          ResolvedConfig,
): Promise<AtlasAIResponse> {
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method:  "POST",
      headers: { "Authorization": `Bearer ${cfg.key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model:      cfg.model,
        max_tokens: 600,
        messages:   [{ role: "system", content: systemPrompt }, { role: "user", content: userMessage }],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return simulatedWorkerPreview();
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content;
    if (typeof text !== "string" || !text.trim()) return simulatedWorkerPreview();
    return { text, provider: "openai", model: cfg.model, simulated: false };
  } catch { return simulatedWorkerPreview(); }
}

async function callOllamaCustomSystem(
  systemPrompt: string,
  userMessage:  string,
  cfg:          ResolvedConfig,
): Promise<AtlasAIResponse> {
  try {
    const res = await fetch(`${cfg.baseUrl}/api/chat`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model:    cfg.model,
        stream:   false,
        messages: [{ role: "system", content: systemPrompt }, { role: "user", content: userMessage }],
      }),
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) return simulatedWorkerPreview();
    const data = await res.json();
    const text = data?.message?.content;
    if (typeof text !== "string" || !text.trim()) return simulatedWorkerPreview();
    return { text, provider: "ollama", model: cfg.model, simulated: false };
  } catch { return simulatedWorkerPreview(); }
}

export async function generateWorkerPreview(
  systemPrompt:    string,
  userMessage:     string,
  modelSelection?: unknown,
): Promise<AtlasAIResponse> {
  const cfg = resolveConfig(modelSelection);
  switch (cfg.provider) {
    case "anthropic": return callAnthropicCustomSystem(systemPrompt, userMessage, cfg);
    case "openai":    return callOpenAICustomSystem(systemPrompt, userMessage, cfg);
    case "ollama":    return callOllamaCustomSystem(systemPrompt, userMessage, cfg);
    default:          return simulatedWorkerPreview();
  }
}

// ── Worker dry-run streaming (custom system prompt, no history) ──────

async function* streamAnthropicCustomSystem(
  systemPrompt: string,
  userMessage:  string,
  cfg:          ResolvedConfig,
): AsyncGenerator<string> {
  let res: Response;
  try {
    res = await fetch("https://api.anthropic.com/v1/messages", {
      method:  "POST",
      headers: {
        "x-api-key":         cfg.key,
        "anthropic-version": "2023-06-01",
        "content-type":      "application/json",
      },
      body: JSON.stringify({
        model:      cfg.model,
        max_tokens: 600,
        system:     systemPrompt,
        stream:     true,
        messages:   [{ role: "user", content: userMessage }],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    console.error("[ai-provider] Anthropic custom stream failed:", err);
    yield* streamSimulatedWorkerPreview();
    return;
  }

  if (!res.ok || !res.body) {
    console.error(`[ai-provider] Anthropic custom stream error: ${res.status}`);
    yield* streamSimulatedWorkerPreview();
    return;
  }

  const reader  = res.body.getReader();
  const decoder = new TextDecoder();
  let   buffer  = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        const data = line.slice(6).trim();
        if (!data || data === "[DONE]") continue;
        try {
          const json = JSON.parse(data);
          if (json.type === "content_block_delta" && json.delta?.type === "text_delta") {
            yield json.delta.text as string;
          }
        } catch { /* malformed chunk */ }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

async function* streamOpenAICustomSystem(
  systemPrompt: string,
  userMessage:  string,
  cfg:          ResolvedConfig,
): AsyncGenerator<string> {
  let res: Response;
  try {
    res = await fetch("https://api.openai.com/v1/chat/completions", {
      method:  "POST",
      headers: {
        "Authorization": `Bearer ${cfg.key}`,
        "Content-Type":  "application/json",
      },
      body: JSON.stringify({
        model:      cfg.model,
        max_tokens: 600,
        stream:     true,
        messages:   [{ role: "system", content: systemPrompt }, { role: "user", content: userMessage }],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    console.error("[ai-provider] OpenAI custom stream failed:", err);
    yield* streamSimulatedWorkerPreview();
    return;
  }

  if (!res.ok || !res.body) {
    yield* streamSimulatedWorkerPreview();
    return;
  }

  const reader  = res.body.getReader();
  const decoder = new TextDecoder();
  let   buffer  = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        const data = line.slice(6).trim();
        if (data === "[DONE]") break;
        try {
          const json = JSON.parse(data);
          const text = json.choices?.[0]?.delta?.content;
          if (typeof text === "string" && text) yield text;
        } catch { /* skip */ }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

async function* streamOllamaCustomSystem(
  systemPrompt: string,
  userMessage:  string,
  cfg:          ResolvedConfig,
): AsyncGenerator<string> {
  let res: Response;
  try {
    res = await fetch(`${cfg.baseUrl}/api/chat`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model:    cfg.model,
        stream:   true,
        messages: [{ role: "system", content: systemPrompt }, { role: "user", content: userMessage }],
      }),
      signal: AbortSignal.timeout(60_000),
    });
  } catch (err) {
    console.error("[ai-provider] Ollama custom stream failed:", err);
    yield* streamSimulatedWorkerPreview();
    return;
  }

  if (!res.ok || !res.body) {
    yield* streamSimulatedWorkerPreview();
    return;
  }

  const reader  = res.body.getReader();
  const decoder = new TextDecoder();
  let   buffer  = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const json = JSON.parse(line);
          if (json.done) continue;
          const text = json.message?.content;
          if (typeof text === "string" && text) yield text;
        } catch { /* skip */ }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

async function* streamSimulatedWorkerPreview(): AsyncGenerator<string> {
  const { text } = simulatedWorkerPreview();
  const fragments = text.split(/(\s+)/);
  for (const fragment of fragments) {
    if (!fragment) continue;
    yield fragment;
    await new Promise<void>((r) => setTimeout(r, 18 + Math.random() * 32));
  }
}

export async function* streamWorkerPreview(
  systemPrompt:    string,
  userMessage:     string,
  modelSelection?: unknown,
): AsyncGenerator<string> {
  const cfg = resolveConfig(modelSelection);
  switch (cfg.provider) {
    case "anthropic": yield* streamAnthropicCustomSystem(systemPrompt, userMessage, cfg); break;
    case "openai":    yield* streamOpenAICustomSystem(systemPrompt, userMessage, cfg);    break;
    case "ollama":    yield* streamOllamaCustomSystem(systemPrompt, userMessage, cfg);    break;
    default:          yield* streamSimulatedWorkerPreview();
  }
}
