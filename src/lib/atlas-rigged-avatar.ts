// Atlas Rigged Avatar — Step 135: Asset Production Kit + Safe Import Harness
//
// Manifest, types, readiness helpers, and mouth-shape selector.
// Source of truth for: which assets exist, what each one unlocks,
// what is the minimum viable set, and what to create next.
//
// ── ASSET APPROVAL RULE ───────────────────────────────────────────────────────
//
// exists:true means the asset has been:
//   1. Placed at the correct path in /public/atlas/rigged/
//   2. Verified to be 398×380 px with transparent background
//   3. Visually confirmed to align with the base face coordinates
//   4. Confirmed to have no ugly placeholder appearance
//   5. Approved by Dean
//
// NEVER set exists:true for:
//   - Placeholder rectangles or ellipses
//   - Crude colour swatches standing in for real features
//   - Any asset that has not been visually inspected against the base face
//   - Any asset with a non-transparent background
//
// Lip sync remains DISABLED until the minimum mouth set (closed + openSmall +
// openMedium) is approved and all three entries have exists:true.
//
// To activate a layer:
//   1. Drop PNG into /public/atlas/rigged/<folder>/
//   2. Run npm run validate:avatar-assets
//   3. Inspect visually — overlay against atlas-face-reference.png
//   4. Set exists:true here for that entry
//   5. Run npm run build — must pass with zero errors
//   6. Open DIAG → AVATAR STATUS — verify badge turns green
//
// Generation prompts: docs/ATLAS_RIGGED_AVATAR_ASSET_GENERATION_PROMPTS.md
// Asset spec:         docs/ATLAS_RIGGED_AVATAR_ASSET_SPEC.md
// Drop folder:        /public/atlas/rigged/README.md

// ── Shape IDs ──────────────────────────────────────────────────────────────────

export type MouthShapeId =
  | "closed"
  | "openSmall"
  | "openMedium"
  | "openWide"
  | "smile"
  | "frown"
  | "visemeA"
  | "visemeE"
  | "visemeO"
  | "visemeMBP"
  | "visemeFV";

export type EyeShapeId =
  | "open"
  | "half"
  | "closed"
  | "focus"
  | "wide";

export type BrowShapeId =
  | "neutral"
  | "thinking"
  | "alert"
  | "frown";

// ── Asset requirement tiers ────────────────────────────────────────────────────

export type AssetRequirement =
  | "BASIC_LIP_SYNC"    // minimum set for any mouth movement
  | "BASIC_BLINK"       // minimum set for eye open/close
  | "BASIC_EXPRESSION"  // minimum set for brow state
  | "ADVANCED_VISEME"   // full phoneme-accurate lip sync
  | "OPTIONAL";         // enhances quality but not required for activation

// ── Asset manifest entry ───────────────────────────────────────────────────────

export interface AvatarAssetEntry {
  id:          string;
  label:       string;
  path:        string;
  exists:      boolean;
  requiredFor: AssetRequirement;
  notes:       string;
}

// ── Full manifest model ────────────────────────────────────────────────────────

export interface RiggedAvatarManifest {
  baseFace:    AvatarAssetEntry;
  mouth:       Record<MouthShapeId, AvatarAssetEntry>;
  eyes:        Record<EyeShapeId,   AvatarAssetEntry>;
  brows:       Record<BrowShapeId,  AvatarAssetEntry>;
  expressions: {
    cheekGlow: AvatarAssetEntry;
    jawShadow: AvatarAssetEntry;
  };
}

// ── Asset readiness summaries ──────────────────────────────────────────────────

export interface RiggedAvatarAssetReadiness {
  hasBaseFace:          boolean;
  mouthShapeCount:      number;
  mouthShapeTotal:      number;
  eyeShapeCount:        number;
  eyeShapeTotal:        number;
  browShapeCount:       number;
  browShapeTotal:       number;
  readyForBasicLipSync: boolean;
  readyForFullLipSync:  boolean;
  readyForBlink:        boolean;
  missingLayers:        string[];
}

export interface MinimumRiggedAvatarReadiness {
  hasBaseFace:               boolean;
  hasMinimumMouthSet:        boolean;  // closed + openSmall + openMedium
  hasMinimumEyeSet:          boolean;  // open + closed
  hasMinimumBrowSet:         boolean;  // neutral + thinking
  readyForBasicLipSync:      boolean;
  readyForBlink:             boolean;
  readyForThinkingExpression:boolean;
  visemeSetCount:            number;   // how many of 5 viseme shapes exist
  visemeSetTotal:            number;   // 5
  missingMinimumAssets:      string[]; // exact filenames missing from minimum set
  nextRequiredAsset:         string | null; // next filename to create
}

// ── ATLAS_AVATAR_MANIFEST ──────────────────────────────────────────────────────
// exists:true only when the file has been dropped into /public/atlas/rigged/
// and confirmed present. All sprite entries are false until assets are created.

export const ATLAS_AVATAR_MANIFEST: RiggedAvatarManifest = {
  baseFace: {
    id:          "face_base",
    label:       "Base face",
    path:        "/atlas/atlas-face-reference.png",
    exists:      true,
    requiredFor: "BASIC_LIP_SYNC",
    notes:       "Flattened 398×380 RGBA — dark background. Re-export with transparent bg for full compositor use.",
  },

  mouth: {
    closed:    {
      id: "mouth_closed", label: "Mouth closed", path: "/atlas/rigged/mouth/mouth_closed.png",
      exists: false, requiredFor: "BASIC_LIP_SYNC",
      notes: "Lips closed, neutral. First mouth shape to create.",
    },
    openSmall: {
      id: "mouth_open_small", label: "Mouth open (small)", path: "/atlas/rigged/mouth/mouth_open_small.png",
      exists: false, requiredFor: "BASIC_LIP_SYNC",
      notes: "Slight opening — /ɛ/ /ɪ/ sounds. Second priority.",
    },
    openMedium: {
      id: "mouth_open_medium", label: "Mouth open (medium)", path: "/atlas/rigged/mouth/mouth_open_medium.png",
      exists: false, requiredFor: "BASIC_LIP_SYNC",
      notes: "Medium jaw drop — /ɑː/ /ɒ/ sounds. Third priority.",
    },
    openWide:  {
      id: "mouth_open_wide", label: "Mouth open (wide)", path: "/atlas/rigged/mouth/mouth_open_wide.png",
      exists: false, requiredFor: "ADVANCED_VISEME",
      notes: "Wide open — /æ/ /ʌ/ sounds.",
    },
    smile:     {
      id: "mouth_smile", label: "Mouth smile", path: "/atlas/rigged/mouth/mouth_smile.png",
      exists: false, requiredFor: "BASIC_EXPRESSION",
      notes: "Corners up — positive state override.",
    },
    frown:     {
      id: "mouth_frown", label: "Mouth frown", path: "/atlas/rigged/mouth/mouth_frown.png",
      exists: false, requiredFor: "BASIC_EXPRESSION",
      notes: "Corners down — alert/blocked state.",
    },
    visemeA:   {
      id: "viseme_A", label: "Viseme A", path: "/atlas/rigged/mouth/viseme_A.png",
      exists: false, requiredFor: "ADVANCED_VISEME",
      notes: "/ɑ/ /æ/ /ʌ/ — open low vowel.",
    },
    visemeE:   {
      id: "viseme_E", label: "Viseme E", path: "/atlas/rigged/mouth/viseme_E.png",
      exists: false, requiredFor: "ADVANCED_VISEME",
      notes: "/ɛ/ /ɪ/ /iː/ — front mid vowel.",
    },
    visemeO:   {
      id: "viseme_O", label: "Viseme O", path: "/atlas/rigged/mouth/viseme_O.png",
      exists: false, requiredFor: "ADVANCED_VISEME",
      notes: "/oʊ/ /uː/ — round back vowel.",
    },
    visemeMBP: {
      id: "viseme_MBP", label: "Viseme MBP", path: "/atlas/rigged/mouth/viseme_MBP.png",
      exists: false, requiredFor: "ADVANCED_VISEME",
      notes: "/m/ /b/ /p/ — bilabial, lips together.",
    },
    visemeFV:  {
      id: "viseme_FV", label: "Viseme FV", path: "/atlas/rigged/mouth/viseme_FV.png",
      exists: false, requiredFor: "ADVANCED_VISEME",
      notes: "/f/ /v/ — labiodental, lower lip on teeth.",
    },
  },

  eyes: {
    open:   {
      id: "eyes_open", label: "Eyes open", path: "/atlas/rigged/eyes/eyes_open.png",
      exists: false, requiredFor: "BASIC_BLINK",
      notes: "Full open — idle/listening. First eye shape to create.",
    },
    half:   {
      id: "eyes_half", label: "Eyes half", path: "/atlas/rigged/eyes/eyes_half.png",
      exists: false, requiredFor: "OPTIONAL",
      notes: "Half-closed — blink transition frame.",
    },
    closed: {
      id: "eyes_closed", label: "Eyes closed", path: "/atlas/rigged/eyes/eyes_closed.png",
      exists: false, requiredFor: "BASIC_BLINK",
      notes: "Eyelids closed — blink frame. Second priority.",
    },
    focus:  {
      id: "eyes_focus", label: "Eyes focus", path: "/atlas/rigged/eyes/eyes_focus.png",
      exists: false, requiredFor: "BASIC_EXPRESSION",
      notes: "Narrowed — thinking state.",
    },
    wide:   {
      id: "eyes_wide", label: "Eyes wide", path: "/atlas/rigged/eyes/eyes_wide.png",
      exists: false, requiredFor: "OPTIONAL",
      notes: "Wide open — alert/surprised.",
    },
  },

  brows: {
    neutral:  {
      id: "brow_neutral", label: "Brow neutral", path: "/atlas/rigged/brows/brow_neutral.png",
      exists: false, requiredFor: "BASIC_EXPRESSION",
      notes: "Flat resting position — default.",
    },
    thinking: {
      id: "brow_thinking", label: "Brow thinking", path: "/atlas/rigged/brows/brow_thinking.png",
      exists: false, requiredFor: "BASIC_EXPRESSION",
      notes: "Slight inner raise — concentration.",
    },
    alert:    {
      id: "brow_alert", label: "Brow alert", path: "/atlas/rigged/brows/brow_alert.png",
      exists: false, requiredFor: "OPTIONAL",
      notes: "Both raised — attention/surprise.",
    },
    frown:    {
      id: "brow_frown", label: "Brow frown", path: "/atlas/rigged/brows/brow_frown.png",
      exists: false, requiredFor: "OPTIONAL",
      notes: "Inner corners down — concern.",
    },
  },

  expressions: {
    cheekGlow: {
      id: "cheek_glow", label: "Cheek glow", path: "/atlas/rigged/expressions/cheek_glow.png",
      exists: false, requiredFor: "OPTIONAL",
      notes: "Soft cheek flush during speech — screen blend.",
    },
    jawShadow: {
      id: "jaw_shadow", label: "Jaw shadow", path: "/atlas/rigged/expressions/jaw_shadow.png",
      exists: false, requiredFor: "OPTIONAL",
      notes: "Subtle jaw depth during open mouth — multiply blend.",
    },
  },
};

// ── getRiggedAvatarAssetStatus ─────────────────────────────────────────────────

export function getRiggedAvatarAssetStatus(
  manifest: RiggedAvatarManifest,
): RiggedAvatarAssetReadiness {
  const mouthEntries = Object.values(manifest.mouth);
  const eyeEntries   = Object.values(manifest.eyes);
  const browEntries  = Object.values(manifest.brows);

  const mouthCount = mouthEntries.filter((e) => e.exists).length;
  const eyeCount   = eyeEntries.filter((e) => e.exists).length;
  const browCount  = browEntries.filter((e) => e.exists).length;

  const hasClosed     = manifest.mouth.closed.exists;
  const hasOpenSmall  = manifest.mouth.openSmall.exists;
  const hasEyesOpen   = manifest.eyes.open.exists;
  const hasEyesClosed = manifest.eyes.closed.exists;

  const missing: string[] = [];
  if (!manifest.baseFace.exists)  missing.push("base face");
  if (mouthCount  === 0)          missing.push("mouth shapes");
  if (eyeCount    === 0)          missing.push("eye shapes");
  if (browCount   === 0)          missing.push("brow shapes");

  return {
    hasBaseFace:          manifest.baseFace.exists,
    mouthShapeCount:      mouthCount,
    mouthShapeTotal:      mouthEntries.length,
    eyeShapeCount:        eyeCount,
    eyeShapeTotal:        eyeEntries.length,
    browShapeCount:       browCount,
    browShapeTotal:       browEntries.length,
    readyForBasicLipSync: hasClosed && hasOpenSmall,
    readyForFullLipSync:  mouthCount === mouthEntries.length,
    readyForBlink:        hasEyesOpen && hasEyesClosed,
    missingLayers:        missing,
  };
}

// ── getMinimumRiggedAvatarReadiness ────────────────────────────────────────────
// Reports readiness against the minimum viable set only.
// Minimum lip sync: mouth_closed + mouth_open_small + mouth_open_medium
// Minimum blink:   eyes_open + eyes_closed
// Minimum expression: brow_neutral + brow_thinking

export function getMinimumRiggedAvatarReadiness(
  manifest: RiggedAvatarManifest,
): MinimumRiggedAvatarReadiness {
  const m = manifest.mouth;
  const e = manifest.eyes;
  const b = manifest.brows;

  const minimumMouthIds: MouthShapeId[] = ["closed", "openSmall", "openMedium"];
  const minimumEyeIds:   EyeShapeId[]   = ["open", "closed"];
  const minimumBrowIds:  BrowShapeId[]  = ["neutral", "thinking"];
  const visemeIds:       MouthShapeId[] = ["visemeA", "visemeE", "visemeO", "visemeMBP", "visemeFV"];

  const hasMinimumMouthSet = minimumMouthIds.every((id) => m[id].exists);
  const hasMinimumEyeSet   = minimumEyeIds.every((id) => e[id].exists);
  const hasMinimumBrowSet  = minimumBrowIds.every((id) => b[id].exists);
  const visemeSetCount     = visemeIds.filter((id) => m[id].exists).length;

  const missing: string[] = [];

  // Priority order: mouth first, then eyes, then brows
  for (const id of minimumMouthIds) {
    if (!m[id].exists) missing.push(m[id].path.split("/").pop()!);
  }
  for (const id of minimumEyeIds) {
    if (!e[id].exists) missing.push(e[id].path.split("/").pop()!);
  }
  for (const id of minimumBrowIds) {
    if (!b[id].exists) missing.push(b[id].path.split("/").pop()!);
  }

  const nextRequiredAsset = missing[0] ?? null;

  return {
    hasBaseFace:                manifest.baseFace.exists,
    hasMinimumMouthSet,
    hasMinimumEyeSet,
    hasMinimumBrowSet,
    readyForBasicLipSync:       hasMinimumMouthSet,
    readyForBlink:              hasMinimumEyeSet,
    readyForThinkingExpression: hasMinimumBrowSet,
    visemeSetCount,
    visemeSetTotal:             visemeIds.length,
    missingMinimumAssets:       missing,
    nextRequiredAsset,
  };
}

// ── Pre-computed status constants ──────────────────────────────────────────────

export const ATLAS_AVATAR_ASSET_STATUS: RiggedAvatarAssetReadiness =
  getRiggedAvatarAssetStatus(ATLAS_AVATAR_MANIFEST);

export const ATLAS_AVATAR_MINIMUM_READINESS: MinimumRiggedAvatarReadiness =
  getMinimumRiggedAvatarReadiness(ATLAS_AVATAR_MANIFEST);

// ── Mouth shape selector ───────────────────────────────────────────────────────
// Returns null when minimum mouth assets don't exist — compositor shows static face.

export interface MouthSelectParams {
  isSpeaking:  boolean;
  mouthOpen01: number;
  phoneme?:    string;
}

export function selectMouthShape(params: MouthSelectParams): MouthShapeId | null {
  const status = ATLAS_AVATAR_MINIMUM_READINESS;
  if (!status.readyForBasicLipSync) return null;

  const { isSpeaking, mouthOpen01, phoneme } = params;

  if (!isSpeaking) return "closed";

  if (phoneme) {
    const p = phoneme.toLowerCase();
    if (p === "m" || p === "b" || p === "p")                return "visemeMBP";
    if (p === "f" || p === "v")                              return "visemeFV";
    if (p === "u" || p === "oʊ" || p === "o")                return "visemeO";
    if (p === "ɛ" || p === "ɪ" || p === "iː" || p === "e")  return "visemeE";
    if (p === "ɑ" || p === "æ" || p === "ʌ" || p === "a")   return "visemeA";
  }

  if (mouthOpen01 < 0.15) return "closed";
  if (mouthOpen01 < 0.40) return "openSmall";
  if (mouthOpen01 < 0.70) return "openMedium";
  return "openWide";
}

// ── Candidate asset system ─────────────────────────────────────────────────────
// COMPLETELY SEPARATE from the production manifest.
// Candidate assets live in /public/atlas/rigged-candidates/
// Setting candidateExists:true here has ZERO effect on production exists:true flags.
// Purpose: preview and visually approve assets before promoting to production.
//
// Promotion workflow:
//   1. Place PNG in /public/atlas/rigged-candidates/<folder>/
//   2. Set candidateExists:true in ATLAS_AVATAR_CANDIDATE_MANIFEST below
//   3. Enable CANDIDATE PREVIEW in DIAG and inspect visually
//   4. If approved: copy to /public/atlas/rigged/<same relative path>
//   5. Set exists:true in ATLAS_AVATAR_MANIFEST (production)
//   6. Set candidateExists:false (clean up candidate slot or leave as-is)
//   7. Run npm run build — lip sync / blink / expression activates
//
// WARNING: candidateExists:true WITHOUT the file placed will show broken images
// in preview mode. Always place the file first, then set the flag.

export interface CandidateAssetEntry {
  id:              string;
  path:            string;
  candidateExists: boolean;  // different field name — cannot be confused with production exists
}

export interface RiggedAvatarCandidateManifest {
  mouth: {
    closed:     CandidateAssetEntry;
    openSmall:  CandidateAssetEntry;
    openMedium: CandidateAssetEntry;
  };
  eyes: {
    open:   CandidateAssetEntry;
    closed: CandidateAssetEntry;
  };
  brows: {
    neutral:  CandidateAssetEntry;
    thinking: CandidateAssetEntry;
  };
}

export interface CandidateRiggedAvatarReadiness {
  candidateMouthCount:      number;   // 0–3
  candidateEyeCount:        number;   // 0–2
  candidateBrowCount:       number;   // 0–2
  totalCandidateCount:      number;   // 0–7
  readyForCandidateLipSync: boolean;  // all 3 mouth candidates exist
  readyForCandidateBlink:   boolean;  // both eye candidates exist
  readyForCandidateBrow:    boolean;  // both brow candidates exist
  readyForPreview:          boolean;  // at least 1 candidate exists
}

// ── ATLAS_AVATAR_CANDIDATE_MANIFEST ────────────────────────────────────────────
// Drop candidate PNGs into /public/atlas/rigged-candidates/<folder>/
// then set candidateExists:true for each placed file.
// Do NOT set production exists:true until asset is fully approved.

export const ATLAS_AVATAR_CANDIDATE_MANIFEST: RiggedAvatarCandidateManifest = {
  mouth: {
    closed:    { id: "c_mouth_closed",      path: "/atlas/rigged-candidates/mouth/mouth_closed.png",      candidateExists: false },
    openSmall: { id: "c_mouth_open_small",  path: "/atlas/rigged-candidates/mouth/mouth_open_small.png",  candidateExists: false },
    openMedium:{ id: "c_mouth_open_medium", path: "/atlas/rigged-candidates/mouth/mouth_open_medium.png", candidateExists: false },
  },
  eyes: {
    open:   { id: "c_eyes_open",   path: "/atlas/rigged-candidates/eyes/eyes_open.png",   candidateExists: false },
    closed: { id: "c_eyes_closed", path: "/atlas/rigged-candidates/eyes/eyes_closed.png", candidateExists: false },
  },
  brows: {
    neutral:  { id: "c_brow_neutral",  path: "/atlas/rigged-candidates/brows/brow_neutral.png",  candidateExists: false },
    thinking: { id: "c_brow_thinking", path: "/atlas/rigged-candidates/brows/brow_thinking.png", candidateExists: false },
  },
};

// ── getCandidateRiggedAvatarReadiness ──────────────────────────────────────────

export function getCandidateRiggedAvatarReadiness(
  manifest: RiggedAvatarCandidateManifest,
): CandidateRiggedAvatarReadiness {
  const { mouth, eyes, brows } = manifest;

  const mouthCount = [mouth.closed, mouth.openSmall, mouth.openMedium]
    .filter((e) => e.candidateExists).length;
  const eyeCount   = [eyes.open, eyes.closed]
    .filter((e) => e.candidateExists).length;
  const browCount  = [brows.neutral, brows.thinking]
    .filter((e) => e.candidateExists).length;
  const total      = mouthCount + eyeCount + browCount;

  return {
    candidateMouthCount:      mouthCount,
    candidateEyeCount:        eyeCount,
    candidateBrowCount:       browCount,
    totalCandidateCount:      total,
    readyForCandidateLipSync: mouthCount === 3,
    readyForCandidateBlink:   eyeCount   === 2,
    readyForCandidateBrow:    browCount  === 2,
    readyForPreview:          total > 0,
  };
}

export const ATLAS_AVATAR_CANDIDATE_READINESS: CandidateRiggedAvatarReadiness =
  getCandidateRiggedAvatarReadiness(ATLAS_AVATAR_CANDIDATE_MANIFEST);

// ── Candidate pack rejection record ───────────────────────────────────────────
// Updated manually when a candidate pack is rejected.
// Displayed in DIAG → CANDIDATE ASSETS to surface rejection history and
// prevent accidental re-approval of a rejected pack.
// Set to null when a new clean pack is under active review.

export interface CandidatePackRejection {
  date:     string;
  packName: string;
  reasons:  string[];
  decision: string;
}

export const LAST_CANDIDATE_PACK_REJECTION: CandidatePackRejection | null = {
  date:     "2026-05-24",
  packName: "Manual mouth_closed v1 (Step 143 — in-browser painter)",
  reasons: [
    "Brush strokes too large — mouth shape too wide and blob-like",
    "Too bright — luminance did not match Atlas holographic aesthetic",
    "Not natural-looking — clearly hand-drawn, not aligned to face structure",
    "Manual drawing insufficient quality — specialist design required for natural results",
  ],
  decision: "Rejected — avatar rigging workstream parked. Awaiting specialist-designed assets.",
};

// ── Candidate mouth shape selector ────────────────────────────────────────────
// Mirrors selectMouthShape but operates on the candidate manifest.
// Returns null if candidate mouth set is incomplete.

export function selectCandidateMouthShape(
  params: MouthSelectParams,
): keyof RiggedAvatarCandidateManifest["mouth"] | null {
  const r = ATLAS_AVATAR_CANDIDATE_READINESS;
  if (!r.readyForCandidateLipSync) return null;

  const { isSpeaking, mouthOpen01 } = params;
  if (!isSpeaking) return "closed";

  if (mouthOpen01 < 0.15) return "closed";
  if (mouthOpen01 < 0.50) return "openSmall";
  return "openMedium";
}
