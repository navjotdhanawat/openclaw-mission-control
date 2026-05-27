import { NextRequest, NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import { createDryRunReview, listDryRunReviews } from "@/lib/db";

const ALLOWED_REVIEW_STATES = new Set(["REVIEWED", "NEEDS_REVISION"]);
const MAX_DRAFT_LEN   = 8000;
const MAX_NOTE_LEN    = 1000;
const MAX_NAME_LEN    = 500;
const MAX_ID_LEN      = 120;
const MAX_MODEL_LEN   = 120;

// POST /api/atlas/dry-run-reviews
// Saves a human-reviewed dry-run draft to local SQLite.
// Read-only audit record — no tool execution, no worker dispatch, no mutations to missions.
export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await req.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const missionId   = typeof body.missionId   === "string" ? body.missionId.slice(0, MAX_ID_LEN)    : "";
  const missionName = typeof body.missionName === "string" ? body.missionName.slice(0, MAX_NAME_LEN) : "";
  const workerId    = typeof body.workerId    === "string" ? body.workerId.slice(0, MAX_ID_LEN)      : "";
  const workerName  = typeof body.workerName  === "string" ? body.workerName.slice(0, MAX_NAME_LEN)  : "";
  const reviewState = typeof body.reviewState === "string" ? body.reviewState.trim()                 : "";
  const reviewNote  = typeof body.reviewNote  === "string" ? body.reviewNote.slice(0, MAX_NOTE_LEN)  : "";
  const draftText   = typeof body.draftText   === "string" ? body.draftText.slice(0, MAX_DRAFT_LEN)  : "";
  const provider    = typeof body.provider    === "string" ? body.provider.slice(0, MAX_MODEL_LEN)   : "unknown";
  const model       = typeof body.model       === "string" ? body.model.slice(0, MAX_MODEL_LEN)      : "unknown";
  const simulated   = body.simulated === true;

  if (!missionName.trim() || !workerName.trim()) {
    return NextResponse.json(
      { error: "missionName and workerName are required" },
      { status: 400 },
    );
  }
  if (!draftText.trim()) {
    return NextResponse.json(
      { error: "draftText is required — only save after a preview exists" },
      { status: 400 },
    );
  }
  if (!ALLOWED_REVIEW_STATES.has(reviewState)) {
    return NextResponse.json(
      { error: "reviewState must be REVIEWED or NEEDS_REVISION" },
      { status: 400 },
    );
  }

  const review = createDryRunReview({
    id:           uuidv4(),
    mission_id:   missionId,
    mission_name: missionName,
    worker_id:    workerId,
    worker_name:  workerName,
    review_state: reviewState,
    review_note:  reviewNote,
    draft_text:   draftText,
    provider,
    model,
    simulated,
  });

  return NextResponse.json({ review }, { status: 201 });
}

// GET /api/atlas/dry-run-reviews
// Returns recent dry-run review records.
// Supports: ?workerId=&missionId=&limit=
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);

  const workerId  = searchParams.get("workerId")  ?? undefined;
  const missionId = searchParams.get("missionId") ?? undefined;
  const limitRaw  = searchParams.get("limit");
  const limit     = limitRaw ? Math.min(Math.max(parseInt(limitRaw, 10) || 50, 1), 200) : 50;

  const rows = listDryRunReviews({ worker_id: workerId, mission_id: missionId, limit });

  // Convert simulated 0/1 to boolean for client convenience
  const reviews = rows.map(r => ({ ...r, simulated: r.simulated === 1 }));

  return NextResponse.json({ reviews });
}
