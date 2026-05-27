# Atlas Rigged Avatar Asset Drop Folder

Compositor shell is wired and active. Drop assets here and they activate automatically
once `exists:true` is set in the manifest.

Full specification: `docs/ATLAS_RIGGED_AVATAR_ASSET_SPEC.md`  
Manifest source of truth: `src/lib/atlas-rigged-avatar.ts` → `ATLAS_AVATAR_MANIFEST`  
Live readiness: Open Mission Control → DIAG → AVATAR STATUS

---

## Minimum Viable Set — 7 files (creates basic lip sync + blink + expression)

```
rigged/
  mouth/
    mouth_closed.png          ← lip sync (required #1)
    mouth_open_small.png      ← lip sync (required #2)
    mouth_open_medium.png     ← lip sync (required #3)
  eyes/
    eyes_open.png             ← blink (required #4)
    eyes_closed.png           ← blink (required #5)
  brows/
    brow_neutral.png          ← expression (required #6)
    brow_thinking.png         ← expression (required #7)
```

---

## Asset Drop Workflow

1. **Export PNGs at 398×380 px** (match base face dimensions exactly)
2. **Transparent background** — alpha = 0 outside the feature area (no dark fill)
3. **Same face coordinate system** as `atlas-face-reference.png`
   — the face must sit in the same pixel position in every sprite
4. **Do not include the full face** in mouth/eye/brow layers
   — only the isolated feature with transparent surround
5. **Place files** in the correct subfolder above
6. **Set `exists: true`** for that entry in `src/lib/atlas-rigged-avatar.ts` → `ATLAS_AVATAR_MANIFEST`
7. **Run** `npm run build`
8. **Open DIAG** in Mission Control and verify the readiness badge turns green

---

## Full Expected Structure

```
rigged/
  mouth/
    mouth_closed.png
    mouth_open_small.png
    mouth_open_medium.png
    mouth_open_wide.png
    mouth_smile.png
    mouth_frown.png
    viseme_A.png
    viseme_E.png
    viseme_O.png
    viseme_MBP.png
    viseme_FV.png
  eyes/
    eyes_open.png
    eyes_half.png
    eyes_closed.png
    eyes_focus.png
    eyes_wide.png
  brows/
    brow_neutral.png
    brow_thinking.png
    brow_alert.png
    brow_frown.png
  expressions/
    cheek_glow.png
    jaw_shadow.png
```

---

## Hard Quality Rules — Violation = Automatic Rejection

These rules exist because a candidate pack was rejected on 2026-05-24 for failing them.

| Rule | Detail |
|------|--------|
| **Real alpha** | Outer region must be alpha = 0. Verify in image editor. A baked checkerboard renders as a grey grid over the face — rejected. |
| **No feature duplication** | Do not redraw a feature that the base face already shows. Eyes-open sprite should show lids only, not a full redraw of both eyes. |
| **Alignment ±3 px** | Every feature must land in the same pixel position as on the base face. Floating or drifted sprites are rejected. |
| **Proportional** | Mouth ≈ 110 px wide. Eyes ≈ 48 px each. Brows ≈ 52 px each. Oversized = pasted-on look. |
| **Subtle brows** | Same stroke weight as base face. No cartoon thickness. |
| **Candidate preview test** | Must look same or better with Preview ON in DIAG. Never worse. |
| **DALL-E warning** | AI generators may bake the checkerboard as pixels. Always verify real alpha before flagging exists:true. |

## Format Requirements

- **Format**: PNG RGBA (32-bit with alpha channel)
- **Background**: Fully transparent (alpha = 0) outside the feature — verified in image editor, not assumed
- **Dimensions**: 398×380 px (match atlas-face-reference.png)
- **Registration**: All sprites must align to the same pixel origin as the base face
- **Do not place placeholder or broken graphics here** — the compositor renders any
  `exists:true` layer directly over the face with no safety net

---

## Safety

The compositor only renders a layer if its manifest entry has `exists: true`.  
If you set `exists: true` without placing the file, the browser will show a broken image
icon on top of the face. Always confirm the file exists before setting the flag.
