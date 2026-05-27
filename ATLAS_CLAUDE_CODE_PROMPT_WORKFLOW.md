# ATLAS CLAUDE CODE PROMPT WORKFLOW
Date: 2026-05-22

---

## ⚠️ CRITICAL WARNING

**Do NOT wrap Claude Code prompts in `cat <<'EOF' | pbcopy` shell syntax.**

That pattern is a Mac Terminal command. If pasted into Claude Code, it will be interpreted as instructions — not executed as a shell script. Always give Claude Code raw text only.

---

## The Correct Workflow

```
ChatGPT
  │
  │  Writes a raw Claude Code prompt (plain text, no shell wrappers)
  │
  ▼
Dean
  │
  │  Pastes raw prompt text directly into Claude Code input
  │
  ▼
Claude Code
  │
  │  Reads the prompt, performs the task (edits files, runs builds, etc.)
  │  Copies final summary to clipboard via pbcopy (when safe and appropriate)
  │
  ▼
Dean
  │
  │  Pastes final summary back into ChatGPT
  │
  ▼
ChatGPT
     Reads the result and writes the next step prompt
```

---

## The Two Contexts — Key Distinction

| Context | What goes there | Shell syntax allowed? |
|---|---|---|
| **Claude Code input** | Raw task instructions — plain text | ❌ No |
| **Mac Terminal** | Shell commands, scripts, pbcopy wrappers | ✅ Yes |

### Claude Code prompt — correct
```
# AI Work Factory Step 88: Mission Queue localStorage persistence

Safety:
- Local-only. No deploy.

Context:
The Mission Queue resets on every page reload...

Goal:
Mission items persist across page reloads.

Tasks:
1. Add useEffect to write missions to localStorage on change.
2. Rehydrate from localStorage on mount.
3. Run npm run build — zero errors.

Output:
- SUCCESS or BLOCKED
- exact next step
```

### Mac Terminal command — correct
```
cat <<'EOF' | pbcopy
...some text to copy...
EOF
echo "✅ Copied to clipboard"
```

### ❌ Do not do this — shell wrapper pasted into Claude Code
```
cat <<'EOF' | pbcopy
# AI Work Factory Step 88...
EOF
```
Claude Code will read this as a task to execute shell commands, not as step instructions.

---

## Standard Claude Code Prompt Format

Every step prompt delivered to Claude Code should follow this structure:

```
# AI Work Factory Step [N]: [Short descriptive title]

Safety:
- Local-only.
- No deploy.
- No external accounts.
- No production data.
- No live agent activation.
- [any step-specific constraints]

Context:
[1–3 sentences: why this step exists, what problem it solves]

Goal:
[One sentence: what should be true after this step that isn't true now]

Tasks:
1. [Specific, concrete, imperative action]
2. [Specific, concrete, imperative action]
3. Run npx tsc --noEmit — zero errors.
4. Run npm run build — zero errors, zero warnings.
5. Create [REPORT_NAME].md at [path].

Validation:
- [Specific thing to check in the UI]
- [Specific state transition to verify]

Report path:
/Users/deanmeldau/atlas-jarvis-mission-control/[REPORT_NAME].md

Output:
- SUCCESS or BLOCKED
- [specific check]: YES/NO
- build errors: 0
- exact next step

Copy final summary to clipboard.
```

---

## Clipboard at End of Step

Claude Code can copy its final summary to the clipboard by running:

```bash
echo "summary text here" | pbcopy
```

or for multi-line:

```bash
cat <<'SUMMARY' | pbcopy
## Step N — SUCCESS
...
SUMMARY
```

This is safe. It happens inside a Bash tool call within Claude Code — it is not the prompt itself.

When the instruction "Copy final summary to clipboard" appears at the end of a prompt, Claude Code will run this as a Bash command after completing the task.

---

## Why This Workflow Speeds Up Iteration

1. **No manual copy-paste of large blocks** — ChatGPT delivers the raw prompt; Dean pastes once into Claude Code.
2. **No context switching overhead** — clipboard carries the result back to ChatGPT automatically.
3. **No partial copies** — structured format means the full prompt is always complete.
4. **Error-free handoff** — Claude Code's final summary is exactly what ChatGPT needs to plan the next step.

---

## Files Affected

No application code was changed. This is a workflow documentation file only.

---

## Summary

| Check | Result |
|-------|--------|
| Workflow documented | ✅ YES |
| Warning about pbcopy shell wrapping | ✅ YES |
| Correct prompt format defined | ✅ YES |
| Claude Code clipboard convention | ✅ YES |
| No code changes | ✅ CLEAN |

---

## Exact Next Step

# AI Work Factory Step 88: Mission Queue localStorage persistence

Safety:
- Local-only. No deploy. No external accounts.
- No production data. No live agent activation.

Context:
The Mission Queue resets on every page reload. Dean wants missions to survive refreshes so the queue reflects real ongoing project work, not just the current browser session.

Goal:
Mission Queue items persist across page reloads using localStorage. Rehydrated on mount. Clearable via button.

Tasks:
1. In AtlasCommandView, change missions useState initializer to read from localStorage key "atlas-missions" — parse JSON, validate it is an array, fall back to makeInitialMissions() if missing or invalid.
2. Add useEffect that serializes missions to localStorage("atlas-missions") whenever missions state changes.
3. Add a small "CLR" button next to the mission count badge in the queue header — onClick clears localStorage key and resets missions to empty array [].
4. Run npx tsc --noEmit — zero errors.
5. Run npm run build — zero errors, zero warnings.
6. Create ATLAS_MISSION_QUEUE_PERSISTENCE_REPORT.md.

Output:
- SUCCESS or BLOCKED
- localStorage persistence working: YES/NO
- build errors: 0
- exact next step

Copy final summary to clipboard.
