# Atlas Mission Concept Archive

> Status: **ACTIVE (Step 155)**  
> Storage: `localStorage` only — key `atlas.missionConceptArchive.v1`  
> Max records: 25 (FIFO eviction — newest prepended, oldest dropped)  
> Helper module: `src/lib/atlas-concept-archive.ts`  
> Sidebar panel: `SavedConceptsPanel` in right column of `atlas-command.tsx`  
> Review mode: `ArchiveReviewModePanel` — appears below `SavedConceptsPanel` when a record is selected  
> DIAG section: Open DIAG → MISSION CONCEPT ARCHIVE (shows review status when active)

---

## What It Is

A local, read-only record of planning concepts that have completed the Atlas planning pipeline. Each record captures a full snapshot of planning pipeline outputs so a concept can be reviewed, compared, or exported at any time without re-running the pipeline.

**Not a database.** Not synced. Not sent anywhere. Lives only in the user's browser localStorage.

---

## Safety Boundaries

| Property | Value |
|----------|-------|
| Storage | localStorage only |
| External sync | ❌ Never |
| DB write | ❌ Never |
| Execution enabled | ❌ Always false |
| Tools connected | ❌ Always false |
| Worker runtime | ❌ Always false |
| External actions | ❌ Always false |
| Execution Gate | 🔒 Always locked |

Every saved record carries a `safetyFlags` object with all five flags hardcoded to their safe values. This is enforced at write time — not a UI toggle.

---

## Record Structure

```typescript
interface MissionConceptArchiveRecord {
  id:                          string;         // crypto.randomUUID()
  savedAt:                     string;         // ISO 8601
  conceptName:                 string;
  rawIdea?:                    string;
  readinessScore:              number;         // 0–100
  readinessStatus:             string;
  planningStage:               PlanningStage;  // "IN_PROGRESS" | "SIGNED_OFF" | "EXPORTED"
  blueprintSnapshot:           unknown;
  departmentDraftsCount:       number;
  synthesisSnapshot:           ArchivePipelineSnapshot;
  executionBlueprintSnapshot:  ArchivePipelineSnapshot;
  taskBoardSnapshot:           ArchivePipelineSnapshot;
  workerBriefsSnapshot:        ArchivePipelineSnapshot;
  toolAccessReviewSnapshot:    ArchivePipelineSnapshot;
  executionGateReviewSnapshot: ArchivePipelineSnapshot;
  signOffManifestSnapshot?:    unknown;
  safetyFlags:                 ArchiveSafetyFlags;  // all false/true, hardcoded
}
```

---

## DIAG Archive Status Section (Step 154)

Opening DIAG (the DIAG button in the voice/status bar) now shows a **MISSION CONCEPT ARCHIVE** section at the bottom of the diagnostics panel.

### What it shows

| Field | Description |
|-------|-------------|
| Records | N / 25 — count vs cap |
| Avg Score | Average readiness score across all archived records |
| Signed Off | Count of SIGNED_OFF stage records |
| Exported | Count of EXPORTED stage records |
| In Progress | Count of IN_PROGRESS stage records |
| Storage | Estimated localStorage usage in KB |
| Newest | Most recently saved concept name + date |
| Oldest | Oldest saved concept name + date |
| Mini-list | Up to 5 records: name, score, stage, date |

### Refresh control

**Refresh Archive Status** — reloads from localStorage and updates the DIAG section. Does not modify any data. Activity feed: `"Archive status refreshed"`.

### Clear archive control

**Clear Local Archive** — two-step confirmation:
1. First click: button changes to **Confirm Clear**
2. Second click: calls `clearMissionConceptArchive()`, increments `archiveRefreshKey`, updates sidebar panel

Activity feed after clear: `"Local archive cleared"`.

**Safety rule**: Archive data is never auto-deleted. Two explicit clicks are required. No browser `alert()` used.

---

## Sidebar Panel (SavedConceptsPanel)

Located in the right column. Collapsible. Shows all saved records with:
- Concept name, score, stage, saved date
- Expandable read-only summary view
- Copy JSON button (copies full record to clipboard)
- Two-click Delete (confirm before delete)

The panel accepts a `refreshKey` prop. When `archiveRefreshKey` is incremented (by DIAG refresh or clear), the sidebar reloads from localStorage automatically.

---

## Helper Functions

| Export | Description |
|--------|-------------|
| `loadMissionConceptArchive()` | Returns all records from localStorage |
| `saveMissionConceptArchive(records)` | Overwrites localStorage with given records |
| `addMissionConceptArchiveRecord(record)` | Prepends record, deduplicates by id, caps at 25 |
| `deleteMissionConceptArchiveRecord(id)` | Removes single record by id |
| `clearMissionConceptArchive()` | Removes the localStorage key entirely |
| `getMissionConceptArchiveSummary()` | Returns `MissionConceptArchiveSummary` — counts, dates, score, storage estimate |

All helpers guard against SSR with `typeof window === "undefined"`.

---

## Archive Review Mode (Step 155)

Opening any saved concept's **Open Review Mode** button activates `ArchiveReviewModePanel`, which appears directly below `SavedConceptsPanel` in the right sidebar. It shows a full read-only walkthrough of the saved planning run.

### Read-only guarantee

- The review panel is a **display-only** component. It reads from the archive record object already in memory — it makes no writes to localStorage, no API calls, and does not touch any active pipeline state.
- The active session (blueprint, previews, synthesis, sign-off manifest) is **never mutated** by opening review mode. The review is completely isolated.

### Sections shown (12 total)

1. Concept Summary (name, saved date, stage, dept count)
2. Raw Idea
3. Readiness Score / Status
4. Safety Flags (all locked: executionEnabled=false, gateStillLocked=true, etc.)
5. Pipeline Decisions (decision badge for each of 6 stages)
6. Sign-Off Summary (status, completion time, confirmation count)
7–12. Full snapshot output for each pipeline stage (Synthesis → Gate Review)

Each section is individually collapsible. Long outputs show a 300-char preview with a "Show full" toggle.

### Placeholder buttons (not yet implemented)

| Button | Status | Notes |
|--------|--------|-------|
| Copy Full Archive Record JSON | ✅ Live | Copies full record JSON to clipboard |
| Compare with Current Session | ⛔ Disabled | Planned — Step N+1 |
| Restore as New Draft | 🔒 Locked | Intentionally locked — would mutate active session |

### Auto-close on delete

If the record currently open in review mode is deleted from `SavedConceptsPanel`, review mode closes automatically. No stale state is shown.

### DIAG review status

When review mode is active, the DIAG → MISSION CONCEPT ARCHIVE section shows:
- **Reviewing**: concept name (truncated)
- **Mode**: READ ONLY
- **Active session untouched**: YES

### Future paths

- **Compare with Current Session**: diff pipeline decisions/scores between archived and active concept
- **Restore as New Draft**: load archived snapshots as starting point for a new planning run (requires careful state isolation — not yet safe to implement)

---

## localStorage Limitation

localStorage is per-browser, per-origin. It is not shared between:
- Different browsers on the same machine
- Incognito / private mode sessions
- Other machines or users

Data will be lost if the user clears browser storage. There is currently no export-to-file or import flow for the archive itself (only per-record JSON copy is available).

Maximum storage: 25 records. Oldest records are dropped when capacity is exceeded.
