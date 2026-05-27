"use client";

// Rigged Avatar Compositor — Step 138: Candidate Preview Mode
//
// Two rendering paths:
//   Production (default): uses ATLAS_AVATAR_MANIFEST — only exists:true layers render
//   Candidate preview:    uses ATLAS_AVATAR_CANDIDATE_MANIFEST — only candidateExists:true layers render
//
// Candidate preview is NEVER the default. It must be explicitly enabled via DIAG.
// Setting candidateExists:true has ZERO effect on production exists flags.
// onError handlers suppress broken image icons when a file is missing despite a flag being set.

import { useEffect, useRef, useState } from "react";
import {
  ATLAS_AVATAR_MANIFEST,
  ATLAS_AVATAR_MINIMUM_READINESS,
  ATLAS_AVATAR_CANDIDATE_MANIFEST,
  ATLAS_AVATAR_CANDIDATE_READINESS,
  selectMouthShape,
  selectCandidateMouthShape,
} from "@/lib/atlas-rigged-avatar";

const FACE_MASK = "radial-gradient(ellipse 82% 82% at 50% 46%, black 48%, transparent 78%)";

// Blink timing — natural human cadence
const BLINK_INTERVAL_MIN_MS = 3800;
const BLINK_INTERVAL_MAX_MS = 6800;
const BLINK_CLOSED_MS       = 130;

interface RiggedAvatarCompositorProps {
  size:                   number;
  isSpeaking:             boolean;
  mouthOpen01?:           number;
  glowFilter:             string;
  isThinking?:            boolean;
  previewCandidateAssets?: boolean; // enables candidate preview mode — not the default
}

export function RiggedAvatarCompositor({
  size,
  isSpeaking,
  mouthOpen01 = 0,
  glowFilter,
  isThinking = false,
  previewCandidateAssets = false,
}: RiggedAvatarCompositorProps) {
  const prodReadiness  = ATLAS_AVATAR_MINIMUM_READINESS;
  const candReadiness  = ATLAS_AVATAR_CANDIDATE_READINESS;

  // ── Blink state ──────────────────────────────────────────────────────────────
  const [eyesClosed, setEyesClosed] = useState(false);
  const blinkTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const blinkReady = previewCandidateAssets
    ? candReadiness.readyForCandidateBlink
    : prodReadiness.readyForBlink;

  useEffect(() => {
    if (!blinkReady) return;

    const scheduleBlink = () => {
      const wait = BLINK_INTERVAL_MIN_MS +
        Math.random() * (BLINK_INTERVAL_MAX_MS - BLINK_INTERVAL_MIN_MS);
      blinkTimerRef.current = setTimeout(() => {
        setEyesClosed(true);
        blinkTimerRef.current = setTimeout(() => {
          setEyesClosed(false);
          scheduleBlink();
        }, BLINK_CLOSED_MS);
      }, wait);
    };

    scheduleBlink();
    return () => {
      if (blinkTimerRef.current) clearTimeout(blinkTimerRef.current);
    };
  }, [blinkReady]);

  // ── Shared image style ────────────────────────────────────────────────────────
  const sharedStyle: React.CSSProperties = {
    position:       "absolute",
    inset:          0,
    width:          "100%",
    height:         "100%",
    objectFit:      "contain",
    objectPosition: "center",
    display:        "block",
    userSelect:     "none",
    pointerEvents:  "none",
  };

  // onError: hide the img if file is missing — prevents broken-image icon
  const onImgError = (e: React.SyntheticEvent<HTMLImageElement>) => {
    (e.currentTarget as HTMLImageElement).style.display = "none";
  };

  void size;

  // ─────────────────────────────────────────────────────────────────────────────
  // CANDIDATE PREVIEW PATH
  // ─────────────────────────────────────────────────────────────────────────────
  if (previewCandidateAssets) {
    const c = ATLAS_AVATAR_CANDIDATE_MANIFEST;

    const cMouthId    = selectCandidateMouthShape({ isSpeaking, mouthOpen01 });
    const cMouthEntry = cMouthId ? c.mouth[cMouthId] : null;
    const showCMouth  = cMouthEntry?.candidateExists === true;

    const showCEyes  = candReadiness.readyForCandidateBlink;
    const cEyePath   = showCEyes
      ? (eyesClosed && c.eyes.closed.candidateExists)
          ? c.eyes.closed.path
          : c.eyes.open.path
      : null;

    const showCBrows = candReadiness.readyForCandidateBrow;
    const wantCThink = isThinking && c.brows.thinking.candidateExists;
    const cBrowPath  = showCBrows
      ? (wantCThink ? c.brows.thinking.path : c.brows.neutral.path)
      : null;

    return (
      <>
        {/* Layer 0: base face — always production */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={ATLAS_AVATAR_MANIFEST.baseFace.path}
          alt="Atlas"
          draggable={false}
          style={{
            ...sharedStyle,
            mixBlendMode:    "screen",
            maskImage:       FACE_MASK,
            WebkitMaskImage: FACE_MASK,
            filter:          glowFilter,
            transition:      "filter 0.55s ease",
          }}
        />

        {/* Layer 1: candidate mouth */}
        {showCMouth && cMouthEntry && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={cMouthEntry.id}
            src={cMouthEntry.path}
            alt=""
            draggable={false}
            onError={onImgError}
            style={{ ...sharedStyle, mixBlendMode: "normal" }}
          />
        )}

        {/* Layer 2: candidate eyes — blink-aware */}
        {showCEyes && cEyePath && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={cEyePath}
            alt=""
            draggable={false}
            onError={onImgError}
            style={{ ...sharedStyle, mixBlendMode: "normal" }}
          />
        )}

        {/* Layer 3: candidate brow */}
        {showCBrows && cBrowPath && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={cBrowPath}
            alt=""
            draggable={false}
            onError={onImgError}
            style={{ ...sharedStyle, mixBlendMode: "normal" }}
          />
        )}
      </>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // PRODUCTION PATH (default)
  // ─────────────────────────────────────────────────────────────────────────────
  const mouthId    = selectMouthShape({ isSpeaking, mouthOpen01 });
  const mouthEntry = mouthId ? ATLAS_AVATAR_MANIFEST.mouth[mouthId] : null;
  const showMouth  = mouthEntry?.exists === true;

  const showEyes   = prodReadiness.readyForBlink;
  const eyePath    = showEyes
    ? (eyesClosed && ATLAS_AVATAR_MANIFEST.eyes.closed.exists)
        ? ATLAS_AVATAR_MANIFEST.eyes.closed.path
        : ATLAS_AVATAR_MANIFEST.eyes.open.path
    : null;

  const showBrows  = prodReadiness.readyForThinkingExpression;
  const wantThink  = isThinking && ATLAS_AVATAR_MANIFEST.brows.thinking.exists;
  const browPath   = showBrows
    ? (wantThink
        ? ATLAS_AVATAR_MANIFEST.brows.thinking.path
        : ATLAS_AVATAR_MANIFEST.brows.neutral.path)
    : null;

  return (
    <>
      {/* Layer 0: base face — always rendered */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={ATLAS_AVATAR_MANIFEST.baseFace.path}
        alt="Atlas"
        draggable={false}
        style={{
          ...sharedStyle,
          mixBlendMode:    "screen",
          maskImage:       FACE_MASK,
          WebkitMaskImage: FACE_MASK,
          filter:          glowFilter,
          transition:      "filter 0.55s ease",
        }}
      />

      {/* Layer 1: production mouth sprite */}
      {showMouth && mouthEntry && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={mouthEntry.id}
          src={mouthEntry.path}
          alt=""
          draggable={false}
          style={{ ...sharedStyle, mixBlendMode: "normal" }}
        />
      )}

      {/* Layer 2: production eye sprite — blink-aware */}
      {showEyes && eyePath && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={eyePath}
          alt=""
          draggable={false}
          style={{ ...sharedStyle, mixBlendMode: "normal" }}
        />
      )}

      {/* Layer 3: production brow sprite — state-driven */}
      {showBrows && browPath && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={browPath}
          alt=""
          draggable={false}
          style={{ ...sharedStyle, mixBlendMode: "normal" }}
        />
      )}
    </>
  );
}
