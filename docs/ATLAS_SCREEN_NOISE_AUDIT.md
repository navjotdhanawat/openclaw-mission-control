# Atlas Screen Noise Audit

> Re-run after every 3–4 steps.  
> Goal: Every visible control must do something, explain something, show a real state, or be clearly marked locked/coming soon.

---

## Step 125 — UI Simplification + Purpose Cleanup

### Labels Renamed (Step 125)
| Was | Now | Panel |
|-----|-----|-------|
| `asgn` | `assigned` | Worker Registry strip |
| `hist` | `saved` | Worker Registry strip |
| `exec` | `active` | Worker Registry strip |
| `gate lock` | `locked` | Worker Registry strip |

### Sections Collapsed by Default (Step 125)
| Section | Was | Now |
|---------|-----|-----|
| Readiness panel (10 sliders) | Always visible | Collapsed — click to expand |
| Start Here workflow guide | Did not exist | Added, collapsed by default |

### Dead Controls Fixed (Step 125)
| Element | Was | Now |
|---------|-----|-----|
| LIVE TERMINAL command input | Dead input, no submit handler | Replaced with read-only diagnostic note: "Activity log — type commands in the Atlas panel" |

### New Elements Added (Step 125)
| Element | Purpose |
|---------|---------|
| Start Here guide (right col) | Shows 5-step Atlas workflow — collapsed by default, expandable |
| Worker Registry subtitle | "Click a worker to inspect — all locked for execution" |
| Readiness purpose note | "Local progress tracking — click % to edit. Does not affect execution." |

### Purpose Tooltips/Notes Added (Step 125)
| Element | Tooltip / Note |
|---------|---------------|
| Atlas Workers header count badge | "Specialist AI departments — all locked until execution is enabled" |
| Local Pipeline header | "Approved missions saved to local DB — no execution" |
| Mission Queue label | "Ideas and projects Atlas is planning — workers suggested, not yet active" |
| Live Activity header | "local only" label + title |

### Empty States Improved (Step 125)
| Panel | Was | Now |
|-------|-----|-----|
| Mission Queue (empty) | "No missions — describe a project to start one" | "No missions yet / Type or speak a business idea below to start" |
| Local Pipeline (empty) | "No missions in local pipeline yet" | "No missions in pipeline yet / Approve a mission above, then tap → PIPELINE" |

---

## Step 123 — Architecture Layer (Previous)
| Element | Was | Now |
|---------|-----|-----|
| All 10 main nav items | Wired (no aria-labels) | Wired + aria-labels added |
| Settings button | Wired (no aria-label) | Wired + aria-label added |
| "AT" profile circle | Dead — no click handler | Wired → Profile locked HUD |
| Build, Finance, Reports | Not present | Added as locked nav items |
| System Integrations | Not present | Added as locked nav item |

### Worker Registry Strip (Step 123 state)
| Label | Meaning |
|-------|---------|
| `assigned` | Workers with mission assignments |
| `approved` | Workers with approved assignments |
| `saved` | Workers with saved review history |
| `active` | Active executions (always 0) |
| `locked` | Workers behind execution gate (always 17) |

---

## Principles Going Forward

Every UI element must satisfy at least one of:
- **Acts**: clicking/interacting does something meaningful
- **Informs**: shows a real, changing, or accurate state
- **Explains**: tooltip or label clarifies what it means
- **Declares**: clearly marked as coming soon or locked

---

## Future Cleanup Candidates

1. **Readiness sliders** — currently 10 items; consider grouping by category in a future step
2. **`SYSTEM ONLINE`/`OFFLINE` label** — useful, but could show last-connection time
3. **Long readiness list** — consider top-5 most important + expand to see all
4. **"Coming Next" placeholder sections** in AtlasCommandView — should be replaced with real panels when features ship
5. **Start Here guide** — currently 5 steps; could animate or highlight current step based on state

---

## Status: RESOLVED in Step 125

All previous cleanup candidates from Step 123 were either fixed or intentionally deferred:

- ✅ Dead LIVE TERMINAL input — replaced with read-only diagnostic note
- ✅ `asgn` label — renamed to `assigned`
- ✅ Readiness sliders — collapsed by default
- ⏳ "Coming Next" placeholders — kept as-is (real features coming)
- ⏳ `SYSTEM ONLINE`/`OFFLINE` — kept as-is (accurate state display)
