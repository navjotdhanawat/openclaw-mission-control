# Atlas Rigged Avatar — Asset Generation Prompt Pack

> Version: Step 135  
> Purpose: Production-ready prompts for generating the minimum viable 7-file rigged asset set  
> Base face reference: `/public/atlas/atlas-face-reference.png` — 398×380 px RGBA  
> Target format: PNG RGBA, 398×380 px, transparent background  
> Validation: Run `npm run validate:avatar-assets` after placing files

---

## ⚠ DALL-E / AI Generator Transparency Warning

**AI image generators may NOT produce real transparent PNGs — even when prompted to.**

Tools such as DALL-E, Midjourney, and Stable Diffusion may render the checkerboard
transparency indicator as actual image pixels instead of alpha = 0 regions. The output
looks transparent in a thumbnail but will composite as a grey grid over the Atlas face.

**This is what failed the 2026-05-24 candidate pack. Do not repeat it.**

**Recommended production path** — use a manual image editor:

1. Open `atlas-face-reference.png` as a locked reference layer (398×380 px)
2. Add a new blank transparent layer above it
3. Paint or draw only the isolated feature on the new layer
4. Hide / delete the reference layer before exporting
5. Export the feature layer only as PNG RGBA
6. Open the exported PNG and verify: outer region shows no pixels (true alpha), not a grid

**If you use an AI generator anyway:**
- Set the output format to PNG explicitly
- After generation, open in Photoshop/Affinity Photo/GIMP
- Verify outer regions are truly transparent (Select All — outer area should not select pixels)
- Do not set `candidateExists:true` until this is confirmed

---

## Critical Rules — Read Before Creating Any Asset

**Every asset in this pack must follow these rules without exception:**

1. **Real alpha transparency** — alpha = 0 everywhere outside the feature. Not a rendered checkerboard. Verify by opening in an image editor and confirming the outer region contains no pixels. An AI-generated "transparent" PNG is not transparent until this is confirmed.
2. **Exact dimensions** — 398×380 px. Not 400×400. Not 512×512. Not any other size. The compositor registers layers by pixel grid — wrong dimensions will misalign the face.
3. **Layer only, not full face** — A mouth sprite contains ONLY the mouth region. Everything outside the mouth must be transparent. Do not include nose, eyes, forehead, chin skin, or neck in a mouth layer.
4. **Aligned to base face coordinates** — the feature must appear in the exact pixel position it occupies on the base face. If the mouth on the base face is at approximately x:100–298, y:240–290, the mouth sprite must be positioned there.
5. **No cartoon look** — Atlas is a premium holographic AI avatar. Shapes are subtle, luminous, and refined. No outlines, no cel shading, no thick edges.
6. **No rectangular or capsule mouth shapes** — these were explicitly rejected in Steps 130–131. Mouth shapes must follow the natural lip contour.
7. **No extra glow outside the feature** — any glow or bloom must be contained within the transparent layer. A glow that bleeds to the edge of the frame will create artefacts.
8. **Holographic visual language** — primary palette: cyan (#00E5FF), electric blue (#4FC3F7), deep navy (#0A1628). Subtle luminous edge on features. Slightly self-illuminated appearance as if the face is projected or rendered from light.
9. **No opaque white** — white areas should be near-transparent or tinted pale cyan.
10. **Human-readable approval required** — do not set `exists:true` in the manifest until the asset has been visually inspected against the base face and approved.

---

## Visual Reference — Atlas Face Character Description

Atlas is a clean, slightly stylized human face rendered in a holographic cyan/blue aesthetic. The face appears to be made of or illuminated by cool light. Key features:

- **Skin tone**: Deep navy-blue with subtle cyan luminance
- **Eyes**: Bright cyan-white iris with internal light, clean eyelids
- **Lips**: Subtle, slightly luminous, cool blue-tinted. No bright red or warm tones.
- **Overall feel**: Premium AI interface. Calm, intelligent, slightly ethereal. Not robotic. Not cartoonish. Not aggressive.
- **Lighting**: Soft frontal light with gentle inner glow on feature edges

---

## Minimum Viable Set — 7 Files

### 1. `mouth/mouth_closed.png`
**Purpose**: Lips at rest, no speech. Default resting state between utterances.  
**Required for**: BASIC_LIP_SYNC  
**Priority**: 1 of 7 — create this first

**Design spec**:
- Both lips resting together in neutral closed position
- Lip line is a gentle horizontal curve, slightly upturned at corners (neutral, not frowning, not smiling)
- Upper lip has a subtle cupid's bow
- Lips are slightly luminous at the centre edge — a thin line of cooler light where upper and lower lip meet
- Colour: deep teal-blue `rgba(20, 120, 140, 0.85)` body with pale cyan `rgba(80, 210, 230, 0.6)` highlight on the central lip line
- No teeth visible
- No black outlines
- Everything outside the lip area must be fully transparent

**Approximate position on 398×380 canvas**:
- Centre X: ~199
- Centre Y: ~265
- Width of lip span: ~110 px
- Height of lip area: ~28 px

**Generation prompt (image AI)**:
```
Single isolated mouth layer, lips closed in neutral resting position, holographic AI avatar, cyan-blue luminous lips, subtle internal glow, no teeth, transparent background PNG, 398×380 pixel canvas, mouth positioned at vertical centre 265px from top, horizontal centre 199px from left, lip span approximately 110px wide, 28px tall, no outlines, no cartoon style, no warm skin tones, premium digital interface aesthetic, layer-only no full face, isolated feature
```

**Design tool instructions**:
1. Open base face reference at 398×380
2. Create a new layer above it
3. Using a soft brush, paint only the lip area
4. Use `rgba(20,120,140,0.85)` for the lip body
5. Add a thin highlight line `rgba(80,210,230,0.5)` along the lip meeting edge
6. Flatten to this layer only, delete or hide the base face
7. Export as PNG with transparency

---

### 2. `mouth/mouth_open_small.png`
**Purpose**: Slight mouth opening — /ɛ/ /ɪ/ vowel sounds ("bed", "bit"). Light speech.  
**Required for**: BASIC_LIP_SYNC  
**Priority**: 2 of 7

**Design spec**:
- Lips parted by approximately 6–10 px (on the 398×380 canvas scale)
- Upper lip lifts slightly, lower lip drops slightly
- A narrow dark gap between lips — show just the suggestion of teeth or upper teeth edge, very subtle
- The gap interior: very dark with a faint cyan edge-glow on the inner lip edges
- Lip body same colour scheme as mouth_closed
- No wide-open look — this is a quiet opening
- Everything outside the lip area fully transparent

**Approximate position**: Same lip centre as mouth_closed, gap height ~8–12 px

**Generation prompt (image AI)**:
```
Single isolated mouth layer, lips slightly parted, small opening 8px gap, holographic AI avatar, cyan-blue luminous lips, subtle inner glow on lip edges, very slight tooth suggestion at top edge only, transparent background PNG, 398×380 pixel canvas, mouth at vertical 265px horizontal 199px, lip span 110px wide, no cartoon, no outlines, premium digital interface, layer-only isolated feature
```

---

### 3. `mouth/mouth_open_medium.png`
**Purpose**: Medium jaw drop — /ɑː/ /ɒ/ vowel sounds ("car", "lot"). Normal speech.  
**Required for**: BASIC_LIP_SYNC  
**Priority**: 3 of 7

**Design spec**:
- Lips parted by approximately 18–24 px
- Upper and lower lip clearly separated
- Upper lip remains relatively still; lower lip drops
- Teeth partially visible — upper teeth edge, suggestion of lower teeth in shadow
- Interior of mouth: very dark (`rgba(5,8,20,0.90)`) with a subtle cyan highlight glow along inner lip edges
- Lower lip shows mild shadow under it suggesting jaw depth
- Everything outside the lip+open-mouth region fully transparent

**Approximate position**: Same centre, gap height ~22 px

**Generation prompt (image AI)**:
```
Single isolated mouth layer, mouth open medium, 22px gap, holographic AI avatar, cyan-blue luminous lips, upper teeth edge visible, dark interior with subtle inner cyan glow, transparent background PNG, 398×380 pixel canvas, mouth at vertical 265px horizontal 199px, lip span 115px wide, no cartoon, no outlines, premium digital interface aesthetic, layer-only isolated feature transparent surround
```

---

### 4. `eyes/eyes_open.png`
**Purpose**: Eyes fully open — neutral idle/listening state.  
**Required for**: BASIC_BLINK  
**Priority**: 4 of 7

**Design spec**:
- Both eyes open, natural eye shape
- Iris: bright cyan `rgba(0, 220, 240, 0.90)` with a white-cyan luminous centre
- Pupil: very dark centre, almost black
- Upper eyelid: smooth, clean line — no heavy lash in cartoon style. Subtle lash suggestion acceptable.
- Sclera (white of eye): pale desaturated with slight cyan tint `rgba(200, 230, 240, 0.85)` — not pure white
- A subtle internal glow emanating from the iris
- No black outlines
- Everything outside both eye areas fully transparent
- Both eyes must be the same vertical position and symmetrical

**Approximate position on 398×380 canvas**:
- Left eye centre: ~x:130, y:145
- Right eye centre: ~x:268, y:145
- Each eye width: ~48 px
- Each eye height: ~28 px

**Generation prompt (image AI)**:
```
Single isolated eyes layer, both eyes open, holographic AI avatar, bright cyan luminous iris, pale cyan-tinted sclera, subtle eyelid, internal iris glow, no cartoon, no thick outlines, transparent background PNG, 398×380 pixel canvas, left eye at x130 y145, right eye at x268 y145, each eye 48px wide 28px tall, symmetric, premium digital interface aesthetic, layer-only isolated feature no full face
```

---

### 5. `eyes/eyes_closed.png`
**Purpose**: Eyes closed — blink frame.  
**Required for**: BASIC_BLINK  
**Priority**: 5 of 7

**Design spec**:
- Both eyelids closed — upper eyelid descended, lower eyelid raised slightly to meet it
- The closed lid line is a gentle curved crease across each eye area
- Lid skin: same navy-blue tint as face body, very subtle
- A faint luminous edge along the closed lid line — thin cyan highlight `rgba(60,180,200,0.4)`
- No iris or pupil visible
- Everything outside the closed-lid areas fully transparent
- Both eyes symmetrical, same vertical position as eyes_open.png

**Approximate position**: Same as eyes_open.png — the closed lids occupy the same eye bounding box

**Generation prompt (image AI)**:
```
Single isolated eyes layer, both eyes closed, eyelids descended, holographic AI avatar, smooth lid crease with subtle cyan edge highlight, no iris visible, navy-blue tinted lids, transparent background PNG, 398×380 pixel canvas, left eye at x130 y145, right eye at x268 y145, each eye 48px wide, symmetric, premium digital interface aesthetic, layer-only isolated feature transparent surround
```

---

### 6. `brows/brow_neutral.png`
**Purpose**: Brows in flat resting position — default/idle state.  
**Required for**: BASIC_EXPRESSION  
**Priority**: 6 of 7

**Design spec**:
- Both brows in natural horizontal arc above each eye
- Brow colour: slightly lighter than face body — pale cyan-navy `rgba(60,110,160,0.70)`
- Shape: natural slightly arched brow form, tapers at the outer end
- No thick cartoon brow shapes — subtle, refined
- Width: roughly same horizontal span as each eye
- Everything outside both brow areas fully transparent

**Approximate position on 398×380 canvas**:
- Left brow: centred at ~x:130, y:115
- Right brow: centred at ~x:268, y:115
- Each brow width: ~52 px
- Each brow height: ~10 px

**Generation prompt (image AI)**:
```
Single isolated eyebrows layer, both brows flat neutral resting position, holographic AI avatar, subtle pale cyan-navy brow shape, natural arc, no cartoon thickness, transparent background PNG, 398×380 pixel canvas, left brow at x130 y115, right brow at x268 y115, each brow 52px wide 10px tall, symmetric, premium digital interface aesthetic, layer-only isolated feature transparent surround
```

---

### 7. `brows/brow_thinking.png`
**Purpose**: Inner brow corners slightly raised — concentration/thinking state.  
**Required for**: BASIC_EXPRESSION  
**Priority**: 7 of 7

**Design spec**:
- Same brow form as brow_neutral, but inner corners (nasal side) of each brow lift 4–6 px upward
- Creates a subtle "concentration" look — not a hard frown, not raised alarm. Just slightly angled.
- Left brow: inner corner lifts left-up; outer corner relatively level
- Right brow: inner corner lifts right-up (mirror)
- Same colour scheme as brow_neutral
- Everything outside both brow areas fully transparent

**Approximate position**: Same outer anchor points as brow_neutral; inner corners ~5 px higher

**Generation prompt (image AI)**:
```
Single isolated eyebrows layer, both brows with inner corners slightly raised 5px, thinking/concentration expression, holographic AI avatar, subtle pale cyan-navy brow shape, inner-raised arc, no cartoon thickness, transparent background PNG, 398×380 pixel canvas, left brow at x130 y112, right brow at x268 y112, each brow 52px wide, symmetric, premium digital interface aesthetic, layer-only isolated feature transparent surround
```

---

## Production Routes

### Route A — Design Tool (Figma / Photoshop / Affinity Photo)

1. Open `public/atlas/atlas-face-reference.png` as background reference layer
2. Set canvas to **398×380 px**
3. Create a **new empty layer** above the reference
4. Paint the feature (mouth, eye, or brow) on this layer only
5. Use soft brushes with low opacity for a luminous look
6. When done, **hide or delete the reference layer**
7. Verify the canvas background is **transparent** (checkerboard pattern visible)
8. Export → **PNG with transparency** (PNG-24 / PNG RGBA / Export as PNG)
9. Do not flatten layers before export
10. Verify file size > 5 KB (tiny files are usually empty/broken)

### Route B — AI Image Generation (DALL-E / Midjourney / Stable Diffusion)

1. Use the prompts in this document as your text prompt
2. Upload `atlas-face-reference.png` as a reference image if the tool supports it (img2img or reference mode)
3. Specify **transparent background** in the tool's export settings
4. Generate and download as **PNG**
5. Open in any image editor and verify the background is transparent
6. Crop/resize to exactly **398×380 px** if needed
7. Confirm feature alignment — the mouth/eyes/brows should land in the same pixel region as on the base face
8. Inspect carefully: no ugly rectangles, no smears, no full face replacement, no warm-coloured additions

---

## Approval Checklist Before Setting `exists:true`

Before marking any asset as approved in the manifest:

- [ ] File exists at the correct path in `/public/atlas/rigged/`
- [ ] File is exactly 398×380 px (check in image editor)
- [ ] Background is transparent (checkerboard shows outside feature)
- [ ] Feature is positioned correctly relative to base face (overlay the two in an image editor)
- [ ] No rectangular or capsule shapes
- [ ] No full-face accidental replacement
- [ ] No warm/red skin tones (all cool cyan/blue palette)
- [ ] No cartoon outlines or thick edges
- [ ] No extra glow bleeding to canvas edge
- [ ] Visually approved by Dean
- [ ] Set `exists: true` in `ATLAS_AVATAR_MANIFEST` in `src/lib/atlas-rigged-avatar.ts`
- [ ] Run `npm run build` — zero errors
- [ ] Run `npm run validate:avatar-assets` — file shows as PRESENT
- [ ] Open DIAG in Mission Control → AVATAR STATUS → verify readiness badge turns green

---

## Full Asset Set (beyond minimum viable)

After the minimum 7 are working, complete the full set:

| Priority | File | Notes |
|----------|------|-------|
| 8 | `mouth/mouth_open_wide.png` | Wide vowels /æ/ /ʌ/ |
| 9 | `mouth/mouth_smile.png` | Positive/approved state |
| 10 | `mouth/mouth_frown.png` | Alert/blocked state |
| 11 | `eyes/eyes_half.png` | Blink transition frame |
| 12 | `eyes/eyes_focus.png` | Slightly narrowed — thinking |
| 13 | `eyes/eyes_wide.png` | Alert/surprised |
| 14 | `brows/brow_alert.png` | Both raised |
| 15 | `brows/brow_frown.png` | Inner corners down |
| 16 | `mouth/viseme_A.png` | /ɑ/ /æ/ phoneme |
| 17 | `mouth/viseme_E.png` | /ɛ/ /ɪ/ phoneme |
| 18 | `mouth/viseme_O.png` | /oʊ/ /uː/ phoneme |
| 19 | `mouth/viseme_MBP.png` | /m/ /b/ /p/ phoneme |
| 20 | `mouth/viseme_FV.png` | /f/ /v/ phoneme |
| 21 | `expressions/cheek_glow.png` | Screen blend — speech glow |
| 22 | `expressions/jaw_shadow.png` | Multiply blend — jaw depth |
