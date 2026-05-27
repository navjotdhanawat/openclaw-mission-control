# ATLAS AI RESPONSE + OAUTH LAYER PLAN
Date: 2026-05-22

---

## Status: PLAN COMPLETE — Ready for Step 78 implementation

---

## Current Framework Detected

| Property | Value |
|---------|-------|
| Framework | **Next.js 16.1.6** (App Router) |
| Runtime | **Node.js** — `output: "standalone"` — full server, NOT serverless/edge |
| React | 19.2.3 |
| TypeScript | 5.x |
| API route pattern | `src/app/api/<name>/route.ts` using `NextRequest` / `NextResponse` |
| Server-side packages | `better-sqlite3`, `ws` (listed in `serverExternalPackages`) |
| Local database | SQLite via `src/lib/db.ts` |
| Environment variables | None exist yet — clean slate |
| `.gitignore` | Standard Next.js — already excludes `.env*.local` |
| Existing chat route | `/api/chat` — wired to **OpenClaw WebSocket gateway** (ws://127.0.0.1:18789) |
| Atlas command response | **Fully simulated** — `getResponse()` in `atlas-command.tsx`, no API calls |

### What this means for Step 78

Next.js App Router Route Handlers run server-side only. An API key placed in `.env.local` is **never sent to the browser** — it is only readable by code in `src/app/api/` and `src/lib/`. This is the correct, safe architecture. No additional infrastructure needed.

---

## Critical Distinction: AI APIs vs OAuth

Before any implementation, this distinction must be clear and never confused:

```
┌─────────────────────────────────────────────────────────────────────┐
│  AI PROVIDER (Anthropic, OpenAI, Ollama)                            │
│  Purpose: INTELLIGENCE — thinking, reasoning, writing, planning     │
│  How: API key in server env var → Atlas backend → AI model          │
│  Result: Text response. Nothing in the world changes.               │
│  Example: Dean asks Atlas to plan a marketing campaign              │
│           → Atlas thinks → Atlas responds with a plan               │
├─────────────────────────────────────────────────────────────────────┤
│  OAUTH (Google, GitHub, Slack, Notion, Supabase)                    │
│  Purpose: PERMISSION — access to external user tools and services   │
│  How: OAuth flow → access token → tool calls on behalf of user      │
│  Result: Real-world actions (emails sent, repos updated, etc.)      │
│  Example: Atlas drafts a Gmail with the plan                        │
│           → user approves → Atlas sends the email via Gmail OAuth   │
└─────────────────────────────────────────────────────────────────────┘
```

**Atlas needs both eventually.** They solve different problems and must be separate:
- AI API = how Atlas thinks
- OAuth = what Atlas is allowed to do with external services

OAuth does NOT make Atlas smarter. It gives Atlas authorized access to external tools, used ONLY after AI thinking + user approval.

---

## Step 78: AI Response Wiring — Implementation Plan

### Files to create

| File | Purpose |
|------|---------|
| `src/lib/ai-provider.ts` | Provider abstraction: reads env vars, calls Claude/OpenAI/Ollama, graceful fallback |
| `src/app/api/atlas/chat/route.ts` | New Route Handler — receives command, calls ai-provider, returns text |
| `.env.local` | API keys (gitignored, never committed, never sent to browser) |

### Files to modify

| File | Change |
|------|--------|
| `src/components/views/atlas-command.tsx` | Replace `getResponse()` with `fetch("/api/atlas/chat", ...)` in `CommandInterface` |

### Files NOT touched

Everything else: constellation, orb, boot sequence, packet system, node flashes, burst — all unchanged.

---

### New file: `src/lib/ai-provider.ts`

```typescript
// Server-side only — never import this in client components.
// Reads API keys from environment variables. Keys never reach the browser.

const PROVIDER   = process.env.AI_PROVIDER   || "anthropic";
const ANTH_KEY   = process.env.ANTHROPIC_API_KEY   || "";
const ANTH_MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-4-6";
const OAI_KEY    = process.env.OPENAI_API_KEY  || "";
const OAI_MODEL  = process.env.OPENAI_MODEL    || "gpt-4o-mini";
const OLMA_URL   = process.env.OLLAMA_BASE_URL || "http://localhost:11434";
const OLMA_MODEL = process.env.OLLAMA_MODEL    || "llama3";

const ATLAS_SYSTEM_PROMPT = `You are Atlas, Dean's AI Work Factory chief officer.
You coordinate AI agents, manage mission pipelines, and help turn ideas into structured execution plans.

Behaviour rules:
- Be clear, tactical, and concise. No filler. No padding.
- You can plan and advise, but you do NOT execute real-world actions in this interface.
- When describing what agents would do, prefix with "PLAN:" to make clear it is a plan, not an action.
- Never claim to have sent emails, written code, deployed anything, or taken real-world action unless explicitly told that tool execution is enabled.
- If the user asks you to do something that requires a real external tool (GitHub, Gmail, Slack, etc.), describe what you WOULD do and note that tool access requires OAuth authorization.
- Approval gate: before any action that touches the outside world, state "This would require external action — approval needed."
- Keep responses under 400 words unless the user explicitly asks for more detail.`;

export interface AIResponse {
  text:     string;
  provider: string;
  model:    string;
  simulated: boolean;
}

export async function askAtlas(command: string): Promise<AIResponse> {
  if (PROVIDER === "anthropic" && ANTH_KEY) {
    return callAnthropic(command);
  }
  if (PROVIDER === "openai" && OAI_KEY) {
    return callOpenAI(command);
  }
  if (PROVIDER === "ollama") {
    return callOllama(command);
  }
  // Graceful fallback — no provider configured
  return simulatedResponse(command);
}

async function callAnthropic(command: string): Promise<AIResponse> {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key":         ANTH_KEY,
      "anthropic-version": "2023-06-01",
      "content-type":      "application/json",
    },
    body: JSON.stringify({
      model:      ANTH_MODEL,
      max_tokens: 600,
      system:     ATLAS_SYSTEM_PROMPT,
      messages:   [{ role: "user", content: command }],
    }),
    signal: AbortSignal.timeout(28_000),
  });

  if (!res.ok) {
    throw new Error(`Anthropic API error: ${res.status}`);
  }

  const data = await res.json();
  const text = data.content?.[0]?.text ?? "No response from Atlas.";
  return { text, provider: "anthropic", model: ANTH_MODEL, simulated: false };
}

async function callOpenAI(command: string): Promise<AIResponse> {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${OAI_KEY}`,
      "Content-Type":  "application/json",
    },
    body: JSON.stringify({
      model:      OAI_MODEL,
      max_tokens: 600,
      messages: [
        { role: "system",  content: ATLAS_SYSTEM_PROMPT },
        { role: "user",    content: command },
      ],
    }),
    signal: AbortSignal.timeout(28_000),
  });

  if (!res.ok) {
    throw new Error(`OpenAI API error: ${res.status}`);
  }

  const data = await res.json();
  const text = data.choices?.[0]?.message?.content ?? "No response from Atlas.";
  return { text, provider: "openai", model: OAI_MODEL, simulated: false };
}

async function callOllama(command: string): Promise<AIResponse> {
  const res = await fetch(`${OLMA_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model:    OLMA_MODEL,
      messages: [
        { role: "system", content: ATLAS_SYSTEM_PROMPT },
        { role: "user",   content: command },
      ],
      stream: false,
    }),
    signal: AbortSignal.timeout(60_000),
  });

  if (!res.ok) {
    throw new Error(`Ollama API error: ${res.status}`);
  }

  const data = await res.json();
  const text = data.message?.content ?? "No response from Atlas.";
  return { text, provider: "ollama", model: OLMA_MODEL, simulated: false };
}

function simulatedResponse(command: string): AIResponse {
  // Graceful fallback used when no AI provider is configured.
  // Identical to the existing pattern-matched strings in atlas-command.tsx.
  const c = command.toLowerCase();
  let text = "Atlas standing by. No AI provider configured. Set AI_PROVIDER and API key in .env.local to enable real responses.";
  if (c.includes("status") || c.includes("health"))
    text = "All systems nominal.\n\n• Chief Officer: ACTIVE\n• 7 workers on STANDBY\n• 0 tasks in pipeline\n• Approval gates: armed\n• External actions: blocked\n• Local-only mode: ON\n\n[SIMULATED — configure AI_PROVIDER to enable real responses]";
  if (c.includes("help") || c.includes("?"))
    text = "Available commands: status, mission, research, build, workers, idea, help\n\n[SIMULATED — configure AI_PROVIDER to enable real responses]";
  return { text, provider: "simulated", model: "none", simulated: true };
}
```

---

### New file: `src/app/api/atlas/chat/route.ts`

```typescript
import { NextRequest, NextResponse } from "next/server";
import { askAtlas } from "@/lib/ai-provider";

export async function POST(req: NextRequest) {
  try {
    const { command } = await req.json();

    if (!command?.trim()) {
      return NextResponse.json({ error: "Command required" }, { status: 400 });
    }

    const result = await askAtlas(command.trim());

    return NextResponse.json({
      text:      result.text,
      provider:  result.provider,
      model:     result.model,
      simulated: result.simulated,
    });

  } catch (err: unknown) {
    console.error("[atlas/chat] Error:", err);
    // Never crash the UI — return a graceful error message as Atlas text
    return NextResponse.json({
      text:      "Atlas is temporarily unreachable. Please try again.",
      provider:  "error",
      model:     "none",
      simulated: true,
    });
  }
}
```

---

### Modified file: `src/components/views/atlas-command.tsx`

Only `CommandInterface` changes. Replace `getResponse(cmd)` with:

```typescript
const getAtlasResponse = async (cmd: string): Promise<string> => {
  try {
    const res = await fetch("/api/atlas/chat", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ command: cmd }),
      signal:  AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error("API error");
    const data = await res.json();
    return data.text ?? "No response from Atlas.";
  } catch {
    return "Atlas is temporarily unreachable. Check your connection and try again.";
  }
};
```

And in `handleSubmit`, replace the synchronous `getResponse(cmd)` call with:

```typescript
const handleSubmit = useCallback(async () => {
  if (!input.trim() || thinking) return;
  const cmd = input.trim();
  setInput("");
  setOutput((prev) => [...prev, { role: "user", text: cmd }]);
  setThinking(true);
  onCommandSubmit?.(cmd);
  const response = await getAtlasResponse(cmd);
  setThinking(false);
  setOutput((prev) => [...prev, { role: "atlas", text: response }]);
}, [input, thinking, onCommandSubmit]);
```

The thinking delay (`setTimeout 1800ms`) is replaced by actual API round-trip time (~500ms–2s for Claude Sonnet).

---

### New file: `.env.local` (create manually, never commit)

```
# Atlas AI Provider Configuration
# This file is gitignored. Never commit it. Never expose these values to the frontend.

AI_PROVIDER=anthropic
ANTHROPIC_API_KEY=sk-ant-...
ANTHROPIC_MODEL=claude-sonnet-4-6

# Optional fallback (uncomment to use OpenAI instead)
# AI_PROVIDER=openai
# OPENAI_API_KEY=sk-...
# OPENAI_MODEL=gpt-4o-mini

# Optional local model (uncomment to use Ollama — free, private, no API key)
# AI_PROVIDER=ollama
# OLLAMA_BASE_URL=http://localhost:11434
# OLLAMA_MODEL=llama3
```

---

## Safe Behaviour Specification for Step 78

| Scenario | Behaviour |
|----------|----------|
| `AI_PROVIDER` not set | Falls back to simulated responses — UI never crashes |
| API key wrong/expired | Route catches error, returns graceful text "unreachable" |
| API call > 28s | `AbortSignal.timeout(28_000)` terminates request, returns error text |
| API returns empty response | Defaults to "No response from Atlas." |
| Response > 4000 chars | UI scrolls — no truncation needed (max_tokens=600 ensures this won't happen) |
| No network | Caught by fetch error handler — graceful text |
| User spams Enter | `thinking` state gate blocks submit while processing |
| Worker dispatch | NOT implemented — text only, no tool calls |
| External actions | NOT implemented — Atlas is read-only in this step |
| OAuth | NOT implemented in this step |

---

## Future OAuth Architecture (Step 80+)

OAuth must be built as a separate, parallel layer. It gives Atlas permission to access external services. It does NOT replace the AI provider — both layers are needed simultaneously.

### Proposed route structure

```
src/app/api/
├── atlas/
│   ├── chat/route.ts         ← Step 78: AI responses (text only)
│   └── tools/route.ts        ← Step 80+: approved tool execution
│
├── oauth/
│   ├── google/
│   │   ├── route.ts          ← Step 81: initiate Google OAuth flow
│   │   └── callback/route.ts ← Step 81: handle OAuth callback, store token
│   ├── github/
│   │   ├── route.ts
│   │   └── callback/route.ts
│   ├── slack/
│   │   ├── route.ts
│   │   └── callback/route.ts
│   └── notion/
│       ├── route.ts
│       └── callback/route.ts
│
├── tools/
│   ├── calendar/route.ts     ← Step 82+: Google Calendar read/write
│   ├── gmail/route.ts        ← Step 82+: Gmail draft/send
│   ├── github/route.ts       ← Step 82+: GitHub repo operations
│   └── slack/route.ts        ← Step 82+: Slack message send
│
└── approvals/route.ts        ← Already exists — gate before any external action
```

### OAuth token storage

OAuth tokens must be stored server-side only — never in localStorage, never in cookies accessible to JavaScript:
- Option A (local): SQLite via `src/lib/db.ts` with an `oauth_tokens` table (encrypted at rest via Node crypto)
- Option B (future): Supabase with row-level security

### Approval gate flow

```
Atlas AI thinks → proposes tool action
    ↓
Approval gate (/api/approvals) → user sees proposed action
    ↓ (if approved)
OAuth token retrieved server-side → tool call executed
    ↓
Result returned to Atlas → Atlas responds with outcome
```

The user must explicitly approve every external action. This is non-negotiable.

---

## Security Warnings

| Risk | Mitigation |
|------|-----------|
| API key in `.env.local` | ✅ Gitignored by default in Next.js. Never reference `process.env.ANTHROPIC_API_KEY` in any `"use client"` file — TypeScript will compile it in but Next.js will strip server-only vars unless explicitly exposed via `NEXT_PUBLIC_` prefix |
| API key accidentally exposed via NEXT_PUBLIC_ prefix | ✅ All AI key env vars use plain names (no `NEXT_PUBLIC_`) — they CANNOT reach the browser |
| Prompt injection via user command | ⚠️ Low risk for local-only: user controls their own instance. For multi-user, add input sanitization and system prompt injection protection |
| Unbounded API spend on spam | ✅ Mitigated by: `thinking` gate (one request at a time), `max_tokens: 600`, `AbortSignal.timeout` |
| OAuth token theft | ✅ Tokens stored server-side in SQLite only (future step) — never in browser storage |
| Cross-site request forgery on tool routes | ✅ Add `Origin` header check on all `/api/tools/*` routes (future step) |

---

## Testing Plan for Step 78

1. **No API key configured**: set `.env.local` with `AI_PROVIDER=anthropic` but no key → confirm UI shows "No AI provider configured" gracefully
2. **Valid key**: add real key → submit "status" → confirm real Claude response in terminal
3. **Timeout test**: set `ANTHROPIC_API_KEY=invalid` → confirm 28s timeout hits gracefully, UI shows error text not blank/crash
4. **Spam test**: hammer Enter 10 times → confirm only 1 request in flight (thinking gate)
5. **Long command**: submit 500-char command → confirm no crash
6. **Build test**: `npm run build` → zero errors (no server-side imports in client components)

---

## Rollback Plan

The `getResponse()` fallback pattern is preserved in `ai-provider.ts` as `simulatedResponse()`. To roll back:
1. Remove `ANTHROPIC_API_KEY` from `.env.local`
2. Set `AI_PROVIDER=` (empty or remove line)
3. App immediately returns to simulated responses — no code change needed

---

## Implementation Order for Step 78

1. Create `src/lib/ai-provider.ts`
2. Create `src/app/api/atlas/chat/route.ts`
3. Create `.env.local` with real API key
4. Update `CommandInterface` in `atlas-command.tsx` — make `handleSubmit` async, replace `getResponse()` with `fetch("/api/atlas/chat")`
5. Test with no key (should fall back gracefully)
6. Test with real key
7. `npm run build` — confirm zero errors
8. Note: DO NOT add `NEXT_PUBLIC_` prefix to any AI key env vars

---

## Updated Readiness Percentages

| Area | % | Change | Notes |
|------|---|--------|-------|
| **Atlas real AI response readiness** | **85%** | NEW | Plan complete; implementation is 1–2 hours in Step 78 |
| **Atlas future OAuth/tool access readiness** | **15%** | NEW | Architecture designed; no code written yet |
| **Atlas cinematic UI readiness** | **86%** | — | Unchanged from Step 76 |
| **Atlas Mission Control readiness** | **58%** | +2% | Architecture for real responses now planned and de-risked |
| **Commercial launch readiness** | **42%** | +2% | Real AI responses would push this to ~55% on completion |
