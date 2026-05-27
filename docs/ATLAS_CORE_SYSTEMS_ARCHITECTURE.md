# Atlas Core Systems Architecture

> Version: Step 123 — Architecture Layer 1  
> Status: Planning — no live execution  
> Execution gate: LOCKED

---

## Vision

Atlas is a full AI Work Factory and AI life-business operating system.  
It accepts ideas, delegates to specialist departments, synthesises outputs, requests human approval, and — when unlocked — executes.

The layers:

```
IDEA → ANALYSIS → DELEGATION → SYNTHESIS → APPROVAL → EXECUTION
       (Atlas)    (Workers)    (Atlas)     (Human)    (LOCKED)
```

---

## Layer Map

### Layer 0 — Infrastructure (Current)
- Next.js App Router, SQLite, SSE streaming
- 17 worker charters registered
- Execution gate hard-locked (executionEnabled: false on all workers)
- AI provider: Anthropic / OpenAI / Ollama / simulated

### Layer 1 — Core Architecture (This Step)
- Brain Routing / cost-tier assignment (`atlas-brain-routing.ts`)
- Integration Guardrail Matrix (`atlas-integrations.ts`)
- Worker Spawn Architecture (`atlas-worker-spawning.ts`)
- Memory Vault architecture plan
- Voice/avatar performance plan

### Layer 2 — Integration Scaffolding (Next)
- Google OAuth scaffolding (read-only, draft only)
- Local file vault connection
- Memory vault first write (Atlas notes → local Markdown)
- Worker spawn UI (propose → review → approve)

### Layer 3 — Execution Gate Phase 1 (Future)
- First worker unlocked: Atlas orchestrator only
- Mission → execution pipeline with single-step approval
- Gmail: draft-only integration live
- Calendar: read-only integration live

### Layer 4 — Selective Automation (Future)
- Worker-level execution enables per mission type
- Approval rules per integration
- Spend limits enforced
- Audit log for all actions

### Layer 5 — Full Orchestration (Future)
- All department workers active
- Voice-first interface
- Memory vault full R/W with approval
- Dynamic worker spawning live

---

## Safety Architecture

All decisions flow through a multi-level approval model:

| Level | Type | Example |
|-------|------|---------|
| 0 | No access | WhatsApp, Stripe |
| 1 | Read-only | Email summaries |
| 2 | Draft-only | Compose email — not sent |
| 3 | Approval per action | Send after human review |
| 4 | Guarded automation | Auto-reply with rules |
| 5 | Full autonomous | NOT PERMITTED |

---

## Brain Routing Summary

Workers are assigned brain tiers to control AI cost:

| Tier | Use | Example Models |
|------|-----|---------------|
| LOCAL_FREE | Formatting, classification | Ollama llama3 |
| LOW_COST | Standard drafts | Claude Haiku, GPT-4o-mini |
| ADVANCED_REASONING | Strategy, synthesis | Claude Sonnet, GPT-4o |
| PREMIUM_CRITICAL | Executive synthesis only | Claude Opus, o3 |
| HUMAN_ONLY | Legal, spend, production | No AI — human gate |

---

## Integration Status

All 11 integrations: NOT_CONNECTED / BLOCKED.  
No OAuth. No credentials. No live connections.  
See `src/lib/atlas-integrations.ts` for full guardrail matrix.

---

## Dynamic Worker Spawning

Atlas may propose new workers when a capability gap is detected.  
All proposals require human approval before activation.  
New workers always start: `executionEnabled: false`, `toolsAllowed: []`.  
See `src/lib/atlas-worker-spawning.ts` for spawn request schema.

---

## Navigation Architecture

| Rail Item | Behaviour | Status |
|-----------|-----------|--------|
| Command Center | Main Atlas interface | Active |
| Task Board | Kanban board | Active |
| Chat | Conversational AI | Active |
| Workers | Agent registry | Active |
| Missions | Mission CRUD | Active |
| Tools | Tools playground | Active |
| Usage | Cost dashboard | Active |
| Safety & Approvals | Approval center | Active |
| Schedules | Cron jobs | Active |
| Logs & Activity | System logs | Active |
| Settings | App settings | Active |
| Build Studio | Code workspace | Locked — coming |
| Finance Hub | Financial dashboard | Locked — coming |
| Reports | Analytics | Locked — coming |
| System Integrations | Integration status | Locked — coming |
| Local Node / Profile | Identity config | Locked — coming |
