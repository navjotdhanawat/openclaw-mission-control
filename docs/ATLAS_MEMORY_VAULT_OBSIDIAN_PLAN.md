# Atlas Memory Vault — Obsidian-Compatible Architecture Plan

> Status: Architecture only — not built  
> Obsidian: NOT installed  
> File writes: NOT active  
> All memory writes require human approval

---

## Concept

Atlas maintains a local Markdown vault that is compatible with Obsidian.  
The vault stores structured notes, decisions, project context, and worker outputs.  
Atlas reads from the vault to maintain context across sessions.  
Atlas writes to the vault only after explicit human approval.

---

## Vault Structure

```
~/atlas-vault/
├── Atlas Memory/
│   ├── Daily Notes/          — session summaries
│   ├── Decisions/            — approved go/no-go decisions
│   └── Reflections/          — Atlas meta-observations
├── Projects/
│   ├── [project-name]/
│   │   ├── Overview.md
│   │   ├── Status.md
│   │   └── Decisions/
│   └── ...
├── Ideas/
│   ├── [idea-title].md       — business concept blueprints
│   └── ...
├── Workers/
│   ├── [worker-id]/
│   │   ├── Charter.md
│   │   ├── Dry-Run-History/
│   │   └── Notes.md
│   └── ...
├── Reports/
│   ├── [date]-[mission].md   — synthesis reports
│   └── ...
├── Decisions/
│   ├── [date]-[decision].md  — major decisions with context
│   └── ...
├── Meetings/
│   ├── [date]-[topic].md
│   └── ...
├── People/
│   ├── [name].md             — stakeholder notes (with permission)
│   └── ...
└── Systems/
    ├── Integrations.md       — integration status log
    └── Architecture.md       — system state notes
```

---

## Write Policy

| Type | Policy |
|------|--------|
| Decision records | Human approval required |
| Project notes | Human approval required |
| Dry-run reports | Human approval required |
| Worker observations | Opt-in per session |
| Meeting notes | Explicit user trigger only |
| People notes | Explicit user permission only |
| Daily session summary | Optional, user-controlled |

**No silent writes. No automatic background memory.**

---

## Atlas Read Policy

Atlas reads from the vault to:
- recall previous decisions
- maintain project context across sessions
- avoid re-asking already-answered questions
- surface relevant past analysis when starting new missions

Reading is passive and requires no approval.  
Atlas notes when it is reading from memory (transparent attribution).

---

## Technical Implementation Plan

### Phase 1 (Next)
- Local vault directory selector in Settings
- First write: dry-run synthesis report (after human clicks Save to Vault)
- Markdown template: decision record format

### Phase 2
- Atlas reads vault on session start (recent decisions + active projects)
- Worker charter export to vault (Workers/ folder)
- Session summary generation (optional, user-triggered)

### Phase 3
- Vector index of vault contents for semantic search
- Atlas references vault knowledge in responses (with source attribution)
- Bi-directional sync: Atlas can update existing notes with approval

### Phase 4
- Full context window enrichment from vault
- Long-term project tracking across weeks/months
- Multi-user vault support (future)

---

## Obsidian Compatibility

The vault format is plain Markdown with YAML frontmatter.  
It is compatible with Obsidian, iA Writer, Typora, and any Markdown editor.  
No Obsidian installation is required to use the vault.  
If Obsidian is installed, the user can point it at `~/atlas-vault/` for a visual graph view.

---

## Privacy and Security

- All vault files are local only — never sent to the cloud without explicit user action
- Sensitive content (people notes, financial records) stored in a `_private/` subfolder
- Private folder requires additional permission to read/write
- No vault content is included in AI prompts without user confirmation
