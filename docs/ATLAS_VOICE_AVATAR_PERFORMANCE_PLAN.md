# Atlas Voice + Avatar Performance Plan

> Status: Architecture + diagnostic only  
> Voice: Browser-based (current), local option planned  
> Avatar: **PARKED (Step 144)** — clean static face active; rigged animation deferred to specialist design task

---

## Avatar Rigging — Parked (Step 144 — 2026-05-24)

Two candidate asset packs were produced and rejected (see `docs/ATLAS_RIGGED_AVATAR_ASSET_REJECTION_LOG.md`):

- **Entry 001** (Step 139): AI image generator output — baked checkerboard backgrounds, misaligned features, duplicate eyes, cartoon brows
- **Entry 002** (Step 143): Manual in-browser painter — brush strokes too large, too bright, blob-like, not natural

**Decision**: Avatar rigging requires specialist-designed layered PNG assets. Neither AI generators nor freehand browser painting can produce the quality required. The workstream is parked until properly-produced assets are available.

**What remains active and working**:
- Clean static face (`atlas-face-reference.png`) — pixel-perfect, no deformation
- SVG state rings and ambient glow per face state
- Canvas waveform voice visualiser
- CSS state glow filter per face state
- Rigged compositor shell — wired and waiting, activates automatically when assets are dropped in
- Full diagnostic visibility in DIAG → AVATAR STATUS

**To resume**: A designer produces sprite PNGs (see spec). Drop into `/public/atlas/rigged/`. Set `exists:true`. Build. No code changes needed.

---

## Completed Work

### Step 132 — Disable Broken Pixel Rig + Define Proper Rigged Avatar Asset
| Change | Result |
|--------|--------|
| **All pixel deformation disabled** | No more nose wobble, no face cracks, no deformation artifacts |
| `LOCAL_PIXEL_RIG` mode removed | Inverse pixel mapping removed |
| `AVATAR_ANIMATION_MODE = "RIGGED_ASSET_REQUIRED"` | Explicit mode — face animation requires layered assets |
| Canvas Layer 0 replaced back to `<img>` tag | Clean, reliable, pixel-perfect static face render |
| `RiggedAvatarAssetStatus` type added | Tracks which asset layers exist |
| `RIGGED_ASSET_STATUS` exported | 1/4 layer groups ready (base face only) |
| Waveform + state rings preserved | Voice state feedback remains — honest (not fake lip sync) |
| "Test Speaking" button (renamed) | Tests speaking ring/glow state only — no deformation |
| DIAG panel: AVATAR STATUS section | Shows mode, lip sync disabled, waveform/rings active, asset readiness |
| Created `docs/ATLAS_RIGGED_AVATAR_ASSET_SPEC.md` | Full spec for layered assets, viseme mapping, compositor architecture |
| Created `public/atlas/rigged/README.md` | Asset drop folder with expected structure |

#### Root cause of Steps 130–131 failure
A single flattened PNG blends all face features (lips, nose, chin, cheeks) into
a single pixel layer. Any pixel warping in the "mouth region" inevitably moves
pixels that belong to the nose, chin skin, and cheeks simultaneously — producing
wobble in the wrong features. Clean lip sync is architecturally impossible on a
flattened PNG without isolated layers.

#### Correct next step for real facial animation
See `docs/ATLAS_RIGGED_AVATAR_ASSET_SPEC.md`.
Minimum viable set: face_base + mouth_closed + mouth_open_medium + eyes_open + eyes_closed.
Recommended implementation: Layered PNG sprite compositor (Option 1 in spec).

### Step 131 — Localized Face Pixel Rig Repair
| Change | Result |
|--------|--------|
| **Step 130 broken approach removed**: `drawFaceDeformed()` whole-face split at 60% | Horizontal crack / transparent gap in face eliminated |
| `PIXEL_DEFORM_PROOF` mode removed | No more split-jaw crack |
| New `LOCAL_PIXEL_RIG` mode | Localized inverse pixel mapping on small mouth ellipse only |
| `applyMouthDeformation()` — inverse mapping with soft quadratic falloff | Actual mouth-region pixels warp, surrounding face untouched |
| Mouth ellipse: `cx=50%, cy=64.7%, rx=15.5%, ry=4.5%`, influence=1.8× | Small region — only lips/jaw area moves |
| Multi-frequency oscillation: `0.35 + 0.35*sin(t*10.5) + 0.18*sin(t*17.2)` | Irregular, natural-feeling speech cadence |
| Max deformation: 5px at ellipse center, 0 at boundary | Subtle — never jarring |
| Bilinear interpolation for sub-pixel smoothness | No pixel staircase artifacts |
| Persistent `srcImageData` + `dstImageData` buffers | Zero per-frame allocation — no GC pressure |
| Fast path: `dstData.set(srcData)` bulk copy + only ~5K mouth pixels processed | Performance safe at 60fps |
| RAF only runs when `mouthActive` — stops cleanly | Zero overhead at idle |
| Waveform moved to 72% height (below mouth deformation zone at 64.7%) | Voice visualiser does not overlap mouth |
| Eye deformation: skipped — STATE_GLOW filter already handles eye state brightness | No smear risk |
| DIAG: mode=LOCAL_PIXEL_RIG, cx/cy, rx/ry, max warp, split=OFF, overlays=OFF | Full diagnostic visibility |
| "Test Local Mouth" button (renamed from "Test Pixel Jaw") | Triggers 2s localized deformation test |

#### Why Step 130 failed
Step 130's `drawFaceDeformed()` used `ctx.drawImage()` to draw the full image in two slices split at 60% height. The lower slice was shifted down by up to 7px. This created a visible transparent horizontal gap across the entire face at the split line — the face appeared broken/cracked.

#### Step 131 fix: inverse pixel mapping
```
For each output pixel (px, py) inside the mouth influence ellipse:
  d = elliptical distance from mouth center (0=center, 1=boundary)
  falloff = (1 - d)^2   ← quadratic, smooth
  disp = falloff × maxDispPx × sign(ndy)   ← ndy = normalized y from center
  srcY = py - disp   ← inverse mapping: where does this output pixel come from?

Pixels above center (ndy < 0): disp negative → srcY = py + |disp| → appears to move UP
Pixels below center (ndy > 0): disp positive → srcY = py - |disp| → appears to move DOWN
Result: lips part symmetrically outward — mouth "opens" from face pixels

Surrounding pixels: unchanged (srcData exact copy outside ellipse)
No gaps. No overlays. No hard edges.
```

### Step 130 — Actual Face Animation: Pixel Deformation Proof
| Change | Result |
|--------|--------|
| **Face asset identified**: `/public/atlas/atlas-face-reference.png` — 398×380px RGBA, single flattened PNG | Architecture truth confirmed |
| Added `AvatarAnimationMode` type: `STATIC_FACE / PIXEL_DEFORM_PROOF / RIGGED_ASSET_REQUIRED` | Mode visible in DIAG panel |
| `AVATAR_ANIMATION_MODE = "PIXEL_DEFORM_PROOF"` (exported constant) | Pixel deformation proof active by default |
| Replaced `<img>` Layer 0 with `<canvas>` | Canvas draws the face — enables pixel manipulation |
| `getContainLayout()` helper maintains `objectFit: contain` in canvas drawing | Face renders identically to original `<img>` |
| `drawFaceStatic()` — canvas draws full image at rest | Pixel-perfect match to old `<img>` render |
| `drawFaceDeformed()` — splits image at `MOUTH_SPLIT_RATIO = 0.60`, shifts lower face by `jawDrop01 * MAX_JAW_DROP_PX (7px)` | Actual jaw-region pixels move downward during speech |
| Deformation RAF only runs when `mouthActive` — stops cleanly when TTS ends / cancel / stop | Performance safe: 0 RAF overhead when idle |
| Jaw phase reset to 0 on speech stop | Clean restart on next utterance |
| No overlays added — no lips, no capsules, no eye smears | Clean face preserved |
| DIAG panel updated: mode / split Y / max jaw / TTS live / asset path / "overlays: none active" | Full transparency on what's running |
| "Test Pixel Jaw" button in DIAG | Triggers 2s pixel deformation test — no AI, no TTS |

#### How pixel deformation works
```
PNG: 398×380px RGBA — single flattened neon portrait
Canvas: size × size (default 280px) with same mixBlendMode:screen + mask as old <img>

At rest:
  ctx.drawImage(img, x, y, w, h)  — identical to <img objectFit:contain>

When speaking:
  jawDrop01 = |sin(jawPhase)|   — oscillates 0→1→0 at ~1 Hz
  dropPx    = jawDrop01 * 7px

  Top slice  (0 → 60% of face): drawn at original position — no movement
  Bottom slice (60% → end):      drawn at destSplitY + dropPx — chin shifts down
  Gap at split line:             transparent (screen blend = dark bg = open mouth)
```

#### Static PNG limitation + future rigged asset spec
The 398×380 PNG is a single flattened asset. The pixel deformation proof shows movement
is achievable, but the quality ceiling with one slice is low. True lip sync requires:

| Layer | Asset |
|-------|-------|
| Base face | Background / hair / neck — never moves |
| Jaw/chin | Separate shape that rotates at hinge |
| Mouth closed | Lips at rest sprite |
| Viseme set | 6–14 phoneme mouth shapes (A/E/I/O/U + consonants) |
| Eyes open/blink | Layered eyelid sprites |
| Brow/focus | Separate brow layer for emotion |
| Cheek/glow | Separate luminosity layer |

Future options ranked by effort:
1. **Layered PNG/SVG rig** — CSS transforms on separate image layers (medium effort)
2. **Generated viseme frame sheet** — sprite sheet of 10 mouth positions + CSS animation (medium)
3. **Live2D** — full mesh deformation of a rigged 2D portrait (high effort, high quality)
4. **Three.js / 3D head** — morph targets driven by TTS timing (highest effort, best quality)
5. **macOS `say` phoneme hook** — local TTS with timing data for viseme sync (requires Phase 2 local TTS)

### Step 129 — Emergency Avatar Visual Repair + Mouth Rig Calibration
| Change | Result |
|--------|--------|
| Removed all Step 128 overlays: eye shimmer, lip capsule, cheek glow, blink | Ugly rectangular moustache and blurry eye smears gone |
| Restored waveform to original geometry (`waveTop = 0.68`, full opacity) | Clean audio visualiser back |
| Restored Layer 3 ambient speaking glow to original formula | Speaking glow works correctly again |
| Added `SHOW_DEBUG_MOUTH_RIG = false` constant | Mouth overlay hidden by default — clean production face |
| When true: soft `mixBlendMode: "screen"` radial glow only | No border, no solid shape — non-destructive debug mode |
| `MOUTH_CY_RATIO = 0.635` calibration constant | Single value to tune vertical glow position |
| Removed 6 unused Step 128 CSS keyframes from `globals.css` | `atlas-eye-shimmer/breathe/scan`, `atlas-cheek-glow`, `atlas-blink-l/r` cleaned |
| Added AVATAR RIG CALIBRATION section to DIAG panel | Shows mouth rig status, position constants, static-image note |
| FACE TESTS buttons preserved | Speaking/Listening/Thinking/Alert/Idle — 2s each |

### Step 128 — Avatar Life Rig: Real Lips + Expressions
| Change | Result |
|--------|--------|
| **Root cause fixed**: removed `mixBlendMode: "screen"` from lip capsule | Lips now visible over dark chin area (screen blend killed visibility before) |
| Mouth geometry enlarged: `30% W × 8.2% H` (was `26% × 5.6%`) | Larger visible lip shape |
| Mouth position: `MOUTH_CY_RATIO = 0.635` (was `0.73`) | Moved up out of waveform zone, onto actual lip area |
| Lip capsule at rest: `scaleY(0.14)` + `opacity: 0.65` + bright `1.5px solid` border | Always-visible thin bright line when closed |
| Lip capsule speaking: `scaleY` animation + `2px solid 90%` border + `box-shadow` glow + dark inner gradient | Dramatically visible open/close |
| Waveform canvas de-emphasised during speech: `opacity: 0.55` | Waveform no longer competes with mouth rig |
| Waveform moved to `70%` height (was `68%`) | Cleaner separation from lip rig |
| Added Layer 5 eye shimmer: 2 screen-blend radial glows at `35.5%` Y | Eyes respond to state — brighter when listening/speaking |
| Eye animation: state-specific (`atlas-eye-shimmer`, `atlas-eye-breathe`, `atlas-eye-scan`) | Eyes pulse fast when speaking, slow at idle, lateral scan when thinking |
| Added Layer 7 cheek glow: 2 radial glows flanking mouth | Flush appearance during speech |
| Added Layer 8 blink: 2 dark ellipse overlays over eye zone | Subtle eyelid close every ~7s and ~9.3s (staggered) |
| Added 5 face expression test buttons in DIAG panel | Speaking/Listening/Thinking/Alert/Idle — 2s each, no AI/TTS |
| Updated `atlas-mouth-talk` keyframes to open and CLOSE at `scaleY(0.12)` | Mouth properly returns to closed position |
| Added `atlas-eye-shimmer`, `atlas-eye-breathe`, `atlas-eye-scan`, `atlas-cheek-glow`, `atlas-blink-l`, `atlas-blink-r` keyframes | Full expression animation library |

### Step 127 — Voice Latency + TTS Queue Hardening
| Change | Result |
|--------|--------|
| Added `isTtsSpeaking` boolean to `use-atlas-voice.ts` | TTS utterance lifecycle now fires reactive state |
| `SpeechSynthesisUtterance` `onstart`/`onend`/`onerror` wired | `isTtsSpeaking` tracks active playback only |
| `cancelSpeech()` and `disable()` reset `isTtsSpeaking` | No stale speaking state on cancel or shutdown |
| Added `isSpeaking` prop to `AtlasFacePresence` | Parent can pass TTS state into avatar |
| Added Layer 5 mouth capsule shape | Visible open/close geometry — not just a glow |
| Added `atlas-mouth-talk` CSS keyframe animation | 8-step jaw simulation, 0.52s cadence |
| Added "Test Mouth" button in DIAG panel | Visual-only test, no AI, no TTS provider |

### Step 127 — Voice Latency + TTS Queue Hardening
| Change | Result |
|--------|--------|
| Added `queueLength` reactive state | Queue depth visible in DIAG panel |
| Added `lastTtsStartDelayMs` — time from utterance created to `onstart` | TTS platform latency measurable |
| Added `lastUtteranceDurationMs` — time from `onstart` to `onend` | Utterance playback duration trackable |
| Added `lastCancelAt` — timestamp of last `cancelSpeech()` | Cancel events traceable |
| `cancelSpeech()` now sets `queueLength = 0` + records cancel time | Consistent state on cancel |
| `enqueueSpeech()` updates `queueLength` after push | Queue depth always accurate |
| `speakNextRef.current` updates `queueLength` after shift | Queue depth decrements correctly |
| `disable()` resets `queueLength` | Clean shutdown state |
| `speakText()` resets `queueLength` on clear | One-shot speak clears queue state |
| Added `onInterrupt` prop to `CommandInterface` | Typed submit cancels TTS before processing |
| `handleVoiceCommand` clears speech buffer + speakTimer on new command | No stale buffer from previous response |
| Typing a new command now calls `cancelSpeech()` + resets face state | Atlas stops talking when user types |
| Added VOICE LATENCY section in DIAG panel | 6-field timing display (cmd time, ack delay, TTS start, utterance duration, queue len, cancel time) |
| Added "Test TTS" button — `enqueueSpeech("Atlas voice test…")` | Tests full queue pipeline, no AI |
| Added "Clear Queue" button — calls `cancelSpeech()` | Manual queue flush from DIAG panel |
| Voice strip now shows `browser TTS` + `local: planned` badges | Context visible without opening DIAG |
| Speaking indicator shows `SPEAKING +N` for queued utterances | Queue depth visible at a glance |

---

## Current State

| Feature | Status | Notes |
|---------|--------|-------|
| Atlas face / presence layer | ✅ Working | Clean `<img>` static PNG — screen blend + state glow |
| Face expression states | ✅ Working | idle/thinking/speaking/listening/alert (SVG rings + glow) |
| Mouth movement / lip sync | ❌ Disabled | RIGGED_ASSET_REQUIRED — flattened PNG cannot support this |
| `AvatarAnimationMode` type | ✅ Working | STATIC_FACE / RIGGED_ASSET_REQUIRED |
| `RiggedAvatarAssetStatus` | ✅ Working | 1/4 layers ready — base face only |
| Rigged asset spec | ✅ Created | docs/ATLAS_RIGGED_AVATAR_ASSET_SPEC.md |
| Rigged asset folder | ✅ Created | public/atlas/rigged/ |
| Eye shimmer / expression | ❌ Disabled | Requires layered asset |
| Cheek glow during speech | ❌ Disabled | Requires layered asset |
| Blink overlay | ❌ Disabled | Requires eye sprites |
| Face overlays | ✅ None active | SHOW_DEBUG_MOUTH_RIG = false, no capsules, no deformation |
| `isTtsSpeaking` reactive state | ✅ Working | Fires from utterance lifecycle events |
| TTS queue hardening | ✅ Working | One utterance at a time, no overlaps |
| Voice latency diagnostics | ✅ Working | 6 timing fields in DIAG panel |
| Interrupt on typed submit | ✅ Working | TTS cancelled when user types new command |
| Interrupt on voice command | ✅ Working | Buffer cleared, speech stopped, "Got it." queued |
| STOP button | ✅ Working | Cancels TTS, clears queue, clears buffer, sets idle |
| Voice input (STT) | Browser Web Speech API | High latency, unreliable on some browsers |
| Voice output (TTS) | Browser SpeechSynthesis | Robotic, acceptable latency for v1 |
| Wake phrase detection | ✅ Working | "Hi Atlas" trigger |
| Sentence-by-sentence streaming TTS | ✅ Working | Speaks first complete sentence while rest streams |
| Local STT | Planned — not installed | Whisper.cpp target |
| Local TTS | Planned — not installed | Piper TTS target |

---

## Avatar State Machine

```
                    ┌─────────────┐
             ┌─────▶│   sleeping  │◀─────────── inactivity timeout
             │      └──────┬──────┘
             │             │ any input
             │             ▼
             │      ┌─────────────┐
             │      │    idle     │ ◀── default resting state
             │      └──────┬──────┘
             │             │ voice/text input
             │             ▼
             │      ┌─────────────┐
             │      │  listening  │ ── "Hi Atlas" / wake + command listening
             │      └──────┬──────┘
             │             │ processing
             │             ▼
             │      ┌─────────────┐
             │      │  thinking   │ ── AI processing (slow pulse, eyes active)
             │      └──────┬──────┘
             │             │ response ready
             │             ▼
             │      ┌─────────────┐
             │      │  speaking   │ ── TTS playing (mouth animation active)
             │      │             │    isTtsSpeaking = true
             │      │             │    Layer 5 mouth capsule animating
             │      └──────┬──────┘
             │      ┌──────┴──────┐
             │      │    error    │ ── API error / mic denied
             └──────┴─────────────┘
```

---

## Local Voice Stack (Planned — not installed or active)

| Component | Technology | Latency | Cost | Status |
|-----------|-----------|---------|------|--------|
| STT | Whisper.cpp (local) | ~150ms | Free | Planned |
| STT fallback | Web Speech API | ~400ms | Free | Active |
| TTS | Piper TTS (local neural) | ~100ms | Free | Planned |
| TTS optional | macOS `say` command | ~50ms | Free | Optional future |
| TTS fallback | Browser SpeechSynthesis | ~600ms | Free | Active |

All local voice systems are planned — not installed, not active, not executable in this step.

---

## Local Voice Roadmap

### Phase 1 (Done — Steps 124–127)
- ✅ Improve avatar state CSS transitions
- ✅ Better idle → thinking → speaking visual distinction
- ✅ Mouth open/closed animation on TTS start/stop
- ✅ `isTtsSpeaking` reactive state
- ✅ Sentence-by-sentence streaming TTS queue
- ✅ Interrupt on typing/voice command
- ✅ Voice latency diagnostics

### Phase 2 (Next — local TTS)
- Piper TTS via local server (port 5002)
- POST `/api/atlas/tts` → audio blob → HTMLAudioElement playback
- Streaming sentence queue → near-zero perceptible latency
- `VOICE_PROVIDER` flag: `"browser"` → `"local"`

### Phase 3 (Local STT)
- Whisper.cpp via local server (port 8765)
- Fallback to Web Speech API if local not running
- Real-time transcription display

### Phase 4 (Full local voice)
- Viseme/mouth-sync improvement — map phoneme groups to scaleY targets
- Voice persona selector
- Confidence indicator for STT transcription
- Interrupt detection during TTS (listen while speaking)

---

## Diagnostic Checklist

- [x] Web Speech API available in browser?
- [x] Microphone permission granted?
- [x] SpeechSynthesis voices loaded?
- [x] TTS queue draining correctly?
- [x] Queue length visible in DIAG panel?
- [x] TTS start latency measurable?
- [x] Utterance duration measurable?
- [x] Cancel events traceable?
- [x] Face state transitions rendering?
- [x] Mouth animation on speech?
- [x] Interrupt on user speech during TTS?
- [x] Interrupt on typed submit?
- [x] STOP clears queue + state?
- [ ] First-token latency < 500ms (depends on AI provider)?
- [ ] Local TTS running?
- [ ] Local STT running?
