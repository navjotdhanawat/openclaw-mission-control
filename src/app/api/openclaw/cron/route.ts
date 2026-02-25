import { NextRequest, NextResponse } from "next/server";
import { getGatewayManager } from "@/lib/multi-gateway";

export async function GET(request: NextRequest) {
  try {
    const manager = getGatewayManager();
    await manager.connectAll();

    const { searchParams } = new URL(request.url);
    const runsFor = searchParams.get("runs");
    const gatewayId = searchParams.get("gatewayId");

    if (runsFor && gatewayId) {
      const runs = await manager.call(gatewayId, "cron.runs", { id: runsFor });
      return NextResponse.json({ runs });
    }

    const jobs = await manager.listAllCronJobs();
    return NextResponse.json({ jobs });
  } catch (error) {
    return NextResponse.json(
      { error: String(error), jobs: [] },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action, gatewayId, ...params } = body;

    if (!gatewayId) {
      return NextResponse.json(
        { error: "gatewayId is required" },
        { status: 400 }
      );
    }

    const manager = getGatewayManager();
    await manager.connectAll();

    if (action === "add") {
      const job = await manager.call(gatewayId, "cron.add", params);
      return NextResponse.json({ ok: true, job });
    }
    if (action === "run") {
      const result = await manager.call(gatewayId, "cron.run", {
        id: params.id,
        mode: params.mode,
      });
      return NextResponse.json({ ok: true, result });
    }
    if (action === "update") {
      const { id, ...patch } = params;
      const job = await manager.call(gatewayId, "cron.update", { id, patch });
      return NextResponse.json({ ok: true, job });
    }
    if (action === "remove") {
      await manager.call(gatewayId, "cron.remove", { id: params.id });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      { error: String(error) },
      { status: 500 }
    );
  }
}
