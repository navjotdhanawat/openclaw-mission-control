# ATLAS CLIPBOARD WORKFLOW STANDARD
Date: 2026-05-22

---

## Status: SUCCESS

---

## Why This Workflow Exists

Atlas and the AI Work Factory are built one step at a time, with each step delivered as a structured prompt. Without a clipboard convention, Dean would have to manually select large blocks of text from chat history each time he wanted to paste a step prompt into Claude Code. On long prompts (20–60 lines), this wastes time and introduces copy errors.

The clipboard workflow eliminates that friction entirely: the prompt is copied automatically the moment it is delivered, ready to paste.

---

## How Dean Uses It With Claude Code

1. Claude generates the next step prompt wrapped in the `pbcopy` heredoc.
2. Dean pastes the entire block into his terminal and hits Enter.
3. The prompt is now in his clipboard.
4. Dean switches to Claude Code and pastes — the full step prompt is ready to execute.
5. Claude Code runs the step and returns results.
6. Repeat from step 1.

This makes each iteration a single paste operation rather than a multi-step selection exercise.

---

## Why It Speeds Up Iteration

| Without convention | With convention |
|--------------------|-----------------|
| Scroll back to find prompt | Prompt already in clipboard |
| Manually select 30–60 lines | One terminal paste |
| Risk of partial selection | Always complete |
| Context switching overhead | Zero overhead |

For a 20-step build session, this saves several minutes and removes a persistent source of copy errors.

---

## The Convention

Every operational prompt — step instructions, task specs, workflow directives — must be wrapped as follows:

```
cat <<'EOF' | pbcopy
# AI Work Factory Step N: [title]

Safety:
- Local-only.
- No deploy.
- No external accounts.
- No production data.
- No live agent activation.

Context:
[why this step exists]

Goal:
[what should exist after this step that didn't before]

Tasks:
1. [concrete task]
2. [concrete task]
...

Output:
- SUCCESS or BLOCKED
- [specific things to verify]
- exact next step
EOF

echo "✅ Prompt copied to clipboard"
```

The `echo` line confirms execution and provides a visual signal that the clipboard is loaded.

---

## Anatomy of a Good Step Prompt

### Safety block
Always first. Reminds both Dean and Claude what is and is not in scope. Prevents scope creep. Critical for a system that will eventually have real agent execution.

### Context block
One to three sentences. Why does this step exist? What problem does it solve? This is the "why" that helps Claude make good decisions when the exact task is ambiguous.

### Goal block
One sentence. What should be true after this step that isn't true now? Framed as an observable outcome, not a task list.

### Tasks block
Numbered, concrete, imperative. Each task is something that can be checked off. No vague items like "improve the UI" — always "Replace hardcoded X with dynamic Y from state Z."

### Output block
What Claude should report back. Always includes:
- `SUCCESS` or `BLOCKED` (binary — no partial credit)
- Specific verifiable checks (build errors, UI behavior, state transitions)
- `exact next step` — so the next prompt can be written immediately

---

## Examples

### Correct usage

```
cat <<'EOF' | pbcopy
# AI Work Factory Step 88: Mission Queue localStorage persistence

Safety:
- Local-only. No deploy. No external accounts.

Context:
The Mission Queue currently resets on every page reload. Dean wants to pick up where he left off without rebuilding the queue from chat history.

Goal:
Mission Queue items survive page reload — the same missions appear after refresh that were there before.

Tasks:
1. On missions state change, serialize to localStorage key "atlas-missions".
2. On mount, rehydrate from localStorage if key exists; otherwise use makeInitialMissions().
3. Add a "Clear queue" button that clears localStorage and resets to empty.
4. Run npm run build — zero errors.
5. Create ATLAS_MISSION_QUEUE_PERSISTENCE_REPORT.md.

Output:
- SUCCESS or BLOCKED
- localStorage read/write working: YES/NO
- build errors: 0
- exact next step
EOF

echo "✅ Prompt copied to clipboard"
```

### Incorrect usage (do not do this)

```
# Just ask Claude directly in chat without the heredoc wrapper
"Hey can you add localStorage to the mission queue?"
```

This works but leaves the next prompt uncopyable — the next step requires Dean to manually find and select it.

---

## Scope

This convention applies to:
- All AI Work Factory step prompts
- All Atlas Mission Control development prompts
- Any multi-step build session where Claude Code is the executor

It does NOT apply to:
- Quick one-off questions ("what does this function do?")
- Conversational clarifications
- Any prompt under ~5 lines

---

## Files Affected

None. This is a workflow document only. No Atlas runtime, no Mission Control UI, no API routes were modified.

---

## Convention Status

| Check | Result |
|-------|--------|
| Convention documented | ✅ YES |
| Saved to persistent memory | ✅ YES |
| Example prompts included | ✅ YES |
| No code changes | ✅ CLEAN |
| Build unchanged | ✅ NOT RUN (no code changes) |

---

## Exact Next Step

```
cat <<'EOF' | pbcopy
# AI Work Factory Step 88: Mission Queue localStorage persistence

Safety:
- Local-only. No deploy. No external accounts.
- No production data. No live agent activation.

Context:
The Mission Queue resets on every page reload. Dean wants missions to survive refreshes so the queue reflects ongoing project work, not just the current session.

Goal:
Mission Queue items persist across page reloads using localStorage. Rehydrated on mount. Clearable via button.

Tasks:
1. In AtlasCommandView, add useEffect that writes missions to localStorage("atlas-missions") on every missions state change.
2. Change useState initial value from makeInitialMissions() to: read localStorage("atlas-missions") → parse → if valid array use it, else makeInitialMissions().
3. Add a "CLR" button next to the mission count badge in the queue header — clears localStorage and resets missions to [].
4. Run npx tsc --noEmit — zero errors.
5. Run npm run build — zero errors, zero warnings.
6. Create ATLAS_MISSION_QUEUE_PERSISTENCE_REPORT.md.

Output:
- SUCCESS or BLOCKED
- localStorage persistence working: YES/NO
- build errors: 0
- exact next step
EOF

echo "✅ Prompt copied to clipboard"
```
