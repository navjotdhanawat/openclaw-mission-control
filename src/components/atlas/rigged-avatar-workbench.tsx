"use client";

// Rigged Avatar Asset Workbench — Step 141/142
//
// ⚠ WORKSTREAM STATUS: PARKED (Step 144)
// Avatar rigging is deferred — two candidate packs rejected, specialist design required.
// This workbench and all compositor infrastructure remains intact and ready to activate
// when properly-produced assets become available. Not on the current critical path.
//
// Local-only visual tool for previewing and aligning candidate sprite assets
// against the real Atlas base face before any production approval.
//
// Safety boundaries:
//   ✗ Never sets exists:true (production)
//   ✗ Never sets candidateExists:true
//   ✗ No execution, no integrations, no external calls
//   ✓ Preview only — compositing candidate layers over base face for visual inspection

import { useState } from "react";
import { RiggedAvatarLayerPainter } from "@/components/atlas/rigged-avatar-layer-painter";
import {
  ATLAS_AVATAR_MANIFEST,
  ATLAS_AVATAR_CANDIDATE_MANIFEST,
  ATLAS_AVATAR_CANDIDATE_READINESS,
  ATLAS_AVATAR_MINIMUM_READINESS,
  LAST_CANDIDATE_PACK_REJECTION,
} from "@/lib/atlas-rigged-avatar";

// ── Base face canvas spec ──────────────────────────────────────────────────────
// All coordinates are in the 398×380 pixel space of atlas-face-reference.png.
const CANVAS_W = 398;
const CANVAS_H = 380;

// Guide zones — feature target regions for overlay alignment
const GUIDE_ZONES = [
  {
    id:    "mouth",
    label: "mouth layer target",
    x:     141,
    y:     240,
    w:     115,
    h:     50,
    color: "rgba(80,225,200,0.55)",
    fill:  "rgba(80,225,200,0.04)",
  },
  {
    id:    "eye-left",
    label: "left eye target",
    x:     106,
    y:     131,
    w:     48,
    h:     28,
    color: "rgba(100,180,255,0.55)",
    fill:  "rgba(100,180,255,0.04)",
  },
  {
    id:    "eye-right",
    label: "right eye target",
    x:     244,
    y:     131,
    w:     48,
    h:     28,
    color: "rgba(100,180,255,0.55)",
    fill:  "rgba(100,180,255,0.04)",
  },
  {
    id:    "brow-left",
    label: "left brow target",
    x:     104,
    y:     108,
    w:     52,
    h:     12,
    color: "rgba(200,160,255,0.50)",
    fill:  "rgba(200,160,255,0.04)",
  },
  {
    id:    "brow-right",
    label: "right brow target",
    x:     242,
    y:     108,
    w:     52,
    h:     12,
    color: "rgba(200,160,255,0.50)",
    fill:  "rgba(200,160,255,0.04)",
  },
];

// ── Minimum asset checklist ────────────────────────────────────────────────────
const MINIMUM_ASSETS = [
  {
    file:      "mouth_closed.png",
    folder:    "rigged-candidates/mouth/",
    purpose:   "Lips at rest — resting state between speech",
    prodEntry: ATLAS_AVATAR_MANIFEST.mouth.closed,
    candEntry: ATLAS_AVATAR_CANDIDATE_MANIFEST.mouth.closed,
  },
  {
    file:      "mouth_open_small.png",
    folder:    "rigged-candidates/mouth/",
    purpose:   "Slight opening — /ɛ/ /ɪ/ sounds",
    prodEntry: ATLAS_AVATAR_MANIFEST.mouth.openSmall,
    candEntry: ATLAS_AVATAR_CANDIDATE_MANIFEST.mouth.openSmall,
  },
  {
    file:      "mouth_open_medium.png",
    folder:    "rigged-candidates/mouth/",
    purpose:   "Medium opening — /ɑ/ /ɒ/ sounds",
    prodEntry: ATLAS_AVATAR_MANIFEST.mouth.openMedium,
    candEntry: ATLAS_AVATAR_CANDIDATE_MANIFEST.mouth.openMedium,
  },
  {
    file:      "eyes_open.png",
    folder:    "rigged-candidates/eyes/",
    purpose:   "Eyes fully open — idle/listening state",
    prodEntry: ATLAS_AVATAR_MANIFEST.eyes.open,
    candEntry: ATLAS_AVATAR_CANDIDATE_MANIFEST.eyes.open,
  },
  {
    file:      "eyes_closed.png",
    folder:    "rigged-candidates/eyes/",
    purpose:   "Eyelids closed — blink frame",
    prodEntry: ATLAS_AVATAR_MANIFEST.eyes.closed,
    candEntry: ATLAS_AVATAR_CANDIDATE_MANIFEST.eyes.closed,
  },
  {
    file:      "brow_neutral.png",
    folder:    "rigged-candidates/brows/",
    purpose:   "Brows at rest — default expression",
    prodEntry: ATLAS_AVATAR_MANIFEST.brows.neutral,
    candEntry: ATLAS_AVATAR_CANDIDATE_MANIFEST.brows.neutral,
  },
  {
    file:      "brow_thinking.png",
    folder:    "rigged-candidates/brows/",
    purpose:   "Inner brows slightly raised — thinking state",
    prodEntry: ATLAS_AVATAR_MANIFEST.brows.thinking,
    candEntry: ATLAS_AVATAR_CANDIDATE_MANIFEST.brows.thinking,
  },
];

// ── onError: suppress broken image icon ──────────────────────────────────────
const onImgError = (e: React.SyntheticEvent<HTMLImageElement>) => {
  (e.currentTarget as HTMLImageElement).style.display = "none";
};

// ── Component ──────────────────────────────────────────────────────────────────

export function RiggedAvatarWorkbench() {
  const [showGuides, setShowGuides]           = useState(true);
  const [showGrid, setShowGrid]               = useState(false);
  const [showCandidatePreview, setShowCandidatePreview] = useState(false);
  const [selectedZone, setSelectedZone]       = useState<string | null>(null);

  const hasAnyCandidates = ATLAS_AVATAR_CANDIDATE_READINESS.totalCandidateCount > 0;
  const hasAnyProduction = ATLAS_AVATAR_MINIMUM_READINESS.missingMinimumAssets.length < 7;

  return (
    <div
      className="min-h-screen"
      style={{
        background:  "linear-gradient(135deg, #04070f 0%, #070d1a 40%, #040810 100%)",
        fontFamily:  "JetBrains Mono, monospace",
        color:       "rgba(160,200,255,0.75)",
      }}
    >
      {/* ── Header ── */}
      <div className="flex items-center justify-between px-8 py-4 border-b"
        style={{ borderColor: "rgba(40,60,120,0.3)" }}>
        <div className="flex items-center gap-4">
          <a href="/"
            className="text-xs hover:opacity-80 transition-opacity"
            style={{ color: "rgba(80,120,200,0.6)" }}
          >
            ← Mission Control
          </a>
          <span style={{ color: "rgba(40,60,100,0.5)" }}>·</span>
          <div>
            <div className="text-sm font-bold" style={{ color: "rgba(120,180,255,0.9)" }}>
              Atlas Avatar Asset Workbench
            </div>
            <div className="text-[10px]" style={{ color: "rgba(180,150,60,0.65)" }}>
              future / advanced — not on current critical path · local preview only
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded text-[9px]" style={{
            background: "rgba(200,140,40,0.08)",
            border:     "1px solid rgba(180,130,40,0.2)",
            color:      "rgba(200,160,60,0.7)",
          }}>
            PARKED
          </span>
          <span className="px-2 py-0.5 rounded text-[9px]" style={{
            background: "rgba(255,140,40,0.08)",
            border:     "1px solid rgba(255,160,60,0.2)",
            color:      "rgba(255,160,60,0.6)",
          }}>
            LOCAL ONLY
          </span>
          <span className="px-2 py-0.5 rounded text-[9px]" style={{
            background: "rgba(60,100,200,0.08)",
            border:     "1px solid rgba(60,100,220,0.2)",
            color:      "rgba(100,150,255,0.6)",
          }}>
            STEP 142
          </span>
        </div>
      </div>

      <div className="px-8 py-6 max-w-[1400px] mx-auto">

        {/* ── Rejection warning (if last pack was rejected) ── */}
        {LAST_CANDIDATE_PACK_REJECTION !== null && !hasAnyCandidates && (
          <div className="mb-6 p-3 rounded-lg" style={{
            background: "rgba(200,60,60,0.06)",
            border:     "1px solid rgba(200,80,80,0.2)",
          }}>
            <div className="flex items-center gap-2 mb-1">
              <span style={{ color: "rgba(220,80,80,0.8)", fontWeight: 700 }}>✗ Last pack rejected</span>
              <span style={{ color: "rgba(150,60,60,0.6)", fontSize: "11px" }}>
                {LAST_CANDIDATE_PACK_REJECTION.date} — {LAST_CANDIDATE_PACK_REJECTION.packName}
              </span>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-0.5">
              {LAST_CANDIDATE_PACK_REJECTION.reasons.map(r => (
                <span key={r} style={{ color: "rgba(180,80,80,0.6)", fontSize: "11px" }}>– {r}</span>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-[1fr_1fr] gap-8 mb-8">

          {/* ── Left: Base face with guide overlays ── */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <div>
                <div className="text-sm font-bold" style={{ color: "rgba(100,160,255,0.8)" }}>
                  Base Face + Guide Overlays
                </div>
                <div className="text-[10px]" style={{ color: "rgba(60,90,150,0.55)" }}>
                  {CANVAS_W}×{CANVAS_H}px — atlas-face-reference.png
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setShowGuides(v => !v)}
                  className="px-2 py-0.5 rounded text-[9px]"
                  style={{
                    background: showGuides ? "rgba(60,200,180,0.1)" : "rgba(30,45,80,0.4)",
                    border:     `1px solid ${showGuides ? "rgba(60,200,180,0.3)" : "rgba(40,60,100,0.3)"}`,
                    color:      showGuides ? "rgba(60,200,180,0.8)" : "rgba(60,90,140,0.5)",
                    cursor:     "pointer",
                  }}
                >
                  {showGuides ? "● Guides ON" : "Guides OFF"}
                </button>
                <button
                  onClick={() => setShowGrid(v => !v)}
                  className="px-2 py-0.5 rounded text-[9px]"
                  style={{
                    background: showGrid ? "rgba(60,100,220,0.1)" : "rgba(30,45,80,0.4)",
                    border:     `1px solid ${showGrid ? "rgba(60,100,220,0.3)" : "rgba(40,60,100,0.3)"}`,
                    color:      showGrid ? "rgba(100,150,255,0.8)" : "rgba(60,90,140,0.5)",
                    cursor:     "pointer",
                  }}
                >
                  {showGrid ? "● Grid ON" : "Grid OFF"}
                </button>
              </div>
            </div>

            <div className="relative inline-block rounded-lg overflow-hidden"
              style={{ border: "1px solid rgba(40,60,120,0.4)" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={ATLAS_AVATAR_MANIFEST.baseFace.path}
                alt="Atlas base face"
                draggable={false}
                style={{ display: "block", width: CANVAS_W, height: CANVAS_H }}
              />

              {/* Pixel grid overlay */}
              {showGrid && (
                <svg
                  width={CANVAS_W}
                  height={CANVAS_H}
                  style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
                >
                  {/* 50px grid */}
                  {Array.from({ length: Math.floor(CANVAS_W / 50) }, (_, i) => (i + 1) * 50)
                    .filter(x => x < CANVAS_W)
                    .map(x => (
                      <line key={`vx${x}`} x1={x} y1={0} x2={x} y2={CANVAS_H}
                        stroke="rgba(60,100,200,0.12)" strokeWidth="0.5" />
                    ))}
                  {Array.from({ length: Math.floor(CANVAS_H / 50) }, (_, i) => (i + 1) * 50)
                    .filter(y => y < CANVAS_H)
                    .map(y => (
                      <line key={`hy${y}`} x1={0} y1={y} x2={CANVAS_W} y2={y}
                        stroke="rgba(60,100,200,0.12)" strokeWidth="0.5" />
                    ))}
                  {/* Centre crosshair */}
                  <line x1={CANVAS_W / 2} y1={0} x2={CANVAS_W / 2} y2={CANVAS_H}
                    stroke="rgba(60,200,180,0.18)" strokeWidth="0.5" strokeDasharray="4 6" />
                  <line x1={0} y1={CANVAS_H / 2} x2={CANVAS_W} y2={CANVAS_H / 2}
                    stroke="rgba(60,200,180,0.18)" strokeWidth="0.5" strokeDasharray="4 6" />
                  {/* Corner coordinates */}
                  <text x="4" y="12" fill="rgba(60,100,180,0.4)" fontSize="8" fontFamily="monospace">0,0</text>
                  <text x={CANVAS_W - 32} y="12" fill="rgba(60,100,180,0.4)" fontSize="8" fontFamily="monospace">398,0</text>
                  <text x="4" y={CANVAS_H - 4} fill="rgba(60,100,180,0.4)" fontSize="8" fontFamily="monospace">0,380</text>
                </svg>
              )}

              {/* Feature guide overlays */}
              {showGuides && (
                <svg
                  width={CANVAS_W}
                  height={CANVAS_H}
                  style={{ position: "absolute", inset: 0, pointerEvents: "all" }}
                >
                  {GUIDE_ZONES.map(zone => (
                    <g key={zone.id}
                      style={{ cursor: "pointer" }}
                      onClick={() => setSelectedZone(z => z === zone.id ? null : zone.id)}
                    >
                      <rect
                        x={zone.x} y={zone.y}
                        width={zone.w} height={zone.h}
                        fill={selectedZone === zone.id ? zone.fill.replace("0.04", "0.12") : zone.fill}
                        stroke={zone.color}
                        strokeWidth={selectedZone === zone.id ? 1.5 : 0.8}
                        strokeDasharray={selectedZone === zone.id ? "none" : "3 3"}
                        rx={zone.id.startsWith("mouth") ? 4 : 2}
                      />
                      {/* Zone label */}
                      <text
                        x={zone.x + zone.w / 2}
                        y={zone.y - 3}
                        textAnchor="middle"
                        fill={zone.color}
                        fontSize="7"
                        fontFamily="monospace"
                      >
                        {zone.label}
                      </text>
                      {/* Corner dots */}
                      <circle cx={zone.x} cy={zone.y} r="1.5" fill={zone.color} />
                      <circle cx={zone.x + zone.w} cy={zone.y} r="1.5" fill={zone.color} />
                      <circle cx={zone.x} cy={zone.y + zone.h} r="1.5" fill={zone.color} />
                      <circle cx={zone.x + zone.w} cy={zone.y + zone.h} r="1.5" fill={zone.color} />
                    </g>
                  ))}
                </svg>
              )}
            </div>

            {/* Zone detail on click */}
            {selectedZone && (() => {
              const z = GUIDE_ZONES.find(g => g.id === selectedZone)!;
              return (
                <div className="mt-2 p-2 rounded text-[10px]" style={{
                  background: "rgba(20,30,60,0.6)",
                  border:     "1px solid rgba(40,60,120,0.3)",
                }}>
                  <div className="font-bold mb-0.5" style={{ color: z.color }}>{z.label}</div>
                  <div style={{ color: "rgba(100,140,200,0.6)" }}>
                    x: {z.x}–{z.x + z.w} · y: {z.y}–{z.y + z.h} · {z.w}×{z.h}px
                  </div>
                  <div style={{ color: "rgba(80,110,160,0.5)" }}>
                    centre: ({Math.round(z.x + z.w / 2)}, {Math.round(z.y + z.h / 2)})
                  </div>
                </div>
              );
            })()}
          </div>

          {/* ── Right: Candidate preview pane ── */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <div>
                <div className="text-sm font-bold" style={{ color: "rgba(100,160,255,0.8)" }}>
                  Candidate Layer Preview
                </div>
                <div className="text-[10px]" style={{ color: "rgba(60,90,150,0.55)" }}>
                  composites candidate sprites over base face
                </div>
              </div>
              <button
                onClick={() => setShowCandidatePreview(v => !v)}
                disabled={!hasAnyCandidates}
                className="px-2 py-0.5 rounded text-[9px]"
                style={{
                  background: showCandidatePreview && hasAnyCandidates
                    ? "rgba(255,140,40,0.1)" : "rgba(30,45,80,0.4)",
                  border:     `1px solid ${showCandidatePreview && hasAnyCandidates
                    ? "rgba(255,160,60,0.3)" : "rgba(40,60,100,0.3)"}`,
                  color: hasAnyCandidates
                    ? (showCandidatePreview ? "rgba(255,160,60,0.9)" : "rgba(100,150,255,0.6)")
                    : "rgba(50,65,100,0.4)",
                  cursor: hasAnyCandidates ? "pointer" : "not-allowed",
                  opacity: hasAnyCandidates ? 1 : 0.5,
                }}
              >
                {hasAnyCandidates
                  ? (showCandidatePreview ? "● Preview ON" : "Preview OFF")
                  : "No Candidates"}
              </button>
            </div>

            <div className="relative inline-block rounded-lg overflow-hidden"
              style={{ border: "1px solid rgba(40,60,120,0.4)" }}>

              {/* Layer 0: Base face — always shown */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={ATLAS_AVATAR_MANIFEST.baseFace.path}
                alt="Atlas base face"
                draggable={false}
                style={{ display: "block", width: CANVAS_W, height: CANVAS_H }}
              />

              {/* Candidate layers — only when preview is ON and files exist */}
              {showCandidatePreview && hasAnyCandidates && (
                <>
                  {/* Mouth */}
                  {ATLAS_AVATAR_CANDIDATE_MANIFEST.mouth.closed.candidateExists && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={ATLAS_AVATAR_CANDIDATE_MANIFEST.mouth.closed.path}
                      alt=""
                      draggable={false}
                      onError={onImgError}
                      style={{ position: "absolute", inset: 0, width: "100%", height: "100%",
                        objectFit: "contain", pointerEvents: "none" }}
                    />
                  )}
                  {/* Eyes */}
                  {ATLAS_AVATAR_CANDIDATE_MANIFEST.eyes.open.candidateExists && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={ATLAS_AVATAR_CANDIDATE_MANIFEST.eyes.open.path}
                      alt=""
                      draggable={false}
                      onError={onImgError}
                      style={{ position: "absolute", inset: 0, width: "100%", height: "100%",
                        objectFit: "contain", pointerEvents: "none" }}
                    />
                  )}
                  {/* Brows */}
                  {ATLAS_AVATAR_CANDIDATE_MANIFEST.brows.neutral.candidateExists && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={ATLAS_AVATAR_CANDIDATE_MANIFEST.brows.neutral.path}
                      alt=""
                      draggable={false}
                      onError={onImgError}
                      style={{ position: "absolute", inset: 0, width: "100%", height: "100%",
                        objectFit: "contain", pointerEvents: "none" }}
                    />
                  )}
                </>
              )}

              {/* No-candidate overlay */}
              {(!hasAnyCandidates || !showCandidatePreview) && (
                <div style={{
                  position:   "absolute",
                  inset:       0,
                  display:     "flex",
                  flexDirection: "column",
                  alignItems:  "center",
                  justifyContent: "center",
                  background: "rgba(4,8,20,0.70)",
                  gap:         8,
                }}>
                  {!hasAnyCandidates ? (
                    <>
                      <div style={{ color: "rgba(80,100,150,0.7)", fontSize: "12px", fontWeight: 600 }}>
                        No candidate assets loaded
                      </div>
                      <div style={{ color: "rgba(60,80,120,0.5)", fontSize: "10px", textAlign: "center",
                        maxWidth: 240, lineHeight: 1.5 }}>
                        Drop PNGs into{" "}
                        <span style={{ fontFamily: "monospace", color: "rgba(80,130,220,0.6)" }}>
                          /public/atlas/rigged-candidates/
                        </span>{" "}
                        and set{" "}
                        <span style={{ fontFamily: "monospace", color: "rgba(255,160,60,0.6)" }}>
                          candidateExists:true
                        </span>
                      </div>
                    </>
                  ) : (
                    <div style={{ color: "rgba(80,100,150,0.6)", fontSize: "11px" }}>
                      Toggle Preview ON to see candidate layers
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Candidate count badges */}
            <div className="mt-2 flex gap-2 flex-wrap">
              {[
                { label: "mouth", count: ATLAS_AVATAR_CANDIDATE_READINESS.candidateMouthCount, total: 3 },
                { label: "eyes",  count: ATLAS_AVATAR_CANDIDATE_READINESS.candidateEyeCount,   total: 2 },
                { label: "brows", count: ATLAS_AVATAR_CANDIDATE_READINESS.candidateBrowCount,  total: 2 },
              ].map(({ label, count, total }) => (
                <div key={label} className="px-2 py-0.5 rounded text-[9px]" style={{
                  background: count > 0 ? "rgba(255,140,40,0.08)" : "rgba(20,30,60,0.4)",
                  border:     `1px solid ${count > 0 ? "rgba(255,160,60,0.2)" : "rgba(40,60,100,0.2)"}`,
                  color:      count > 0 ? "rgba(255,160,60,0.7)" : "rgba(50,70,110,0.5)",
                }}>
                  {label}: {count}/{total}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── Transparency Warning ── */}
        <div className="mb-6 p-4 rounded-lg" style={{
          background: "rgba(255,140,40,0.04)",
          border:     "1px solid rgba(255,160,60,0.15)",
        }}>
          <div className="text-xs font-bold mb-2" style={{ color: "rgba(255,160,60,0.75)" }}>
            ⚠ Transparency Rules — Read Before Approving Any Asset
          </div>
          <div className="grid grid-cols-2 gap-x-8 gap-y-1 text-[11px]" style={{ color: "rgba(160,130,80,0.7)" }}>
            <div>– A checkerboard pattern <em>visible as pixels</em> is NOT transparency</div>
            <div>– Real transparency = outer region is alpha 0 (empty pixels, not grey/white)</div>
            <div>– AI image generators may bake the checkerboard as actual pixel data</div>
            <div>– Always verify in Photoshop / Affinity / GIMP before flagging approved</div>
            <div>– Test: Select All → outer region must not select any pixels</div>
            <div>– An asset that makes Atlas look worse than no sprite = automatic reject</div>
          </div>
        </div>

        {/* ── Asset checklist table ── */}
        <div className="mb-6">
          <div className="text-sm font-bold mb-3" style={{ color: "rgba(100,160,255,0.8)" }}>
            Minimum Asset Checklist — 7 files required for basic animation
          </div>
          <div className="rounded-lg overflow-hidden" style={{ border: "1px solid rgba(40,60,120,0.3)" }}>
            <table className="w-full text-[11px]">
              <thead>
                <tr style={{ background: "rgba(20,30,65,0.8)", color: "rgba(80,120,200,0.6)" }}>
                  <th className="px-3 py-2 text-left font-medium">File</th>
                  <th className="px-3 py-2 text-left font-medium">Folder</th>
                  <th className="px-3 py-2 text-left font-medium">Purpose</th>
                  <th className="px-3 py-2 text-center font-medium">Candidate</th>
                  <th className="px-3 py-2 text-center font-medium">Production</th>
                  <th className="px-3 py-2 text-left font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {MINIMUM_ASSETS.map((asset, i) => {
                  const candReady = asset.candEntry.candidateExists;
                  const prodReady = asset.prodEntry.exists;
                  const status    = prodReady ? "APPROVED" : candReady ? "CANDIDATE" : "MISSING";
                  const statusColor = prodReady
                    ? "rgba(60,220,140,0.8)"
                    : candReady
                    ? "rgba(255,160,60,0.8)"
                    : "rgba(200,80,80,0.5)";
                  return (
                    <tr key={asset.file} style={{
                      background: i % 2 === 0 ? "rgba(15,22,50,0.4)" : "rgba(10,16,38,0.4)",
                      borderTop:  "1px solid rgba(30,45,80,0.3)",
                    }}>
                      <td className="px-3 py-1.5" style={{ color: "rgba(120,180,255,0.7)", fontFamily: "monospace" }}>
                        {asset.file}
                      </td>
                      <td className="px-3 py-1.5" style={{ color: "rgba(70,100,160,0.6)", fontFamily: "monospace" }}>
                        {asset.folder}
                      </td>
                      <td className="px-3 py-1.5" style={{ color: "rgba(100,140,200,0.6)" }}>
                        {asset.purpose}
                      </td>
                      <td className="px-3 py-1.5 text-center">
                        <span style={{ color: candReady ? "rgba(255,160,60,0.8)" : "rgba(60,80,120,0.4)" }}>
                          {candReady ? "●" : "○"}
                        </span>
                      </td>
                      <td className="px-3 py-1.5 text-center">
                        <span style={{ color: prodReady ? "rgba(60,220,140,0.8)" : "rgba(60,80,120,0.4)" }}>
                          {prodReady ? "●" : "○"}
                        </span>
                      </td>
                      <td className="px-3 py-1.5">
                        <span className="px-1.5 py-0.5 rounded text-[9px]" style={{
                          background: prodReady ? "rgba(60,220,140,0.08)"
                            : candReady ? "rgba(255,160,60,0.08)"
                            : "rgba(200,80,80,0.06)",
                          border: `1px solid ${prodReady ? "rgba(60,220,140,0.2)"
                            : candReady ? "rgba(255,160,60,0.2)"
                            : "rgba(200,80,80,0.15)"}`,
                          color: statusColor,
                        }}>
                          {status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="mt-2 flex gap-4 text-[10px]" style={{ color: "rgba(60,90,140,0.5)" }}>
            <span><span style={{ color: "rgba(60,220,140,0.6)" }}>●</span> APPROVED — production exists:true set</span>
            <span><span style={{ color: "rgba(255,160,60,0.6)" }}>●</span> CANDIDATE — candidateExists:true set, pending approval</span>
            <span><span style={{ color: "rgba(200,80,80,0.5)" }}>○</span> MISSING — no file flagged yet</span>
          </div>
        </div>

        {/* ── Manual creation instructions ── */}
        <div className="grid grid-cols-2 gap-6 mb-6">
          <div className="p-4 rounded-lg" style={{
            background: "rgba(15,22,50,0.5)",
            border:     "1px solid rgba(40,60,120,0.3)",
          }}>
            <div className="text-xs font-bold mb-3" style={{ color: "rgba(100,160,255,0.8)" }}>
              How to Create Assets (Manual — Recommended)
            </div>
            <ol className="space-y-1.5 text-[11px]" style={{ color: "rgba(120,160,220,0.65)" }}>
              {[
                { n: 1, text: "Open atlas-face-reference.png in Photopea / Affinity / GIMP / Figma" },
                { n: 2, text: "Lock the reference layer — it is a coordinate guide, not exported" },
                { n: 3, text: "Add a new blank transparent layer above the reference" },
                { n: 4, text: "Draw ONLY the feature on the transparent layer (mouth, eyes, or brows)" },
                { n: 5, text: "Hide or delete the reference layer" },
                { n: 6, text: "Export the feature layer as PNG RGBA, 398×380 px" },
                { n: 7, text: "Verify: outer region is truly transparent (alpha=0, not a pixel grid)" },
                { n: 8, text: "Drop file into /public/atlas/rigged-candidates/mouth|eyes|brows/" },
                { n: 9, text: "Run: npm run validate:avatar-assets" },
                { n: 10, text: "Set candidateExists:true in ATLAS_AVATAR_CANDIDATE_MANIFEST" },
                { n: 11, text: "Reload this workbench → toggle Preview ON → inspect visually" },
                { n: 12, text: "Approve only if it looks natural and improves Atlas" },
              ].map(({ n, text }) => (
                <li key={n} className="flex gap-2.5">
                  <span style={{ color: "rgba(60,100,200,0.6)", flexShrink: 0, width: 14 }}>{n}.</span>
                  <span>{text}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="p-4 rounded-lg" style={{
            background: "rgba(15,22,50,0.5)",
            border:     "1px solid rgba(40,60,120,0.3)",
          }}>
            <div className="text-xs font-bold mb-3" style={{ color: "rgba(100,160,255,0.8)" }}>
              Feature Target Coordinates (398×380 canvas)
            </div>
            <table className="w-full text-[11px]">
              <thead>
                <tr style={{ color: "rgba(60,90,150,0.6)" }}>
                  <th className="text-left pb-1.5 font-medium">Feature</th>
                  <th className="text-left pb-1.5 font-medium">Centre X, Y</th>
                  <th className="text-left pb-1.5 font-medium">Width × Height</th>
                </tr>
              </thead>
              <tbody style={{ color: "rgba(120,160,220,0.65)" }}>
                {[
                  { feature: "Mouth",      cx: 199, cy: 265, w: 115, h: 50 },
                  { feature: "Left eye",   cx: 130, cy: 145, w:  48, h: 28 },
                  { feature: "Right eye",  cx: 268, cy: 145, w:  48, h: 28 },
                  { feature: "Left brow",  cx: 130, cy: 114, w:  52, h: 12 },
                  { feature: "Right brow", cx: 268, cy: 114, w:  52, h: 12 },
                ].map(({ feature, cx, cy, w, h }) => (
                  <tr key={feature} style={{ borderTop: "1px solid rgba(30,45,80,0.3)" }}>
                    <td className="py-1" style={{ color: "rgba(100,160,255,0.7)" }}>{feature}</td>
                    <td className="py-1 font-mono">{cx}, {cy}</td>
                    <td className="py-1 font-mono">{w}×{h}px</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="mt-4 text-[10px]" style={{ color: "rgba(60,90,140,0.5)" }}>
              All coordinates relative to top-left corner of 398×380 canvas.
              Click a guide zone on the base face to see exact bounds.
            </div>

            <div className="mt-4 pt-3" style={{ borderTop: "1px solid rgba(30,45,80,0.3)" }}>
              <div className="text-[10px] font-bold mb-1.5" style={{ color: "rgba(80,120,200,0.6)" }}>
                Promotion workflow
              </div>
              <div className="space-y-0.5 text-[10px]" style={{ color: "rgba(80,110,170,0.55)" }}>
                <div>1. Preview here → candidate looks correct</div>
                <div>2. Copy file to <span className="font-mono">/public/atlas/rigged/</span></div>
                <div>3. Set <span className="font-mono text-[9px]" style={{ color: "rgba(60,220,140,0.5)" }}>exists:true</span> in ATLAS_AVATAR_MANIFEST</div>
                <div>4. Run <span className="font-mono">npm run build</span></div>
                <div>5. Verify in DIAG → AVATAR STATUS</div>
              </div>
            </div>
          </div>
        </div>

        {/* ── Production / Candidate status summary ── */}
        <div className="p-3 rounded-lg text-[10px] mb-8" style={{
          background: "rgba(10,16,38,0.6)",
          border:     "1px solid rgba(30,45,80,0.3)",
        }}>
          <div className="flex gap-6 flex-wrap">
            <div>
              <span style={{ color: "rgba(60,90,140,0.5)" }}>production approved: </span>
              <span style={{ color: hasAnyProduction ? "rgba(60,220,140,0.7)" : "rgba(200,80,80,0.5)" }}>
                {7 - ATLAS_AVATAR_MINIMUM_READINESS.missingMinimumAssets.length}/7 minimum assets
              </span>
            </div>
            <div>
              <span style={{ color: "rgba(60,90,140,0.5)" }}>candidates loaded: </span>
              <span style={{ color: hasAnyCandidates ? "rgba(255,160,60,0.7)" : "rgba(80,100,150,0.45)" }}>
                {ATLAS_AVATAR_CANDIDATE_READINESS.totalCandidateCount}/7
              </span>
            </div>
            <div>
              <span style={{ color: "rgba(60,90,140,0.5)" }}>validate: </span>
              <span className="font-mono" style={{ color: "rgba(80,120,200,0.55)" }}>npm run validate:avatar-assets</span>
            </div>
            <div>
              <span style={{ color: "rgba(60,90,140,0.5)" }}>candidate folder: </span>
              <span className="font-mono" style={{ color: "rgba(80,120,200,0.55)" }}>/public/atlas/rigged-candidates/</span>
            </div>
          </div>
        </div>

        {/* ── Section divider ── */}
        <div className="flex items-center gap-4 mb-6">
          <div className="flex-1" style={{ height: 1, background: "rgba(40,60,120,0.3)" }} />
          <div className="text-[10px] px-3" style={{ color: "rgba(60,90,150,0.5)" }}>
            LAYER PAINTER
          </div>
          <div className="flex-1" style={{ height: 1, background: "rgba(40,60,120,0.3)" }} />
        </div>

        {/* ── Manual Layer Painter ── */}
        <RiggedAvatarLayerPainter baseFacePath={ATLAS_AVATAR_MANIFEST.baseFace.path} />

        {/* Bottom padding */}
        <div className="h-12" />

      </div>
    </div>
  );
}
