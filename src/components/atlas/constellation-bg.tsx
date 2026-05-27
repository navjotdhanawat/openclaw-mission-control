"use client";

// Visual-only. No external API calls. No real worker activation.
// Canvas 2D constellation background — depth-layered particles, neural connections,
// data packet animations, node arrival flash/ripple effects, and command burst response.
// Simulates information flow and signal receipt — no real data, no external communication.
// Pure browser canvas: zero additional dependencies, hardware-accelerated compositing.

import { useEffect, useRef, useCallback } from "react";

// ── Particle config ───────────────────────────────────────────────

const PARTICLE_COUNT   = 130;
const HUB_RATIO        = 0.08;    // 8% of particles are bright hub nodes
const CONNECT_DIST     = 155;     // max px distance for a connection line
const CONNECT_DIST_HUB = 220;     // hubs connect a bit further
const DRIFT_SPEED      = 0.16;    // base movement speed (px/frame)
const PARALLAX         = 0.009;   // mouse parallax factor × depth

// ── Data packet config ────────────────────────────────────────────

// Simulated data flow only — no real network traffic, no external calls.
const PACKET_MAX         = 28;    // raised from 22 to accommodate command bursts
const PACKET_SPAWN_RATE  = 48;    // base frames between spawn attempts (~0.8s at 60fps)
const PACKET_SPEED_MIN   = 0.009;
const PACKET_SPEED_MAX   = 0.020;
const PACKET_HOP_CHANCE  = 0.70;
const PACKET_TRAIL_DT    = 0.028;

// ── Node flash / ripple config ────────────────────────────────────

// Simulated signal-receipt flashes — visual-only, no real processing.
const FLASH_MAX              = 35;   // raised to accommodate burst flashes
const FLASH_DURATION_NORMAL  = 22;   // frames for a standard-node arrival ring
const FLASH_DURATION_HUB     = 38;   // frames for a hub-node arrival (longer, larger)

// ── Command burst config ──────────────────────────────────────────

// Triggered when user submits a command — simulates Atlas "processing" activation.
// No real API calls, no real agent activation — visual/UX simulation only.
const BURST_PACKET_COUNT   = 10;  // packets to queue per burst
const BURST_PACKET_CAP     = 14;  // max queued at once — prevents spam accumulation
const BURST_HUB_FLASHES    = 4;   // hub node flashes to trigger immediately on burst
const BURST_LINE_FRAMES    = 90;  // frames of brightened lines (~1.5s at 60fps)
const BURST_PACKET_SPACING = 5;   // frames between burst packet spawns

// ── Color palettes ────────────────────────────────────────────────

// Atlas node palette: blue / violet / cyan
const COLORS: [number, number, number][] = [
  [ 80, 145, 255],  // primary blue
  [110,  75, 245],  // violet
  [ 55, 200, 248],  // cyan
  [100, 175, 255],  // soft blue
  [145,  95, 255],  // purple-violet
];

// Packet palette: brighter / whiter — packets are more luminous than nodes
const PACKET_COLORS: [number, number, number][] = [
  [140, 220, 255],  // bright cyan-blue
  [180, 210, 255],  // near-white blue
  [100, 245, 255],  // bright cyan
  [200, 200, 255],  // blue-white
  [165, 125, 255],  // bright violet
];

// ── Types ─────────────────────────────────────────────────────────

interface Particle {
  x: number;
  y: number;
  z: number;      // depth 0.15–1.0 — controls size, opacity, speed, parallax
  vx: number;
  vy: number;
  hub: boolean;
  ci: number;     // index into COLORS
}

// Simulated data packet — travels along connection lines between particles.
interface Packet {
  ai:    number;   // source particle index
  bi:    number;   // target particle index
  t:     number;   // progress 0.0 → 1.0 along the segment
  speed: number;
  ci:    number;   // index into PACKET_COLORS
  alive: boolean;
}

// Node arrival flash — brief expanding ring when a packet reaches a node.
// Visual-only simulated signal receipt — no real data processing.
interface Flash {
  x:     number;   // node x at arrival (snapshot — node drifts <6px over flash lifetime)
  y:     number;   // node y at arrival
  hub:   boolean;  // hub nodes flash larger and brighter
  ci:    number;   // index into PACKET_COLORS (inherits arriving packet's colour)
  age:   number;   // frames since creation
  alive: boolean;
}

interface State {
  particles:        Particle[];
  packets:          Packet[];
  flashes:          Flash[];
  spawnCooldown:    number;
  burstQueue:       number;   // burst packets still to spawn
  burstCooldown:    number;   // frames until next burst packet spawn
  lineBoostFrames:  number;   // frames remaining of brightened connection lines
  w: number;
  h: number;
  mx: number;
  my: number;
  raf: number;
}

// ── Pure helpers ──────────────────────────────────────────────────

function spawnPacket(particles: Particle[]): Packet | null {
  const useHub = Math.random() < 0.6;
  let srcIdx = -1;

  if (useHub) {
    const hubs: number[] = [];
    for (let i = 0; i < particles.length; i++) {
      if (particles[i].hub) hubs.push(i);
    }
    if (hubs.length > 0) srcIdx = hubs[Math.floor(Math.random() * hubs.length)];
  }
  if (srcIdx === -1) srcIdx = Math.floor(Math.random() * particles.length);

  const src   = particles[srcIdx];
  const maxD  = src.hub ? CONNECT_DIST_HUB : CONNECT_DIST;
  const maxD2 = maxD * maxD;

  const neighbors: number[] = [];
  for (let i = 0; i < particles.length; i++) {
    if (i === srcIdx) continue;
    const dx = particles[i].x - src.x;
    const dy = particles[i].y - src.y;
    if (dx * dx + dy * dy < maxD2) neighbors.push(i);
  }
  if (neighbors.length === 0) return null;

  return {
    ai:    srcIdx,
    bi:    neighbors[Math.floor(Math.random() * neighbors.length)],
    t:     0,
    speed: PACKET_SPEED_MIN + Math.random() * (PACKET_SPEED_MAX - PACKET_SPEED_MIN),
    ci:    Math.floor(Math.random() * PACKET_COLORS.length),
    alive: true,
  };
}

// Burst packets always originate from hub nodes — looks intentional and "processing" rather than random.
function spawnBurstPacket(particles: Particle[]): Packet | null {
  const hubs: number[] = [];
  for (let i = 0; i < particles.length; i++) {
    if (particles[i].hub) hubs.push(i);
  }
  if (hubs.length === 0) return spawnPacket(particles);

  const srcIdx = hubs[Math.floor(Math.random() * hubs.length)];
  const src    = particles[srcIdx];
  const maxD2  = CONNECT_DIST_HUB * CONNECT_DIST_HUB;

  const neighbors: number[] = [];
  for (let i = 0; i < particles.length; i++) {
    if (i === srcIdx) continue;
    const dx = particles[i].x - src.x;
    const dy = particles[i].y - src.y;
    if (dx * dx + dy * dy < maxD2) neighbors.push(i);
  }
  if (neighbors.length === 0) return null;

  return {
    ai:    srcIdx,
    bi:    neighbors[Math.floor(Math.random() * neighbors.length)],
    t:     0,
    speed: PACKET_SPEED_MIN + Math.random() * (PACKET_SPEED_MAX - PACKET_SPEED_MIN),
    ci:    Math.floor(Math.random() * PACKET_COLORS.length),
    alive: true,
  };
}

function hopPacket(pkt: Packet, particles: Particle[]): boolean {
  if (Math.random() > PACKET_HOP_CHANCE) return false;

  const src   = particles[pkt.bi];
  const maxD  = src.hub ? CONNECT_DIST_HUB : CONNECT_DIST;
  const maxD2 = maxD * maxD;

  const forward: number[] = [];
  for (let i = 0; i < particles.length; i++) {
    if (i === pkt.bi || i === pkt.ai) continue;
    const dx = particles[i].x - src.x;
    const dy = particles[i].y - src.y;
    if (dx * dx + dy * dy < maxD2) forward.push(i);
  }
  if (forward.length === 0) return false;

  pkt.ai = pkt.bi;
  pkt.bi = forward[Math.floor(Math.random() * forward.length)];
  pkt.t  = 0;
  return true;
}

// ── Props ─────────────────────────────────────────────────────────

interface ConstellationBGProps {
  // Increment this value to trigger a command-burst visual response.
  // Visual simulation only — no real processing, no external calls.
  burstSignal?: number;
}

// ── Component ─────────────────────────────────────────────────────

export function ConstellationBackground({ burstSignal = 0 }: ConstellationBGProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const s = useRef<State>({
    particles:        [],
    packets:          [],
    flashes:          [],
    spawnCooldown:    0,
    burstQueue:       0,
    burstCooldown:    0,
    lineBoostFrames:  0,
    w: 0, h: 0,
    mx: 0, my: 0,
    raf: 0,
  });

  // ── Init ────────────────────────────────────────────────────

  const init = useCallback((w: number, h: number) => {
    s.current.w = w;
    s.current.h = h;
    s.current.packets         = [];
    s.current.flashes         = [];
    s.current.spawnCooldown   = 30;
    s.current.burstQueue      = 0;
    s.current.burstCooldown   = 0;
    s.current.lineBoostFrames = 0;

    const hubCount = Math.round(PARTICLE_COUNT * HUB_RATIO);
    s.current.particles = Array.from({ length: PARTICLE_COUNT }, (_, i) => {
      const z   = 0.15 + Math.random() * 0.85;
      const hub = i < hubCount;
      return {
        x:  Math.random() * w,
        y:  Math.random() * h,
        z,
        vx: (Math.random() - 0.5) * DRIFT_SPEED * (hub ? 0.6 : 1),
        vy: (Math.random() - 0.5) * DRIFT_SPEED * (hub ? 0.6 : 1),
        hub,
        ci: Math.floor(Math.random() * COLORS.length),
      };
    });
  }, []);

  // ── Command burst trigger ──────────────────────────────────────
  // Fires when burstSignal increments. Writes directly into s.current so the
  // running draw loop picks up the burst state without any React re-render.

  useEffect(() => {
    if (!burstSignal) return;

    const { particles, flashes } = s.current;

    // Queue burst packets — capped to prevent spam accumulation
    s.current.burstQueue      = Math.min(s.current.burstQueue + BURST_PACKET_COUNT, BURST_PACKET_CAP);
    s.current.burstCooldown   = 0;
    s.current.lineBoostFrames = BURST_LINE_FRAMES;

    // Immediately flash BURST_HUB_FLASHES hub nodes
    const hubIndices: number[] = [];
    for (let i = 0; i < particles.length; i++) {
      if (particles[i].hub) hubIndices.push(i);
    }
    for (let i = hubIndices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = hubIndices[i]; hubIndices[i] = hubIndices[j]; hubIndices[j] = tmp;
    }
    const flashCount = Math.min(BURST_HUB_FLASHES, hubIndices.length);
    for (let k = 0; k < flashCount; k++) {
      if (flashes.length < FLASH_MAX) {
        const p = particles[hubIndices[k]];
        flashes.push({
          x: p.x, y: p.y, hub: true,
          ci: Math.floor(Math.random() * PACKET_COLORS.length),
          age: 0, alive: true,
        });
      }
    }
  }, [burstSignal]);

  // ── Draw loop ─────────────────────────────────────────────────

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { particles, w, h, mx, my } = s.current;
    ctx.clearRect(0, 0, w, h);

    // ── 1. Move particles ──────────────────────────────────────

    for (const p of particles) {
      p.x += p.vx + mx * PARALLAX * p.z;
      p.y += p.vy + my * PARALLAX * p.z;
      if (p.x < -20)  p.x = w + 20;
      if (p.x > w+20) p.x = -20;
      if (p.y < -20)  p.y = h + 20;
      if (p.y > h+20) p.y = -20;
    }

    // ── 2. Packet lifecycle ────────────────────────────────────

    s.current.spawnCooldown--;

    for (const pkt of s.current.packets) {
      if (!pkt.alive) continue;
      pkt.t += pkt.speed;

      if (pkt.t >= 1.0) {
        // Emit arrival flash BEFORE hop so pkt.bi still points to destination.
        if (s.current.flashes.length < FLASH_MAX) {
          const target = particles[pkt.bi];
          s.current.flashes.push({
            x:     target.x,
            y:     target.y,
            hub:   target.hub,
            ci:    pkt.ci,
            age:   0,
            alive: true,
          });
        }

        if (!hopPacket(pkt, particles)) {
          pkt.alive = false;
        }
      }
    }

    if (s.current.packets.length > 0) {
      s.current.packets = s.current.packets.filter((p) => p.alive);
    }

    // Regular background packet spawn
    if (s.current.spawnCooldown <= 0 && s.current.packets.length < PACKET_MAX) {
      const newPkt = spawnPacket(particles);
      if (newPkt) s.current.packets.push(newPkt);
      s.current.spawnCooldown = PACKET_SPAWN_RATE + Math.floor(Math.random() * 24) - 12;
    }

    // ── 2b. Burst packet spawn ─────────────────────────────────
    // Spawns extra hub-biased packets after a command submit.
    // Visual simulation only — no real processing.

    if (s.current.burstQueue > 0) {
      s.current.burstCooldown--;
      if (s.current.burstCooldown <= 0 && s.current.packets.length < PACKET_MAX) {
        const newPkt = spawnBurstPacket(particles);
        if (newPkt) {
          s.current.packets.push(newPkt);
          s.current.burstQueue--;
          s.current.burstCooldown = BURST_PACKET_SPACING + Math.floor(Math.random() * 4);
        }
      }
    }

    // ── 2c. Flash lifecycle ────────────────────────────────────

    for (const fl of s.current.flashes) {
      fl.age++;
      const maxAge = fl.hub ? FLASH_DURATION_HUB : FLASH_DURATION_NORMAL;
      if (fl.age >= maxAge) fl.alive = false;
    }
    if (s.current.flashes.length > 0) {
      s.current.flashes = s.current.flashes.filter((f) => f.alive);
    }

    // ── 3. Connection lines ────────────────────────────────────
    // lineBoost fades from 1.8 → 1.0 over BURST_LINE_FRAMES after a command burst.

    if (s.current.lineBoostFrames > 0) s.current.lineBoostFrames--;
    const lineBoost = 1 + (s.current.lineBoostFrames / BURST_LINE_FRAMES) * 0.8;

    for (let i = 0; i < particles.length; i++) {
      const a    = particles[i];
      const maxD = a.hub ? CONNECT_DIST_HUB : CONNECT_DIST;
      const maxD2 = maxD * maxD;

      for (let j = i + 1; j < particles.length; j++) {
        const b  = particles[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d2 = dx * dx + dy * dy;
        if (d2 >= maxD2) continue;

        const t          = 1 - Math.sqrt(d2) / maxD;
        const z          = (a.z + b.z) * 0.5;
        const [r, g, bl] = COLORS[a.ci];
        const alpha      = (a.hub || b.hub ? 0.28 : 0.14) * t * t * z * lineBoost;
        if (alpha < 0.005) continue;

        ctx.strokeStyle = `rgba(${r},${g},${bl},${Math.min(alpha, 0.55)})`;
        ctx.lineWidth   = (a.hub || b.hub ? 0.9 : 0.55) * z;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }

    // ── 3.5 Node arrival flashes ───────────────────────────────
    // Expanding rings drawn above connection lines, below packets and nodes.
    // Simulated signal-receipt — visual-only, no real data processing.

    for (const fl of s.current.flashes) {
      const [r, g, bl]  = PACKET_COLORS[fl.ci];
      const maxAge      = fl.hub ? FLASH_DURATION_HUB : FLASH_DURATION_NORMAL;
      const progress    = fl.age / maxAge;            // 0 → 1
      const bell        = Math.sin(progress * Math.PI); // smooth 0→peak→0 envelope

      if (fl.hub) {
        // ── Hub arrival: core flash + inner ring + outer ring ──

        if (progress < 0.33) {
          const coreProgress = progress / 0.33;
          const coreAlpha    = (1 - coreProgress) * (1 - coreProgress) * 0.6;
          ctx.beginPath();
          ctx.arc(fl.x, fl.y, 10, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${r},${g},${bl},${coreAlpha})`;
          ctx.fill();

          ctx.beginPath();
          ctx.arc(fl.x, fl.y, 4, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(220,235,255,${coreAlpha * 0.8})`;
          ctx.fill();
        }

        const innerR = 4 + (30 - 4) * Math.pow(progress, 0.5);
        ctx.beginPath();
        ctx.arc(fl.x, fl.y, innerR, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${r},${g},${bl},${bell * 0.70})`;
        ctx.lineWidth   = 1.6;
        ctx.stroke();

        const outerR = 8 + (55 - 8) * Math.pow(progress, 0.45);
        ctx.beginPath();
        ctx.arc(fl.x, fl.y, outerR, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${r},${g},${bl},${bell * 0.28})`;
        ctx.lineWidth   = 0.9;
        ctx.stroke();

      } else {
        // ── Normal node arrival: single expanding ring ─────────

        if (progress < 0.25) {
          const flashAlpha = (1 - progress / 0.25) * 0.35;
          ctx.beginPath();
          ctx.arc(fl.x, fl.y, 5, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${r},${g},${bl},${flashAlpha})`;
          ctx.fill();
        }

        const ringR = 3 + (20 - 3) * Math.pow(progress, 0.58);
        ctx.beginPath();
        ctx.arc(fl.x, fl.y, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${r},${g},${bl},${bell * 0.48})`;
        ctx.lineWidth   = 1.0;
        ctx.stroke();
      }
    }

    // ── 4. Data packets ────────────────────────────────────────
    // Drawn above lines and flashes, below node dots.

    for (const pkt of s.current.packets) {
      if (!pkt.alive) continue;

      const a = particles[pkt.ai];
      const b = particles[pkt.bi];
      const x = a.x + (b.x - a.x) * pkt.t;
      const y = a.y + (b.y - a.y) * pkt.t;

      const fade =
        pkt.t < 0.12  ? pkt.t / 0.12 :
        pkt.t > 0.88  ? (1 - pkt.t) / 0.12 :
        1;

      const [r, g, bl] = PACKET_COLORS[pkt.ci];

      for (let trail = 1; trail <= 2; trail++) {
        const tt = Math.max(0, pkt.t - PACKET_TRAIL_DT * trail);
        const tx = a.x + (b.x - a.x) * tt;
        const ty = a.y + (b.y - a.y) * tt;
        ctx.beginPath();
        ctx.arc(tx, ty, trail === 1 ? 1.4 : 0.8, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${r},${g},${bl},${fade * (trail === 1 ? 0.38 : 0.14)})`;
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(x, y, 11, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${r},${g},${bl},${fade * 0.07})`;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${r},${g},${bl},${fade * 0.26})`;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${r},${g},${bl},${fade * 0.94})`;
      ctx.fill();
    }

    // ── 5. Particles / nodes ───────────────────────────────────
    // Drawn last — always on top of packets and flashes.

    for (const p of particles) {
      const [r, g, bl] = COLORS[p.ci];
      const coreR  = p.hub ? (0.9 + p.z * 2.2) : (0.45 + p.z * 1.35);
      const haloR  = coreR * (p.hub ? 6 : 4.5);
      const coreA  = p.hub ? Math.min(1, 0.55 + p.z * 0.5) : (0.25 + p.z * 0.55);
      const haloA  = coreA * (p.hub ? 0.12 : 0.07);

      ctx.beginPath();
      ctx.arc(p.x, p.y, haloR, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${r},${g},${bl},${haloA})`;
      ctx.fill();

      if (p.hub) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, coreR * 2.5, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${r},${g},${bl},${coreA * 0.22})`;
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(p.x, p.y, coreR, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${r},${g},${bl},${coreA})`;
      ctx.fill();
    }

    s.current.raf = requestAnimationFrame(draw);
  }, []);

  // ── Mount / resize / cleanup ────────────────────────────────────

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resize = (w: number, h: number) => {
      canvas.width  = Math.round(w);
      canvas.height = Math.round(h);
      init(Math.round(w), Math.round(h));
    };

    const ro = new ResizeObserver((entries) => {
      for (const e of entries) resize(e.contentRect.width, e.contentRect.height);
    });
    ro.observe(canvas);

    const rect = canvas.parentElement?.getBoundingClientRect();
    if (rect) resize(rect.width, rect.height);

    const onMouse = (e: MouseEvent) => {
      const r      = canvas.getBoundingClientRect();
      s.current.mx = e.clientX - r.left  - r.width  / 2;
      s.current.my = e.clientY - r.top   - r.height / 2;
    };
    window.addEventListener("mousemove", onMouse, { passive: true });

    const onVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(s.current.raf);
      } else {
        s.current.raf = requestAnimationFrame(draw);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    s.current.raf = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(s.current.raf);
      ro.disconnect();
      window.removeEventListener("mousemove", onMouse);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [init, draw]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position:      "absolute",
        inset:          0,
        width:         "100%",
        height:        "100%",
        pointerEvents: "none",
        zIndex:         1,
        opacity:        0.88,
      }}
    />
  );
}
