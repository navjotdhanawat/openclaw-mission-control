import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

interface ExecutionJob {
  id: string;
  task_id: string | null;
  worker_id: string | null;
  status: string;
  worker_tier: string;
  command: string | null;
  result: string | null;
  error: string | null;
  approval_required: number;
  approval_status: string;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
  updated_at: string;
}

export async function GET() {
  const db = getDb();

  const jobs = db
    .prepare(
      `SELECT id, task_id, worker_id, status, worker_tier, command,
              result, error, approval_required, approval_status,
              started_at, finished_at, created_at, updated_at
       FROM execution_jobs
       ORDER BY created_at DESC
       LIMIT 100`
    )
    .all() as ExecutionJob[];

  const summary: Record<string, number> = {};
  for (const job of jobs) {
    summary[job.status] = (summary[job.status] ?? 0) + 1;
  }

  return NextResponse.json({ jobs, summary, total: jobs.length });
}
