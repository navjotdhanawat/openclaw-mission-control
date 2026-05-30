import { NextResponse } from "next/server";
import { readFileSync } from "fs";
import { join } from "path";

const STATUS_PATH = join(
  process.env.HOME || "/Users/deanmeldau",
  ".openclaw/memory/tasks/session-governor/status.md"
);

function parseSection(content: string, heading: string): string | null {
  const regex = new RegExp(`## ${heading}\\s*\\n+([^#]+)`, "m");
  const match = content.match(regex);
  return match ? match[1].trim() : null;
}

export async function GET() {
  try {
    const content = readFileSync(STATUS_PATH, "utf8");

    const lastCheckedMatch = content.match(/^Last checked: (.+)$/m);

    const channelRaw = parseSection(content, "Channel Snapshot") ?? "";
    const sessionRaw = parseSection(content, "Session Snapshot") ?? "";

    return NextResponse.json({
      ok: true,
      lastChecked: lastCheckedMatch?.[1]?.trim() ?? null,
      status: parseSection(content, "Status"),
      reason: parseSection(content, "Reason"),
      maxContextPercent: parseSection(content, "Max Context Percent"),
      directWhatsAppSessionPresent: parseSection(content, "Direct WhatsApp Session Present"),
      channelSnapshot: channelRaw.replace(/^```\n?/, "").replace(/\n?```$/, "").trim() || null,
      sessionSnapshot: sessionRaw.replace(/^```\n?/, "").replace(/\n?```$/, "").trim() || null,
    });
  } catch (err) {
    return NextResponse.json({ ok: false, error: String(err) }, { status: 500 });
  }
}
