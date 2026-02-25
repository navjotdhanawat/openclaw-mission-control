# Mission Control — Comprehensive Bug List (2026-02-19)

## CRITICAL — Must Fix

### 1. Cron/Scheduled Tasks Page
- All jobs show "Unnamed task" — need to display job name, payload text, or schedule description
- Can't view or edit job details (no click-through)
- No schedule info shown (when does it run? cron expression? interval?)
- No task context (what does the job do?)
- Gateway API returns: `name`, `schedule.kind`, `schedule.expr`/`schedule.everyMs`, `payload.kind`, `payload.text`/`payload.message`, `enabled`, `sessionTarget` — ALL of this should be displayed

### 2. Agent Detail Modal — SOUL.md Not Loading
- When clicking agent → modal opens → shows "No SOUL.md content"
- But workspace files list shows SOUL.md (2.4KB) — file exists
- The `agents.files.get` call is either not being made or failing silently
- Need to fetch SOUL.md content on modal open and display it

### 3. Usage/Rate Limits — Direct Anthropic Usage Missing
- Claude.ai shows: Session 41%, All models 49%, Sonnet only 11%
- Dashboard only shows Antigravity data (which is DIFFERENT — Antigravity is a separate provider)
- Direct Anthropic usage via setup-token returns 403 — need alternative approach
- **Solution needed:** Either scrape claude.ai via browser automation, or build local token tracking that estimates usage based on tokens consumed vs known plan limits
- The 403 error banners should be hidden/collapsed, not prominent

### 4. Missions Page — Can't Click Into Details
- Clicking a mission card does nothing
- Need: mission detail view with description, assigned tasks, timeline

### 5. Sessions Page Issues
- "Last Active" shows "unknown" for all sessions — need to parse timestamps from session data
- Slack thread IDs (e.g., `1771456050.092369`) should link to the actual Slack thread/channel
- Reset and Delete buttons — UNTESTED, need to verify they work

### 6. Skills Page — Incomplete
- Can't see R2D2 skills (only C3PO visible or R2D2 collapsed)
- Can't edit skill config
- Can't enable/disable skills (toggle doesn't work or isn't wired)

### 7. Logs Page — "Waiting for log entries"
- Page is empty, never receives logs
- The `logs.tail` gateway method may need streaming/polling implementation

### 8. Approvals Page — Empty
- Shows nothing
- May need to poll for pending approvals or display "no pending approvals" message

## HIGH — Should Fix

### 9. Settings Page
- No save button
- Can't change settings per-system (C3PO vs R2D2)
- Unclear what settings are editable

### 10. Tools Page
- Not clear if it runs against C3PO only or both systems
- Need gateway selector

### 11. Antfarm Workflows — Untested
- "Start Workflow" button not tested — may not actually work
- Need to test kicking off a bug-fix workflow

### 12. Agent Creation
- Fixed API path but `agents.create` may not work with the gateway method
- Need E2E test: create agent → verify in list → delete

## MEDIUM — Polish

### 13. Usage Page — UX
- 403 error banners too prominent for providers that will always fail
- Should collapse/hide known auth errors or show them as small info badges
- Working provider data should be more prominent

### 14. Session Token Tracking
- Build local cost estimation from session token data
- Show estimated cost per session based on model pricing
