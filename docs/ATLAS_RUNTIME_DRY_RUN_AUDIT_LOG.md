# Atlas Runtime Dry-Run Audit Log

> Status: **ACTIVE — SESSION LOCAL (Step 158)**  
> Location: Inside `ExecutionReadinessDashboard` — visible after Human Sign-Off completion  
> Component: `RuntimeDryRunAuditLogPanel` in `atlas-command.tsx`  
> State: `dryRunAuditRecords` lifted to `ExecutionReadinessDashboard`  
> Storage: Session memory only — no DB write, no localStorage, no external sync  
> Audit Log Readiness: 20%  
> Overall Sandbox Readiness: 23%  
> No execution. No tools. No runtime process. No external side effects.

---

## Purpose

The Runtime Dry-Run Audit Log records every completed dry-run preview and all subsequent review decisions made during the current browser session.

It provides a traceable, read-only record of:
- Which worker was simulated
- What task was described
- A preview of the simulated output
- The human review decision and when it was made
- Safety flag confirmation (no execution, no tools, gate locked)

**This is not an execution log.** No worker has executed any task. The audit log records AI-generated simulations and human planning decisions only.

---

## What the Audit Log Records

| Field | Source |
|-------|--------|
| `id` | UUID assigned at dry-run generate start (`crypto.randomUUID()`) |
| `createdAt` | ISO timestamp when stream completes (`DONE`) |
| `updatedAt` | ISO timestamp, updated when review decision changes |
| `conceptName` | From `blueprint.conceptName` |
| `workerId` | Selected worker ID |
| `workerName` | Selected worker name |
| `taskText` | Task brief text (truncated to 400 chars) |
| `outputPreview` | Simulated output (truncated to 800 chars) |
| `provider` | AI provider from stream `meta` event |
| `model` | AI model from stream `meta` event |
| `simulated` | Always `true` — this is a simulation, not real execution |
| `decision` | `NOT_REVIEWED` → updated when human reviews |
| `decisionAt` | ISO timestamp set when human makes a non-`NOT_REVIEWED` decision |
| `safetyFlags` | All hardcoded: `executionPerformed: false`, `toolsUsed: false`, `externalActions: false`, `workerRuntimeConnected: false`, `executionGateLocked: true` |

---

## Record Lifecycle

1. **Generate pressed** — `runIdRef.current = crypto.randomUUID()`, `auditedRef.current = false`
2. **Stream completes (`DONE`)** — if `!auditedRef.current` and output exists: create `RuntimeDryRunAuditRecord`, call `onAuditRecord(rec)`, set `auditedRef.current = true`
3. **Human reviews** — `handleDecision(d)` calls `onDecisionUpdate(runIdRef.current, d, decisionAt)` → audit record `decision` and `decisionAt` updated, `updatedAt` refreshed
4. **Clear pressed** — `runIdRef.current = ""`, `auditedRef.current = false` — no record deletion, only future records are prevented

**Duplicate protection**: `auditedRef` boolean prevents a second audit record for the same run even if the stream loop fires done logic more than once. Records are created at most once per `runIdRef.current` value.

---

## State Architecture

Audit state is lifted to `ExecutionReadinessDashboard` (not the main component) because both `RuntimeDryRunExecutorPanel` and `RuntimeDryRunAuditLogPanel` are rendered inside it. This avoids prop drilling through the main component.

```typescript
// In ExecutionReadinessDashboard:
const [dryRunAuditRecords, setDryRunAuditRecords] = useState<RuntimeDryRunAuditRecord[]>([]);

const handleNewAuditRecord = useCallback((record: RuntimeDryRunAuditRecord) => {
  setDryRunAuditRecords(prev => [record, ...prev]);
}, []);

const handleDecisionUpdate = useCallback((id: string, decision: RuntimeDryRunDecision, decisionAt: string | undefined) => {
  setDryRunAuditRecords(prev => prev.map(r =>
    r.id === id ? { ...r, decision, decisionAt, updatedAt: new Date().toISOString() } : r
  ));
}, []);
```

---

## Panel: RuntimeDryRunAuditLogPanel

Rendered inside `ExecutionReadinessDashboard` directly below `RuntimeDryRunExecutorPanel`, visible when `signOffComplete === true`.

### Summary grid

Shows four counts at a glance:
- Total dry-run previews this session
- Not Reviewed
- Approved as Preview
- Needs Revision / Rejected (combined)

### Record cards

Each completed dry-run appears as a card with:
- Worker name + concept name
- Decision badge (colour-coded by decision)
- `createdAt` timestamp
- Expand/collapse toggle
- **Copy Record JSON** — copies full `RuntimeDryRunAuditRecord` to clipboard
- **Copy Output Text** — copies the `outputPreview` to clipboard

Expanded card shows:
- Task text (full, up to 400 chars)
- Output preview (up to 800 chars, with truncation note if text was cut)
- Safety flags row (all confirming no execution)
- `decisionAt` if decision has been set

### Clear Session Audit Log

Two-step confirmation:
1. First click: button changes to **Confirm Clear**
2. Second click: calls `onClear()` → `setDryRunAuditRecords([])`, fires feed event

**Safety rule**: Clearing removes records from session memory only. No DB records to clear. No archive impact.

---

## Activity Feed Events

| Event | Trigger |
|-------|---------|
| `Runtime dry-run audit record created` | Stream completes, record added |
| `Runtime dry-run audit log cleared` | Two-step clear confirmed |

Decision events are fired by `RuntimeDryRunExecutorPanel` (see `ATLAS_RUNTIME_DRY_RUN_EXECUTOR.md`).

---

## Session Scope

The audit log lives in React state (`useState`). It is:
- **Not persisted** to localStorage, IndexedDB, or any backend
- **Not exported** automatically (individual records can be copied as JSON)
- **Cleared** on page refresh or when the user explicitly clears

If the user navigates away and returns, the audit log will be empty. This is intentional — session-local audit only.

---

## Readiness Impact

| Dimension | Before Step 158 | After Step 158 |
|-----------|----------------|----------------|
| Audit Log | 0% | 20% |
| Overall Sandbox | 20% | 23% |

Status remains: **NOT READY — DESIGN / SIMULATION ONLY**

The audit log records planning activity. It does not represent any form of execution capability.

---

## Current Status

> As of Step 158, the dry-run audit log is a **session-local planning record only**.
>
> No worker has executed any task. No tool has been called. No external action has been taken.
> The Execution Gate remains locked. All workers have `executionEnabled: false`.
>
> Audit records are AI simulation records. "Approved as Preview" decisions are planning markers only.
> They do not unlock execution, enable workers, or change any runtime gate status.
