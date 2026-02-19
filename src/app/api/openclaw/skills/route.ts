import { NextRequest, NextResponse } from "next/server";
import { getOpenClawClient } from "@/lib/openclaw-client";

export async function GET(request: NextRequest) {
  try {
    const agentId = request.nextUrl.searchParams.get("agentId") || undefined;
    const client = getOpenClawClient();
    await client.connect();
    const status = await client.skillsStatus(agentId);
    return NextResponse.json({ skills: status });
  } catch (error) {
    return NextResponse.json(
      { error: String(error), skills: null },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { skillKey, enabled, apiKey, env } = body;

    if (!skillKey) {
      return NextResponse.json(
        { error: "Missing skillKey" },
        { status: 400 }
      );
    }

    const client = getOpenClawClient();
    await client.connect();
    const result = await client.skillsUpdate({ skillKey, enabled, apiKey, env });
    return NextResponse.json({ ok: true, result });
  } catch (error) {
    return NextResponse.json(
      { error: String(error) },
      { status: 500 }
    );
  }
}
