# Atlas Rigged Avatar Asset Specification

> Status: **PARKED (Step 144) — two candidate packs rejected, workstream deferred to specialist design**  
> Current face: `/public/atlas/atlas-face-reference.png` — single flattened PNG, 398×380px RGBA  
> Compositor: `src/components/atlas/rigged-avatar-compositor.tsx` — wired and active  
> Manifest + validation: `src/lib/atlas-rigged-avatar.ts`  
> Animation: Activates automatically per layer once assets are dropped in + `exists:true` set  
> Drop folder: `/public/atlas/rigged/`  
> Candidate folder: `/public/atlas/rigged-candidates/`  
> **Asset Workbench: `http://localhost:3001/avatar-workbench`** — visual alignment + preview + in-browser layer painter  
> DIAG: Open DIAG in Mission Control → AVATAR STATUS or CANDIDATE ASSETS to see live readiness

---

## Current Decision: Avatar Rigging Parked (Step 144 — 2026-05-24)

Two candidate asset packs were produced and rejected:

| Entry | Pack | Failure |
|-------|------|---------|
| 001 | AI image generator output (Step 139) | Baked checkerboard background, features misaligned, duplicate eyes, cartoon brows |
| 002 | Manual in-browser painter (Step 143) | Brush strokes too large, too bright, blob-like, not natural-looking |

**Conclusion**: Producing quality sprite layers for a holographic face requires a specialist
designer with proper image editing software (Photoshop, Affinity Photo) and the base face
loaded as a locked reference layer. Neither AI generators nor freehand brush painting
can match the quality bar.

**Current state**: Atlas runs on the clean static face with animated rings, waveform, and state
glow — no layered sprites active, no lip sync, no blink. This is stable and looks good.

**To resume**: Obtain properly-produced layered PNGs from a designer. Drop into
`/public/atlas/rigged/`, set `exists:true` in `ATLAS_AVATAR_MANIFEST`, run build.
The entire compositor pipeline is wired and waiting — zero code changes needed.

**Not on critical path**: Atlas Mission Control is fully functional without rigged animation.
The rigging workstream is future/advanced, not a blocker for any current Atlas capability.

---

## Why This Document Exists

Steps 130–132 attempted canvas pixel deformation on the flattened PNG:

| Attempt | Method | Result |
|---------|--------|--------|
| Step 130 | Whole-face horizontal split, lower half shifted down | Visible horizontal crack through face |
| Step 131 | Localized inverse pixel mapping on mouth ellipse | Nose wobbled — wrong regions moved |
| Step 132 | All pixel deformation disabled | Clean static face restored |

**Root cause**: A single flattened PNG has no separate layers. Warping any region of it
moves pixels that belong to multiple overlapping features (nose, cheeks, chin, lips are
blended together in the same pixel layer). Clean lip sync requires separate sprite layers
or a rigged mesh where each feature is isolated.

---

## Architecture Decision

**Current**: `RIGGED_COMPOSITOR_READY` — compositor shell wired, awaiting layered assets  
**Rendering**: Clean static base face until sprites are confirmed present  

Do not attempt pixel deformation on a flattened PNG. Layered sprites only.

### Why placeholders are not acceptable

- The compositor skips any layer whose `exists` flag is `false`.
- A broken or placeholder image in a layer slot will be visually rendered on top of the face.
- Only drop real, correctly-registered, transparent-background PNGs.

### Why a flattened PNG cannot lip sync

The base face (`atlas-face-reference.png`) has lips, nose, chin, and cheeks merged into one
pixel layer. There is no way to move "only the mouth" — any pixel shift in the mouth region
also moves adjacent nose and chin pixels. This was confirmed across Steps 130–131.
Separate sprite layers are the only correct path.

---

## Required Asset Layers

All assets should be placed in `/public/atlas/rigged/` in the appropriate subfolder.  
All images must be **RGBA PNG** with a **transparent background** so they composite cleanly.  
Recommended resolution: **512×512px or 1024×1024px** (same square aspect as the base face).

### Face Base

| File | Description |
|------|-------------|
| `face/face_base.png` | Neutral resting face — no open mouth, neutral brow, eyes open. This is the foundation layer that all other sprites composite on top of. |
| `face/face_base@2x.png` | Optional retina version |

### Mouth Shapes

| File | Phoneme group | Description |
|------|---------------|-------------|
| `mouth/mouth_closed.png` | Rest / M / B / P | Lips closed, neutral |
| `mouth/mouth_open_small.png` | E / I | Slight opening, teeth may show |
| `mouth/mouth_open_medium.png` | A / O | Medium jaw drop |
| `mouth/mouth_open_wide.png` | AA / AE | Wide open |
| `mouth/mouth_smile.png` | Positive state | Corners up |
| `mouth/mouth_frown.png` | Alert / blocked state | Corners down |
| `mouth/viseme_A.png` | /ɑ/ /æ/ /ʌ/ | Open low vowel |
| `mouth/viseme_E.png` | /ɛ/ /ɪ/ /iː/ | Front mid vowel |
| `mouth/viseme_O.png` | /oʊ/ /uː/ | Round back vowel |
| `mouth/viseme_MBP.png` | /m/ /b/ /p/ | Bilabial — lips together |
| `mouth/viseme_FV.png` | /f/ /v/ | Labiodental — lower lip on teeth |

### Eyes

| File | Description |
|------|-------------|
| `eyes/eyes_open.png` | Full open — idle/listening |
| `eyes/eyes_half.png` | Half-closed — relaxed |
| `eyes/eyes_closed.png` | Eyelids closed — blink frame |
| `eyes/eyes_focus.png` | Slightly narrowed — thinking |
| `eyes/eyes_wide.png` | Wide open — alert/surprised |

### Brows

| File | Description |
|------|-------------|
| `brows/brow_neutral.png` | Flat resting position |
| `brows/brow_thinking.png` | Slight inner raise — concentration |
| `brows/brow_alert.png` | Both raised — attention/surprise |
| `brows/brow_frown.png` | Inner corners down — concern |

### Expression / Atmosphere Overlays

| File | Description |
|------|-------------|
| `expressions/cheek_glow.png` | Soft cheek flush during speech — screen blend |
| `expressions/jaw_shadow.png` | Subtle jaw depth during open mouth — multiply blend |

---

## Hard Rejection Rules — Any of These Fails the Asset Immediately

These rules were added after Step 139's candidate pack was rejected. An asset that violates
any of these is automatically rejected. Do not set `candidateExists:true` or `exists:true`.

| Rule | What it means |
|------|---------------|
| **Real alpha transparency required** | PNG must have alpha = 0 outside the feature. A baked checkerboard pattern rendered as pixels is NOT transparency — it will appear as a grey grid over the face. Test: open in Photoshop/Affinity/GIMP and confirm outer area is transparent (true alpha), not a bitmap checkerboard. |
| **No feature duplication** | An eye sprite must NOT redraw the full eye from scratch if the base face already shows eyes. The sprite should add or modify the feature (e.g. a blink frame shows closed lids only). Doubling the feature causes it to appear twice. |
| **Strict alignment** | Every feature must land pixel-for-pixel in the same position it occupies on the base face. Maximum tolerance: ±3 px. Floating features are automatically rejected. |
| **Proportional scale** | Mouth width ≈ 110 px, lip height ≈ 28–50 px. Eye width ≈ 48 px each. Brow width ≈ 52 px each. Anything substantially larger looks pasted-on. |
| **Subtle brows** | Brow stroke must match the visual weight of the base face brows. Thick, dark, cartoon-style brows are rejected. |
| **Candidate preview test** | Enable DIAG → CANDIDATE ASSETS → Preview ON. Atlas must look the same or better than without the sprite. Any candidate that makes the face look worse is rejected. |
| **DALL-E / AI generator warning** | Text-to-image models may render the checkerboard transparency pattern as actual pixel data rather than producing real alpha = 0 regions. Do not assume a PNG labelled "transparent" from an image generator is actually transparent — verify before flagging `candidateExists:true`. |

## Asset Format Requirements

- **Format**: PNG RGBA (32-bit with alpha channel)
- **Background**: Fully transparent (alpha = 0) outside the feature — verified in image editor, not assumed
- **Feature area**: Feature pixels with correct alpha edge anti-aliasing
- **Blend mode**: Most layers use `screen` or `normal` over the base face
- **Registration**: All assets must be the same pixel dimensions as `face_base.png` so they register correctly when stacked

---

## Compositor Architecture (Planned)

When assets exist, the compositor stacks layers in this order:

```
Layer 0: face_base.png         — always visible
Layer 1: jaw_shadow.png        — multiply, when mouth open
Layer 2: mouth_*.png           — current viseme sprite
Layer 3: eyes_*.png            — current eye state
Layer 4: brows_*.png           — current brow state
Layer 5: cheek_glow.png        — screen blend, during speech
Layer 6: SVG rings + halo      — existing animated rings
Layer 7: Canvas waveform       — existing voice visualiser
Layer 8: State glow filter     — CSS filter per state
```

---

## Viseme Mapping

Map TTS phonemes → mouth sprite. When local TTS (Piper / macOS `say`) is available,
use timing hooks to advance sprites per phoneme. For browser TTS, use time-based
interpolation.

| Mouth sprite | IPA phonemes | English examples |
|--------------|-------------|------------------|
| `mouth_closed` | /m/ /b/ /p/ | "map", "bad", "pot" |
| `mouth_open_small` | /ɪ/ /iː/ /e/ | "kit", "tree", "bed" |
| `mouth_open_medium` | /ɑː/ /ɒ/ | "car", "lot" |
| `mouth_open_wide` | /æ/ /ʌ/ | "cat", "cup" |
| `mouth_smile` | /iː/ in positive context | "see", "me" |
| `viseme_FV` | /f/ /v/ | "face", "voice" |
| `viseme_O` | /uː/ /oʊ/ | "too", "go" |

---

## Implementation Options (Ranked by Effort)

### Option 1 — Layered PNG Sprite Compositor (Recommended First Step)
- Medium effort. Stack PNG sprites using canvas `drawImage` or `<img>` layers with CSS.
- Each feature (mouth, eyes, brow) is a separate sprite swapped based on state.
- Blink: cycle `eyes_open → eyes_half → eyes_closed → eyes_half → eyes_open`.
- Speech: cycle mouth sprites based on TTS timing or simple periodic schedule.

### Option 2 — Sprite Sheet with CSS Animation
- Lower effort. One sprite sheet per feature group. Use `background-position` animation.
- Viseme timing driven by JavaScript.

### Option 3 — Live2D Cubism
- High effort. Professional 2D rig with mesh deformation.
- Requires Live2D SDK (free tier available) + modelling in Cubism Editor.
- Best quality for a 2D portrait.

### Option 4 — Three.js / Babylon.js 3D Head
- Highest effort. 3D model with morph targets per viseme.
- Photorealistic but requires 3D artist.

### Option 5 — AI-generated viseme frame interpolation
- Medium effort. Use a model (e.g. SadTalker, MuseTalk) to generate a video from the
  static portrait + audio, then extract frames as a sprite sheet.
- No manual art required. Quality depends on model.

---

## Current Asset Status

| Layer | File | Status |
|-------|------|--------|
| Base face | `/public/atlas/atlas-face-reference.png` | ✅ Exists (flattened — not transparent bg) |
| Mouth shapes | `/public/atlas/rigged/mouth/*.png` | ❌ Not created (0/11) |
| Eye shapes | `/public/atlas/rigged/eyes/*.png` | ❌ Not created (0/5) |
| Brow shapes | `/public/atlas/rigged/brows/*.png` | ❌ Not created (0/4) |
| Expression overlays | `/public/atlas/rigged/expressions/*.png` | ❌ Not created (0/2) |

**1 of 5 layer groups exists.** Live readiness visible in DIAG → AVATAR STATUS.

---

## Minimum Viable Set — 7 files to unlock basic animation

| Priority | File | Unlocks |
|----------|------|---------|
| 1 | `mouth/mouth_closed.png` | Basic lip sync (required) |
| 2 | `mouth/mouth_open_small.png` | Basic lip sync (required) |
| 3 | `mouth/mouth_open_medium.png` | Basic lip sync (required) |
| 4 | `eyes/eyes_open.png` | Blink (required) |
| 5 | `eyes/eyes_closed.png` | Blink (required) |
| 6 | `brows/brow_neutral.png` | Thinking expression (required) |
| 7 | `brows/brow_thinking.png` | Thinking expression (required) |

### Asset validation expectations

- **Format**: PNG RGBA (32-bit with alpha channel)
- **Background**: Fully transparent (alpha = 0) outside the feature area
- **Dimensions**: Match `atlas-face-reference.png` — 398×380px or proportionally matching
- **Registration**: All sprites must align to the same face coordinate origin
- **Blend mode**: Sprites composite on top of the base face using `normal` blend mode
- **No full face**: Mouth layers must contain ONLY the mouth region (transparent elsewhere)
- **No dark background**: Any opaque background will paint over the face

### What a designer or image generator must produce

For each sprite:
1. Start from the base face reference image as a coordinate guide
2. Paint or generate ONLY the feature layer (e.g. just the lips, just the eyelids)
3. All areas outside the feature must be fully transparent (alpha = 0)
4. Export as PNG RGBA — not JPEG, not flattened
5. Verify the PNG opens with a transparent background in any image viewer

---

## Next Steps

1. **Create mouth sprites** (minimum 3: closed, open_small, open_medium)
2. **Create eye sprites** (minimum 2: eyes_open, eyes_closed)
3. **Create brow sprites** (minimum 2: brow_neutral, brow_thinking)
4. **Drop files** into /public/atlas/rigged/ correct subfolder
5. **Set exists:true** in ATLAS_AVATAR_MANIFEST in `src/lib/atlas-rigged-avatar.ts`
6. **Run** `npm run build`
7. **Verify** in DIAG → AVATAR STATUS — readiness badges should turn green
8. ~~**Wire compositor** — replace single `<img>` in AtlasFacePresence with layer stack~~ ✅ Done (Step 133)
9. ~~**Asset intake + validation system**~~ ✅ Done (Step 134)
10. **Add blink timer** — cycle eyes_open → eyes_closed → eyes_open every ~5–8s
11. **Add speech mouth cycle** — advance mouth sprites when `isTtsSpeaking === true`
12. **Add viseme sync** — when local TTS phoneme timing is available (Phase 3 local voice)
