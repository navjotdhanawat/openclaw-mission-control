# Mission Control Testing Guide

**Dev Server:** http://localhost:3000  
**Build Status:** ✅ PASSED (0 errors)

## Quick Start

```bash
cd ~/clawd/mission-control
npm run dev  # Already running on port 3000
```

Open http://localhost:3000 in your browser.

---

## Test Plan

### ✅ 1. Agent Detail View (CRITICAL FIX)

**Steps:**
1. Click "Agents" in the sidebar
2. Click on any agent card (e.g., "main", "hooks", "beta")
3. **Expected:** Modal opens showing:
   - Agent name and ID
   - Gateway badge (C3PO or R2D2)
   - Model name
   - Sessions count
   - SOUL.md content in scrollable area
   - Active sessions list with token counts
   - Workspace files list

**Pass Criteria:**
- Modal opens on click
- SOUL.md content loads (may be "SOUL.md not found" if agent doesn't have one)
- Sessions show correct token counts
- Close button works

---

### ✅ 2. Task Detail View (ALREADY WORKING)

**Steps:**
1. Go to Dashboard (home/board view)
2. Click any task card on the Kanban board
3. **Expected:** Modal opens showing:
   - Task title and description
   - Priority badge
   - Status
   - Assigned agent (if any)
   - Activity/comments thread
   - Comment input box
   - Approve/Rework buttons (if in Review status)

**Pass Criteria:**
- Modal opens on click
- Comments display correctly
- Can add new comment
- Agent working indicator shows for in-progress tasks

---

### ✅ 3. Usage/Cost Page (ERROR HANDLING FIX)

**Steps:**
1. Click "Usage" in the sidebar
2. **Expected:** Page displays:
   - Warning banner if provider errors exist (e.g., "Anthropic OAuth 403")
   - Total Cost stat card
   - Input/Output/Total tokens
   - Active Sessions count
   - Usage Over Time chart
   - By Agent breakdown
   - Raw gateway response (expandable)

**Pass Criteria:**
- Page loads (NOT blank)
- Warning banner appears if provider has auth issues
- Shows available data even if some providers fail
- Refresh button works

---

### ✅ 4. Agent Creation (VERIFY WORKING)

**Steps:**
1. Go to Agents view
2. Click "Create Agent" button
3. Fill in:
   - Agent ID: `test-agent-001`
   - Identity: `You are a helpful test agent.`
4. Click "Create Agent in OpenClaw"
5. **Expected:**
   - Success message appears
   - Agent appears in the agent grid
   - Can click new agent to see details

**Pass Criteria:**
- Form submits without error
- Success message shows
- Agent appears in list after refresh

---

### ✅ 5. Sessions View (NEW FEATURE)

**Steps:**
1. Click "Sessions" in the sidebar (new nav item between Missions and Memory)
2. **Expected:** Page displays:
   - Total Sessions count (should be ~61)
   - Token statistics cards (Total/Input/Output)
   - Session list showing:
     - Session key
     - Gateway badge
     - Agent ID
     - Model and provider
     - Token counts
     - Last activity timestamp
   - Reset/Delete buttons (placeholders)

**Pass Criteria:**
- Sessions list loads
- Shows correct count (verify matches gateway data)
- Token stats are accurate
- Can identify which gateway each session belongs to

---

### ✅ 6. Dashboard Overview

**Steps:**
1. Go to Dashboard (home/board view)
2. Check header stats
3. **Expected:**
   - Gateways status shows connected count (e.g., "2/2")
   - C3PO and R2D2 both show connected (green pulsing dot)
   - Agent count shows total (e.g., "40")
   - Task count shows current tasks
   - Live terminal on right shows activity feed

**Pass Criteria:**
- All gateway connections show green
- Stats are accurate
- Kanban board displays tasks
- Can drag-drop tasks between columns

---

### ✅ 7. Task Creation

**Steps:**
1. In Dashboard, click "+" button in INBOX column
2. Fill in:
   - Title: `Test bug fix validation`
   - Description: `Verify all bugs are fixed`
   - Priority: High
   - Assign to: (select an agent)
3. Click "Create Task"
4. **Expected:**
   - Modal closes
   - Task appears in INBOX column
   - If agent assigned, task auto-dispatches to agent

**Pass Criteria:**
- Task appears on board
- If assigned, shows agent icon
- Can click task to view details

---

### ✅ 8. Task Workflow

**Steps:**
1. Create a task or use existing one
2. Drag from INBOX → ASSIGNED
3. Click "Dispatch" button
4. Select agent and dispatch
5. Wait for agent to respond (task moves to REVIEW)
6. Click task in REVIEW
7. Click "Approve & Done" or "Request Rework"

**Pass Criteria:**
- Drag-drop works
- Dispatch modal opens and submits
- Task shows "🤖 Working..." when agent is processing
- Task auto-moves to REVIEW when agent completes
- Can approve or request rework

---

### ✅ 9. Other Views (Verify Load)

Quick checks for other views:

- **Chat:** Opens chat interface
- **Missions:** Shows missions list (or empty state)
- **Memory:** Shows agent files/memory (if memory-manager component works)
- **Skills:** Shows skills list
- **Workflows:** Shows workflow manager
- **Tools:** Opens tools playground
- **Approvals:** Shows approval queue
- **Cron:** Shows scheduled jobs with enable/disable toggles
- **Logs:** Shows gateway logs
- **Help:** Shows documentation

**Pass Criteria:**
- Each view loads without errors
- No blank pages
- UI is responsive

---

### ✅ 10. Navigation & Theme

**Steps:**
1. Click through each sidebar icon
2. Verify active state highlights
3. Click theme toggle (sun/moon icon in header)
4. Click terminal toggle

**Pass Criteria:**
- Active nav item shows blue highlight and left accent bar
- Theme switches between dark/light
- Terminal drawer slides in/out from right
- All icons and labels correct

---

## Regression Testing

Verify nothing broke:

- [ ] Gateway connections still work
- [ ] Multi-gateway (C3PO + R2D2) still functional
- [ ] Dark theme preserved everywhere
- [ ] No console errors in browser dev tools
- [ ] Terminal aesthetic intact
- [ ] No visual regressions

---

## Known Issues (Not Blocking)

1. **Session reset/delete** - Buttons show but backend not implemented
2. **Agent file viewer** - Shows list but no content preview yet
3. **Usage time-series** - Mock data shown, needs real data
4. **Memory manager** - Depends on external component (not modified)

---

## Performance Check

- [ ] Page loads in < 2 seconds
- [ ] No excessive re-renders
- [ ] Smooth animations
- [ ] No memory leaks (check Dev Tools Memory tab)

---

## Browser Compatibility

Test in:
- [x] Chrome/Chromium
- [ ] Firefox
- [ ] Safari

---

## Manual Verification Commands

```bash
# Check build
cd ~/clawd/mission-control
npm run build

# Check TypeScript
npx tsc --noEmit

# Check for console errors
# Open browser DevTools → Console → should be clean

# Check gateway connections
curl http://localhost:3000/api/openclaw/status

# Check agents endpoint
curl http://localhost:3000/api/agents

# Check sessions endpoint
curl http://localhost:3000/api/openclaw/sessions
```

---

## Sign-Off Checklist

- [ ] All 10 test scenarios pass
- [ ] No TypeScript errors
- [ ] No console errors
- [ ] Build succeeds
- [ ] Dev server runs without crashes
- [ ] Multi-gateway functionality intact
- [ ] Dark theme working
- [ ] All new features documented

---

**Tester:** _______________  
**Date:** _______________  
**Sign-off:** _______________
