import { NextRequest, NextResponse } from "next/server";
import { getOpenClawClient } from "@/lib/openclaw-client";
import { ensureSubscribed, getPendingApprovals } from "@/lib/approval-queue";

export async function GET() {
  try {
    await ensureSubscribed();
    const approvals = getPendingApprovals();
    return NextResponse.json({ approvals });
  } catch (error) {
    return NextResponse.json(
      { error: String(error), approvals: [] },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, decision } = body;

    if (!id || !decision) {
      return NextResponse.json(
        { error: "Missing id or decision" },
        { status: 400 }
      );
    }

    // Map UI decisions to gateway protocol decisions
    const gatewayDecision = decision === "approve" ? "allow-once" : "deny";

    const client = getOpenClawClient();
    await client.connect();
    const result = await client.resolveExecApproval({ id, decision: gatewayDecision as "allow-once" | "deny" });
    return NextResponse.json({ ok: true, result });
  } catch (error) {
    return NextResponse.json(
      { error: String(error) },
      { status: 500 }
    );
  }
}
