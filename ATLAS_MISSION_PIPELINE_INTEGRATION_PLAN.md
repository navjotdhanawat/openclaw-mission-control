# ATLAS MISSION PIPELINE INTEGRATION PLAN
Date: 2026-05-22

---

## Status: SUCCESS — Plan complete

---

## Critical Finding: Two Separate Mission Systems Exist

Before evaluating external integration, it's important to understand that Atlas Mission Control already has **two disconnected mission systems** running side by side:

| System | Location | Storage | Used by |
|--------|----------|---------|---------|
| **UI Mission Queue** | `atlas-command.tsx` | localStorage (`atlas.missionQueue.v1`) | Command interface — auto-created from commands |
| **DB Mission Pipeline** | `src/lib/db.ts` + `/api/missions` | SQLite (`data/mission-control.db`) | Main dashboard kanban |

**These two systems have never been connected.** A command that creates a mission in the UI queue (localStorage) has no path to the SQLite DB — and therefore never appears in the main dashboard.

**The correct first integration is: bridge these two internal systems.**  
That alone unlocks the full existing pipeline (missions → tasks → dispatch → agents → review) with zero new infrastructure.

---

## Audit Summary

### Atlas Mission Control (`/atlas-jarvis-mission-control`)

**UI Mission shape (frontend localStorage queue):**
```typescript
interface Mission {
  id:            number;          // Date.now()
  title:         string;          // extracted from command
  sourceCommand: string;          // original command text
  status:        "PLANNING" | "READY_FOR_REVIEW" | "BLOCKED" | "SIMULATED";
  stage:         "Idea Intake" | "Research" | "Strategy" | "Build" | "Review" | "Launch" | "Growth";
  priority:      "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  createdAt:     string;          // timestamp string
}
```

**DB Mission shape (SQLite via `/api/missions`):**
```typescript
interface Mission {
  id:          string;   // UUID
  name:        string;
  description: string;
  status:      "active" | "paused" | "completed" | "archived";
  created_at:  string;
  updated_at:  string;
}
```

**Existing pipeline infrastructure (already built, already tested):**
- `POST /api/missions` → creates DB mission (name + description)
- `POST /api/tasks` → creates task linked to mission_id
- `POST /api/tasks/dispatch` → sends task to OpenClaw agent (starts AgentTaskMonitor polling)
- `POST /api/tasks/check-completion` → polls for agent completion
- `POST /api/tasks/rework` → re-dispatches with feedback
- `GET /api/activity` → full audit trail

**The pipeline execution gate has 3+ manual human steps before any agent runs:**
1. Dean manually creates a task and links it to the mission
2. Dean selects an agent to assign
3. Dean clicks Dispatch

Zero automatic execution. The gate is human-controlled at every step.

---

### AI Work Factory (`/ai-work-factory`)

**Not a Laravel app.** This is a file-based AI factory system.

**Stack:**
- Node.js/TypeScript (Next.js mission-control app)
- Python scripts for pipeline orchestration
- JSON/Markdown for persistent state (no SQL)

**Task queue shape (`/queue/backlog.json`):**
```json
{
  "items": [
    {
      "id":          "T-0003",
      "created_at":  "2026-05-19T00:00:00Z",
      "project":     "ai-work-factory",
      "stage":       "v0.2 idea-to-plan loop",
      "owner_agent": "local_brain_agent",
      "tier":        1,
      "title":       "Install Ollama, pull a 7B model, smoke test",
      "brief":       "Brief text for the agent...",
      "status":      "pending"
    }
  ]
}
```

**Approval/safety gate exists** (`/approvals/APPROVAL-GATE-SYSTEM.md`). All external actions require an explicit approval entry before they run. Current queue: empty (no approvals pending).

**No API endpoint for task creation** — tasks are added to backlog.json by humans or scripts.

---

## Integration Options

### Option A: Export-only (JSON file write)
**What:** Atlas adds an "Export Mission" button that writes a JSON file to disk.  
**Risk:** Zero — no side effects, no API calls.  
**Value:** Low — creates a file Dean has to manually process.  
**Verdict:** Too passive. Skip.

---

### Option B: Atlas → Atlas SQLite DB (internal bridge) ⭐ RECOMMENDED
**What:** "Send to Pipeline" button on READY_FOR_REVIEW mission cards calls `POST /api/missions` (the already-built, already-tested route).  
**Risk:** Minimal — same process, same machine, same database, same server.  
**Value:** High — mission immediately appears on main dashboard kanban for Dean to review, create tasks, and optionally dispatch.

**Safety:**
- The DB mission enters with `status: "active"` and NO tasks — nothing can dispatch
- Zero agent activation
- Zero external calls
- Zero changes to ai-work-factory
- Fully reversible (delete from dashboard)

**What the user sees:**
1. Atlas command interface → "build me a SaaS for X" → mission card appears
2. Atlas processes, responds, card moves to READY_FOR_REVIEW
3. Dean clicks "SEND TO PIPELINE" → card goes to SIMULATED (sent state)
4. Mission appears on the main dashboard kanban (separate app view)
5. Dean creates task(s) manually, assigns agent, reviews, dispatches

**Execution gate:** 4+ intentional human actions between Atlas command and any agent execution.

---

### Option C: Atlas → ai-work-factory backlog.json (file bridge)
**What:** Atlas writes a new entry to `/ai-work-factory/queue/backlog.json`.  
**Risk:** Medium — file system coupling between two separate app directories; ai-work-factory Python scripts would need to run to process it.  
**Value:** Medium — connects to the factory's native pipeline.  
**Verdict:** Valid, but should be Step 106+. Requires designing the JSON format, the owner_agent mapping, and verifying the Python pipeline isn't auto-executing.

---

### Option D: Frontend-only (no integration yet)
**Verdict:** Valid holding pattern, but Option B costs almost nothing and uses existing infrastructure.

---

## Recommended Integration: Option B

**Why Option B is correct:**

1. **Zero new backend code needed** — `/api/missions` already exists, already validated
2. **Uses the existing full pipeline** — tasks → dispatch → agents → review is already built
3. **Completely local** — same process, same machine, same Next.js server
4. **Safe by default** — missions enter as drafts with no tasks and no dispatch
5. **Multi-step human gate** — Dean must manually escalate to execution
6. **Reversible** — delete from main dashboard; no lasting side effects
7. **Visible** — shows up on the main dashboard immediately

---

## Mission Handoff Contract

When a UI mission is promoted to the pipeline, it is mapped to the DB mission schema:

```typescript
// Sent to POST /api/missions:
{
  name: mission.title,
  description: [
    `[Atlas Mission]`,
    `Command: ${mission.sourceCommand}`,
    `Stage: ${mission.stage} | Priority: ${mission.priority}`,
    `Created: ${mission.createdAt}`,
    `Origin: atlas-mission-control`,
    `approvalRequired: true`,
    `executionAllowed: false`,
  ].join("\n"),
}

// DB record created (by existing route):
{
  id:          uuid(),
  name:        mission.title,
  description: [formatted string above],
  status:      "active",   // draft — no tasks yet
  created_at:  now,
  updated_at:  now,
}
```

The `description` field encodes the full safety gate metadata as human-readable text. Any future automated parser can extract these fields. Until then, Dean sees it in the dashboard.

---

## Safety Gate Definition

**Any mission promoted from Atlas must:**
- Enter DB with `status: "active"` (visible, reviewable)
- Have **zero tasks** — no task = no dispatch possible
- Be created by the user's own API call — no background automation
- Appear in activity log via existing `logActivity("mission_created", ...)` call

**It must NOT:**
- Automatically create tasks
- Automatically assign agents
- Automatically dispatch to OpenClaw
- Call any external API
- Send messages
- Modify production data
- Trigger Python scripts in ai-work-factory

**To reach execution, Dean must take ALL of these steps manually:**
1. Open the main dashboard
2. Find the promoted mission
3. Create a task and attach it to the mission
4. Select an agent for that task
5. Click "Dispatch" (which triggers the OpenClaw WebSocket call)

**The Atlas command interface has no visibility into or control over steps 2–5.**

---

## Proposed Implementation Plan (Step 105)

### Files to modify: 1

**`src/components/views/atlas-command.tsx`** only. No new routes, no new files.

#### Change 1: `MissionCard` gets new optional prop

```typescript
function MissionCard({ m, index, onSendToPipeline }: {
  m:                Mission;
  index:            number;
  onSendToPipeline?: (m: Mission) => void;
})
```

Inside `MissionCard`, when `m.status === "READY_FOR_REVIEW"`:
- Show "→ PIPELINE" button (small, HUD-styled, below the status row)
- `onClick` calls `onSendToPipeline?.(m)`
- Button disables after click (track sent IDs in a `useRef<Set<number>>`)

#### Change 2: `handleSendToPipeline` callback in `AtlasCommandView`

```typescript
const sentToPipelineRef = useRef<Set<number>>(new Set());

const handleSendToPipeline = useCallback(async (mission: Mission) => {
  if (sentToPipelineRef.current.has(mission.id)) return; // idempotent guard
  sentToPipelineRef.current.add(mission.id);

  try {
    const res = await fetch("/api/missions", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({
        name: mission.title,
        description: [
          "[Atlas Mission]",
          `Command: ${mission.sourceCommand}`,
          `Stage: ${mission.stage} | Priority: ${mission.priority}`,
          `Created: ${mission.createdAt}`,
          "Origin: atlas-mission-control",
          "approvalRequired: true",
          "executionAllowed: false",
        ].join("\n"),
      }),
    });

    if (res.ok) {
      // Update UI mission card to show it has been submitted
      setMissions((prev) =>
        prev.map((m) =>
          m.id === mission.id ? { ...m, status: "SIMULATED" as MissionStatus } : m
        )
      );
      fireFeedEntry("Mission", `"${mission.title}" promoted to pipeline`);
    } else {
      sentToPipelineRef.current.delete(mission.id); // allow retry on HTTP error
      fireFeedEntry("System", "Pipeline promote failed — check dashboard");
    }
  } catch {
    sentToPipelineRef.current.delete(mission.id);
    fireFeedEntry("System", "Pipeline promote failed — local only");
  }
}, [fireFeedEntry]);
```

#### Change 3: Pass `onSendToPipeline` to mission cards in the right column

```typescript
{(demoMode ? DEMO_MISSIONS : missions).map((m, i) => (
  <MissionCard
    key={m.id}
    m={m}
    index={i}
    onSendToPipeline={demoMode ? undefined : handleSendToPipeline}
  />
))}
```

Note: `onSendToPipeline` is `undefined` in demo mode — the button will not render.

#### Change 4: Add "→ PIPELINE" button inside `MissionCard`

Only shown when status is `READY_FOR_REVIEW` and `onSendToPipeline` is provided:

```tsx
{m.status === "READY_FOR_REVIEW" && onSendToPipeline && (
  <button
    onClick={(e) => { e.stopPropagation(); onSendToPipeline(m); }}
    className="text-[9px] font-mono px-1.5 py-0.5 rounded mt-1 w-full transition-opacity"
    style={{
      background: "rgba(34,211,238,0.06)",
      border:     "1px solid rgba(34,211,238,0.2)",
      color:      "rgba(34,211,238,0.7)",
    }}
  >
    → PIPELINE
  </button>
)}
```

---

## Validation Steps

1. `npx tsc --noEmit` — zero errors
2. `npm run build` — zero errors, zero warnings
3. Manual browser test:
   - Send a build/create command in Atlas
   - Confirm mission card appears (PLANNING → READY_FOR_REVIEW)
   - Click "→ PIPELINE"
   - Confirm activity feed: "promoted to pipeline"
   - Confirm mission card status changes to SIMULATED
   - Open main dashboard — confirm mission appears in kanban
   - Confirm NO tasks were created automatically
   - Confirm NO agents were dispatched

---

## Rollback Plan

- If POST fails: nothing changes (sentToPipelineRef is cleared, button re-enables)
- If mission was promoted but unwanted: delete from main dashboard kanban
- If whole feature unwanted: remove the `→ PIPELINE` button and `handleSendToPipeline` callback
- No database migrations, no schema changes, no new API routes

---

## Future Steps (Not Part of Step 105)

### Step 106: Atlas → ai-work-factory backlog.json bridge

When Dean wants a mission to flow into the ai-work-factory pipeline (separate system):

1. New Atlas API route: `POST /api/atlas/pipeline-export`
2. Reads the current `/ai-work-factory/queue/backlog.json`
3. Appends a new item:
   ```json
   {
     "id":          "ATL-{n}",
     "created_at":  "ISO timestamp",
     "project":     "atlas-intake",
     "stage":       "idea-intake",
     "owner_agent": "strategy_agent",
     "tier":        2,
     "title":       mission.title,
     "brief":       mission.sourceCommand,
     "status":      "pending"
   }
   ```
4. Writes the updated JSON back
5. AI Work Factory Python pipeline picks it up on next run

Risk: Medium (file system coupling). Requires verifying ai-work-factory pipeline is not auto-executing.

### Step 107: Bidirectional status sync

- Atlas dashboard polls `/api/missions` and reflects DB mission status back into the UI
- Shows "IN PIPELINE: [stage]" on cards that have been promoted

---

## Risks & Mitigations

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| User clicks "→ PIPELINE" accidentally | Low | Low | Idempotent guard (sent IDs ref); status changes visually |
| `/api/missions` returns error | Low | None | Button re-enables, activity feed logs failure |
| DB mission created but appears on dashboard confusingly | Low | Low | Description field clearly labels origin + approval required |
| Agent dispatched without review | None | High | Impossible — no tasks created, no agents assigned |
| ai-work-factory Python auto-executes if JSON written | Possible | High | Not touching ai-work-factory in Step 105 |

---

## Execution Risk Level

**Step 105: LOW**

- Single file change
- Uses existing, tested API route
- No new backend code
- Reversible
- Multiple human gates between promotion and execution

---

## Step 105 Prompt Draft

```
# AI Work Factory Step 105: Connect Atlas mission queue to local pipeline

Safety:
- Local-only.
- No Mnedo access.
- No deploy.
- No external accounts.
- No messages sent.
- No production data.
- No live agent activation.
- No worker dispatch.
- Do NOT expose .env.local or API keys.

Context:
Step 104 (this planning step) identified that Atlas Mission Control has two
disconnected mission systems:
1. UI mission queue (localStorage) — created automatically from commands
2. DB mission pipeline (SQLite) — used by the main dashboard kanban

The correct integration is to bridge these internally using the existing
POST /api/missions endpoint.

Goal:
Add a "→ PIPELINE" button to READY_FOR_REVIEW mission cards in Atlas
that promotes the mission to the SQLite DB via POST /api/missions.

Behaviour:
- Button only appears on READY_FOR_REVIEW cards
- Button hidden in demo mode
- Click calls POST /api/missions { name, description (with metadata) }
- On success: mission card status → SIMULATED, activity feed entry
- On failure: button re-enables, activity feed error entry
- Idempotent: sent IDs tracked in ref to prevent double-submit
- NO task creation, NO agent assignment, NO dispatch

Files to change:
- src/components/views/atlas-command.tsx only

Validation:
- npx tsc --noEmit — zero errors
- npm run build — zero errors, zero warnings
- Browser test: send build command → mission appears → click → PIPELINE →
  mission shows in main dashboard kanban → no tasks created automatically

Create report:
/Users/deanmeldau/atlas-jarvis-mission-control/ATLAS_PIPELINE_BRIDGE_REPORT.md
```

---

## Updated Readiness Percentages

| Area | % | Change | Notes |
|------|---|--------|-------|
| **Atlas pipeline integration readiness** | **65%** | +65% | Plan complete; Step 105 is a single-file change |
| **AI Work Factory bridge readiness** | **25%** | +25% | JSON format known; file bridge design ready for Step 106 |
| **Atlas Mission Control readiness** | **100%** | — | Unchanged |
| **Atlas safety boundary readiness** | **99%** | — | Unchanged — gate design preserves safety |
| **Commercial launch readiness** | **93%** | — | Unchanged — integration is backend plumbing |
