# Atlas Runtime Sandbox

> Status: **DESIGN SHELL ONLY (Step 156)**  
> Overall readiness: 15% — NOT READY  
> Model: `src/lib/atlas-runtime-sandbox.ts`  
> Panel: `RuntimeSandboxShellPanel` in `atlas-command.tsx` — appears after Human Sign-Off completion  
> No execution. No runtime process. No tool calls. No integrations connected.

---

## Purpose

The Runtime Sandbox is the planned future execution environment for Atlas worker agents. It is the layer between the planning pipeline (which is complete) and real execution (which is intentionally disabled).

The sandbox defines:
- Where worker tasks would be queued and dispatched
- How tool calls would be mediated and audited
- How human approval checkpoints would operate
- How errors would be contained
- How the kill switch would halt everything

**None of this is active.** The sandbox is currently a design shell: the architecture is defined and the panel is visible after sign-off completion, but no runtime process runs, no workers execute, and no tools are connected.

---

## Why Runtime Comes After Planning/Sign-Off

The Atlas pipeline has a deliberate sequencing requirement:

1. **Planning phase** — Concept → Blueprint → Departments → Synthesis → Execution Blueprint → Task Board → Worker Briefs → Tool Access Review → Gate Review
2. **Human sign-off** — 7-confirmation closure of the planning phase. Does NOT enable execution.
3. **Export** — Sign-off manifest + readiness report available for local download.
4. **Runtime design** ← *We are here (Step 156)*
5. **Runtime configuration** — Future step
6. **Limited execution** — Future step, gated

The separation exists because:
- Planning is safe (no side effects, all local, AI-only output review)
- Runtime involves real tool calls, real file operations, real API calls — requires explicit separate approval
- Human sign-off only covers the planning decisions, not the execution risk profile

---

## Current Status: All Components Disabled

| Component | Status | Risk | Blocked Reason |
|-----------|--------|------|----------------|
| Worker Queue | NOT_CONFIGURED | HIGH | No runtime configured. Worker dispatch disabled. |
| Task Runner | LOCKED | CRITICAL | Execution Gate locked. Worker runtime not connected. |
| Tool Proxy | NOT_CONFIGURED | HIGH | No tools connected. Tool proxy not configured. |
| Human Approval Gate | DESIGN_ONLY | MEDIUM | Gate mechanism designed but no runtime to attach to. |
| Audit Log | NOT_CONFIGURED | LOW | No runtime to log. Log sink not configured. |
| Dry-Run Executor | DESIGN_ONLY | LOW | Dry-run mode designed. Awaiting runtime wiring. |
| Rollback / Kill Switch | DESIGN_ONLY | MEDIUM | No active workers. Kill switch is a no-op until runtime is live. |
| Runtime Permissions | NOT_CONFIGURED | HIGH | Permission schema not defined. No workers active. |
| Output Review | DESIGN_ONLY | LOW | No output to review. Workers not running. |
| Error Containment | DESIGN_ONLY | MEDIUM | No active errors. Containment logic designed but dormant. |

**10 components defined. 0 active. 0 connected. 0 executing.**

---

## Readiness Scores

| Dimension | Score |
|-----------|-------|
| Architecture Defined | 20% |
| Worker Queue | 0% |
| Task Runner | 0% |
| Tool Proxy | 0% |
| Human Approval Gate | 0% |
| Audit Log | 0% |
| Kill Switch | 0% |
| **Overall Runtime Sandbox Readiness** | **15%** |

Status: **NOT READY — DESIGN SHELL ONLY**

---

## Staged Implementation Path

The runtime sandbox must be enabled in stages. Each stage requires explicit human review before proceeding.

| Stage | Description | Status |
|-------|-------------|--------|
| 1 | Design shell — architecture defined, all disabled | ✅ Done (Step 156) |
| 2 | Dry-run executor — simulates tasks, no real side-effects | ⛔ Not started |
| 3 | Local-only worker queue — tasks queued but not dispatched externally | ⛔ Not started |
| 4 | Audit logs — records all worker decisions and intents | ⛔ Not started |
| 5 | Read-only integrations — workers can read from tools but not write | ⛔ Not started |
| 6 | Draft-only integrations — workers can create drafts awaiting human approval | ⛔ Not started |
| 7 | Gated limited execution — specific actions enabled after per-action human review | ⛔ Not started |

**No stage beyond Stage 1 is planned for Atlas Mission Control without explicit human approval at the gate.**

---

## Explicit Safety Statement

> **As of Step 156, no execution is enabled.**
>
> The Runtime Sandbox Shell is a visual architecture preview only. No worker agent has executed any task. No tool has been called. No external action has been taken. The Execution Gate remains locked. The `executionEnabled` flag is `false` and has never been set to `true`.
>
> The Runtime Sandbox Shell panel appearing after sign-off is informational — it shows what a future execution environment would look like, not what is currently running.

---

## Panel Visibility

`RuntimeSandboxShellPanel` renders inside `ExecutionReadinessDashboard` after `signOffComplete === true`. It is collapsible and fires a single activity feed event on mount: `"Runtime Sandbox Shell viewed — no execution enabled"`.

It contains:
- Safety badges (DESIGN ONLY / RUNTIME NOT CONNECTED / NO EXECUTION / WORKERS LOCKED / TOOLS NOT CONNECTED)
- Readiness score grid
- 10-component grid (each expandable to show purpose, capabilities, blocked reason)
- 5 future configuration buttons (all disabled)
- Safety footer
