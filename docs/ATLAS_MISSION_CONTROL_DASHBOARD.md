# Atlas Mission Control — Command Center Dashboard

> Status: **ACTIVE v2 (Step 165)**  
> Component: `CommandCenterDashboard` in `atlas-command.tsx`  
> Location: Top of right column — first thing visible when Mission Control opens  
> Collapsed by default: No — open by default  
> No execution. No tools. No runtime process. No external side effects.

---

## v2 Changes (Step 165)

### Factory Flow Walkthrough Panel
Replaces the former "Start Here" 5-step toggle in the right column with `FactoryFlowWalkthroughPanel` — a richer, self-contained onboarding panel explaining how Atlas works from idea to locked execution review.

**Location:** Right column — in the same position as the former "Start Here" section (between the Readiness section divider and the Mission Queue anchor)  
**Component:** `FactoryFlowWalkthroughPanel` in `atlas-command.tsx`  
**Module-level constants:** `FLOW_STEPS`, `FLOW_CAN_DO`, `FLOW_CANT_DO`, `FLOW_EXAMPLE`

**Collapse default:** Expanded when no missions exist; collapsed when missions already exist (computed once at mount via `useState(() => missionCount > 0)`).

**State removed:** `showWorkflow`/`setShowWorkflow` from the parent component (no longer needed — panel manages its own state).

**Structure:**

1. **Header** — "How Atlas Works" + collapse toggle. Subtitle: "From rough idea to reviewed plan — execution stays locked."

2. **Badge row** — VISUAL GUIDE · PLANNING FIRST · EXECUTION LOCKED

3. **6-step walkthrough** — each step has a color-coded left-border accent, step number, title, one-line description, "Click:" hint, and safety state badge:

   | Step | Title | Safety |
   |------|-------|--------|
   | 1 | Give Atlas an idea | No action taken |
   | 2 | Atlas creates a blueprint | Planning only |
   | 3 | Departments analyze it | Simulation only |
   | 4 | Atlas synthesizes the decision | Analysis only |
   | 5 | Execution plans + worker briefs | Design only |
   | 6 | Human reviews, signs off, archives | Sign-off → archive |

4. **"What Atlas can do now"** — collapsed toggle (9 bullets)

5. **"What Atlas cannot do yet"** — collapsed toggle (7 locked items)

6. **Example workflow** — collapsed toggle showing a concrete end-to-end trace of "subscription meal-planning assistant" through all stages. Static UI only — no AI called, no mission created.

7. **Start buttons** (always visible when expanded):
   - "Start with an Idea →" → `#atlas-intake`
   - "View Worker Departments ↗" → `#atlas-workers`

**Language:** Plain English throughout — onboarding tone, not architecture documentation.

---

## v2 Changes (Step 164)

### Mission Queue Summary Panel
A new `MissionQueueSummaryPanel` component in the right column, inserted immediately after the `#atlas-mission-queue` anchor and before the existing Mission Queue card list. Gives Dean a factory-flow status overview without needing to scroll through individual mission cards.

**Location:** Right column — between the `#atlas-mission-queue` scroll anchor and the existing Mission Queue header  
**Component:** `MissionQueueSummaryPanel` in `atlas-command.tsx`  
**Module-level constant:** `SAMPLE_IDEA_TEXT` — the sample idea string

**Props:** `missions`, `activeDryRunBlueprint`, `pipelineMissions`, `archiveRecordCount`

**Structure (collapsible, expanded by default):**

1. **Header** — "Mission Queue Summary" + collapse toggle. Subtitle: "Ideas moving through the factory. Planning only — execution locked."

2. **Badge row** — 3 chips: LOCAL QUEUE · PLANNING ONLY · EXECUTION LOCKED

3. **Summary stats strip** — 5-column grid:
   - ideas (missions.length)
   - blueprints (1 if activeDryRunBlueprint, else 0)
   - pipeline (pipelineMissions?.length ?? 0)
   - archived (archiveRecordCount)
   - attention (missions filtered by BLOCKED or READY_FOR_REVIEW status)

4. **Queue stage buckets** — 5 rows with left-border color accent, count, label, one-line desc:
   - New Ideas — missions at "Idea Intake" stage
   - Blueprint Ready — blueprint created but not yet in pipeline
   - In Pipeline — sent to pipeline for analysis
   - Archived / Saved — archiveRecordCount
   - Needs Attention — BLOCKED or READY_FOR_REVIEW missions

5. **Next action panel** — adaptive message + scroll-to button:

   | State | Message | Button | Target |
   |-------|---------|--------|--------|
   | No ideas | "Type your first business idea below." | Open Intake → | #atlas-intake |
   | Idea, no blueprint | "Open Idea Intake and create a blueprint." | Create Blueprint → | #atlas-intake |
   | Blueprint, no pipeline | "Approve and send blueprint to pipeline." | Send to Pipeline → | #atlas-intake |
   | Pipeline active, archive exists | "Open Saved Concepts." | View Archive → | #atlas-archive |
   | Pipeline active, no archive | "Review department analysis / synthesis." | Review Analysis → | #atlas-pipeline |

6. **Empty queue state** (visible only when no ideas exist):
   - Text: "Your queue is empty. Give Atlas one idea and it will start the factory flow."
   - "Show Sample Idea" toggle button (UI only — no AI called, no mission created, no auto-submit)
   - Sample idea: "Create a subscription meal-planning assistant for busy parents."
   - Copy-paste instruction shown below the sample text

**Execution lock:** Panel is display-only. No workers dispatched, no tasks created, no AI called.

---

## v2 Changes (Step 163)

### Worker Registry Overview Panel
A new `WorkerRegistryOverviewPanel` component in the left column (between the System Status divider and the existing Workers header). Makes the 17-worker department structure visible at a glance without clicking through individual worker cards.

**Location:** Left column — between system metrics divider and Atlas Workers header  
**Component:** `WorkerRegistryOverviewPanel` in `atlas-command.tsx`  
**Scroll anchor:** `<div id="atlas-workers" />` inserted immediately before the worker card list

**Structure (collapsible, expanded by default):**

1. **Header** — "AI Worker Departments" + collapse toggle. Subtitle: "17 specialist workers · All locked until execution is approved."

2. **Badge row** — 4 status chips:
   - 17 WORKERS (blue)
   - EXECUTION LOCKED (red)
   - 0 ACTIVE (dim)
   - CHARTERS COMPLETE (green)

3. **Department groups** — 7 groups, each with color-coded left-border accent, group name, worker count, one-line purpose, and call sign chips:

   | Group | Color | Divisions | Workers |
   |-------|-------|-----------|---------|
   | Leadership | Cyan | Core, Leadership | ATLAS, STRATEGY |
   | Strategy & Product | Blue | Product | PRODUCT, DESIGN |
   | Research & Finance | Purple | Research, Finance, Legal | RESEARCH, FINANCE, LEGAL |
   | Build & QA | Amber | Engineering | ARCHITECT, BUILD, QA, DEVOPS |
   | Marketing & Sales | Pink | Marketing, Sales | MARKETING, SALES, CONTENT |
   | Operations & Support | Green | Operations, Support | OPS, SUPPORT |
   | Data & Analytics | Orange | Data | DATA |

4. **"What this team can do"** — collapsed toggle revealing 9 bullet points (analyze ideas, research markets, plan products, design architecture, draft builds, QA validation, plan marketing/sales, prepare ops/support, report data insights)

5. **"What this team cannot do yet"** — collapsed toggle revealing 6 locked items (execute tasks, access tools, send messages, deploy, access accounts, modify files)

6. **Quick action button** — "Inspect Worker Registry ↗" → `scrollIntoView` to `#atlas-workers`

7. **Progress/coverage strip:**
   - Charters: 17/17
   - Active: 0/17
   - Runtime: Not connected
   - Tools: Not connected
   - Execution: Locked

**Module-level constant** `WORKER_DEPT_GROUPS` drives the 7 groups using `WORKER_REGISTRY.filter(w => g.divs.includes(w.division))` — live, not hardcoded counts.

---

## v2 Changes (Step 162)

### Center Pipeline Indicator (HUD)
A compact HUD widget — `CenterPipelineIndicator` — sits in the center column between the Atlas face and the command input. It stays in view at all times without scrolling.

**Location:** Center column, between `AtlasFacePresence` status badges and `CommandInterface`  
**Component:** `CenterPipelineIndicator` defined in `atlas-command.tsx`  
**Props:** `missions`, `activeDryRunBlueprint`, `pipelineMissions`, `archiveRecordCount`

Contents (top to bottom):
1. **Current stage + phase badge** — shows the active pipeline stage name (e.g. "Business Blueprint") and a color-coded phase chip (PLAN / BUILD / STORE)
2. **Phase rail** — four chips: PLAN › BUILD › APPROVE › STORE. Lit (colored) if that phase has been reached; dim otherwise. APPROVE is always dim — it cannot be detected from the top-level scope.
3. **Primary CTA button** — same scroll-to-anchor logic as CommandCenterDashboard v2:  
   - No idea → "Start with an Idea →" → `#atlas-intake`  
   - Idea, no blueprint → "Open Intake →" → `#atlas-intake`  
   - Archive exists → "View Archive →" → `#atlas-archive`  
   - Otherwise → "Continue Planning →" → `#atlas-intake`
4. **Locked footer** — "Execution locked · Workers 0/17 · Tools 0" in muted monospace

Phase color mapping: PLAN = cyan, BUILD = blue, STORE = green.  
State detection: same `hasIdea / hasBlueprint / hasPipeline / hasArchive` pattern as CommandCenterDashboard.

---

## v2 Changes (Step 161)

### Connected visual pipeline flow
The 15-stage pipeline map is now organised into 4 named phases with colour-coded left-border accents and phase-level status rollup:

| Phase | Colour | Stages |
|-------|--------|--------|
| PLAN | Cyan | Idea Intake, Blueprint, Department Analysis, Synthesis |
| BUILD | Blue | Exec Blueprint, Task Board, Worker Briefs, Tool Access, Gate Review |
| APPROVE | Purple | Sign-Off, Runtime Sandbox, Permissions, Dry-Run Preview, Audit Log |
| STORE | Green | Concept Archive |

Each phase shows ACTIVE / READY / LOCKED state at a glance. Between phases, a `↓` connector arrow shows the flow direction.

### Primary "Start / Continue" CTA
A context-aware button appears in the "Next Action" panel and scrolls to the most relevant section:
- No idea yet → "Start with an Idea →" → scrolls to `#atlas-intake`
- Idea logged, no blueprint → "Open Intake Panel →" → scrolls to `#atlas-intake`
- Blueprint active, archive exists → "View Saved Concepts →" → scrolls to `#atlas-archive`
- Blueprint active → "Continue Planning →" → scrolls to `#atlas-intake`

### Quick jump buttons
A 2×2 grid of jump buttons (↗ label) scrolls to the named anchor in the right column:
- Idea Intake → `#atlas-intake`
- Mission Queue → `#atlas-mission-queue`
- Pipeline → `#atlas-pipeline`
- Saved Concepts → `#atlas-archive`

All four anchors (`<div id="atlas-XXX" />`) are inserted as zero-height scroll targets at the correct positions in the right column JSX.

### Factory progress bars
4 compact progress bars with live-computed values:
- Planning pipeline — based on ACTIVE/COMPLETE planning stages detected
- Runtime design — from `RUNTIME_SANDBOX_READINESS.overall` (25%)
- Archive — from `archiveRecordCount / ARCHIVE_MAX_RECORDS`
- Execution — always 0%, always "LOCKED"

### Improved status detection
- `dept-analysis` now shows ACTIVE (not just READY) when `pipelineMissions.length > 0`
- Status detection adapts to all 4 conditions: no idea / idea only / blueprint active / pipeline active

### System status collapsed by default
In v2, the system status grid is hidden behind a "▼ show" toggle to reduce visual noise. The planning pipeline progress is surfaced in the header (e.g., "12% planned") instead.

### "Why this matters" one-liner
Added below the header: "Atlas shows where an idea is in the factory: analysis, planning, review, sandbox, or archive."

### Execution lock compact
The execution lock explanation is condensed to a single inline sentence rather than a two-line block.

---

## Purpose

The Command Center Dashboard makes the full AI Work Factory visible at a glance. It solves the problem of steps being buried inside nested panels — Dean can now see:

- The complete 15-stage pipeline map with current status of each stage
- A clear "What to do next" message adapted to the current session state
- A system status strip (concept name, pipeline stage, execution lock, workers, tools, archive)
- The execution-locked explanation
- A Show Example Flow toggle (UI only — no data created, no AI called)

---

## Why This Exists

Across Steps 154–159, significant architecture was built inside deeply nested flows:
- Runtime Sandbox Shell (visible only after 10 planning stages complete + human sign-off)
- Runtime Permissions Schema (same)
- Dry-Run Preview (same)
- Audit Log (same)
- Archive Review Mode (visible only from saved archive records)

None of this was visible from the main Mission Control screen without completing the entire planning pipeline. The Command Center Dashboard surfaces the full picture without requiring any flow to be completed first.

---

## Pipeline Map (15 stages)

The dashboard shows all 15 stages in a compact, collapsible list. Each stage shows its current status and — when expanded — its description, where it lives in the UI, and what action to take.

| Stage | Label | Status Logic |
|-------|-------|------|
| 1 | Idea Intake | READY → IN USE when missions exist |
| 2 | Business Blueprint | LOCKED → READY when idea exists → IN USE when blueprint active |
| 3 | Department Analysis | LOCKED until blueprint generated |
| 4 | Atlas Synthesis | LOCKED until blueprint generated |
| 5 | Execution Blueprint | LOCKED until blueprint generated |
| 6 | Draft Task Board | LOCKED until blueprint generated |
| 7 | Worker Briefs | LOCKED until blueprint generated |
| 8 | Tool Access Review | LOCKED until blueprint generated |
| 9 | Execution Gate Review | LOCKED until blueprint generated |
| 10 | Human Sign-Off | LOCKED until blueprint generated |
| 11 | Runtime Sandbox | DESIGN always — architecture only |
| 12 | Permissions Schema | DESIGN always — schema only |
| 13 | Dry-Run Preview | DESIGN always — simulation only |
| 14 | Audit Log | DESIGN always — session local |
| 15 | Concept Archive | READY → IN USE when archive has records |

**Status values:**
- `READY` — can be started now
- `IN USE` — currently active in this session
- `LOCKED` — requires completing earlier stages
- `DESIGN` — designed/built but not executable

---

## What to Do Next

The panel adapts based on session state:

| State | Message |
|-------|---------|
| No idea yet | "Start by typing a business idea in the Intake panel below ↓" |
| Idea logged, no blueprint | "Idea logged. Open the Business Idea Intake panel → generate a blueprint to continue." |
| Blueprint active, pipeline missions | "Pipeline missions loaded. Open Business Idea Intake and work through the department dry-runs." |
| Blueprint active | "Blueprint ready. Scroll to Business Idea Intake → run department dry-runs → synthesis → execution blueprint → sign-off." |
| Demo mode | "Demo mode active — showing example missions" |

---

## System Status Strip

Shows 8 live data points in a compact 2-column grid:

| Field | Source |
|-------|--------|
| Concept | Blueprint name or "Idea logged" or "None" |
| Planning pipeline | "In progress" / "Starting" / "Ready to start" |
| Execution | Always "LOCKED" |
| Workers active | Always "0 / 17" |
| Tools connected | Always "0" |
| Runtime | Always "Not connected" |
| Avatar | "Parked (static face)" |
| Archive records | Live count from `getMissionConceptArchiveSummary()` |

---

## Execution Lock Explanation

A calm, always-visible box explains:

> Execution is locked by design. Atlas can plan, simulate, review, and archive. It cannot execute, send, deploy, connect tools, or act externally until future runtime and approval gates are built and explicitly enabled.

This sets expectations clearly without being alarming.

---

## Show Example Flow

A toggle button (no data created, no AI called, no localStorage writes) shows a plain-text walkthrough of how the pipeline works with a concrete example:

> "New subscription meal kit service" → Blueprint → Department dry-runs → Synthesis → Execution plan → Sign-off → Runtime preview → Archive

Ends with an italic reminder: "Nothing executes. No emails sent. No tasks dispatched."

---

## State Detection

The dashboard detects session state from props available at the right-column level:
- `missions.length > 0` — idea intake done
- `activeDryRunBlueprint !== null` — blueprint generated and active
- `pipelineMissions.length > 0` — pipeline missions in DB
- `archiveRecordCount > 0` — archive has saved concepts

Deeper pipeline state (which synthesis stage, which gate review decision) is not detectable from this level — those live in nested component state. The dashboard uses the available signals and falls back gracefully.

---

## What the Dashboard Does NOT Do

- Does not call any AI
- Does not create any missions, blueprints, or records
- Does not write to localStorage
- Does not unlock execution
- Does not grant permissions
- Does not show internal diagnostics (those remain in DIAG panel)
- Does not replace any existing panels — those all remain and are still the primary interaction surfaces

---

## Existing Features Preserved

All existing panels remain unchanged and fully functional:
- Business Idea Intake → still where you actually do the pipeline work
- Start Here → still shows the 5-step overview (below Command Center)
- Mission Queue → unchanged
- Pipeline Dashboard → unchanged
- Execution Readiness Dashboard → unchanged (remains deep in the flow, accessible after planning)
- Runtime Sandbox, Permissions, Dry-Run, Audit Log → unchanged
- Archive → unchanged
