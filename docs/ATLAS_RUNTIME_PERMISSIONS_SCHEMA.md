# Atlas Runtime Permissions Schema

> Status: **SCHEMA DESIGN ONLY (Step 159)**  
> Location: Inside `ExecutionReadinessDashboard` — visible after Human Sign-Off completion  
> Component: `RuntimePermissionsSchemaPanel` in `atlas-command.tsx`  
> Model: `RUNTIME_PERMISSION_RULES` + `getRuntimePermissionSummary()` in `src/lib/atlas-runtime-sandbox.ts`  
> Runtime Permissions Readiness: 20%  
> Overall Runtime Sandbox Readiness: 25%  
> No execution. No permissions granted. No tools connected. Execution Gate locked.

---

## Purpose

The Runtime Permissions Schema defines every permission class that a future worker runtime would need to request before taking any action. It establishes:

- What categories of action exist
- What risk level each action carries
- Whether human approval is required before granting
- Whether a tool connection is required to use the permission
- Whether the action is irreversible
- Why every permission is currently blocked

**This is a design document.** No permissions are active. No worker can use any of these permissions. The schema exists so that when runtime enablement is eventually considered, the permission model is already in place.

---

## Permission Categories

| Category | Description |
|----------|-------------|
| `READ_DATA` | Worker reads from files, archives, calendars, or external data sources |
| `DRAFT_OUTPUT` | Worker creates a draft (email, message) without sending — human reviews before any send |
| `WRITE_LOCAL_FILE` | Worker creates or modifies a file in the local project directory |
| `SEND_MESSAGE` | Worker sends a message (email, WhatsApp, SMS) — irreversible once sent |
| `MODIFY_CALENDAR` | Worker creates, updates, or deletes calendar events |
| `UPDATE_DATABASE` | Worker writes or modifies records in a database |
| `CALL_EXTERNAL_API` | Worker makes an outbound API call to an external service |
| `RUN_CODE` | Worker executes a shell command or script on the local machine |
| `DEPLOY_CHANGE` | Worker pushes code or triggers a deployment to a live environment |
| `PROCESS_PAYMENT` | Worker creates payment links or initiates charges |
| `DELETE_OR_ARCHIVE` | Worker permanently deletes files, data, or customer records |
| `LEGAL_OR_FINANCIAL_COMMITMENT` | Worker takes any action creating a legal obligation or financial liability |

---

## Risk Levels

| Level | Meaning | Example |
|-------|---------|---------|
| `LOW` | Limited impact if misused; easily reversed | Read local project file |
| `MEDIUM` | Moderate impact; may affect other people's data | Draft email, read calendar |
| `HIGH` | Significant impact; affects live systems or irreversible | Send email, push to GitHub |
| `CRITICAL` | Severe impact; financial, legal, or permanent | Charge payment, delete customer record |

---

## Permission Status Values

| Status | Meaning |
|--------|---------|
| `NOT_REQUESTED` | Permission has not been requested for any worker |
| `REQUESTED` | Permission has been formally requested — awaiting review |
| `BLOCKED` | Permission is explicitly blocked — cannot be requested without safety review |
| `APPROVAL_REQUIRED` | Permission may be granted but requires human approval for each use |
| `APPROVED_FOR_FUTURE_REVIEW` | Approved in principle for a future review stage — not yet active |
| `DENIED` | Permission was reviewed and denied |

---

## Current Permission Rules (19 rules — all blocked)

| Permission | Category | Risk | Status | Irreversible |
|------------|----------|------|--------|--------------|
| Read Local Project Data | READ_DATA | LOW | APPROVAL_REQUIRED | No |
| Read Planning Archive | READ_DATA | LOW | APPROVAL_REQUIRED | No |
| Draft an Email | DRAFT_OUTPUT | MEDIUM | APPROVAL_REQUIRED | No |
| Send an Email | SEND_MESSAGE | HIGH | BLOCKED | Yes |
| Draft WhatsApp Message | DRAFT_OUTPUT | HIGH | BLOCKED | No |
| Send WhatsApp Message | SEND_MESSAGE | CRITICAL | BLOCKED | Yes |
| Read Google Calendar | READ_DATA | LOW | APPROVAL_REQUIRED | No |
| Modify Google Calendar | MODIFY_CALENDAR | MEDIUM | BLOCKED | No |
| Read Google Drive | READ_DATA | MEDIUM | APPROVAL_REQUIRED | No |
| Write Local File | WRITE_LOCAL_FILE | MEDIUM | APPROVAL_REQUIRED | No |
| Modify Repository Code | WRITE_LOCAL_FILE | HIGH | APPROVAL_REQUIRED | No |
| Run Local Command | RUN_CODE | CRITICAL | BLOCKED | No |
| Push to GitHub | DEPLOY_CHANGE | HIGH | BLOCKED | Yes |
| Deploy to Hosting | DEPLOY_CHANGE | CRITICAL | BLOCKED | Yes |
| Create Payment Link | PROCESS_PAYMENT | HIGH | BLOCKED | No |
| Charge Payment | PROCESS_PAYMENT | CRITICAL | BLOCKED | Yes |
| Delete File / Data | DELETE_OR_ARCHIVE | HIGH | BLOCKED | Yes |
| Archive / Delete Customer Record | DELETE_OR_ARCHIVE | CRITICAL | BLOCKED | Yes |
| Make Legal / Financial Commitment | LEGAL_OR_FINANCIAL_COMMITMENT | CRITICAL | BLOCKED | Yes |

**currentAllowed: false on all 19 rules.**

---

## Why All Permissions Are Currently Blocked

1. **No runtime connected** — Worker Queue, Task Runner, and Tool Proxy are all `NOT_CONFIGURED` or `LOCKED`. There is no execution environment for permissions to attach to.

2. **Execution Gate locked** — The gate remains closed. No worker may perform any real action regardless of permission state.

3. **executionEnabled: false** — All 17 registered workers have `executionEnabled: false`. Granting a permission without enabling execution would have no effect, but is also not done.

4. **Tools not connected** — Permissions requiring tool connections (email, calendar, Drive, file system, GitHub) cannot be exercised when the underlying tools are not connected.

5. **Integration guardrail blocks** — WhatsApp and Stripe are permanently blocked at the integration guardrail layer. This block is maintained independent of the permissions schema — the guardrail is the outer fence, the permissions schema is the inner gate.

---

## Relationship to Other Safety Layers

The permissions schema is one layer in a defence-in-depth stack:

```
Integration Guardrail Matrix  ←  outermost — some integrations permanently blocked
         ↓
   Execution Gate             ←  locked until planning complete + human sign-off
         ↓
   Worker executionEnabled    ←  false on all workers — master kill switch
         ↓
   Runtime Permissions Schema ←  this layer — defines what's allowed if gate opens
         ↓
   Human Approval Gate        ←  per-action human checkpoint (designed, not yet active)
         ↓
   Audit Log                  ←  records every action decision
```

The permissions schema is **not the only guard**. Even if a permission were listed as `APPROVAL_REQUIRED` and a human approved it, the action would still be blocked by `executionEnabled: false` and the locked Execution Gate until those are explicitly changed through their own review processes.

---

## Relationship to Tool Access Review

The Tool Access Review (planning pipeline stage 6) reviews which tools workers would need and whether access should be granted. That review is a planning document — it does not grant access.

The Runtime Permissions Schema is the execution-layer counterpart: it defines the permission rules that would govern tool use if runtime were ever enabled. The two documents inform each other but operate at different layers:

- Tool Access Review: planning-time recommendation
- Runtime Permissions Schema: runtime-time enforcement rules

---

## Relationship to Execution Gate Review

The Execution Gate Review (planning pipeline stage 7) is the final planning gate — it assesses whether the concept is ready to proceed. Clearing the gate does not open the Execution Gate; it records a planning-stage recommendation.

The Execution Gate (the actual lock) can only be opened through a separate, explicit future process that goes beyond the planning pipeline. The Runtime Permissions Schema would be one input to that process — but it does not trigger or constitute gate opening.

---

## Future Approval Path

To move any permission from `BLOCKED` → `APPROVAL_REQUIRED` → active use:

1. **Dedicated safety review** — A specific review of the permission in the context of the live runtime, not the planning pipeline
2. **Human written approval** — Explicit authorisation naming the permission, the worker, and the scope
3. **Tool connection** — The relevant tool must be connected and verified
4. **Execution Gate review** — The gate review must be updated to reflect the new capability
5. **Per-action approval** — Even after all of the above, `APPROVAL_REQUIRED` permissions require human sign-off for each individual use

CRITICAL-risk permissions (WhatsApp send, charge payment, delete customer record, legal/financial commitment) have permanent blocks that require dedicated safety and legal review before they can even enter the approval path.

---

## Readiness Impact

| Dimension | Before Step 159 | After Step 159 |
|-----------|----------------|----------------|
| Runtime Permissions | 0% | 20% |
| Overall Sandbox | 23% | 25% |

Status remains: **NOT READY — DESIGN / SIMULATION ONLY**

---

## Current Status

> As of Step 159, the Runtime Permissions Schema is a **design document only**.
>
> No permissions have been granted. No worker can perform any real action.
> The Execution Gate remains locked. All workers have `executionEnabled: false`.
>
> `currentAllowed: false` is hardcoded on all 19 permission rules and cannot be set to `true`
> through any UI action in the current application — it is a code-level constant,
> not a runtime toggle.
