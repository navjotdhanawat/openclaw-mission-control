"use client";

export function AtlasOrb({ size = 280 }: { size?: number }) {
  const cx = 200;
  const cy = 200;

  return (
    <svg
      viewBox="0 0 400 400"
      width={size}
      height={size}
      className="orb-breathe select-none"
      style={{ overflow: "visible" }}
    >
      <defs>
        {/* Core sphere gradient */}
        <radialGradient id="coreGrad" cx="38%" cy="33%" r="65%">
          <stop offset="0%" stopColor="#b8d4ff" stopOpacity="0.95" />
          <stop offset="35%" stopColor="#6494ee" stopOpacity="0.85" />
          <stop offset="70%" stopColor="#3050b0" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#0d1230" stopOpacity="0.5" />
        </radialGradient>

        {/* Deep inner glow */}
        <radialGradient id="innerGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#7aa8ff" stopOpacity="0.6" />
          <stop offset="100%" stopColor="#3060c0" stopOpacity="0" />
        </radialGradient>

        {/* Outer corona */}
        <radialGradient id="coronaGrad" cx="50%" cy="50%" r="50%">
          <stop offset="60%" stopColor="#4878e8" stopOpacity="0" />
          <stop offset="100%" stopColor="#4878e8" stopOpacity="0.12" />
        </radialGradient>

        {/* Glow filter for core */}
        <filter id="coreGlow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="10" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>

        {/* Soft outer glow filter */}
        <filter id="outerGlow" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="18" result="blur" />
          <feColorMatrix in="blur" type="matrix"
            values="0.5 0 0 0 0.3  0 0.6 0 0 0.5  0 0 1 0 0.9  0 0 0 0.5 0" />
        </filter>

        {/* Specular highlight gradient */}
        <radialGradient id="specular" cx="35%" cy="28%" r="40%">
          <stop offset="0%" stopColor="white" stopOpacity="0.5" />
          <stop offset="100%" stopColor="white" stopOpacity="0" />
        </radialGradient>

        {/* Clip for scan line */}
        <clipPath id="orbClip">
          <circle cx={cx} cy={cy} r="68" />
        </clipPath>
      </defs>

      {/* ── Outermost ambient corona ── */}
      <circle cx={cx} cy={cy} r="175"
        fill="url(#coronaGrad)"
        className="ambient-pulse"
      />

      {/* ── Energy pulse rings (expand and fade) ── */}
      <circle cx={cx} cy={cy} r="105"
        fill="none"
        stroke="rgba(100,160,255,0.5)"
        strokeWidth="1"
        className="energy-ring-a"
        style={{ transformBox: "fill-box", transformOrigin: "center" }}
      >
        <animate attributeName="r" from="90" to="175" dur="3s" repeatCount="indefinite" />
        <animate attributeName="stroke-opacity" from="0.5" to="0" dur="3s" repeatCount="indefinite" />
      </circle>
      <circle cx={cx} cy={cy} r="105"
        fill="none"
        stroke="rgba(100,160,255,0.5)"
        strokeWidth="1"
        className="energy-ring-b"
      >
        <animate attributeName="r" from="90" to="175" dur="3s" begin="1.5s" repeatCount="indefinite" />
        <animate attributeName="stroke-opacity" from="0.5" to="0" dur="3s" begin="1.5s" repeatCount="indefinite" />
      </circle>

      {/* ── Ring 3: outer orbit, near-vertical, slow CCW ── */}
      <g style={{ transformOrigin: `${cx}px ${cy}px`, animation: "ring-spin-ccw 28s linear infinite" }}>
        <ellipse cx={cx} cy={cy} rx="155" ry="148"
          fill="none"
          stroke="rgba(80,120,220,0.14)"
          strokeWidth="1"
          strokeDasharray="3 10"
        />
        {/* Nodes */}
        <circle cx={cx} cy={cy - 148} r="2.5" fill="rgba(120,180,255,0.4)" />
        <circle cx={cx} cy={cy + 148} r="2.5" fill="rgba(120,180,255,0.4)" />
      </g>

      {/* ── Ring 2: mid orbit, tilted (ellipse), medium CW ── */}
      <g style={{ transformOrigin: `${cx}px ${cy}px`, animation: "ring-spin-cw 18s linear infinite" }}>
        <ellipse cx={cx} cy={cy} rx="138" ry="52"
          fill="none"
          stroke="rgba(100,155,255,0.45)"
          strokeWidth="1"
        />
        {/* 4 bright nodes equally spaced */}
        <circle cx={cx + 138} cy={cy} r="3.5" fill="rgba(140,200,255,0.9)">
          <animate attributeName="r" values="3.5;5;3.5" dur="2s" repeatCount="indefinite" />
          <animate attributeName="fill-opacity" values="0.9;1;0.9" dur="2s" repeatCount="indefinite" />
        </circle>
        <circle cx={cx - 138} cy={cy} r="3.5" fill="rgba(140,200,255,0.9)">
          <animate attributeName="r" values="3.5;5;3.5" dur="2s" begin="0.5s" repeatCount="indefinite" />
        </circle>
        <circle cx={cx} cy={cy - 52} r="2" fill="rgba(140,200,255,0.5)" />
        <circle cx={cx} cy={cy + 52} r="2" fill="rgba(140,200,255,0.5)" />
      </g>

      {/* ── Ring 1: inner orbit, near-horizontal, fast CW ── */}
      <g style={{ transformOrigin: `${cx}px ${cy}px`, animation: "ring-spin-cw 11s linear infinite" }}>
        <ellipse cx={cx} cy={cy} rx="108" ry="18"
          fill="none"
          stroke="rgba(120,175,255,0.55)"
          strokeWidth="1.5"
        />
        {/* Single bright node */}
        <circle cx={cx + 108} cy={cy} r="4" fill="rgba(180,220,255,1)">
          <animate attributeName="filter" values="none;url(#coreGlow);none" dur="1.5s" repeatCount="indefinite" />
        </circle>
      </g>

      {/* ── Core outer glow sphere ── */}
      <circle cx={cx} cy={cy} r="78"
        fill="url(#innerGlow)"
        filter="url(#outerGlow)"
      />

      {/* ── Core sphere ── */}
      <circle cx={cx} cy={cy} r="68"
        fill="url(#coreGrad)"
        filter="url(#coreGlow)"
      />

      {/* ── Scan line across core ── */}
      <g clipPath="url(#orbClip)" className="scan-sweep">
        <rect
          x={cx - 68} y={cy - 1.5}
          width="136" height="3"
          fill="rgba(180,220,255,0.5)"
          rx="1"
          style={{ filter: "blur(1px)" }}
        />
      </g>

      {/* ── Specular highlight ── */}
      <ellipse cx={cx - 20} cy={cy - 22} rx="26" ry="18"
        fill="url(#specular)"
        transform={`rotate(-25 ${cx - 20} ${cy - 22})`}
      />

      {/* ── Neural arcs (connecting nodes) ── */}
      <path
        d={`M ${cx + 138} ${cy} Q ${cx + 40} ${cy - 120} ${cx} ${cy - 148}`}
        fill="none"
        stroke="rgba(100,180,255,0.2)"
        strokeWidth="0.8"
        strokeDasharray="4 6"
      >
        <animate attributeName="stroke-opacity" values="0.2;0.5;0.2" dur="4s" repeatCount="indefinite" />
      </path>
      <path
        d={`M ${cx - 138} ${cy} Q ${cx - 40} ${cy + 100} ${cx} ${cy + 148}`}
        fill="none"
        stroke="rgba(100,180,255,0.2)"
        strokeWidth="0.8"
        strokeDasharray="4 6"
      >
        <animate attributeName="stroke-opacity" values="0.2;0.4;0.2" dur="3.5s" begin="1s" repeatCount="indefinite" />
      </path>

      {/* ── Atlas "AT" mark in core ── */}
      <text
        x={cx} y={cy + 5}
        textAnchor="middle"
        dominantBaseline="middle"
        fontFamily="'JetBrains Mono', monospace"
        fontSize="22"
        fontWeight="700"
        fill="rgba(200, 225, 255, 0.92)"
        letterSpacing="3"
        style={{ textShadow: "0 0 12px rgba(120,180,255,0.8)" }}
      >
        AT
      </text>

      {/* ── Small tick marks around equator ── */}
      {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => {
        const rad = (angle * Math.PI) / 180;
        const r1 = 170;
        const r2 = 176;
        const x1 = cx + r1 * Math.cos(rad);
        const y1 = cy + r1 * Math.sin(rad);
        const x2 = cx + r2 * Math.cos(rad);
        const y2 = cy + r2 * Math.sin(rad);
        return (
          <line key={angle} x1={x1} y1={y1} x2={x2} y2={y2}
            stroke="rgba(100,160,255,0.3)"
            strokeWidth={angle % 90 === 0 ? "1.5" : "0.8"}
          />
        );
      })}
    </svg>
  );
}
