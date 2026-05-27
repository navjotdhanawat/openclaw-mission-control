# Atlas Worker Registry Architecture
Date: 2026-05-22

---

## Purpose

The Worker Registry is the formal catalogue of all AI agents that Atlas can delegate work to. It exists as a typed, inspectable data structure — not a running process.

Before execution can happen, the registry must exist. This document describes how the registry is designed, how future delegation will work, and why these layers exist in this order.

---

## Current State (Step 105)

The registry is **read-only architecture**. Every worker has:

```
executionEnabled: false
```

No worker can:
- Execute code
- Write files
- Call external APIs
- Send messages
- Access production data
- Dispatch sub-agents

The registry is a contract definition, not an execution engine.

---

## Worker Schema

```typescript
interface Worker {
  id:                 string;           // unique slug
  name:               string;           // display name
  role:               string;           // short role label
  division:           string;           // team/department
  description:        string;           // what this worker does
  brainPromptSummary: string;           // the system prompt premise
  skills:             string[];         // capabilities this worker has
  toolsAllowed:       string[];         // placeholder tool names (not connected)
  requiresApproval:   boolean;          // true = cannot act without human confirmation
  executionEnabled:   boolean;          // master kill switch — false until explicitly enabled
  autonomyLevel:      AutonomyLevel;    // NONE | ASSISTED | SUPERVISED | AUTONOMOUS
  outputs:            string[];         // types of output this worker produces
  restrictions:       string[];         // explicit limitations
  currentStatus:      WorkerStatus;     // REGISTERED | OFFLINE | STANDBY | READY | ACTIVE
  readiness:          number;           // 0–100 capability estimate
  color:              string;           // HUD accent color
  icon:               string;           // lucide icon name
}
```

---

## Autonomy Levels

| Level | Meaning |
|-------|---------|
| `NONE` | Worker is defined but cannot be activated under any conditions |
| `ASSISTED` | Worker drafts output; human reviews and applies |
| `SUPERVISED` | Worker executes within a bounded scope; human monitors and can abort |
| `AUTONOMOUS` | Worker executes independently within pre-approved boundaries |

All workers are currently `ASSISTED` or `SUPERVISED`. No worker is `AUTONOMOUS`.

---

## Worker Status States

| Status | Meaning |
|--------|---------|
| `REGISTERED` | Worker is catalogued but not yet configured |
| `OFFLINE` | Worker was previously active, now unavailable |
| `STANDBY` | Worker is configured and waiting for a task |
| `READY` | Worker has an assigned task and is cleared to begin |
| `ACTIVE` | Worker is currently processing |

`READY` and `ACTIVE` do NOT mean execution is enabled. `executionEnabled: false` always takes precedence.

---

## Registered Workers (17)

| Worker | Division | Autonomy | Approval Required |
|--------|----------|----------|-------------------|
| Atlas (Orchestrator) | Core | ASSISTED | No |
| Chief Strategy Officer | Leadership | SUPERVISED | Yes |
| Product Manager | Product | ASSISTED | Yes |
| Research Agent | Research | SUPERVISED | No |
| Financial Agent | Finance | ASSISTED | Yes |
| Legal Agent | Legal | ASSISTED | Yes |
| Architect Agent | Engineering | SUPERVISED | Yes |
| Developer Agent | Engineering | SUPERVISED | Yes |
| QA Agent | Engineering | SUPERVISED | No |
| DevOps Agent | Engineering | SUPERVISED | Yes |
| Marketing Agent | Marketing | ASSISTED | Yes |
| Sales Agent | Sales | ASSISTED | Yes |
| Content Agent | Marketing | ASSISTED | No |
| Design Agent | Product | ASSISTED | No |
| Operations Agent | Operations | ASSISTED | No |
| Support Agent | Support | ASSISTED | No |
| Data Analyst | Data | SUPERVISED | No |

---

## Future Delegation Architecture

### Step 1 (current): Registry foundation
- Workers are defined with full schemas
- UI renders dynamic worker cards from registry
- Click-to-inspect detail panel shows capabilities and restrictions
- No execution possible

### Step 2: Task assignment
- Missions in DB pipeline get assigned to a worker by human
- Worker receives a task brief (not yet a prompt)
- Status transitions: STANDBY → READY
- Still no execution

### Step 3: Supervised execution (single worker)
- Human explicitly clicks "Execute" for a specific task + worker pair
- Worker receives task brief as a system-prompt-injected API call
- Output is returned as a draft — not applied automatically
- Human reviews and applies (or discards)
- Execution gate: requiresApproval check + executionEnabled check

### Step 4: Pipeline execution
- Multiple workers form a pipeline: Research → Architect → Developer → QA
- Each stage produces output that the next stage receives as input
- Human approval gate between each stage
- No worker proceeds without the previous stage being human-approved

### Step 5: Supervised autonomy
- Workers with `autonomyLevel: "SUPERVISED"` may execute within pre-approved boundaries
- An approval record must exist in the approval queue before execution begins
- Atlas monitors execution and can abort at any stage

---

## Future Approval Gate

Before any execution, the following checks must pass:

```
1. worker.executionEnabled === true        (master kill switch)
2. approval record exists in DB            (explicit human sign-off)
3. task.status === "approved"              (per-task approval)
4. worker.requiresApproval === false       (or explicit override)
   OR human has confirmed this session
```

If any check fails, execution is blocked. The worker returns to STANDBY.

---

## Future Tool Access

Tools are currently placeholder strings in `toolsAllowed`. Future integration:

```typescript
// Placeholder (now):
toolsAllowed: ["read_file", "write_file", "search_web"]

// Future (when connected):
toolsAllowed: [
  { name: "read_file",  scope: "project_dir_only", maxBytes: 50000 },
  { name: "write_file", scope: "output_dir_only",  requiresApproval: true },
  { name: "search_web", scope: "read_only",         maxRequests: 10 },
]
```

Each tool will have:
- Scope restriction (what paths/domains it can touch)
- Rate limits
- Approval requirements
- Audit logging

---

## Future Worker Swarms

For complex missions, multiple workers may run in parallel:

```
Mission: "Build SaaS MVP"
  ├── Research Agent     → market analysis (parallel)
  ├── Financial Agent    → unit economics  (parallel)
  └── Architect Agent    → system design   (parallel)
        ↓ (after human review of all three)
  ├── Developer Agent    → implementation  (sequential)
  └── QA Agent           → test suite      (sequential)
        ↓ (after human review)
  └── DevOps Agent       → deployment plan (sequential)
```

Swarm coordination rules:
- Parallel workers may not read each other's in-progress output
- Each worker receives only the inputs relevant to its task
- Swarm result is assembled by Atlas after all workers complete
- Human approval required before any stage advances

---

## Future Execution Pipeline Integration

The full pipeline from command to execution:

```
Atlas Command Interface
  ↓ (human types command)
Mission created in UI queue (localStorage)
  ↓ (human clicks → PIPELINE)
Mission promoted to DB (SQLite via POST /api/missions)
  ↓ (human creates task on dashboard)
Task assigned to worker on dashboard
  ↓ (human clicks Execute — future)
Approval record checked
  ↓ (approval confirmed)
Worker receives task brief via API call
  ↓ (worker executes in supervised scope)
Output returned as draft
  ↓ (human reviews draft)
Output applied or discarded
  ↓ (human marks task complete)
Mission pipeline advances to next stage
```

Every arrow with a `(human ...)` annotation is a mandatory human gate.
No gate may be bypassed automatically.

---

## Why Registry Exists Before Execution

The registry is the contract. It forces explicit definition of:

1. **What each worker can do** — before giving it tools
2. **What each worker cannot do** — before connecting it to data
3. **What approval is required** — before any action is taken
4. **What outputs it produces** — before downstream workers consume them

Building the registry first means execution, when it arrives, slots into a defined structure rather than being bolted on. The registry is also the foundation for audit trails — every action can reference the worker contract that was active at the time.

---

## Safety Invariants (Non-Negotiable)

These must hold at all times, regardless of step:

1. `executionEnabled: false` is the default — changing it requires explicit code change, not a UI toggle
2. No worker may call external APIs without an approved tool scope
3. No worker may read or write user data without explicit task scope
4. All worker outputs are drafts until human-applied
5. The approval gate cannot be bypassed by any worker or pipeline automation
6. Atlas the orchestrator has no execution authority — it routes, it does not act
