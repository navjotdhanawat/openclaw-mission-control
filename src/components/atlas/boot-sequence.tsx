"use client";

import { useState, useEffect } from "react";

const BOOT_LINES = [
  { delay: 400,  text: "> Neural substrate initialized." },
  { delay: 750,  text: "> Atlas Chief Officer online." },
  { delay: 1050, text: "> Mission pipeline synchronized." },
  { delay: 1320, text: "> Approval gates calibrated." },
  { delay: 1580, text: "> Worker registry active — 8 agents registered." },
  { delay: 1850, text: "> Operational telemetry streaming." },
  { delay: 2100, text: "> All systems nominal. Atlas is operational." },
];

export function BootSequence({ onComplete }: { onComplete: () => void }) {
  const [visible, setVisible] = useState<number[]>([]);
  const [exiting, setExiting] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    if (typeof sessionStorage !== "undefined" && sessionStorage.getItem("atlas-booted")) {
      onComplete();
      return;
    }

    const timers: ReturnType<typeof setTimeout>[] = [];

    BOOT_LINES.forEach((line, i) => {
      timers.push(setTimeout(() => {
        setVisible((prev) => [...prev, i]);
      }, line.delay));
    });

    timers.push(setTimeout(() => {
      setExiting(true);
    }, 3000));

    timers.push(setTimeout(() => {
      if (typeof sessionStorage !== "undefined") {
        sessionStorage.setItem("atlas-booted", "1");
      }
      onComplete();
    }, 3800));

    return () => timers.forEach(clearTimeout);
  }, [onComplete]);

  if (!mounted) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center transition-opacity duration-700 ${
        exiting ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
      style={{ background: "oklch(0.10 0.02 250)" }}
    >
      {/* Tactical grid background */}
      <div className="absolute inset-0 tactical-grid opacity-40 pointer-events-none" />

      {/* Ambient glow spot */}
      <div
        className="absolute w-[600px] h-[600px] rounded-full pointer-events-none"
        style={{
          background: "radial-gradient(circle, rgba(80,120,240,0.12) 0%, transparent 70%)",
          left: "50%",
          top: "50%",
          transform: "translate(-50%, -50%)",
        }}
      />

      {/* ATLAS title */}
      <div className="relative z-10 text-center mb-16">
        <div
          className="atlas-title-in font-mono font-bold text-6xl"
          style={{
            color: "rgba(140,185,255,0.95)",
            textShadow: "0 0 30px rgba(100,150,255,0.6), 0 0 60px rgba(80,120,240,0.3)",
            letterSpacing: "0.18em",
          }}
        >
          ATLAS
        </div>
        <div
          className="mt-3 text-xs tracking-[0.55em] uppercase"
          style={{ color: "rgba(120,155,210,0.7)", animationDelay: "0.8s" }}
        >
          Mission Control
        </div>
        <div className="mt-4 h-px w-64 mx-auto" style={{ background: "linear-gradient(90deg, transparent, rgba(100,150,255,0.4), transparent)" }} />
      </div>

      {/* Boot log */}
      <div className="relative z-10 w-[420px] font-mono text-sm space-y-2">
        {BOOT_LINES.map((line, i) => (
          <div
            key={i}
            className={`transition-all duration-300 ${
              visible.includes(i) ? "boot-line-in opacity-100" : "opacity-0"
            }`}
            style={{
              color: i === visible[visible.length - 1]
                ? "rgba(140,200,255,0.95)"
                : "rgba(100,140,200,0.5)",
              animationDelay: "0ms",
            }}
          >
            {line.text}
            {i === visible[visible.length - 1] && !exiting && (
              <span className="cursor-blink ml-1 inline-block w-2 h-4 align-middle"
                style={{ background: "rgba(140,200,255,0.8)" }} />
            )}
          </div>
        ))}
      </div>

      {/* Bottom bar */}
      <div className="absolute bottom-8 left-0 right-0 flex justify-center">
        <div className="text-xs font-mono" style={{ color: "rgba(80,110,170,0.5)", letterSpacing: "0.2em" }}>
          AI WORK FACTORY · OPERATIONAL FRAMEWORK
        </div>
      </div>
    </div>
  );
}
