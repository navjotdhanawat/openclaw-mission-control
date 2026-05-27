"use client";

// Atlas Face Presence — Step 137: Expression State Engine
//
// CURRENT STATUS: RIGGED_COMPOSITOR_READY
//
// Improvements over Step 133:
//   • Mouth oscillator — generates realistic mouthOpen01 during TTS speech
//   • isThinking prop — passed to compositor for state-driven brow selection
//   Both are no-ops visually until mouth/brow assets exist (exists:true).
//
// History of pixel deformation attempts:
//   Step 130: whole-face horizontal split → visible crack through face (rejected)
//   Step 131: localized inverse pixel mapping → nose wobbled, wrong regions (rejected)
//   Step 132: all deformation disabled — clean static face restored
//   Step 133: compositor shell wired — awaiting layered assets
//   Step 137: expression engine added — blink + oscillator + state brow
//
// VISUAL GUARDRAILS — DO NOT VIOLATE:
//   ✗ Never split the full face horizontally
//   ✗ Never create transparent gaps for mouth movement
//   ✗ Never draw fake lip overlays, capsules, or rectangles
//   ✗ Never attempt pixel deformation on a flattened PNG
//   ✗ Never shift the nose, forehead, or non-mouth regions
//   ✓ Static face is clean and premium — do not degrade it

import { useEffect, useRef, useState } from "react";
import { RiggedAvatarCompositor } from "@/components/atlas/rigged-avatar-compositor";

// ── Avatar Animation Mode ──────────────────────────────────────────────────────

export type AvatarAnimationMode =
  | "STATIC_FACE"              // static PNG — clean premium render, no movement
  | "RIGGED_ASSET_REQUIRED"    // compositor not yet wired, assets needed
  | "RIGGED_COMPOSITOR_READY"; // compositor shell active, assets drive animation

// Active mode — compositor shell is wired; assets activate each layer automatically
export const AVATAR_ANIMATION_MODE: AvatarAnimationMode = "RIGGED_COMPOSITOR_READY";

// ── Calibration flag ──────────────────────────────────────────────────────────
// Keep false. Debug glow calibration only — never ship true.
const SHOW_DEBUG_MOUTH_RIG = false;

// ── Types ──────────────────────────────────────────────────────────────────────

export type FaceState = "idle" | "listening" | "thinking" | "speaking" | "alert" | "approved" | "blocked";

interface AtlasFacePresenceProps {
  size?:               number;
  state?:              FaceState;
  processing?:         boolean;  // convenience alias — maps to "thinking"
  isSpeaking?:         boolean;  // true while TTS utterance is actively playing
  previewCandidates?:  boolean;  // enables candidate asset preview mode — not the default
}

// ── State config ───────────────────────────────────────────────────────────────

const STATE_COLOR: Record<FaceState, [number, number, number]> = {
  idle:      [ 80, 145, 255],
  listening: [ 34, 200, 180],
  thinking:  [100, 185, 255],
  speaking:  [120, 225, 255],
  alert:     [255, 160,  60],
  approved:  [ 60, 220, 140],
  blocked:   [200,  70,  70],
};

const STATE_GLOW: Record<FaceState, string> = {
  idle:      "drop-shadow(0 0 14px rgba(80,145,255,0.45))  drop-shadow(0 0 40px rgba(60,100,220,0.18))",
  listening: "drop-shadow(0 0 20px rgba(34,200,180,0.65))  drop-shadow(0 0 50px rgba(20,180,160,0.28)) brightness(1.06)",
  thinking:  "drop-shadow(0 0 22px rgba(100,185,255,0.65)) drop-shadow(0 0 55px rgba(60,120,240,0.28)) brightness(1.06)",
  speaking:  "drop-shadow(0 0 36px rgba(120,225,255,0.90)) drop-shadow(0 0 75px rgba(80,200,255,0.40)) brightness(1.18)",
  alert:     "drop-shadow(0 0 22px rgba(255,160,60,0.60))  drop-shadow(0 0 55px rgba(220,120,20,0.25)) brightness(1.04)",
  approved:  "drop-shadow(0 0 22px rgba(60,220,140,0.60))  drop-shadow(0 0 55px rgba(30,180,100,0.25)) brightness(1.04)",
  blocked:   "drop-shadow(0 0 18px rgba(200,70,70,0.55))   drop-shadow(0 0 45px rgba(160,40,40,0.22)) brightness(0.96)",
};

const STATE_RING_DUR: Record<FaceState, [string, string]> = {
  idle:      ["32s", "20s"],
  listening: ["14s",  "9s"],
  thinking:  ["18s", "11s"],
  speaking:  [ "8s",  "5s"],
  alert:     ["12s",  "8s"],
  approved:  ["22s", "14s"],
  blocked:   ["40s", "26s"],
};

const STATE_WAVE_AMP: Record<FaceState, number> = {
  idle:       3,
  listening: 10,
  thinking:  16,
  speaking:  36,
  alert:     20,
  approved:   9,
  blocked:    2,
};

const STATE_WAVE_SPEED: Record<FaceState, number> = {
  idle:      0.010,
  listening: 0.030,
  thinking:  0.032,
  speaking:  0.065,
  alert:     0.042,
  approved:  0.022,
  blocked:   0.006,
};

// ── Canvas waveform ────────────────────────────────────────────────────────────

interface WaveRef { phase: number; state: FaceState; }

const NUM_BARS     = 26;
const BAR_ENVELOPE = Array.from({ length: NUM_BARS }, (_, i) =>
  Math.sin(((i + 0.5) / NUM_BARS) * Math.PI),
);

function drawWaveform(ctx: CanvasRenderingContext2D, w: number, h: number, ref: WaveRef) {
  const { phase, state } = ref;
  const amp       = STATE_WAVE_AMP[state];
  const [r, g, b] = STATE_COLOR[state];
  const cy        = h / 2;

  ctx.clearRect(0, 0, w, h);

  const barW   = 3;
  const gap    = Math.max(1, Math.floor((w - NUM_BARS * barW) / (NUM_BARS - 1)));
  const totalW = NUM_BARS * barW + (NUM_BARS - 1) * gap;
  const startX = (w - totalW) / 2;

  for (let i = 0; i < NUM_BARS; i++) {
    const x        = startX + i * (barW + gap);
    const envelope = BAR_ENVELOPE[i];
    const wave     = Math.abs(Math.sin(phase + i * 0.42)) * amp * envelope;
    const barH     = Math.max(2, wave);
    const alpha    = 0.50 + envelope * 0.50;

    ctx.fillStyle = `rgba(${r},${g},${b},${alpha})`;

    const bx  = x;
    const by  = cy - barH / 2;
    const bh  = barH;
    const bw  = barW;
    const rad = Math.min(1.5, bh / 2);

    ctx.beginPath();
    ctx.moveTo(bx + rad, by);
    ctx.lineTo(bx + bw - rad, by);
    ctx.quadraticCurveTo(bx + bw, by, bx + bw, by + rad);
    ctx.lineTo(bx + bw, by + bh - rad);
    ctx.quadraticCurveTo(bx + bw, by + bh, bx + bw - rad, by + bh);
    ctx.lineTo(bx + rad, by + bh);
    ctx.quadraticCurveTo(bx, by + bh, bx, by + bh - rad);
    ctx.lineTo(bx, by + rad);
    ctx.quadraticCurveTo(bx, by, bx + rad, by);
    ctx.closePath();
    ctx.fill();
  }
}

// ── Component ──────────────────────────────────────────────────────────────────

export function AtlasFacePresence({
  size = 280,
  state: stateProp = "idle",
  processing = false,
  isSpeaking = false,
  previewCandidates = false,
}: AtlasFacePresenceProps) {
  const effectiveState: FaceState = processing ? "thinking" : stateProp;
  const mouthActive = effectiveState === "speaking" || isSpeaking;

  // ── Waveform canvas ──
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const waveRef   = useRef<WaveRef>({ phase: 0, state: effectiveState });
  const rafRef    = useRef(0);

  // Keep waveRef.state current without restarting the RAF loop
  useEffect(() => {
    waveRef.current.state = effectiveState;
  }, [effectiveState]);

  // Waveform animation loop — runs continuously
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const loop = () => {
      const ctx = canvas.getContext("2d");
      if (ctx) {
        waveRef.current.phase += STATE_WAVE_SPEED[waveRef.current.state];
        drawWaveform(ctx, canvas.width, canvas.height, waveRef.current);
      }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, []);

  // ── Mouth oscillator ─────────────────────────────────────────────────────────
  // Generates a natural speech amplitude (0–1) at ~3.5 Hz for the compositor.
  // No visual effect until mouth assets exist (all still exists:false).
  // Runs at 10fps (100ms interval) — sufficient for shape switching.
  const mouthPhaseRef                   = useRef(0);
  const [mouthOpen01, setMouthOpen01]   = useState(0);

  useEffect(() => {
    if (!mouthActive) {
      mouthPhaseRef.current = 0;
      setMouthOpen01(0);
      return;
    }
    const id = setInterval(() => {
      mouthPhaseRef.current += 0.22; // ~3.5 Hz at 100ms tick
      // Sine oscillation mapped to 0–1, biased toward open during speech
      const raw = (Math.sin(mouthPhaseRef.current) + 1) / 2;
      setMouthOpen01(raw * 0.90);
    }, 100);
    return () => clearInterval(id);
  }, [mouthActive]);

  const [r, g, b]           = STATE_COLOR[effectiveState];
  const col                  = (a: number) => `rgba(${r},${g},${b},${a})`;
  const [outerDur, innerDur] = STATE_RING_DUR[effectiveState];

  // Waveform canvas: voice signal visualiser — not mouth movement
  const waveLeft   = Math.round(size * 0.22);
  const waveTop    = Math.round(size * 0.68);
  const waveWidth  = Math.round(size * 0.56);
  const waveHeight = Math.round(size * 0.12);

  // Debug mouth rig geometry — only used when SHOW_DEBUG_MOUTH_RIG = true
  const MOUTH_CY_RATIO  = 0.635;
  const debugMouthLeft  = Math.round(size * 0.28);
  const debugMouthTop   = Math.round(size * MOUTH_CY_RATIO - size * 0.05);
  const debugMouthW     = Math.round(size * 0.44);
  const debugMouthH     = Math.round(size * 0.10);

  // Ring radii — slightly outside the baked-in halo (image halo ≈ 42% of size)
  const cx   = size / 2;
  const cy   = size / 2;
  const rOut = size * 0.48;
  const rIn  = size * 0.36;

  return (
    <div style={{ position: "relative", width: size, height: size, flexShrink: 0 }}>

      {/* ── Layer 0: Rigged Avatar Compositor ────────────────────────────────────
          Stacks base face + optional mouth/eye/brow sprite layers.
          Falls back to clean static base face when assets are absent (current).
          Activates each layer automatically once assets are dropped in
          /public/atlas/rigged/ — no code changes needed. ── */}
      <RiggedAvatarCompositor
        size={size}
        isSpeaking={mouthActive}
        mouthOpen01={mouthOpen01}
        isThinking={effectiveState === "thinking"}
        glowFilter={STATE_GLOW[effectiveState]}
        previewCandidateAssets={previewCandidates}
      />

      {/* ── Layer 1: SVG overlay — animated rings + state tint ── */}
      <svg
        viewBox={`0 0 ${size} ${size}`}
        style={{
          position:      "absolute",
          inset:         0,
          width:         "100%",
          height:        "100%",
          overflow:      "visible",
          pointerEvents: "none",
        }}
        aria-hidden="true"
      >
        {/* Outer ring (CCW) */}
        <g style={{
          transformOrigin: `${cx}px ${cy}px`,
          animation: `ring-spin-ccw ${outerDur} linear infinite`,
        }}>
          <circle cx={cx} cy={cy} r={rOut}
            fill="none" stroke={col(0.28)} strokeWidth="1" strokeDasharray="2 10" />

          {Array.from({ length: 12 }, (_, i) => {
            const angle = ((i * 30) - 90) * Math.PI / 180;
            const isMaj = i % 3 === 0;
            const r1    = isMaj ? rOut - 8 : rOut - 4;
            return (
              <line key={i}
                x1={cx + r1 * Math.cos(angle)}         y1={cy + r1 * Math.sin(angle)}
                x2={cx + (rOut + 4) * Math.cos(angle)} y2={cy + (rOut + 4) * Math.sin(angle)}
                stroke={col(isMaj ? 0.70 : 0.30)}
                strokeWidth={isMaj ? "1.5" : "0.7"}
              />
            );
          })}

          {[0, 120, 240].map((deg) => {
            const rad = (deg - 90) * Math.PI / 180;
            return (
              <circle key={deg}
                cx={cx + rOut * Math.cos(rad)} cy={cy + rOut * Math.sin(rad)}
                r="2.5" fill={col(0.88)}
              >
                <animate attributeName="fill-opacity" values="0.88;1;0.88"
                  dur="2.5s" begin={`${deg / 120 * 0.8}s`} repeatCount="indefinite" />
              </circle>
            );
          })}
        </g>

        {/* Inner ring (CW) */}
        <g style={{
          transformOrigin: `${cx}px ${cy}px`,
          animation: `ring-spin-cw ${innerDur} linear infinite`,
        }}>
          <circle cx={cx} cy={cy} r={rIn}
            fill="none" stroke={col(0.38)} strokeWidth="1.1" strokeDasharray="4 12" />

          {[0, 90, 180, 270].map((deg) => {
            const rad = (deg - 90) * Math.PI / 180;
            return (
              <circle key={deg}
                cx={cx + rIn * Math.cos(rad)} cy={cy + rIn * Math.sin(rad)}
                r="2.8" fill={col(0.88)}
              >
                <animate attributeName="r" values="2.8;4;2.8"
                  dur="2s" begin={`${deg / 90 * 0.5}s`} repeatCount="indefinite" />
              </circle>
            );
          })}
        </g>

        {/* Energy pulse rings */}
        {[0, 2].map((begin, i) => (
          <circle key={i} cx={cx} cy={cy} r={rIn}
            fill="none" stroke={col(0.35)} strokeWidth="0.8"
          >
            <animate attributeName="r"
              from={String(rIn)} to={String(rOut + 16)}
              dur="4s" begin={`${begin}s`} repeatCount="indefinite" />
            <animate attributeName="stroke-opacity"
              from="0.35" to="0"
              dur="4s" begin={`${begin}s`} repeatCount="indefinite" />
          </circle>
        ))}

        {/* State tint overlay */}
        {(effectiveState === "listening" || effectiveState === "alert" || effectiveState === "approved" || effectiveState === "blocked") && (
          <circle cx={cx} cy={cy} r={rIn * 0.85}
            fill={col(0.10)}
            style={{ transition: "fill 0.5s ease" }}
          />
        )}
      </svg>

      {/* ── Layer 2: waveform canvas — voice signal visualiser ────────────────────
          This is a voice activity display. It is NOT mouth movement and does NOT
          represent lip sync. It sits at 68% height over the face's baked audio area. */}
      <canvas
        ref={canvasRef}
        width={waveWidth}
        height={waveHeight}
        style={{
          position:      "absolute",
          left:          waveLeft,
          top:           waveTop,
          width:         waveWidth,
          height:        waveHeight,
          pointerEvents: "none",
          mixBlendMode:  "screen",
        }}
        aria-hidden="true"
      />

      {/* ── Layer 3: ambient lower-face glow — voice activity halo, not lips ── */}
      <div
        aria-hidden="true"
        style={{
          position:     "absolute",
          left:         waveLeft - 10,
          top:          waveTop + waveHeight - 4,
          width:        waveWidth + 20,
          height:       waveHeight + 8,
          borderRadius: "50%",
          background:   `radial-gradient(ellipse 80% 60% at 50% 50%, ${col(0.22)} 0%, transparent 80%)`,
          opacity:      effectiveState === "speaking" ? 1
                      : effectiveState === "listening" ? 0.35
                      : 0,
          transition:   "opacity 0.5s ease",
          animation:    effectiveState === "speaking" ? "mouth-glow-pulse 0.75s ease-in-out infinite alternate" : "none",
          pointerEvents:"none",
          mixBlendMode: "screen",
        }}
      />

      {/* ── Layer 4: listening indicator ring ── */}
      <div
        aria-hidden="true"
        style={{
          position:     "absolute",
          inset:        -6,
          borderRadius: "50%",
          border:       `1.5px solid ${col(effectiveState === "listening" ? 0.55 : effectiveState === "speaking" ? 0.30 : 0)}`,
          transition:   "border-color 0.5s ease",
          animation:    effectiveState === "listening" ? "listening-ring-pulse 2s ease-in-out infinite"
                      : effectiveState === "speaking"  ? "listening-ring-pulse 0.9s ease-in-out infinite"
                      : "none",
          pointerEvents:"none",
        }}
      />

      {/* ── Layer 5: debug mouth rig ──────────────────────────────────────────────
          Permanently hidden (SHOW_DEBUG_MOUTH_RIG = false).
          Retained for future calibration use once layered assets exist. ── */}
      {SHOW_DEBUG_MOUTH_RIG && (
        <div
          aria-hidden="true"
          style={{
            position:     "absolute",
            left:         debugMouthLeft,
            top:          debugMouthTop,
            width:        debugMouthW,
            height:       debugMouthH,
            borderRadius: "50%",
            background:   `radial-gradient(ellipse 90% 55% at 50% 55%, ${col(mouthActive ? 0.45 : 0.12)} 0%, transparent 72%)`,
            mixBlendMode: "screen",
            opacity:      mouthActive ? 1 : 0.6,
            transition:   "opacity 0.35s ease",
            animation:    mouthActive ? "mouth-glow-pulse 0.75s ease-in-out infinite alternate" : "none",
            pointerEvents:"none",
          }}
        />
      )}
    </div>
  );
}
