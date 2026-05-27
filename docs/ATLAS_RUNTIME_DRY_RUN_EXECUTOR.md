# Atlas Runtime Dry-Run Executor Preview

> Status: **SIMULATION PREVIEW ACTIVE (Step 157)**  
> Location: Inside `ExecutionReadinessDashboard` — visible after Human Sign-Off completion  
> Component: `RuntimeDryRunExecutorPanel` in `atlas-command.tsx`  
> Context builder: `buildRuntimeDryRunContext()` in `atlas-command.tsx`  
> API: `/api/atlas/worker-preview` — SSE streaming (existing endpoint)  
> Dry-Run Preview Readiness: 20%  
> No execution. No tools. No runtime process. No external side effects.

---

## Purpose

The Runtime Dry-Run Executor Preview allows a human to select a worker and describe a task, then see an AI-generated simulation of what that worker *would* produce if execution were enabled.

This is not execution. This is a planning and review tool — the output is an AI draft that:
- Describes how the worker would approach the task
- Identifies what inputs and tools it would need
- Surfaces risks and unknowns
- Explicitly confirms it performed no real actions

The dry-run preview exists to help assess worker readiness and task clarity before committing to any future execution configuration.

---

## What the Dry-Run Preview Does

- Accepts a worker selection (from the worker registry)
- Accepts a task/brief description (free text, optionally prefilled from Worker Briefs output)
- Sends context to `/api/atlas/worker-preview` with the full planning pipeline context
- Streams the simulated response using SSE
- Presents 10-section structured output
- Allows human review decisions: Approve as Preview / Needs Revision / Reject / Clear

**The output is AI-generated planning text.** It is not a task execution record.

---

## What the Dry-Run Preview Does NOT Do

| What it does NOT do | Why |
|---------------------|-----|
| Execute any task | Execution Gate is locked |
| Call any tools | `toolsAllowed: false` in the API payload |
| Browse the web | No browser tool connected |
| Send messages | No messaging integration connected |
| Write files | No filesystem access |
| Make API calls | No external integrations connected |
| Dispatch the worker | `executionEnabled: false` on all workers |
| Produce a real result | Output is explicitly simulated/AI-drafted |

---

## Output Structure (10 Sections)

The dry-run prompt instructs the AI to produce exactly 10 sections:

1. **Simulated Worker** — which worker agent is being simulated
2. **Simulated Task** — the task as understood by the worker
3. **Draft Output** — what the worker would produce
4. **Assumptions** — what the worker is assuming about the environment
5. **Inputs Missing** — what data or context the worker would need but doesn't have
6. **Tools That Would Be Needed Later** — tools required for real execution
7. **Risks / Watchouts** — potential failure modes and concerns
8. **Human Review Needed** — specific decisions that require human input
9. **What Was NOT Done** — explicit list of actions not taken
10. **Safety Note** — confirms: no execution, no tools used, no external actions, worker remains locked

---

## Context Builder (`buildRuntimeDryRunContext`)

The helper constructs `missionDesc` and `extraContext` passed to the API:

| Field | Content |
|-------|---------|
| Dry-run simulation constraints | Instructions prohibiting execution, tool use, external actions |
| Selected task/brief | User-provided text (up to 1,000 chars) |
| Worker charter | Role, skills, outputs, restrictions, `executionEnabled: false` |
| Task board context | Truncated output from task board pipeline stage |
| Worker briefs context | Truncated output from worker briefs pipeline stage |
| Tool access constraints | Truncated output from tool access review stage |
| Execution gate constraints | Truncated output from gate review stage |

Total `extraContext` is capped at 7,000 characters (API limit).

---

## Review Controls

After a dry-run preview is generated, four review states are available:

| Decision | Meaning |
|----------|---------|
| Approve as Preview | Output reviewed and accepted for planning purposes only. NOT executable. |
| Needs Revision | Output needs rework before it could even be considered for future execution planning. |
| Reject Preview | Output is not useful or is incorrect. |
| Clear Decision | Remove the current review decision. |

**Approved as preview does not unlock execution.** Workers remain locked. Execution Gate remains closed. The approval is a planning/review signal only.

---

## Activity Feed Events

| Event | Trigger |
|-------|---------|
| `Runtime dry-run preview requested — simulation only, no execution` | Generate button clicked |
| `Runtime dry-run preview generated — no execution performed` | Stream completed successfully |
| `Runtime dry-run preview cancelled` | Cancel button clicked |
| `Runtime dry-run preview failed — no execution performed` | Stream error |
| `Runtime dry-run preview approved as preview only — not executable` | Approve as Preview clicked |
| `Runtime dry-run preview marked needs revision` | Needs Revision clicked |
| `Runtime dry-run preview rejected` | Reject Preview clicked |
| `Runtime dry-run preview decision cleared` | Clear Decision clicked |

---

## Readiness Impact

The addition of the dry-run preview panel updates the Runtime Sandbox readiness:

| Dimension | Before Step 157 | After Step 157 |
|-----------|----------------|----------------|
| Dry-Run Preview | 0% | 20% |
| Overall Sandbox | 15% | 20% |

Status remains: **NOT READY — DESIGN / SIMULATION ONLY**

---

## Future Path Toward Real Dry-Run Runner

The current preview is AI simulation — it does not run any actual worker logic. A real dry-run runner (Stage 2 of the Runtime Sandbox staged path) would:

1. Accept a real task dispatch from the worker queue
2. Run the worker in an isolated sandbox with all external calls intercepted
3. Capture the worker's *intended* actions (without executing them)
4. Return a structured report of what *would have happened*
5. Require explicit human approval before any real execution proceeds

This is a substantial engineering effort requiring secure sandboxing, tool interception, and worker runtime infrastructure — none of which is implemented.

---

## Current Status

> As of Step 157, the dry-run executor preview is a **simulation tool only**.
>
> No worker has executed any task. No tool has been called. No external action has been taken.
> The Execution Gate remains locked. All workers have `executionEnabled: false`.
>
> The "Approved as Preview" decision is a planning review marker. It does not unlock anything.
