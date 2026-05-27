# Atlas Minimum Rigged Asset Handoff

> ⚠ **WORKSTREAM PARKED (Step 144 — 2026-05-24)** — Avatar rigging deferred. Two candidate packs rejected. Atlas clean static face is active and stable. This document preserved for when specialist-designed assets become available. Not on current critical path.

> Step 136/141 — Practical handoff for creating and importing the 7 minimum viable sprites  
> Comprehensive prompts: `docs/ATLAS_RIGGED_AVATAR_ASSET_GENERATION_PROMPTS.md`  
> Full spec: `docs/ATLAS_RIGGED_AVATAR_ASSET_SPEC.md`  
> Validator: `npm run validate:avatar-assets`  
> **Asset Workbench: `http://localhost:3001/avatar-workbench`** — visual alignment preview tool

## Manual Layer Painter Workflow (Step 142 — easiest path)

The workbench at `/avatar-workbench` includes a built-in **Manual Layer Painter** — a
canvas drawing tool that lets you paint transparent PNG layers directly in the browser
without needing Photoshop, Affinity, or GIMP.

```
1. Open http://localhost:3001/avatar-workbench
2. Scroll to "Manual Layer Painter" section
3. Select the target asset (e.g. mouth_closed.png)
4. The guide zone shows the correct drawing region on the canvas
5. Choose a colour preset (cyan, blue, ice white, etc.)
6. Adjust brush size and opacity
7. Draw the feature on the transparent canvas — base face shown dimmed as reference
8. Use Undo (⌘Z) or Clear Layer to correct mistakes
9. Check the live preview on the right — base + painted layer composited
10. Click "Export Selected Layer PNG" — browser downloads the PNG
11. Open PNG in any image editor — confirm outer region is transparent (real alpha, not pixels)
12. Move PNG to the destination folder shown in the painter UI
13. Run: npm run validate:avatar-assets
14. Set candidateExists:true in ATLAS_AVATAR_CANDIDATE_MANIFEST
15. Reload workbench → Preview ON → inspect alignment on the real face
16. Approve only if Atlas looks natural and better
```

**What the painter exports:**
- Exact 398×380 px PNG
- Transparent background (drawing canvas has no background fill)
- Only your drawn pixels — base face and guide zones are display-only, never exported
- Filename matches the selected target asset

**What the painter does NOT do:**
- Write files to disk (browser download only)
- Set candidateExists or exists flags
- Generate AI images
- Call external services

---

## Asset Workbench Workflow (Step 141)

The Asset Workbench at `/avatar-workbench` is the primary review tool for candidate sprites.
Use it before setting any `candidateExists:true` or `exists:true` flag.

```
1. Create PNG using image editor (see manual instructions below or in workbench)
2. Drop file into /public/atlas/rigged-candidates/<folder>/
3. Run: npm run validate:avatar-assets — confirm file shows ✓ PRESENT
4. Set candidateExists:true in ATLAS_AVATAR_CANDIDATE_MANIFEST
5. Open http://localhost:3001/avatar-workbench
6. Toggle "Preview ON" — inspect candidate over the base face
7. Use the guide overlays to verify alignment
8. Check transparency: outer region must be empty, not a pixel grid
9. Toggle guides and grid to verify feature positioning
10. Reject if it looks wrong or makes Atlas look worse
11. If approved: copy to /public/atlas/rigged/, set exists:true in ATLAS_AVATAR_MANIFEST
12. Run npm run build — feature activates live
```

---

---

## Base Face Reference

```
/public/atlas/atlas-face-reference.png
398×380 px — RGBA — dark navy background
```

This is the face every sprite must align to. Every layer sits pixel-for-pixel on top of this image. Use it as your registration guide in every tool you use.

---

## The 7 Files You Need

| # | File | Destination | What it activates |
|---|------|-------------|-------------------|
| 1 | `mouth_closed.png` | `/public/atlas/rigged/mouth/` | Lip sync (minimum) |
| 2 | `mouth_open_small.png` | `/public/atlas/rigged/mouth/` | Lip sync /ɛ/ /ɪ/ |
| 3 | `mouth_open_medium.png` | `/public/atlas/rigged/mouth/` | Lip sync /ɑ/ /ɒ/ |
| 4 | `eyes_open.png` | `/public/atlas/rigged/eyes/` | Blink |
| 5 | `eyes_closed.png` | `/public/atlas/rigged/eyes/` | Blink frame |
| 6 | `brow_neutral.png` | `/public/atlas/rigged/brows/` | Thinking expression |
| 7 | `brow_thinking.png` | `/public/atlas/rigged/brows/` | Thinking brow raise |

**All 7 must be**: 398×380 px · PNG RGBA · transparent background · same coordinate grid as base face

---

## What Each Layer Contains / Must Not Contain

### `mouth_closed.png`
**Contains**: Lips closed in neutral rest. Subtle cyan-tinted lips. Faint luminous highlight at the centre lip line.  
**Must NOT contain**: Teeth · open gap · dark fill · rectangle · moustache shape · full face · nose · chin

### `mouth_open_small.png`
**Contains**: Lips slightly parted (~8 px gap). Suggestion of upper teeth edge. Small dark interior with cyan inner-edge glow.  
**Must NOT contain**: Wide open look · full face · cartoon outlines · opaque background

### `mouth_open_medium.png`
**Contains**: Lips parted ~22 px. Upper and lower lip separated. Upper teeth visible. Dark interior with subtle cyan glow on inner lip edges.  
**Must NOT contain**: Exaggerated opening · smear · full face · opaque fill

### `eyes_open.png`
**Contains**: Both eyes open. Cyan iris with luminous centre. Pale cyan-tinted sclera. Clean eyelid edge.  
**Must NOT contain**: Full face · nose · mouth · cartoon lash lines · warm-toned whites

### `eyes_closed.png`
**Contains**: Both eyelids descended. Clean lid crease. Faint cyan edge highlight along the closed lid line.  
**Must NOT contain**: Open eye visible · full face · cartoon shape

### `brow_neutral.png`
**Contains**: Both brows in flat resting arc. Pale cyan-navy tint. Natural width and taper.  
**Must NOT contain**: Full face · exaggerated arch · cartoon thickness

### `brow_thinking.png`
**Contains**: Same as brow_neutral but inner corners of each brow raised ~5 px. Subtle concentration look.  
**Must NOT contain**: Angry/aggressive look · full face · cartoon

---

## Exact Export Spec

```
Format:      PNG (PNG-24 / PNG RGBA — not JPEG, not WebP, not GIF)
Dimensions:  398 × 380 pixels (width × height)
Background:  Transparent — alpha = 0 everywhere outside the painted feature
Colour mode: RGBA (not RGB, not Indexed)
Resolution:  72 ppi is fine — pixel dimensions are what matter
```

**Verification in any image editor**: open the PNG and confirm the area outside the feature shows as a checkerboard pattern (meaning transparent).

---

## Copy-Paste Prompts (One Per File)

These are ready to paste into any AI image generator or use as a design brief.

---

### Prompt 1 — `mouth_closed.png`

```
Transparent PNG layer asset, 398×380 pixels, for compositing over a holographic AI avatar face.

Reference face: /public/atlas/atlas-face-reference.png — deep navy-blue holographic face, cyan luminous features.

Create ONLY the mouth/lips layer. Lips closed in neutral resting position. Both lips together, gentle horizontal curve with slight upward turn at corners. Subtle cupid's bow on upper lip. A thin luminous cyan highlight line along the centre where upper and lower lip meet. Lip colour: deep teal-blue with cool cyan edge glow. No teeth visible. No dark fill. No outlines.

Position: lips centred at approximately x:199, y:265 on the 398×380 canvas. Lip span approximately 110 px wide, 28 px tall.

Everything outside the lip area must be fully transparent (alpha = 0). No background fill. No full face. No nose. No chin. No rectangle. No moustache shape. No cartoon look. Holographic sci-fi premium aesthetic.
```

---

### Prompt 2 — `mouth_open_small.png`

```
Transparent PNG layer asset, 398×380 pixels, for compositing over a holographic AI avatar face.

Reference face: same navy/cyan holographic style as atlas-face-reference.png.

Create ONLY the mouth layer, lips slightly parted. Gap between upper and lower lip approximately 8 pixels. Upper lip lifts slightly, lower lip drops slightly. Slight suggestion of upper teeth edge — barely visible, no full teeth. Interior of gap is very dark navy with a faint cyan edge glow on the inner lip edges. Same lip colour scheme as closed mouth.

Position: centred at x:199, y:265. Lip span approximately 110 px wide, total mouth height ~36 px including gap.

Everything outside the lip area must be fully transparent. No full face. No background. No cartoon outlines. Premium holographic aesthetic.
```

---

### Prompt 3 — `mouth_open_medium.png`

```
Transparent PNG layer asset, 398×380 pixels, for compositing over a holographic AI avatar face.

Reference face: same navy/cyan holographic style as atlas-face-reference.png.

Create ONLY the mouth layer, mouth open at medium width. Gap approximately 22 pixels. Upper and lower lip clearly separated. Upper teeth partially visible — top row, edge only. Interior very dark navy (rgba 5,8,20 opacity 0.9) with subtle cyan glow along inner lip edges. Lower lip carries a soft shadow suggesting jaw depth. Lips retain same holographic cyan-teal colour.

Position: centred at x:199, y:268. Lip span approximately 115 px wide, total mouth height ~50 px including open gap.

Everything outside the mouth region fully transparent. No full face. No background fill. No smear. Premium holographic aesthetic.
```

---

### Prompt 4 — `eyes_open.png`

```
Transparent PNG layer asset, 398×380 pixels, for compositing over a holographic AI avatar face.

Reference face: same navy/cyan holographic style as atlas-face-reference.png.

Create ONLY the eyes layer. Both eyes open, natural almond shape. Iris: bright cyan (rgba 0,220,240,0.9) with luminous white-cyan centre. Pupil: very dark near-black. Sclera: pale desaturated with slight cyan tint (rgba 200,230,240,0.85) — not pure white. Upper eyelid clean smooth line. No heavy cartoon lashes. Subtle inner glow from iris.

Position: left eye centred at approximately x:130, y:145. Right eye centred at approximately x:268, y:145. Each eye approximately 48 px wide, 28 px tall. Both eyes symmetric.

Everything outside both eye regions fully transparent. No full face. No brows. No nose. No background. Premium holographic sci-fi aesthetic.
```

---

### Prompt 5 — `eyes_closed.png`

```
Transparent PNG layer asset, 398×380 pixels, for compositing over a holographic AI avatar face.

Reference face: same navy/cyan holographic style as atlas-face-reference.png.

Create ONLY the eyes layer, both eyelids closed. Upper eyelid descended to meet lower lid. A smooth curved crease across each eye area. Lid colour matches face body: deep navy-blue. A faint thin cyan highlight edge (rgba 60,180,200,0.4) along the closed lid crease line. No iris visible. No pupil. Both eyes symmetric, same vertical position as the open eye layer.

Position: left eye at approximately x:130, y:145. Right eye at approximately x:268, y:145. Each eye 48 px wide.

Everything outside the closed-lid regions fully transparent. No full face. No background. Premium holographic aesthetic.
```

---

### Prompt 6 — `brow_neutral.png`

```
Transparent PNG layer asset, 398×380 pixels, for compositing over a holographic AI avatar face.

Reference face: same navy/cyan holographic style as atlas-face-reference.png.

Create ONLY the eyebrows layer. Both brows in flat neutral resting position. Natural slightly arched shape. Brow colour: pale cyan-navy (rgba 60,110,160,0.70). Subtle width — not thick cartoon brows. Natural taper toward the outer end. Both brows symmetric.

Position: left brow centred at approximately x:130, y:115. Right brow at approximately x:268, y:115. Each brow approximately 52 px wide, 10 px tall.

Everything outside both brow regions fully transparent. No full face. No eyes. No background fill. No cartoon thickness. Premium holographic aesthetic.
```

---

### Prompt 7 — `brow_thinking.png`

```
Transparent PNG layer asset, 398×380 pixels, for compositing over a holographic AI avatar face.

Reference face: same navy/cyan holographic style as atlas-face-reference.png.

Create ONLY the eyebrows layer. Same brow shape as brow_neutral, but inner corners (the nasal side of each brow) are raised approximately 5 pixels higher. Creates a subtle concentration/thinking expression — not angry, not alarmed, just slightly angled inward-upward at the inner end. Outer anchor points remain at the same position. Same colour: pale cyan-navy (rgba 60,110,160,0.70). Both brows symmetric.

Position: left brow inner corner at approximately x:108, y:110. Right brow inner corner at approximately x:290, y:110. Outer ends remain at y:115.

Everything outside both brow regions fully transparent. No full face. No background. Premium holographic aesthetic.
```

---

## ⚠ AI Image Generator Warning — Read Before Creating Assets

**AI image generators (DALL-E, Midjourney, Stable Diffusion) are NOT a reliable path to transparent PNG layers.**

These tools may output a PNG that looks transparent in a thumbnail but has the checkerboard
pattern baked as actual pixel data instead of real alpha = 0 regions. When composited over the
Atlas face, this renders a grey-and-white grid on top of the face — making Atlas look worse,
not more alive.

**How to tell the difference:**

- Open the PNG in Photoshop, Affinity Photo, GIMP, or Pixelmator
- Select All (Ctrl+A / Cmd+A)
- If the "transparent" region is selectable as pixels — the file is NOT transparent. Rejected.
- If the region outside the feature has no pixel content and shows the layer as truly empty — the file is correctly transparent. Proceed.

**Preferred creation path — manual image editor:**

1. Open `atlas-face-reference.png` (398×380 px) in your editor
2. Lock the reference layer — it is your registration guide only, never exported
3. Create a new blank layer above it (alpha = 0 everywhere by default)
4. Paint or draw only the feature on this new layer
5. Hide or delete the reference layer
6. Export the single feature layer as PNG RGBA
7. Verify: the exported PNG shows a transparent background in the editor (no locked pixels outside the feature area)

This is the only method that reliably produces real transparent layers for compositing.

**Rejection log**: If a pack fails quality gate, see `docs/ATLAS_RIGGED_AVATAR_ASSET_REJECTION_LOG.md`

---

## Asset Quality Gate — Hard Rules

These were added after a candidate pack was rejected on 2026-05-24. Every asset must pass:

| Test | Pass condition |
|------|----------------|
| Real alpha | Outer region is alpha = 0, not rendered checkerboard |
| Alignment | Feature lands ±3 px of its position on the base face |
| No duplication | Sprite does not reduplicate a base face feature (eyes on eyes = doubled) |
| Proportional scale | Mouth ≈ 110 px wide, eyes ≈ 48 px each, brows ≈ 52 px each |
| Brow subtlety | Brow stroke weight matches base face, not cartoon-thick |
| Candidate preview test | Preview ON in DIAG → face looks same or better, never worse |
| Dean approval | Visual sign-off required before candidateExists:true |

---

## Alignment Test

Before importing, test alignment in your image editor:

1. Open `atlas-face-reference.png`
2. Place your new sprite as a layer on top
3. Set the sprite layer to ~50% opacity
4. The feature (mouth, eyes, brows) should land exactly on the corresponding feature of the base face
5. If it's misaligned, adjust the position on the sprite canvas before exporting

Acceptable tolerance: ±3 px. More than that will look wrong when the compositor renders the layers.

---

## Import + Validation Checklist

Run through this checklist for every file you add:

**Before importing:**
- [ ] PNG is 398×380 px (check in image editor: Image → Canvas Size or similar)
- [ ] Background is REAL alpha transparency — Select All in image editor: outer region must have no pixels, not a baked checkerboard (see AI Generator Warning section above)
- [ ] Feature is painted in the correct location (alignment test above)
- [ ] No rectangular shapes, smears, or placeholder blocks
- [ ] No full-face content in a feature-only layer — a mouth sprite must not contain the full face
- [ ] Feature does not duplicate the base face feature (overlay only, not redraw)
- [ ] Feature proportions match base face (see quality gate table above)
- [ ] Visual style matches Atlas — cool cyan/navy palette, no warm tones, no cartoon outlines

**Importing:**
- [ ] Place file in the correct subfolder: `/public/atlas/rigged/mouth/`, `/eyes/`, or `/brows/`
- [ ] Filename matches exactly: `mouth_closed.png`, not `Mouth_Closed.PNG`, not `mouth-closed.png`

**After placing:**
- [ ] Run `npm run validate:avatar-assets` — confirm file shows ✓ PRESENT
- [ ] Open `http://localhost:3001`
- [ ] Open DIAG → AVATAR STATUS
- [ ] Confirm asset counts do NOT update yet (exists:false by default)

**Approval:**
- [ ] Review the sprite one more time — is it good enough? Not a placeholder?
- [ ] Set `exists: true` for that entry in `src/lib/atlas-rigged-avatar.ts` → `ATLAS_AVATAR_MANIFEST`
- [ ] Run `npm run build` — must pass with zero errors
- [ ] Open DIAG again — confirm readiness badge updates
- [ ] Test TTS and face state controls — confirm nothing broke

---

## Asset Approval Table

| File | Folder | Purpose | Required For | Status | Dean Approved | `exists` |
|------|--------|---------|-------------|--------|---------------|----------|
| `mouth_closed.png` | `rigged/mouth/` | Lips at rest | BASIC_LIP_SYNC | ❌ Missing | — | `false` |
| `mouth_open_small.png` | `rigged/mouth/` | /ɛ/ /ɪ/ sounds | BASIC_LIP_SYNC | ❌ Missing | — | `false` |
| `mouth_open_medium.png` | `rigged/mouth/` | /ɑ/ /ɒ/ sounds | BASIC_LIP_SYNC | ❌ Missing | — | `false` |
| `eyes_open.png` | `rigged/eyes/` | Idle eyes | BASIC_BLINK | ❌ Missing | — | `false` |
| `eyes_closed.png` | `rigged/eyes/` | Blink frame | BASIC_BLINK | ❌ Missing | — | `false` |
| `brow_neutral.png` | `rigged/brows/` | Resting brow | BASIC_EXPRESSION | ❌ Missing | — | `false` |
| `brow_thinking.png` | `rigged/brows/` | Concentration | BASIC_EXPRESSION | ❌ Missing | — | `false` |

*Update this table as assets are produced and approved.*

---

## Prompt to Wire Assets After PNGs Are Created

Once you have the PNGs ready and have run through the checklist above, give Claude Code this prompt:

---

**Copy-paste this prompt to Claude Code when assets are ready:**

```
Atlas Mission Control — Step 137: Wire Minimum Rigged Avatar Assets

The following PNG files have been produced, inspected, and approved:

[List which files are ready, e.g.:]
- /public/atlas/rigged/mouth/mouth_closed.png ✓ approved
- /public/atlas/rigged/mouth/mouth_open_small.png ✓ approved
- /public/atlas/rigged/mouth/mouth_open_medium.png ✓ approved
- /public/atlas/rigged/eyes/eyes_open.png ✓ approved
- /public/atlas/rigged/eyes/eyes_closed.png ✓ approved
- /public/atlas/rigged/brows/brow_neutral.png ✓ approved
- /public/atlas/rigged/brows/brow_thinking.png ✓ approved

Tasks:
1. Run npm run validate:avatar-assets — confirm each approved file is present
2. In src/lib/atlas-rigged-avatar.ts → ATLAS_AVATAR_MANIFEST, set exists:true only for the
   files listed as approved above
3. Run npm run build — fix any TypeScript errors
4. Report what changed in DIAG readiness (which features activated)
5. Do not change compositor rendering logic unless the face looks broken
6. Do not change any exists flag for files not in the approved list above
7. Do not install new dependencies
8. Copy summary to clipboard

Safety: no execution gate, no workers, no integrations, no external services.
```

---

*Replace the file list above with whatever subset Dean has approved. Claude Code will only activate the approved subset.*

---

## Quick Reference

| Command | What it does |
|---------|-------------|
| `npm run validate:avatar-assets` | Check which sprites are present |
| `npm run build` | Confirm TypeScript still clean after exists flag changes |
| Open DIAG | See live readiness after setting exists:true |
| http://localhost:3001 | Mission Control — avatar face visible top-left |
