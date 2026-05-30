import { NextResponse } from "next/server";
import { readdirSync, readFileSync, statSync, lstatSync, existsSync } from "fs";
import { join } from "path";

const TASKS_DIR = join(process.env.HOME || "/Users/deanmeldau", ".openclaw/memory/tasks");
const EXCLUDED = new Set(["session-governor"]);
const MAX_TASKS = 50;
const MAX_PREVIEW = 500;

export interface LocalTask {
  task_id: string;
  title: string | null;
  status: string | null;
  phase: string | null;
  last_updated: string | null;
  reason: string | null;
  next_action: string | null;
  status_file_path: string;
  raw_preview: string;
}

function parseSection(content: string, heading: string): string | null {
  const regex = new RegExp(`## ${heading}\\s*\\n+([^#]+)`, "m");
  const match = content.match(regex);
  return match ? match[1].trim() : null;
}

function parseTask(folder: string, filePath: string): LocalTask {
  const raw = readFileSync(filePath, "utf8");

  const titleMatch = raw.match(/^#\s+(.+)$/m);
  const lastUpdatedMatch = raw.match(/^Last updated:\s*(.+)$/im);

  return {
    task_id: folder,
    title: titleMatch?.[1]?.trim() ?? null,
    status: parseSection(raw, "Status"),
    phase: parseSection(raw, "Phase") ?? parseSection(raw, "Current Phase"),
    last_updated: lastUpdatedMatch?.[1]?.trim() ?? null,
    reason: parseSection(raw, "Reason") ?? parseSection(raw, "Blocker"),
    next_action: parseSection(raw, "Next Action") ?? parseSection(raw, "Next Step"),
    status_file_path: filePath,
    raw_preview: raw.slice(0, MAX_PREVIEW),
  };
}

export async function GET() {
  try {
    if (!existsSync(TASKS_DIR)) {
      return NextResponse.json({ tasks: [], total: 0, skipped: [] });
    }

    const entries = readdirSync(TASKS_DIR, { withFileTypes: true });
    const tasks: LocalTask[] = [];
    const skipped: string[] = [];

    for (const entry of entries) {
      if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
      if (EXCLUDED.has(entry.name)) continue;
      if (tasks.length >= MAX_TASKS) break;

      const statusPath = join(TASKS_DIR, entry.name, "status.md");

      if (!existsSync(statusPath)) {
        const stat = statSync(join(TASKS_DIR, entry.name));
        if (stat.isDirectory()) skipped.push(entry.name);
        continue;
      }

      // lstatSync does not follow symlinks — reject if status.md is a symlink or non-file
      const fileStat = lstatSync(statusPath);
      if (fileStat.isSymbolicLink() || !fileStat.isFile()) {
        skipped.push(entry.name);
        continue;
      }

      tasks.push(parseTask(entry.name, statusPath));
    }

    return NextResponse.json({ tasks, total: tasks.length, skipped });
  } catch (err) {
    return NextResponse.json({ tasks: [], total: 0, skipped: [], error: String(err) }, { status: 500 });
  }
}
