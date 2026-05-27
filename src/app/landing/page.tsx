"use client";

// Atlas Mission Control — Public Landing Page
// Route: /landing
// Static only — no DB, no API calls, no AI, no side effects.

import Link from "next/link";

// ── Inline style constants ──────────────────────────────────────────
const BG       = "#070a1a";
const CARD_BG  = "rgba(14,18,42,0.85)";
const CARD_BG2 = "rgba(10,14,34,0.9)";
const BORDER   = "rgba(60,80,140,0.35)";
const BORDER_B = "rgba(80,110,200,0.22)";
const TEXT     = "rgba(185,210,255,0.9)";
const DIM      = "rgba(100,130,180,0.6)";
const DIM2     = "rgba(70,90,140,0.45)";
const ACCENT   = "rgba(100,160,255,0.9)";
const GREEN    = "rgba(74,222,128,0.85)";
const RED      = "rgba(248,113,113,0.7)";
const AMBER    = "rgba(251,191,36,0.75)";
const CYAN     = "rgba(34,211,238,0.8)";

function HudBadge({ children, color = ACCENT }: { children: React.ReactNode; color?: string }) {
  return (
    <span
      className="inline-block font-mono text-[9px] font-bold tracking-widest uppercase px-2 py-0.5 rounded"
      style={{
        color,
        background: `${color.replace(/[\d.]+\)$/, "0.06)")}`,
        border:     `1px solid ${color.replace(/[\d.]+\)$/, "0.25)")}`,
      }}
    >
      {children}
    </span>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 mb-6">
      <div className="h-px flex-1" style={{ background: `linear-gradient(to right, ${BORDER}, transparent)` }} />
      <span className="font-mono text-[9px] tracking-[0.2em] uppercase" style={{ color: DIM }}>
        {children}
      </span>
      <div className="h-px flex-1" style={{ background: `linear-gradient(to left, ${BORDER}, transparent)` }} />
    </div>
  );
}

// ── Feature cards data ──────────────────────────────────────────────

const FEATURES = [
  {
    icon: "◈",
    title: "Mission Command",
    desc: "Speak or type any idea. Atlas decomposes it into a named mission with context, stage, and priority — instantly structured for execution planning.",
    color: ACCENT,
  },
  {
    icon: "◎",
    title: "AI Worker Registry",
    desc: "17 specialist workers pre-registered: Chief Strategy Officer, Developer, Marketing Agent, Legal, Finance, QA, DevOps, and more — each with a role, skills, and readiness score.",
    color: CYAN,
  },
  {
    icon: "◆",
    title: "Approval Workflow",
    desc: "Every worker assignment flows through human approval. APPROVE, REJECT, or APPROVE ALL. No worker proceeds without explicit human sign-off.",
    color: GREEN,
  },
  {
    icon: "▣",
    title: "Local Pipeline Dashboard",
    desc: "Approved missions are pushed to a local SQLite pipeline. The Pipeline Dashboard shows live mission status from your own DB — no cloud dependency.",
    color: ACCENT,
  },
  {
    icon: "⊘",
    title: "Locked Execution Gate",
    desc: "A dedicated Execution Gate shows all 17 workers are LOCKED with a detailed checklist. Gate cannot be bypassed. ExecutionEnabled: false is type-enforced in TypeScript.",
    color: RED,
  },
  {
    icon: "▷",
    title: "Dry-Run Worker Previews",
    desc: "Request a draft output from any worker for any mission. Streams word-by-word via SSE. Labelled DRAFT ONLY — no tools, no side effects, no execution. Human review required.",
    color: AMBER,
  },
  {
    icon: "⟫",
    title: "Multi-Worker Dry-Run Sequence",
    desc: "Preview all assigned workers for a mission in sequence. Watch each worker produce a draft plan — one at a time — as if your AI workforce were rehearsing the mission.",
    color: CYAN,
  },
  {
    icon: "⊞",
    title: "Review History",
    desc: "Mark dry-run outputs as Reviewed or Needs Revision. Save reviewed drafts to local SQLite. Browse your full draft audit trail by worker or mission.",
    color: GREEN,
  },
  {
    icon: "◉",
    title: "Worker Readiness Diagnostics",
    desc: "Each worker has a 15-check readiness diagnostic: profile completeness, assignment state, dry-run coverage, and permanently locked execution checks. Tier badges: STANDBY through MISSION-READY.",
    color: ACCENT,
  },
];

// ── How It Works steps ──────────────────────────────────────────────

const STEPS = [
  {
    n: "01",
    title: "Speak or Type",
    desc: "Tell Atlas what you want to build, launch, or investigate. Natural language. No forms.",
    color: ACCENT,
  },
  {
    n: "02",
    title: "Mission Created",
    desc: "Atlas extracts intent, names the mission, sets stage and priority, and adds it to your queue.",
    color: CYAN,
  },
  {
    n: "03",
    title: "Workers Assigned",
    desc: "Relevant specialist workers are suggested based on mission type. Each assignment awaits your approval.",
    color: AMBER,
  },
  {
    n: "04",
    title: "Human Approves",
    desc: "You approve or reject each assignment. Nothing proceeds without your explicit sign-off.",
    color: GREEN,
  },
  {
    n: "05",
    title: "Dry-Run Preview",
    desc: "Approved workers stream draft plans for your review. You see exactly what would happen — before anything ever executes.",
    color: ACCENT,
  },
];

// ── Safety items ────────────────────────────────────────────────────

const SAFETY_ITEMS = [
  { label: "executionEnabled: false",         desc: "Hard-coded false on all 17 workers — cannot be flipped from UI",                    color: RED   },
  { label: "executionAllowed: false",          desc: "TypeScript literal type — type system enforces the lock at compile time",           color: RED   },
  { label: "toolsAllowed: false",              desc: "No tools are activated during any dry-run preview or sequence",                     color: RED   },
  { label: "sideEffectsAllowed: false",        desc: "No emails, no deploys, no API calls, no external writes",                          color: RED   },
  { label: "workerRuntimeConnected: false",    desc: "Workers are not connected to any runtime — they produce draft text only",          color: RED   },
  { label: "Human review required",            desc: "Every dry-run output must be marked reviewed before it feeds back to the gate",    color: AMBER },
  { label: "Execution Gate permanently locked", desc: "Gate checklist requires conditions that are intentionally impossible to meet today", color: AMBER },
  { label: "DRY_RUN_PREAMBLE enforced",        desc: "Server injects dry-run constraints into every AI system prompt",                   color: GREEN },
  { label: "SQLite local-only",                desc: "All data stays on your machine — no cloud, no external persistence",               color: GREEN },
];

// ── Who it's for ────────────────────────────────────────────────────

const PERSONAS = [
  { icon: "⚡", title: "Founders",      desc: "Turn ideas into structured missions and preview your AI workforce before committing."          },
  { icon: "⚙", title: "Operators",     desc: "Manage mission pipelines, worker assignments, and approval workflows with full visibility."    },
  { icon: "✦", title: "Creators",      desc: "Feed a content or product idea and watch specialist workers draft plans for every aspect."     },
  { icon: "◈", title: "Agencies",      desc: "Build a client-facing AI work factory with human-in-the-loop controls and audit trails."      },
  { icon: "◎", title: "Entrepreneurs", desc: "Test your idea against 17 AI specialists before spending a single hour on execution."          },
  { icon: "▣", title: "Small Teams",   desc: "Operate with the capacity of a larger team by previewing AI worker output before delegating."  },
];

// ── Static Demo HUD mockup ──────────────────────────────────────────

function DemoMissionCard() {
  return (
    <div className="rounded p-2" style={{ background: "rgba(16,20,50,0.8)", border: `1px solid ${BORDER}` }}>
      <div className="flex items-center gap-2 mb-1">
        <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: AMBER }} />
        <span className="font-mono text-[8px] font-bold" style={{ color: AMBER }}>PLANNING</span>
        <span className="ml-auto font-mono text-[7px]" style={{ color: DIM2 }}>HIGH</span>
      </div>
      <div className="font-mono text-[9px] mb-1" style={{ color: TEXT }}>Build AI-powered booking platform</div>
      <div className="flex gap-1 flex-wrap">
        {["atlas", "developer", "product-manager", "qa-agent"].map(w => (
          <span key={w} className="font-mono text-[6px] px-1 rounded" style={{ background: "rgba(100,160,255,0.06)", border: "1px solid rgba(100,160,255,0.18)", color: DIM }}>
            {w}
          </span>
        ))}
      </div>
    </div>
  );
}

function DemoWorkerCard({ name, role, color, status }: { name: string; role: string; color: string; status: string }) {
  return (
    <div className="rounded p-1.5" style={{ background: CARD_BG2, border: `1px solid ${BORDER}` }}>
      <div className="flex items-center gap-1.5">
        <div className="w-5 h-5 rounded shrink-0 flex items-center justify-center text-[8px]"
          style={{ background: `${color}14`, border: `1px solid ${color}35`, color }}>
          ◈
        </div>
        <div className="min-w-0">
          <div className="font-mono text-[7px] font-bold truncate" style={{ color }}>{name}</div>
          <div className="font-mono text-[6px] truncate" style={{ color: DIM2 }}>{role}</div>
        </div>
        <span className="ml-auto font-mono text-[5px] px-1 rounded shrink-0" style={{ color: status === "STANDBY" ? DIM : GREEN, border: `1px solid ${status === "STANDBY" ? BORDER : "rgba(74,222,128,0.2)"}` }}>
          {status}
        </span>
      </div>
    </div>
  );
}

function DemoGateLocked() {
  return (
    <div className="rounded p-2" style={{ background: "rgba(248,113,113,0.04)", border: "1px solid rgba(248,113,113,0.18)" }}>
      <div className="flex items-center gap-1.5 mb-1.5">
        <span className="font-mono text-[8px] font-bold" style={{ color: RED }}>⊘ EXECUTION GATE — LOCKED</span>
      </div>
      {["Worker runtime connected", "Execution policy enabled", "Tool permissions configured"].map(item => (
        <div key={item} className="flex items-center gap-1.5 mb-0.5">
          <span className="font-mono text-[6px]" style={{ color: RED }}>✗</span>
          <span className="font-mono text-[7px]" style={{ color: DIM }}>{item}</span>
          <span className="ml-auto font-mono text-[5px] px-1 rounded" style={{ color: RED, border: "1px solid rgba(248,113,113,0.2)" }}>LOCKED</span>
        </div>
      ))}
      <div className="mt-1.5 font-mono text-[6px] text-center py-0.5 rounded" style={{ background: "rgba(248,113,113,0.07)", color: RED }}>
        executionEnabled: false — 17/17 workers
      </div>
    </div>
  );
}

function DemoDryRunCard() {
  return (
    <div className="rounded p-2" style={{ background: CARD_BG2, border: `1px solid ${BORDER}` }}>
      <div className="flex items-center gap-1.5 mb-1">
        <span className="font-mono text-[7px] font-bold" style={{ color: CYAN }}>Atlas Chief Officer</span>
        <span className="font-mono text-[6px] px-1 rounded" style={{ color: GREEN, border: "1px solid rgba(74,222,128,0.2)" }}>DONE</span>
      </div>
      <div className="font-mono text-[7px] leading-relaxed" style={{ color: "rgba(175,205,255,0.7)" }}>
        DRAFT PLAN: Orchestrate AI booking platform mission across 4 specialist workers. Research competitive landscape first...
      </div>
      <div className="mt-1.5 font-mono text-[5px] font-bold" style={{ color: RED }}>
        DRAFT ONLY — NOT EXECUTED — HUMAN REVIEW REQUIRED
      </div>
    </div>
  );
}

// ── Main landing page ───────────────────────────────────────────────

export default function LandingPage() {
  return (
    <div
      className="min-h-screen relative overflow-x-hidden"
      style={{ background: BG, color: TEXT, fontFamily: "'Space Grotesk', sans-serif" }}
    >
      {/* Tactical grid background */}
      <div className="fixed inset-0 pointer-events-none tactical-grid opacity-60" style={{ zIndex: 0 }} />

      {/* Ambient glow top */}
      <div
        className="fixed top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] pointer-events-none"
        style={{
          background: "radial-gradient(ellipse at 50% 0%, rgba(100,160,255,0.07) 0%, transparent 70%)",
          zIndex: 0,
        }}
      />

      <div className="relative z-10">

        {/* ── Navigation ─────────────────────────────────────────────── */}
        <nav
          className="sticky top-0 z-50 flex items-center justify-between px-6 py-3"
          style={{
            background: "rgba(7,10,26,0.92)",
            borderBottom: `1px solid ${BORDER}`,
            backdropFilter: "blur(12px)",
          }}
        >
          <div className="flex items-center gap-3">
            <div
              className="w-8 h-8 rounded flex items-center justify-center font-mono text-sm font-bold"
              style={{ background: "rgba(100,160,255,0.1)", border: `1px solid rgba(100,160,255,0.3)`, color: ACCENT }}
            >
              AT
            </div>
            <div>
              <span className="font-mono text-[10px] tracking-[0.15em] uppercase font-bold" style={{ color: ACCENT }}>
                // Atlas
              </span>
              <span className="font-mono text-[10px] tracking-widest uppercase ml-1" style={{ color: DIM }}>
                Mission Control
              </span>
            </div>
            <div className="hidden md:flex items-center gap-1.5 ml-4">
              <HudBadge color={GREEN}>Local</HudBadge>
              <HudBadge color={RED}>Exec Locked</HudBadge>
              <HudBadge color={AMBER}>17 Workers</HudBadge>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <a
              href="#safety"
              className="hidden md:block font-mono text-[10px] tracking-widest uppercase transition-colors hover:opacity-100 opacity-60"
              style={{ color: TEXT }}
            >
              Safety Architecture
            </a>
            <Link
              href="/"
              className="flex items-center gap-2 px-4 py-1.5 rounded font-mono text-[10px] tracking-widest uppercase font-bold transition-all hover:opacity-90"
              style={{
                background: "rgba(100,160,255,0.12)",
                border: `1px solid rgba(100,160,255,0.35)`,
                color: ACCENT,
              }}
            >
              Open Mission Control →
            </Link>
          </div>
        </nav>

        {/* ── Hero ───────────────────────────────────────────────────── */}
        <section className="relative px-6 pt-24 pb-20 text-center max-w-4xl mx-auto">
          <div className="flex justify-center gap-2 mb-8 flex-wrap">
            <HudBadge color={GREEN}>AI Work Factory</HudBadge>
            <HudBadge color={ACCENT}>Command Center</HudBadge>
            <HudBadge color={RED}>Execution Locked</HudBadge>
          </div>

          <h1
            className="font-mono font-bold mb-6 leading-tight tracking-[0.06em] uppercase"
            style={{
              fontSize: "clamp(2rem, 5vw, 3.5rem)",
              color: TEXT,
              textShadow: "0 0 60px rgba(100,160,255,0.18)",
            }}
          >
            Atlas Mission Control
          </h1>

          <p
            className="font-mono text-[13px] tracking-wide mb-4 max-w-2xl mx-auto leading-relaxed"
            style={{ color: ACCENT }}
          >
            Your AI Work Factory command center.
          </p>

          <p
            className="text-base mb-10 max-w-2xl mx-auto leading-relaxed"
            style={{ color: DIM, fontFamily: "'Space Grotesk', sans-serif" }}
          >
            Atlas turns ideas into structured missions, delegates to 17 specialist AI workers,
            previews draft outputs in real time, and keeps every execution gate locked behind
            explicit human approval. No worker acts without you.
          </p>

          <div className="flex items-center justify-center gap-4 flex-wrap">
            <Link
              href="/"
              className="flex items-center gap-2 px-8 py-3 rounded font-mono text-[11px] tracking-widest uppercase font-bold transition-all hover:opacity-90 active:scale-95"
              style={{
                background: "rgba(100,160,255,0.15)",
                border: `1px solid rgba(100,160,255,0.45)`,
                color: ACCENT,
                boxShadow: "0 0 30px rgba(100,160,255,0.08)",
              }}
            >
              Open Mission Control →
            </Link>
            <a
              href="#safety"
              className="flex items-center gap-2 px-8 py-3 rounded font-mono text-[11px] tracking-widest uppercase transition-all hover:opacity-90"
              style={{
                border: `1px solid ${BORDER}`,
                color: DIM,
              }}
            >
              View Safety Architecture
            </a>
          </div>

          {/* Hero stat bar */}
          <div
            className="mt-16 inline-flex items-center gap-6 px-8 py-4 rounded flex-wrap justify-center"
            style={{ background: CARD_BG, border: `1px solid ${BORDER}` }}
          >
            {[
              { val: "17",     label: "Specialist Workers",    color: ACCENT },
              { val: "0",      label: "Workers Executing",     color: RED    },
              { val: "∞",      label: "Missions Plannable",    color: GREEN  },
              { val: "100%",   label: "Human Controlled",      color: AMBER  },
              { val: "LOCAL",  label: "Data Storage",          color: CYAN   },
            ].map(({ val, label, color }) => (
              <div key={label} className="text-center">
                <div className="font-mono text-xl font-bold mb-0.5" style={{ color }}>{val}</div>
                <div className="font-mono text-[8px] tracking-widest uppercase" style={{ color: DIM }}>{label}</div>
              </div>
            ))}
          </div>
        </section>

        {/* ── How It Works ───────────────────────────────────────────── */}
        <section className="px-6 py-20 max-w-6xl mx-auto">
          <SectionLabel>How Atlas Works</SectionLabel>
          <h2
            className="text-2xl font-bold text-center mb-12 font-mono tracking-wide"
            style={{ color: TEXT }}
          >
            From idea to draft workforce — in seconds
          </h2>

          <div className="relative">
            {/* Connecting line */}
            <div
              className="hidden lg:block absolute top-10 left-[10%] right-[10%] h-px"
              style={{ background: `linear-gradient(to right, transparent, ${BORDER}, ${BORDER}, transparent)` }}
            />

            <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
              {STEPS.map((step) => (
                <div
                  key={step.n}
                  className="relative rounded p-5 text-center"
                  style={{ background: CARD_BG, border: `1px solid ${BORDER}` }}
                >
                  {/* Step number circle */}
                  <div
                    className="w-10 h-10 rounded-full flex items-center justify-center font-mono text-sm font-bold mx-auto mb-4 relative z-10"
                    style={{
                      background: `${step.color.replace(/[\d.]+\)$/, "0.1)")}`,
                      border: `1px solid ${step.color.replace(/[\d.]+\)$/, "0.4)")}`,
                      color: step.color,
                    }}
                  >
                    {step.n}
                  </div>
                  <h3 className="font-mono text-[10px] font-bold tracking-widest uppercase mb-2" style={{ color: step.color }}>
                    {step.title}
                  </h3>
                  <p className="text-xs leading-relaxed" style={{ color: DIM }}>
                    {step.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Features Grid ──────────────────────────────────────────── */}
        <section className="px-6 py-20 max-w-6xl mx-auto">
          <SectionLabel>Capabilities</SectionLabel>
          <h2
            className="text-2xl font-bold text-center mb-12 font-mono tracking-wide"
            style={{ color: TEXT }}
          >
            The full AI Work Factory stack
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {FEATURES.map((f) => (
              <div
                key={f.title}
                className="rounded p-6 transition-all"
                style={{
                  background: CARD_BG,
                  border:     `1px solid ${BORDER}`,
                }}
              >
                <div className="flex items-center gap-3 mb-3">
                  <span className="text-xl" style={{ color: f.color }}>{f.icon}</span>
                  <h3 className="font-mono text-[10px] font-bold tracking-widest uppercase" style={{ color: f.color }}>
                    {f.title}
                  </h3>
                </div>
                <p className="text-sm leading-relaxed" style={{ color: DIM }}>
                  {f.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* ── Demo Preview ───────────────────────────────────────────── */}
        <section className="px-6 py-20 max-w-6xl mx-auto">
          <SectionLabel>Live Interface Preview</SectionLabel>
          <h2
            className="text-2xl font-bold text-center mb-4 font-mono tracking-wide"
            style={{ color: TEXT }}
          >
            The Mission Control interface
          </h2>
          <p className="text-center text-sm mb-12" style={{ color: DIM }}>
            Static preview — no data fetched, no workers activated
          </p>

          <div
            className="rounded-lg overflow-hidden"
            style={{ border: `1px solid ${BORDER_B}`, background: "rgba(7,10,26,0.95)" }}
          >
            {/* Mock HUD chrome bar */}
            <div
              className="flex items-center justify-between px-4 py-2"
              style={{ background: "rgba(14,18,42,0.95)", borderBottom: `1px solid ${BORDER}` }}
            >
              <div className="flex items-center gap-2">
                <span className="font-mono text-[8px] font-bold tracking-[0.15em] uppercase" style={{ color: ACCENT }}>
                  // Atlas Mission Control
                </span>
                <div className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full" style={{ background: GREEN }} />
                  <span className="font-mono text-[7px]" style={{ color: GREEN }}>ATLAS ONLINE</span>
                </div>
              </div>
              <div className="flex gap-1.5">
                <HudBadge color={RED}>Gate Locked</HudBadge>
                <HudBadge color={AMBER}>17 Workers</HudBadge>
              </div>
            </div>

            {/* Three-column layout mock */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-0" style={{ minHeight: "360px" }}>

              {/* Left col: Mission Queue + Workers */}
              <div className="p-4 space-y-3" style={{ borderRight: `1px solid ${BORDER}` }}>
                <div className="font-mono text-[8px] font-bold tracking-widest uppercase mb-2" style={{ color: DIM }}>
                  Mission Queue
                </div>
                <DemoMissionCard />
                <div className="font-mono text-[8px] font-bold tracking-widest uppercase mt-4 mb-2" style={{ color: DIM }}>
                  Worker Registry
                </div>
                <div className="space-y-1.5">
                  <DemoWorkerCard name="Atlas Chief Officer"   role="Orchestration"     color={CYAN}  status="ONLINE"  />
                  <DemoWorkerCard name="Developer Agent"       role="Engineering"        color={ACCENT} status="STANDBY" />
                  <DemoWorkerCard name="Marketing Agent"       role="Growth / GTM"       color={AMBER} status="STANDBY" />
                  <DemoWorkerCard name="Chief Strategy Officer" role="Strategy & Vision"  color={GREEN} status="STANDBY" />
                </div>
              </div>

              {/* Center col: Gate + Dry-Run */}
              <div className="p-4 space-y-3 flex flex-col" style={{ borderRight: `1px solid ${BORDER}` }}>
                <div className="font-mono text-[8px] font-bold tracking-widest uppercase mb-2" style={{ color: DIM }}>
                  Execution Gate
                </div>
                <DemoGateLocked />
                <div className="font-mono text-[8px] font-bold tracking-widest uppercase mt-3 mb-2" style={{ color: DIM }}>
                  Worker Dry-Run Preview
                </div>
                <DemoDryRunCard />
              </div>

              {/* Right col: Multi-worker sequence */}
              <div className="p-4 space-y-3">
                <div className="font-mono text-[8px] font-bold tracking-widest uppercase mb-2" style={{ color: DIM }}>
                  Multi-Worker Sequence
                </div>
                <div className="space-y-2">
                  {[
                    { name: "Chief Strategy Officer", status: "DONE",      color: GREEN },
                    { name: "Developer Agent",         status: "STREAMING", color: ACCENT },
                    { name: "Marketing Agent",         status: "PENDING",   color: DIM   },
                    { name: "QA Agent",                status: "PENDING",   color: DIM   },
                  ].map(({ name, status, color }) => (
                    <div key={name} className="rounded p-2 flex items-center gap-2"
                      style={{ background: CARD_BG2, border: `1px solid ${BORDER}` }}>
                      <span className="font-mono text-[7px] flex-1" style={{ color: TEXT }}>{name}</span>
                      <span className="font-mono text-[5px] px-1 rounded shrink-0"
                        style={{ color, border: `1px solid ${color.replace(/[\d.]+\)$/, "0.25)")}` }}>
                        {status}
                      </span>
                      {status === "STREAMING" && (
                        <span className="font-mono text-[8px] animate-pulse" style={{ color }}>▌</span>
                      )}
                    </div>
                  ))}
                </div>
                <div className="font-mono text-[7px] mt-2" style={{ color: DIM2 }}>
                  2 of 4 draft previews generated
                </div>
                <div className="mt-auto font-mono text-[6px] font-bold text-center py-1 rounded"
                  style={{ background: "rgba(248,113,113,0.05)", color: RED, border: "1px solid rgba(248,113,113,0.15)" }}>
                  DRAFT ONLY — NO EXECUTION — ALL GATES LOCKED
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── Safety First ───────────────────────────────────────────── */}
        <section id="safety" className="px-6 py-20 max-w-6xl mx-auto">
          <SectionLabel>Safety Architecture</SectionLabel>
          <h2
            className="text-2xl font-bold text-center mb-4 font-mono tracking-wide"
            style={{ color: TEXT }}
          >
            Built safe by design — not by policy
          </h2>
          <p className="text-center text-sm mb-12 max-w-2xl mx-auto leading-relaxed" style={{ color: DIM }}>
            Atlas is designed from the ground up so that AI workers cannot act without human approval.
            Safety is enforced at the type system level — not just a setting that can be switched off.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 mb-10">
            {SAFETY_ITEMS.map((item) => (
              <div
                key={item.label}
                className="rounded p-4"
                style={{ background: CARD_BG, border: `1px solid ${BORDER}` }}
              >
                <div className="flex items-start gap-2 mb-2">
                  <span className="font-mono text-[9px] mt-0.5" style={{ color: item.color }}>
                    {item.color === GREEN ? "✓" : item.color === AMBER ? "⚠" : "✗"}
                  </span>
                  <span className="font-mono text-[9px] font-bold tracking-wide" style={{ color: item.color }}>
                    {item.label}
                  </span>
                </div>
                <p className="text-xs leading-relaxed ml-4" style={{ color: DIM }}>
                  {item.desc}
                </p>
              </div>
            ))}
          </div>

          {/* Safety summary bar */}
          <div
            className="rounded p-5 text-center"
            style={{ background: "rgba(248,113,113,0.04)", border: "1px solid rgba(248,113,113,0.18)" }}
          >
            <div className="font-mono text-[10px] font-bold tracking-widest uppercase mb-2" style={{ color: RED }}>
              Current Execution Status
            </div>
            <div className="font-mono text-lg font-bold mb-1" style={{ color: RED }}>
              17 / 17 Workers Locked
            </div>
            <div className="font-mono text-[9px]" style={{ color: DIM }}>
              No worker has ever executed a real-world action. Dry-run mode is the current frontier.
            </div>
          </div>
        </section>

        {/* ── Who It's For ───────────────────────────────────────────── */}
        <section className="px-6 py-20 max-w-6xl mx-auto">
          <SectionLabel>Built For</SectionLabel>
          <h2
            className="text-2xl font-bold text-center mb-4 font-mono tracking-wide"
            style={{ color: TEXT }}
          >
            Who runs Atlas
          </h2>
          <p className="text-center text-sm mb-12 max-w-xl mx-auto leading-relaxed" style={{ color: DIM }}>
            Atlas is being built for operators, founders, and builders who want
            a structured AI workforce — with full visibility and human control at every step.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-12">
            {PERSONAS.map((p) => (
              <div key={p.title} className="rounded p-5"
                style={{ background: CARD_BG, border: `1px solid ${BORDER}` }}>
                <div className="text-2xl mb-3" style={{ color: ACCENT }}>{p.icon}</div>
                <h3 className="font-mono text-[10px] font-bold tracking-widest uppercase mb-2" style={{ color: TEXT }}>
                  {p.title}
                </h3>
                <p className="text-sm leading-relaxed" style={{ color: DIM }}>{p.desc}</p>
              </div>
            ))}
          </div>

          {/* Honest positioning block */}
          <div
            className="rounded p-6"
            style={{ background: CARD_BG, border: `1px solid ${BORDER_B}` }}
          >
            <div className="flex items-center gap-2 mb-4">
              <HudBadge color={AMBER}>Honest Positioning</HudBadge>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <div className="font-mono text-[9px] font-bold tracking-widest uppercase mb-3" style={{ color: GREEN }}>
                  What Atlas does today
                </div>
                <ul className="space-y-2">
                  {[
                    "Mission creation from natural language",
                    "17 specialist worker assignments",
                    "Human-in-the-loop approval workflow",
                    "Local SQLite pipeline dashboard",
                    "Streaming dry-run worker previews",
                    "Multi-worker dry-run sequences",
                    "Review history + audit trail",
                    "Worker readiness diagnostics",
                  ].map(item => (
                    <li key={item} className="flex items-start gap-2 text-sm">
                      <span className="font-mono text-[9px] mt-1 shrink-0" style={{ color: GREEN }}>✓</span>
                      <span style={{ color: DIM }}>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="font-mono text-[9px] font-bold tracking-widest uppercase mb-3" style={{ color: AMBER }}>
                  What Atlas is building toward
                </div>
                <ul className="space-y-2">
                  {[
                    "Controlled real-world worker execution",
                    "Admin-gated execution policy unlock",
                    "Per-worker runtime authorization",
                    "Live mission progress tracking",
                    "External tool integrations (gated)",
                    "Team collaboration layer",
                    "Multi-session mission memory",
                    "Full AI Work Factory deployment",
                  ].map(item => (
                    <li key={item} className="flex items-start gap-2 text-sm">
                      <span className="font-mono text-[9px] mt-1 shrink-0" style={{ color: AMBER }}>→</span>
                      <span style={{ color: DIM }}>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* ── Footer CTA ─────────────────────────────────────────────── */}
        <section
          className="px-6 py-24 text-center"
          style={{ borderTop: `1px solid ${BORDER}` }}
        >
          <div
            className="max-w-2xl mx-auto"
          >
            <div className="flex justify-center gap-2 mb-8 flex-wrap">
              <HudBadge color={GREEN}>Running Locally</HudBadge>
              <HudBadge color={ACCENT}>localhost:3001</HudBadge>
            </div>
            <h2
              className="font-mono font-bold mb-4 tracking-[0.06em] uppercase"
              style={{ fontSize: "clamp(1.5rem, 3vw, 2.5rem)", color: TEXT }}
            >
              Ready to command your AI workforce?
            </h2>
            <p className="text-sm mb-10 leading-relaxed" style={{ color: DIM }}>
              Atlas Mission Control is running on your machine right now.
              Open the command center, create your first mission, and watch
              your AI workforce come to life — safely, with full human control.
            </p>
            <div className="flex items-center justify-center gap-4 flex-wrap">
              <Link
                href="/"
                className="flex items-center gap-2 px-10 py-4 rounded font-mono text-[11px] tracking-widest uppercase font-bold transition-all hover:opacity-90 active:scale-95"
                style={{
                  background: "rgba(100,160,255,0.15)",
                  border: `1px solid rgba(100,160,255,0.45)`,
                  color: ACCENT,
                  boxShadow: "0 0 40px rgba(100,160,255,0.1)",
                }}
              >
                Open Mission Control →
              </Link>
            </div>
          </div>
        </section>

        {/* ── Footer strip ───────────────────────────────────────────── */}
        <footer
          className="px-6 py-4 flex items-center justify-between flex-wrap gap-3"
          style={{ borderTop: `1px solid ${BORDER}` }}
        >
          <span className="font-mono text-[8px] tracking-widest uppercase" style={{ color: DIM2 }}>
            // Atlas Mission Control — AI Work Factory Command Center
          </span>
          <div className="flex items-center gap-3">
            <HudBadge color={RED}>executionEnabled: false</HudBadge>
            <HudBadge color={GREEN}>17 Workers on Standby</HudBadge>
            <span className="font-mono text-[7px]" style={{ color: DIM2 }}>v0.1 · Local Build</span>
          </div>
        </footer>

      </div>
    </div>
  );
}
