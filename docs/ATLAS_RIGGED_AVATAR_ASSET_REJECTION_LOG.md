# Atlas Rigged Avatar Asset Rejection Log

This file records every candidate asset pack that was rejected and the reasons why.
Used as a quality gate reference — do not re-approve a pack whose failures are listed here.

---

## Entry 001 — 2026-05-24

**Pack name**: AI image generator output (Step 139 candidate preview)  
**Pack path**: `/public/atlas/rigged-candidates/` (files removed after review)  
**Reviewed in**: DIAG → CANDIDATE ASSETS preview mode  
**Decision**: ❌ REJECTED — do not promote to production

### Failure reasons

| Issue | Detail |
|-------|--------|
| Baked checkerboard background | Transparency was rendered as a visible pixel pattern, not real alpha. The compositor rendered the checkerboard as opaque pixels on top of the face. |
| Eyes duplicated | The eye sprites included the full base face eye region, causing the eyes to appear twice — once from the base face and once from the sprite layer. |
| Eyes floating | Eye sprites were not aligned to the base face coordinate grid — they sat above the actual eye position. |
| Brows too heavy | Brow sprites were thick, high-contrast, cartoon-like. Not consistent with Atlas holographic aesthetic. |
| Mouth too large | Mouth sprites covered a larger region than the mouth on the base face, making it look pasted on rather than integrated. |
| Poor alignment | Features did not align pixel-for-pixel with the base face. ±3px tolerance exceeded on most features. |
| Visual regression | With candidate preview enabled, Atlas looked worse than with no sprites at all. A candidate that degrades quality must be rejected. |

### What "baked checkerboard" means

AI image generators (DALL-E, Midjourney, Stable Diffusion) may render the PNG transparency checkerboard pattern as actual image pixels when the output format does not preserve the alpha channel. The result looks like a correct transparent PNG when viewed in a thumbnail, but when composited over the face it shows a grey-and-white grid background.

A correct transparent PNG will show a checkerboard pattern in image editors (Photoshop, GIMP, Affinity Photo, Preview), but the pattern is a display metaphor — not real pixels. The actual pixel data outside the feature is RGBA (0, 0, 0, 0).

**Test**: Open the PNG in Photoshop or Affinity Photo. Select All. If you can delete the "background" and reveal true transparency, the file is correct. If the checkerboard is actual pixels that you selected, the file is not a valid transparent PNG.

### Root cause

These assets were produced by a text-to-image AI model that was prompted for a "transparent PNG layer" but may have output a flattened RGBA with checkerboard pixels instead of true alpha = 0 regions.

### What is needed instead

1. An image editor workflow (Photoshop, Affinity Photo, GIMP, Pixelmator)
2. The base face (`/public/atlas/atlas-face-reference.png`) as a locked reference layer
3. A new blank layer above the reference
4. The feature painted on the transparent layer only
5. Reference layer hidden/deleted before export
6. Export as PNG with alpha channel
7. Verify: open in image editor, outer region must be fully transparent (true alpha)

See: `docs/ATLAS_MINIMUM_RIGGED_ASSET_HANDOFF.md` for full workflow

---

## Entry 002 — 2026-05-24

**Pack name**: Manual mouth_closed v1 (Step 143 — in-browser layer painter)  
**Pack path**: `/public/atlas/rigged-candidates/rejected/2026-05-24-manual-mouth-closed-v1/mouth_closed.png`  
**Reviewed in**: DIAG → CANDIDATE ASSETS preview mode  
**Decision**: ❌ REJECTED — avatar rigging workstream parked

### Failure reasons

| Issue | Detail |
|-------|--------|
| Brush strokes too large | The painted mouth shape was much wider than the lip region on the base face — looked like a large blob rather than lips. |
| Too bright | Luminance of the painted pixels did not match the Atlas holographic palette — too white/bright, did not integrate. |
| Not natural-looking | Result was clearly hand-drawn with a round brush, not aligned to the natural lip contour of the base face. |
| Manual drawing insufficient | The in-browser painter can produce valid transparent PNGs technically, but achieving natural-looking holographic facial features requires specialist design skill, not freehand brush painting. |

### Decision: Park the rigging workstream

After two failed candidate packs (AI-generated and manual), the conclusion is that producing quality layered assets requires a specialist designer using proper image editing software with the base face reference loaded as a guide layer. The architecture (compositor, manifest, workbench, validation) remains fully intact and ready to activate. The workstream is deferred until properly-produced assets are available.

**What is needed**: A designer or a precisely-guided AI image editor workflow that produces RGBA PNGs with:
- Real alpha transparency (not baked checkerboard)
- Feature pixels that are proportionally and positionally accurate to the base face
- Visual style consistent with the Atlas holographic palette (deep navy, cyan luminous edge)

See `docs/ATLAS_RIGGED_AVATAR_ASSET_SPEC.md` for full asset requirements.

---

## Rejection Checklist (apply to every candidate before setting candidateExists:true)

- [ ] Open PNG in image editor — confirm outer region is transparent (not checkerboard pixels)
- [ ] Overlay sprite on base face at 50% opacity — feature must land on the matching feature
- [ ] Check alignment tolerance — maximum ±3 px from base face feature position
- [ ] Eyes: confirm sprite does NOT duplicate the base face eyes (eyes sprite should show only the overlay, not the full eye from scratch if the base face already has eyes)
- [ ] Brows: confirm stroke weight is subtle — same visual weight as base face brows
- [ ] Mouth: confirm lip span matches base face lip span (approximately 110 px wide)
- [ ] Confirm holographic cyan/navy palette — no warm tones, no high-contrast outlines
- [ ] Toggle candidate preview in DIAG — Atlas must look the same or better, never worse
- [ ] Dean approves visually

---

*Add new entries to this file whenever a pack is rejected. Never delete past entries.*
