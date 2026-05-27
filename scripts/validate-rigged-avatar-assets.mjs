#!/usr/bin/env node
/**
 * Atlas Rigged Avatar Asset Validator — Step 135
 *
 * Checks whether the expected rigged avatar sprites are present.
 * Runs without any additional dependencies (Node.js built-ins only).
 *
 * PNG dimension validation is NOT available in this script.
 * Install the 'sharp' package (npm install --save-dev sharp) and
 * update this script to enable dimension checks.
 *
 * Usage:
 *   npm run validate:avatar-assets
 *   node scripts/validate-rigged-avatar-assets.mjs
 */

import { existsSync, statSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = resolve(__dirname, "..");
const PUBLIC_RIGGED = resolve(PROJECT_ROOT, "public/atlas/rigged");
const PUBLIC_CANDIDATES = resolve(PROJECT_ROOT, "public/atlas/rigged-candidates");
const BASE_FACE = resolve(PROJECT_ROOT, "public/atlas/atlas-face-reference.png");

// ── Asset definitions ──────────────────────────────────────────────────────────

const MINIMUM_VIABLE_SET = [
  { file: "mouth/mouth_closed.png",      tier: "BASIC_LIP_SYNC",   priority: 1, unlocks: "lip sync start" },
  { file: "mouth/mouth_open_small.png",  tier: "BASIC_LIP_SYNC",   priority: 2, unlocks: "lip sync /ɛ/ /ɪ/" },
  { file: "mouth/mouth_open_medium.png", tier: "BASIC_LIP_SYNC",   priority: 3, unlocks: "lip sync /ɑ/ /ɒ/" },
  { file: "eyes/eyes_open.png",          tier: "BASIC_BLINK",      priority: 4, unlocks: "blink start" },
  { file: "eyes/eyes_closed.png",        tier: "BASIC_BLINK",      priority: 5, unlocks: "blink frame" },
  { file: "brows/brow_neutral.png",      tier: "BASIC_EXPRESSION", priority: 6, unlocks: "thinking expr start" },
  { file: "brows/brow_thinking.png",     tier: "BASIC_EXPRESSION", priority: 7, unlocks: "thinking brow" },
];

const FULL_ASSET_SET = [
  ...MINIMUM_VIABLE_SET,
  { file: "mouth/mouth_open_wide.png",   tier: "ADVANCED_VISEME",   priority: 8,  unlocks: "wide vowels" },
  { file: "mouth/mouth_smile.png",       tier: "BASIC_EXPRESSION",  priority: 9,  unlocks: "positive state" },
  { file: "mouth/mouth_frown.png",       tier: "BASIC_EXPRESSION",  priority: 10, unlocks: "alert state" },
  { file: "mouth/viseme_A.png",          tier: "ADVANCED_VISEME",   priority: 11, unlocks: "/ɑ/ /æ/ phoneme" },
  { file: "mouth/viseme_E.png",          tier: "ADVANCED_VISEME",   priority: 12, unlocks: "/ɛ/ /ɪ/ phoneme" },
  { file: "mouth/viseme_O.png",          tier: "ADVANCED_VISEME",   priority: 13, unlocks: "/oʊ/ /uː/ phoneme" },
  { file: "mouth/viseme_MBP.png",        tier: "ADVANCED_VISEME",   priority: 14, unlocks: "/m/ /b/ /p/ phoneme" },
  { file: "mouth/viseme_FV.png",         tier: "ADVANCED_VISEME",   priority: 15, unlocks: "/f/ /v/ phoneme" },
  { file: "eyes/eyes_half.png",          tier: "OPTIONAL",          priority: 16, unlocks: "smooth blink" },
  { file: "eyes/eyes_focus.png",         tier: "BASIC_EXPRESSION",  priority: 17, unlocks: "thinking eyes" },
  { file: "eyes/eyes_wide.png",          tier: "OPTIONAL",          priority: 18, unlocks: "alert eyes" },
  { file: "brows/brow_alert.png",        tier: "OPTIONAL",          priority: 19, unlocks: "alert brow" },
  { file: "brows/brow_frown.png",        tier: "OPTIONAL",          priority: 20, unlocks: "concern brow" },
  { file: "expressions/cheek_glow.png",  tier: "OPTIONAL",          priority: 21, unlocks: "cheek glow" },
  { file: "expressions/jaw_shadow.png",  tier: "OPTIONAL",          priority: 22, unlocks: "jaw depth" },
];

// ── Candidate asset definitions ────────────────────────────────────────────────

const CANDIDATE_SET = [
  { file: "mouth/mouth_closed.png",      tier: "CANDIDATE_MOUTH",  unlocks: "candidate lip sync" },
  { file: "mouth/mouth_open_small.png",  tier: "CANDIDATE_MOUTH",  unlocks: "candidate /ɛ/ /ɪ/" },
  { file: "mouth/mouth_open_medium.png", tier: "CANDIDATE_MOUTH",  unlocks: "candidate /ɑ/ /ɒ/" },
  { file: "eyes/eyes_open.png",          tier: "CANDIDATE_EYES",   unlocks: "candidate blink" },
  { file: "eyes/eyes_closed.png",        tier: "CANDIDATE_EYES",   unlocks: "candidate blink frame" },
  { file: "brows/brow_neutral.png",      tier: "CANDIDATE_BROWS",  unlocks: "candidate neutral brow" },
  { file: "brows/brow_thinking.png",     tier: "CANDIDATE_BROWS",  unlocks: "candidate thinking brow" },
];

// ── Helpers ────────────────────────────────────────────────────────────────────

function checkAsset(file, baseDir) {
  const fullPath = resolve(baseDir ?? PUBLIC_RIGGED, file);
  const exists = existsSync(fullPath);
  let sizeKb = "—";
  let sizeNote = "";
  let alphaStatus = null;

  if (exists) {
    try {
      const stat = statSync(fullPath);
      const kb = (stat.size / 1024).toFixed(1);
      sizeKb = `${kb} KB`;
      if (stat.size < 1024) {
        sizeNote = "⚠ very small — may be empty or corrupt";
      }
    } catch {
      sizeKb = "err";
    }
    alphaStatus = checkPngAlpha(fullPath);
    if (alphaStatus === "NO-ALPHA") {
      sizeNote = "⚠ NO ALPHA CHANNEL — will render opaque over face, rejected";
    } else if (alphaStatus === "not-png") {
      sizeNote = "⚠ not a valid PNG file";
    }
  }

  return { file, exists, sizeKb, sizeNote, alphaStatus };
}

function pad(str, n) {
  return String(str).padEnd(n);
}

function printTable(assets, title, baseDir) {
  const COL_FILE   = 36;
  const COL_TIER   = 20;
  const COL_EXISTS = 8;
  const COL_SIZE   = 10;

  const sep = "─".repeat(COL_FILE + COL_TIER + COL_EXISTS + COL_SIZE + 10);

  console.log(`\n${title}`);
  console.log(sep);
  console.log(
    `  ${pad("file", COL_FILE)}${pad("tier", COL_TIER)}${pad("exists", COL_EXISTS)}${pad("size", COL_SIZE)}  notes`,
  );
  console.log(sep);

  let presentCount = 0;

  for (const asset of assets) {
    const result = checkAsset(asset.file, baseDir);
    if (result.exists) presentCount++;

    const existsSymbol = result.exists ? "✓" : "✗";
    const existsColor  = result.exists ? "\x1b[32m" : "\x1b[31m";
    const reset        = "\x1b[0m";
    const fileColor    = result.exists ? "\x1b[36m" : "\x1b[90m";
    const note         = result.exists ? result.sizeNote : `MISSING — create next (unlocks: ${asset.unlocks})`;

    console.log(
      `  ${fileColor}${pad(asset.file, COL_FILE)}${reset}` +
      `${pad(asset.tier, COL_TIER)}` +
      `${existsColor}${pad(existsSymbol, COL_EXISTS)}${reset}` +
      `${pad(result.sizeKb, COL_SIZE)}  ${note}`,
    );
  }

  console.log(sep);
  console.log(`  ${presentCount}/${assets.length} assets present`);
}

// ── PNG alpha channel check (PNG IHDR header, no image library needed) ─────────
// PNG IHDR colour type is at byte offset 25.
// Colour type 6 = RGBA, type 4 = greyscale+alpha — both have alpha channels.
// Colour type 2 = RGB (no alpha) — will composite as fully opaque: reject.
//
// NOTE: alpha channel present ≠ transparent background.
// A baked checkerboard image (common from AI generators) has an alpha channel
// but the outer pixels are opaque grey/white rather than alpha=0.
// This check only catches files that have NO alpha channel at all.
// Human visual verification is still required for every asset.

import { readFileSync as _rfs } from "fs";

function checkPngAlpha(filePath) {
  try {
    const full = _rfs(filePath);
    const data = full.slice(0, 26);
    if (data.length < 26) return null;
    // Verify PNG signature bytes 0–3: 89 50 4E 47
    if (data[0] !== 0x89 || data[1] !== 0x50 || data[2] !== 0x4E || data[3] !== 0x47) {
      return "not-png";
    }
    const colourType = data[25];
    if (colourType === 6 || colourType === 4) return "alpha-present";
    if (colourType === 2 || colourType === 0 || colourType === 3) return "NO-ALPHA";
    return "unknown";
  } catch {
    return null;
  }
}

// ── Main ───────────────────────────────────────────────────────────────────────

console.log("\n╔══════════════════════════════════════════════════════════════╗");
console.log("║       Atlas Rigged Avatar Asset Validator — Step 140         ║");
console.log("╚══════════════════════════════════════════════════════════════╝");

// Base face check
const baseFaceExists = existsSync(BASE_FACE);
console.log(`\n  Base face: ${baseFaceExists ? "\x1b[32m✓ present\x1b[0m" : "\x1b[31m✗ MISSING\x1b[0m"}  (${BASE_FACE.replace(PROJECT_ROOT, ".")})`);

// Rigged folder check
const riggedFolderExists = existsSync(PUBLIC_RIGGED);
console.log(`  Rigged folder: ${riggedFolderExists ? "\x1b[32m✓ present\x1b[0m" : "\x1b[31m✗ MISSING\x1b[0m"}  (${PUBLIC_RIGGED.replace(PROJECT_ROOT, ".")})`);

// Candidate folder check
const candidateFolderExists = existsSync(PUBLIC_CANDIDATES);
console.log(`  Candidate folder: ${candidateFolderExists ? "\x1b[32m✓ present\x1b[0m" : "\x1b[31m✗ MISSING\x1b[0m"}  (${PUBLIC_CANDIDATES.replace(PROJECT_ROOT, ".")})`);

// Tables
printTable(MINIMUM_VIABLE_SET, "MINIMUM VIABLE SET (7 files required for basic animation)");
printTable(FULL_ASSET_SET, "FULL ASSET SET (22 files for complete facial animation)");
printTable(CANDIDATE_SET, "CANDIDATE ASSETS (review before promoting to production)", PUBLIC_CANDIDATES);

// Alpha + dimension validation notice
console.log(`
  ── Alpha channel check ───────────────────────────────────────────────
  This script checks PNG colour type bytes to detect missing alpha channels.
  A file flagged "NO ALPHA CHANNEL" will render opaque over the face — reject it.

  ⚠  IMPORTANT: Alpha channel present ≠ transparent background.
     A PNG can have an alpha channel but still have checkerboard pixels baked
     into the outer region (common with AI image generator output). This script
     CANNOT detect baked checkerboard content without reading every pixel.

     HUMAN VISUAL VERIFICATION IS ALWAYS REQUIRED:
       Open each PNG in an image editor (Photoshop, Affinity Photo, GIMP, Pixelmator).
       The region outside the feature must be transparent (empty), not a pixel grid.
       If you can select and delete the "background", it was baked pixels — rejected.

  ⚠  PNG DIMENSION VALIDATION: NOT AVAILABLE
     Dimensions cannot be verified from file bytes without a full PNG decoder.

     To enable dimension checks:
       npm install --save-dev sharp
     Then update this script to use sharp().metadata() per asset.

     Manual check: open each PNG in an image editor and confirm 398×380 px.

  Rejection log: docs/ATLAS_RIGGED_AVATAR_ASSET_REJECTION_LOG.md
`);

// Approval reminder
console.log(`  ── Approval reminder ─────────────────────────────────────────────
  Before setting exists:true in ATLAS_AVATAR_MANIFEST:
    ✓ File is 398×380 px
    ✓ Background is transparent
    ✓ Feature is aligned to base face coordinates
    ✓ No rectangular/capsule shapes
    ✓ No full-face replacement
    ✓ Visually approved by Dean
    ✓ npm run build passes

  Manifest: src/lib/atlas-rigged-avatar.ts → ATLAS_AVATAR_MANIFEST
  Candidate manifest: src/lib/atlas-rigged-avatar.ts → ATLAS_AVATAR_CANDIDATE_MANIFEST
  Spec:     docs/ATLAS_RIGGED_AVATAR_ASSET_SPEC.md
  Prompts:  docs/ATLAS_RIGGED_AVATAR_ASSET_GENERATION_PROMPTS.md
  Handoff:  docs/ATLAS_MINIMUM_RIGGED_ASSET_HANDOFF.md
`);
