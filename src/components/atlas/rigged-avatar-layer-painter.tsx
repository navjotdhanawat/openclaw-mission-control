"use client";

// Rigged Avatar Layer Painter — Step 142
//
// In-browser transparent PNG drawing tool for creating Atlas rigged sprite layers.
//
// Safety boundaries:
//   ✗ Never sets exists:true or candidateExists:true
//   ✗ Never writes to the file system
//   ✗ No external API calls, no AI generation
//   ✓ Export-only — browser downloads the drawn canvas as a PNG
//   ✓ Base face shown as dimmed reference only — never included in export
//   ✓ Drawing canvas is always transparent-background

import { useRef, useState, useCallback, useEffect } from "react";

// ── Constants ──────────────────────────────────────────────────────────────────
const CANVAS_W = 398;
const CANVAS_H = 380;

// Asset definitions — maps to ATLAS_AVATAR_CANDIDATE_MANIFEST slots
const PAINTER_ASSETS = [
  {
    file:   "mouth_closed.png",
    folder: "mouth",
    label:  "Mouth — closed (rest)",
    zone:   { x: 141, y: 238, w: 116, h: 52 },
    color:  "#00DCF0",
  },
  {
    file:   "mouth_open_small.png",
    folder: "mouth",
    label:  "Mouth — open small (/ɛ/ /ɪ/)",
    zone:   { x: 141, y: 235, w: 116, h: 56 },
    color:  "#00DCF0",
  },
  {
    file:   "mouth_open_medium.png",
    folder: "mouth",
    label:  "Mouth — open medium (/ɑ/ /ɒ/)",
    zone:   { x: 138, y: 232, w: 122, h: 62 },
    color:  "#00DCF0",
  },
  {
    file:   "eyes_open.png",
    folder: "eyes",
    label:  "Eyes — open (idle)",
    zone:   { x: 104, y: 124, w: 190, h: 40 },
    color:  "#50A0FF",
  },
  {
    file:   "eyes_closed.png",
    folder: "eyes",
    label:  "Eyes — closed (blink frame)",
    zone:   { x: 104, y: 124, w: 190, h: 40 },
    color:  "#50A0FF",
  },
  {
    file:   "brow_neutral.png",
    folder: "brows",
    label:  "Brows — neutral (rest)",
    zone:   { x: 100, y: 103, w: 198, h: 22 },
    color:  "#C880FF",
  },
  {
    file:   "brow_thinking.png",
    folder: "brows",
    label:  "Brows — thinking (inner raised)",
    zone:   { x: 100, y: 100, w: 198, h: 26 },
    color:  "#C880FF",
  },
];

// Colour presets — Atlas holographic palette
const COLOR_PRESETS = [
  { name: "Cyan",      hex: "#00DCF0" },
  { name: "Blue",      hex: "#50A0FF" },
  { name: "Deep Cyan", hex: "#148CA0" },
  { name: "Ice White", hex: "#C8F0FF" },
  { name: "Navy",      hex: "#0A1E3C" },
  { name: "Lavender",  hex: "#A060FF" },
];

const MAX_UNDO = 20;
const PREVIEW_W = 199;
const PREVIEW_H = 190;

// ── Helpers ────────────────────────────────────────────────────────────────────

function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [0, 220, 240];
}

// ── PreviewMirror ─────────────────────────────────────────────────────────────
// Renders the drawing canvas into a smaller canvas via rAF.

function PreviewMirror({
  source,
  width,
  height,
}: {
  source: React.RefObject<HTMLCanvasElement | null>;
  width:  number;
  height: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let frameId: number;
    const tick = () => {
      const src  = source.current;
      const dest = ref.current;
      if (src && dest) {
        const ctx = dest.getContext("2d");
        if (ctx) {
          ctx.clearRect(0, 0, dest.width, dest.height);
          ctx.drawImage(src, 0, 0, dest.width, dest.height);
        }
      }
      frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [source]);

  return (
    <canvas
      ref={ref}
      width={width}
      height={height}
      style={{
        position:      "absolute",
        inset:         0,
        width:         "100%",
        height:        "100%",
        pointerEvents: "none",
      }}
    />
  );
}

// ── Main component ─────────────────────────────────────────────────────────────

interface RiggedAvatarLayerPainterProps {
  baseFacePath: string;
}

export function RiggedAvatarLayerPainter({ baseFacePath }: RiggedAvatarLayerPainterProps) {
  const canvasRef    = useRef<HTMLCanvasElement>(null);
  const isDrawingRef = useRef(false);
  const undoStack    = useRef<ImageData[]>([]);

  const [selectedIdx,   setSelectedIdx]   = useState<number | null>(null);
  const [brushSize,     setBrushSize]     = useState(14);
  const [brushOpacity,  setBrushOpacity]  = useState(0.75);
  const [brushColor,    setBrushColor]    = useState(COLOR_PRESETS[0]);
  const [isErasing,     setIsErasing]     = useState(false);
  const [showGuide,     setShowGuide]     = useState(true);
  const [undoCount,     setUndoCount]     = useState(0);
  const [exported,      setExported]      = useState(false);

  // ── Canvas coordinate scaling ────────────────────────────────────────────────

  const getPos = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect   = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width  / rect.width),
      y: (e.clientY - rect.top)  * (canvas.height / rect.height),
    };
  }, []);

  // ── Soft round brush ─────────────────────────────────────────────────────────

  const paintAt = useCallback((x: number, y: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.save();
    const r = brushSize;

    if (isErasing) {
      ctx.globalCompositeOperation = "destination-out";
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0,   `rgba(0,0,0,${brushOpacity})`);
      g.addColorStop(0.5, `rgba(0,0,0,${brushOpacity * 0.4})`);
      g.addColorStop(1,   "rgba(0,0,0,0)");
      ctx.fillStyle = g;
    } else {
      ctx.globalCompositeOperation = "source-over";
      const [rc, gc, bc] = hexToRgb(brushColor.hex);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0,   `rgba(${rc},${gc},${bc},${brushOpacity})`);
      g.addColorStop(0.45, `rgba(${rc},${gc},${bc},${brushOpacity * 0.55})`);
      g.addColorStop(1,   `rgba(${rc},${gc},${bc},0)`);
      ctx.fillStyle = g;
    }

    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }, [brushSize, brushOpacity, brushColor, isErasing]);

  // ── Undo stack ───────────────────────────────────────────────────────────────

  const saveUndo = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    undoStack.current.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
    if (undoStack.current.length > MAX_UNDO) undoStack.current.shift();
    setUndoCount(undoStack.current.length);
  }, []);

  const handleUndo = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || undoStack.current.length === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const prev = undoStack.current.pop();
    if (prev) ctx.putImageData(prev, 0, 0);
    setUndoCount(undoStack.current.length);
  }, []);

  // ── Mouse events ─────────────────────────────────────────────────────────────

  const onMouseDown = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    isDrawingRef.current = true;
    saveUndo();
    paintAt(getPos(e).x, getPos(e).y);
  }, [saveUndo, paintAt, getPos]);

  const onMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    e.preventDefault();
    const { x, y } = getPos(e);
    paintAt(x, y);
  }, [getPos, paintAt]);

  const onMouseUp   = useCallback(() => { isDrawingRef.current = false; }, []);
  const onMouseLeave = useCallback(() => { isDrawingRef.current = false; }, []);

  // ── Clear ────────────────────────────────────────────────────────────────────

  const handleClear = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    saveUndo();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }, [saveUndo]);

  // ── Export ───────────────────────────────────────────────────────────────────

  const handleExport = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const asset    = selectedIdx !== null ? PAINTER_ASSETS[selectedIdx] : null;
    const filename = asset ? asset.file : "atlas-layer.png";
    const dataUrl  = canvas.toDataURL("image/png");
    const link     = document.createElement("a");
    link.href      = dataUrl;
    link.download  = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setExported(true);
    setTimeout(() => setExported(false), 5000);
  }, [selectedIdx]);

  // ── Keyboard shortcuts ───────────────────────────────────────────────────────

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "z" && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleUndo]);

  // ── Render ────────────────────────────────────────────────────────────────────

  const selected = selectedIdx !== null ? PAINTER_ASSETS[selectedIdx] : null;

  return (
    <div className="p-5 rounded-xl" style={{
      background: "rgba(8,12,30,0.7)",
      border:     "1px solid rgba(40,70,140,0.35)",
    }}>

      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <div className="text-sm font-bold" style={{ color: "rgba(120,180,255,0.9)" }}>
            Manual Layer Painter
          </div>
          <div className="text-[10px]" style={{ color: "rgba(60,90,150,0.6)" }}>
            draw transparent PNG layers in the browser · export-only · no auto-approve
          </div>
        </div>
        <span className="px-2 py-0.5 rounded text-[9px]" style={{
          background: "rgba(60,220,140,0.07)",
          border:     "1px solid rgba(60,220,140,0.18)",
          color:      "rgba(60,220,140,0.6)",
        }}>
          EXPORT ONLY — NO FILE WRITE
        </span>
      </div>

      {/* Feature selector */}
      <div className="mb-5">
        <div className="text-[10px] font-bold mb-2" style={{ color: "rgba(80,120,200,0.6)" }}>
          Target Asset — select before drawing
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PAINTER_ASSETS.map((asset, i) => (
            <button
              key={asset.file}
              onClick={() => setSelectedIdx(v => v === i ? null : i)}
              className="px-2.5 py-1 rounded text-[10px]"
              style={{
                background: selectedIdx === i ? "rgba(60,100,220,0.15)" : "rgba(20,30,65,0.5)",
                border:     `1px solid ${selectedIdx === i ? "rgba(80,130,255,0.4)" : "rgba(40,60,120,0.3)"}`,
                color:      selectedIdx === i ? "rgba(140,180,255,0.9)" : "rgba(70,100,160,0.6)",
                cursor:     "pointer",
                fontFamily: "monospace",
              }}
            >
              {asset.file}
            </button>
          ))}
        </div>
        {selected ? (
          <div className="mt-2 text-[10px]" style={{ color: "rgba(100,140,200,0.6)" }}>
            <span style={{ color: "rgba(120,180,255,0.8)" }}>{selected.label}</span>
            {" · "}
            destination:{" "}
            <span className="font-mono" style={{ color: "rgba(255,160,60,0.7)" }}>
              /public/atlas/rigged-candidates/{selected.folder}/{selected.file}
            </span>
          </div>
        ) : (
          <div className="mt-2 text-[10px]" style={{ color: "rgba(60,80,120,0.45)" }}>
            No target selected — export will use filename "atlas-layer.png"
          </div>
        )}
      </div>

      {/* Main drawing area + controls */}
      <div className="flex gap-6" style={{ alignItems: "flex-start" }}>

        {/* Drawing canvas column */}
        <div style={{ flexShrink: 0 }}>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px]" style={{ color: "rgba(60,90,140,0.55)" }}>
              {CANVAS_W}×{CANVAS_H}px canvas — only this layer is exported
            </span>
            <label className="flex items-center gap-1.5 text-[9px] cursor-pointer"
              style={{ color: "rgba(60,90,140,0.55)" }}>
              <input
                type="checkbox"
                checked={showGuide}
                onChange={e => setShowGuide(e.target.checked)}
                style={{ accentColor: "#50A0FF" }}
              />
              guide zone
            </label>
          </div>

          {/* Stacked: base face img + drawing canvas + guide SVG */}
          <div
            className="relative rounded-lg overflow-hidden"
            style={{ width: CANVAS_W, height: CANVAS_H, border: "1px solid rgba(40,60,120,0.4)" }}
          >
            {/* Base face — dimmed reference, NEVER in export */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={baseFacePath}
              alt="base face reference — not exported"
              draggable={false}
              style={{
                position:      "absolute",
                inset:         0,
                width:         "100%",
                height:        "100%",
                objectFit:     "contain",
                pointerEvents: "none",
                opacity:       0.45,
              }}
            />

            {/* Drawing canvas — transparent background, only this is exported */}
            <canvas
              ref={canvasRef}
              width={CANVAS_W}
              height={CANVAS_H}
              onMouseDown={onMouseDown}
              onMouseMove={onMouseMove}
              onMouseUp={onMouseUp}
              onMouseLeave={onMouseLeave}
              style={{
                position:    "absolute",
                inset:       0,
                cursor:      isErasing ? "cell" : "crosshair",
                touchAction: "none",
              }}
            />

            {/* Guide zone overlay — display only, NOT drawn on export canvas */}
            {showGuide && selected && (
              <svg
                width={CANVAS_W}
                height={CANVAS_H}
                style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
              >
                <rect
                  x={selected.zone.x}     y={selected.zone.y}
                  width={selected.zone.w}  height={selected.zone.h}
                  fill="rgba(80,200,255,0.04)"
                  stroke={selected.color}
                  strokeWidth="0.8"
                  strokeDasharray="4 3"
                  rx="3"
                />
                <text
                  x={selected.zone.x + selected.zone.w / 2}
                  y={selected.zone.y - 4}
                  textAnchor="middle"
                  fill={selected.color}
                  fontSize="7"
                  fontFamily="monospace"
                  opacity="0.75"
                >
                  {selected.label}
                </text>
                {/* Vertical centre line through zone */}
                <line
                  x1={selected.zone.x + selected.zone.w / 2} y1={selected.zone.y}
                  x2={selected.zone.x + selected.zone.w / 2} y2={selected.zone.y + selected.zone.h}
                  stroke={selected.color} strokeWidth="0.4" opacity="0.3"
                />
              </svg>
            )}

            {/* "Reference not exported" watermark */}
            <div style={{
              position:      "absolute",
              bottom:        4,
              left:          6,
              fontSize:      "7px",
              fontFamily:    "monospace",
              color:         "rgba(60,100,180,0.35)",
              pointerEvents: "none",
              userSelect:    "none",
            }}>
              base face — reference only — not exported
            </div>
          </div>
        </div>

        {/* Controls + preview column */}
        <div className="flex flex-col gap-4 flex-1">

          {/* Brush controls */}
          <div className="p-3 rounded-lg" style={{
            background: "rgba(15,22,50,0.6)",
            border:     "1px solid rgba(30,50,100,0.3)",
          }}>
            <div className="text-[10px] font-bold mb-3" style={{ color: "rgba(80,120,200,0.6)" }}>
              Brush Controls
            </div>

            {/* Colour presets row */}
            <div className="mb-3">
              <div className="text-[9px] mb-1.5" style={{ color: "rgba(60,90,140,0.5)" }}>Colour</div>
              <div className="flex items-center gap-2 flex-wrap">
                {COLOR_PRESETS.map(preset => (
                  <button
                    key={preset.name}
                    title={preset.name}
                    onClick={() => { setBrushColor(preset); setIsErasing(false); }}
                    style={{
                      width:        22,
                      height:       22,
                      borderRadius: "50%",
                      background:   preset.hex,
                      border:       brushColor.hex === preset.hex && !isErasing
                        ? "2.5px solid rgba(255,255,255,0.8)"
                        : "2px solid rgba(40,60,100,0.4)",
                      cursor:       "pointer",
                      flexShrink:   0,
                    }}
                  />
                ))}
                <button
                  onClick={() => setIsErasing(v => !v)}
                  className="px-2.5 py-0.5 rounded text-[9px]"
                  style={{
                    background: isErasing ? "rgba(200,80,80,0.15)" : "rgba(30,45,80,0.5)",
                    border:     `1px solid ${isErasing ? "rgba(220,100,100,0.4)" : "rgba(40,60,100,0.3)"}`,
                    color:      isErasing ? "rgba(220,100,100,0.9)" : "rgba(80,110,170,0.55)",
                    cursor:     "pointer",
                  }}
                >
                  {isErasing ? "● Eraser" : "Eraser"}
                </button>
              </div>
            </div>

            {/* Size slider */}
            <div className="mb-3">
              <div className="flex justify-between text-[9px] mb-1" style={{ color: "rgba(60,90,140,0.55)" }}>
                <span>Size</span><span>{brushSize}px radius</span>
              </div>
              <input
                type="range" min={2} max={60} value={brushSize}
                onChange={e => setBrushSize(Number(e.target.value))}
                style={{ width: "100%", accentColor: "#50A0FF", height: 4 }}
              />
            </div>

            {/* Opacity slider */}
            <div className="mb-3">
              <div className="flex justify-between text-[9px] mb-1" style={{ color: "rgba(60,90,140,0.55)" }}>
                <span>Opacity</span><span>{Math.round(brushOpacity * 100)}%</span>
              </div>
              <input
                type="range" min={5} max={100} value={Math.round(brushOpacity * 100)}
                onChange={e => setBrushOpacity(Number(e.target.value) / 100)}
                style={{ width: "100%", accentColor: "#50A0FF", height: 4 }}
              />
            </div>

            {/* Action buttons */}
            <div className="flex gap-2">
              <button
                onClick={handleUndo}
                disabled={undoCount === 0}
                className="flex-1 py-1.5 rounded text-[9px]"
                style={{
                  background: undoCount > 0 ? "rgba(60,100,200,0.1)" : "rgba(20,28,55,0.4)",
                  border:     `1px solid ${undoCount > 0 ? "rgba(60,100,200,0.28)" : "rgba(30,45,80,0.2)"}`,
                  color:      undoCount > 0 ? "rgba(100,150,255,0.75)" : "rgba(40,60,100,0.35)",
                  cursor:     undoCount > 0 ? "pointer" : "not-allowed",
                }}
              >
                ↩ Undo ({undoCount}) ⌘Z
              </button>
              <button
                onClick={handleClear}
                className="flex-1 py-1.5 rounded text-[9px]"
                style={{
                  background: "rgba(200,80,80,0.07)",
                  border:     "1px solid rgba(200,80,80,0.22)",
                  color:      "rgba(200,100,100,0.65)",
                  cursor:     "pointer",
                }}
              >
                Clear Layer
              </button>
            </div>
          </div>

          {/* Live preview */}
          <div>
            <div className="text-[10px] font-bold mb-1.5" style={{ color: "rgba(80,120,200,0.6)" }}>
              Live Preview — base + painted layer
            </div>
            <div
              className="relative rounded-lg overflow-hidden"
              style={{
                width:  PREVIEW_W,
                height: PREVIEW_H,
                border: "1px solid rgba(40,60,120,0.35)",
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={baseFacePath}
                alt="preview base"
                draggable={false}
                style={{
                  position:      "absolute",
                  inset:         0,
                  width:         "100%",
                  height:        "100%",
                  objectFit:     "cover",
                  pointerEvents: "none",
                }}
              />
              <PreviewMirror source={canvasRef} width={PREVIEW_W} height={PREVIEW_H} />
            </div>
            <div className="mt-1 text-[9px]" style={{ color: "rgba(50,70,110,0.4)" }}>
              ↑ updates live as you draw
            </div>
          </div>

          {/* Export panel */}
          <div className="p-3 rounded-lg" style={{
            background: "rgba(15,22,50,0.6)",
            border:     "1px solid rgba(30,50,100,0.3)",
          }}>
            <div className="text-[10px] font-bold mb-2" style={{ color: "rgba(80,120,200,0.6)" }}>
              Export Layer PNG
            </div>

            {selected ? (
              <div className="mb-2.5 font-mono text-[9px] px-2 py-1.5 rounded" style={{
                background: "rgba(10,16,38,0.5)",
                border:     "1px solid rgba(40,60,100,0.25)",
                color:      "rgba(255,160,60,0.65)",
              }}>
                /public/atlas/rigged-candidates/{selected.folder}/{selected.file}
              </div>
            ) : (
              <div className="mb-2.5 text-[9px]" style={{ color: "rgba(70,90,140,0.45)" }}>
                Select a target asset above to set the export filename.
              </div>
            )}

            <button
              onClick={handleExport}
              className="w-full py-2 rounded text-[11px] font-bold mb-2.5"
              style={{
                background: exported
                  ? "rgba(60,220,140,0.12)"
                  : "rgba(60,100,220,0.12)",
                border: `1px solid ${exported
                  ? "rgba(60,220,140,0.3)"
                  : "rgba(60,100,220,0.3)"}`,
                color:  exported
                  ? "rgba(60,220,140,0.9)"
                  : "rgba(100,150,255,0.85)",
                cursor:     "pointer",
                transition: "all 0.3s ease",
              }}
            >
              {exported ? "✓ Downloaded" : "⬇ Export Selected Layer PNG"}
            </button>

            {/* Transparency warning */}
            <div className="mb-2 p-2 rounded text-[9px]" style={{
              background: "rgba(255,140,40,0.04)",
              border:     "1px solid rgba(255,160,60,0.12)",
              color:      "rgba(180,130,60,0.65)",
              lineHeight: 1.5,
            }}>
              ⚠ The exported PNG must be transparent outside your painted area. Open it in an
              image editor and confirm the outer region shows no pixels (true alpha = 0). If the
              background appears as a checkerboard grid of actual pixels, the export is invalid.
            </div>

            {/* Post-export instructions — shown after download */}
            {exported && (
              <div className="p-2 rounded text-[9px]" style={{
                background: "rgba(60,220,140,0.05)",
                border:     "1px solid rgba(60,220,140,0.15)",
              }}>
                <div className="font-bold mb-1.5" style={{ color: "rgba(60,220,140,0.8)" }}>
                  After export — next steps:
                </div>
                <div className="space-y-1" style={{ color: "rgba(100,160,200,0.7)" }}>
                  <div>1. Move downloaded PNG to the destination folder shown above</div>
                  <div>2. Run:{" "}
                    <span className="font-mono" style={{ color: "rgba(100,150,255,0.75)" }}>
                      npm run validate:avatar-assets
                    </span>
                  </div>
                  <div>3. Verify the PNG has real transparency in an image editor</div>
                  <div>4. Set{" "}
                    <span className="font-mono">candidateExists:true</span>{" "}
                    in ATLAS_AVATAR_CANDIDATE_MANIFEST
                  </div>
                  <div>5. Reload workbench → enable Preview ON → inspect alignment</div>
                  <div>6. Approve only if Atlas looks natural and better — not worse</div>
                </div>
              </div>
            )}
          </div>

        </div>
      </div>
    </div>
  );
}
