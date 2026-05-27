# Atlas Rigged Avatar — Candidate Assets

This folder holds candidate sprites under review. They are **NOT production assets**.

## Purpose

Drop candidate PNGs here for visual review before approving them into production.
Production assets live in `/public/atlas/rigged/` and are never placed here.

## Folder Structure

```
rigged-candidates/
  mouth/
    mouth_closed.png
    mouth_open_small.png
    mouth_open_medium.png
  eyes/
    eyes_open.png
    eyes_closed.png
  brows/
    brow_neutral.png
    brow_thinking.png
```

## Review Workflow

1. Drop candidate PNG into the correct subfolder here
2. Set `candidateExists: true` for that entry in `ATLAS_AVATAR_CANDIDATE_MANIFEST`
   (`src/lib/atlas-rigged-avatar.ts`)
3. Open DIAG → CANDIDATE ASSETS in Mission Control
4. Toggle "Preview ON" to see the candidate on the live face
5. Run visual approval checklist in DIAG
6. If approved:
   - Copy file to `/public/atlas/rigged/` (production folder)
   - Set `exists: true` in `ATLAS_AVATAR_MANIFEST`
   - Run `npm run build` — must pass clean
7. Leave `candidateExists: true` in candidate manifest for record-keeping

## What Never Goes Here

- Production-approved assets (use `/public/atlas/rigged/` for those)
- Placeholder images or test patterns
- Non-PNG files

## Spec Reminder

All candidates must be: **398×380 px · PNG RGBA · transparent background**
See: `docs/ATLAS_MINIMUM_RIGGED_ASSET_HANDOFF.md`
