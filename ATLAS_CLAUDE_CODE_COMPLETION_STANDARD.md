# ATLAS CLAUDE CODE COMPLETION STANDARD
Date: 2026-05-22

---

## Purpose

Every Claude Code task in the AI Work Factory pipeline ends the same way:
1. A clean, human-readable final summary is generated.
2. The summary is copied to clipboard automatically via `pbcopy`.
3. Dean pastes it directly into ChatGPT as the step result.

No secrets. No logs. No stack traces. Just the paste-ready answer.

---

## Workflow Overview

```
ChatGPT (GPT-4o)
  │  generates step prompt
  ▼
Dean copies raw prompt text
  │
  ▼
Claude Code receives prompt → executes task
  │
  ▼
Claude Code generates final summary
  │  (concise, clipboard-safe, no secrets)
  ▼
Claude Code runs: printf "%s" "$SUMMARY" | pbcopy
  │
  ▼
Dean pastes clipboard → ChatGPT receives result
  │
  ▼
ChatGPT generates next step prompt
```

---

## Standard Final Summary Format

Every Claude Code step should end with a summary in exactly this structure:

```
STEP {N}: {STEP TITLE}
STATUS: SUCCESS | BLOCKED

COMPLETED:
- {feature or task 1}
- {feature or task 2}
- {feature or task 3}

BUILD: ZERO ERRORS, ZERO WARNINGS | BLOCKED — {reason}
URL: http://localhost:3001 (or N/A)

READINESS CHANGES:
- {Area}: {old%} → {new%} (+{delta}%)
- {Area}: {old%} → {new%} (unchanged)

EXACT NEXT STEP:
{one-sentence description of the next step}
```

### Rules

| Rule | Detail |
|------|--------|
| Max length | ~300 words — paste-ready for ChatGPT context window |
| Secrets | NEVER include API keys, tokens, .env.local contents, credentials |
| Logs | NEVER include raw build logs, stack traces, or npm output |
| Stack traces | Only include if STATUS is BLOCKED — truncated to the error message only |
| Build status | Always state: ZERO ERRORS / ZERO WARNINGS, or exact error count |
| URL | Include localhost URL if a UI was modified; omit for docs-only steps |
| Readiness | List every changed area; mark unchanged ones explicitly |
| Next step | One sentence only — the exact next Claude Code task |

---

## Clipboard Copy Pattern

At the end of every task, Claude Code runs:

```bash
printf "%s" "$FINAL_SUMMARY" | pbcopy
```

**Why `printf` not `echo`:**
- `echo` appends a trailing newline and interprets escape sequences differently across shells.
- `printf "%s"` is portable and does not modify the string.

**Why not `cat <<EOF | pbcopy`:**
- Heredoc syntax is for Mac Terminal / zsh shell sessions.
- Claude Code prompt inputs are raw text — shell syntax in a prompt text is not executed.
- The clipboard copy must be a Bash tool call inside Claude Code, not part of the prompt text.

**Correct Claude Code execution:**
```bash
# Claude Code runs this as a Bash tool call:
FINAL_SUMMARY="STEP 93: ...
STATUS: SUCCESS
..."
printf "%s" "$FINAL_SUMMARY" | pbcopy
```

---

## Clipboard-Safe Summary Checklist

Before copying, verify:

- [ ] No API keys (OPENAI_API_KEY, ANTHROPIC_API_KEY, etc.)
- [ ] No .env.local contents
- [ ] No bearer tokens or session tokens
- [ ] No database credentials
- [ ] No raw npm/build logs
- [ ] No full stack traces (error message only if BLOCKED)
- [ ] Under ~300 words
- [ ] Human-readable — no JSON blobs, no raw TypeScript
- [ ] Paste-ready — ChatGPT can read it without post-processing

---

## BLOCKED Status Format

If a task cannot be completed:

```
STEP {N}: {STEP TITLE}
STATUS: BLOCKED

BLOCKER:
{One-sentence description of exactly what failed and why}

ERROR (truncated):
{error message only — no full stack trace}

COMPLETED BEFORE BLOCK:
- {anything that was finished before hitting the blocker}

EXACT NEXT STEP:
{what Dean or ChatGPT should instruct Claude Code to do to resolve the block}
```

---

## Template File

A reusable fill-in-the-blank template lives at:

```
/Users/deanmeldau/atlas-jarvis-mission-control/docs/claude-code-final-summary-template.txt
```

Claude Code fills in the bracketed fields and runs `printf | pbcopy`.

---

## What This Standard Does NOT Cover

- Modifying runtime code, UI, or API routes
- Deciding what features to build (that is ChatGPT's job)
- Automated CI/CD or deployment
- Any external system integration

This standard is purely about the **communication handoff** from Claude Code back to ChatGPT via Dean's clipboard.
