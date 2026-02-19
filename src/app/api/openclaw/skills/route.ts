import { NextResponse } from "next/server";
import { getGatewayManager } from "@/lib/multi-gateway";

export async function GET() {
  try {
    const manager = getGatewayManager();
    await manager.connectAll();

    const gateways = manager.getAllGateways();
    const skillsByGateway: Array<{
      gatewayId: string;
      gatewayName: string;
      skills: Array<{
        name: string;
        enabled: boolean;
        version?: string;
        path?: string;
        status?: string;
      }>;
    }> = [];

    for (const gw of gateways) {
      if (!gw.connected) continue;

      try {
        const result = (await manager.call(gw.id, "skills.status", {})) as {
          skills?: Array<{
            name: string;
            enabled: boolean;
            version?: string;
            path?: string;
            status?: string;
          }>;
          items?: Array<{ name: string; enabled?: boolean; version?: string; path?: string; status?: string }>;
        };

        const rawSkills = result?.skills ?? result?.items ?? [];
        const normalized = rawSkills.map((s) => ({
          name: s.name,
          enabled: s.enabled === true || s.status === "enabled",
          version: s.version,
          path: s.path,
          status: s.status,
        }));

        skillsByGateway.push({
          gatewayId: gw.id,
          gatewayName: gw.name,
          skills: normalized,
        });
      } catch (err) {
        console.error(`Failed to get skills from ${gw.name}:`, err);
        skillsByGateway.push({
          gatewayId: gw.id,
          gatewayName: gw.name,
          skills: [],
        });
      }
    }

    return NextResponse.json({ skillsByGateway });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to fetch skills", details: String(error) },
      { status: 502 }
    );
  }
}
